import os
import uuid
import json
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, Optional, List

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from langchain_core.messages import HumanMessage, SystemMessage
from fastapi.responses import StreamingResponse

from prompts import (
    build_plan_system_prompt,
    build_plan_dsl_prompt,
    build_plan_patch_prompt,
    build_light_plan_prompt,
)
from llm_utils import get_llm
from utils.log_utils import append_run_log
from utils.context_utils import build_code_context
from llm_index import build_llm_index_json
from models import PlanRequest, TestPlan, PlanDslRequest, PlanDsl, PlanPatchRequest, PlanPatchResponse
from tools.retrieval_tools import (
    initialize_context_store,
    get_tools_schema,
    execute_tool,
    get_tool_instructions,
)
from utils.git_utils import format_route_list, get_git_change_details, get_change_hints
from tools.dependency_graph import compute_affected_entries

router = APIRouter()


def _supports_json_mode(llm) -> bool:
    """Best-effort check whether response_format=json_object is supported."""
    provider = os.getenv("AGENT_LLM_PROVIDER", "openai").lower()
    if provider in ("gemini", "google"):
        return False
    model_name = str(getattr(llm, "model_name", "") or getattr(llm, "model", "") or os.getenv("OPENAI_MODEL", "")).lower()
    return any(key in model_name for key in ["gpt-4o", "gpt-4.1", "o1", "o3"])
async def _generate_light_mode_plan(request: PlanRequest, log_path: Optional[Path] = None) -> Dict[str, Any]:
    """
    Lightweight plan generation: no project scan, no tool calls.
    Uses intent + target_url + optional previous_plan/user_feedback.
    """
    from urllib.parse import urlparse

    llm = get_llm()
    system_prompt = build_light_plan_prompt()

    fallback_intent = (
        request.test_intent
        or "对当前页面进行标准视觉冒烟测试，验证核心功能可用性、页面布局正常、无明显错误。"
    )

    user_prompt = f"Target URL: {request.target_url}\n"
    user_prompt += f"Test Intent: {fallback_intent}\n"
    if request.previous_plan:
        user_prompt += f"Previous Plan (for refinement): {request.previous_plan}\n"
    if request.user_feedback:
        user_prompt += f"""
CRITICAL INSTRUCTION: The user has provided feedback to ADJUST the plan.
You MUST prioritize the User Feedback below over the Previous Plan.
If the Previous Plan conflicts with the User Feedback, the User Feedback WINS.
Incorporating ALL points from the User Feedback is MANDATORY.

User Feedback: {request.user_feedback}
"""

    json_mode_kwargs = {"response_format": {"type": "json_object"}} if _supports_json_mode(llm) else {}

    try:
        response = await llm.ainvoke([
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt)
        ], **json_mode_kwargs) if json_mode_kwargs else await llm.ainvoke([
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt)
        ])
    except Exception as e:
        print(f"[LIGHT_MODE] JSON mode not supported, fallback: {e}")
        response = await llm.ainvoke([
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt)
        ])

    content = response.content
    original_content = content
    content = extract_json_from_text(content)

    try:
        plan_data = json.loads(content)
    except json.JSONDecodeError:
        plan_data = _build_fallback_plan(original_content)

    # Safety nets for required fields
    if not plan_data.get("analysis"):
        plan_data["analysis"] = {
            "summary": request.test_intent or "轻量模式生成的测试计划",
            "complexity": "Medium",
            "key_findings": [],
            "risks": [],
        }
    plan_data.setdefault("scenarios", [])

    # Normalize fields
    for scenario in plan_data.get("scenarios", []):
        if isinstance(scenario.get("expected"), list):
            scenario["expected"] = "; ".join(scenario["expected"])
        # Fill missing route from target_url path if possible
        if not scenario.get("route") and request.target_url:
            parsed = urlparse(request.target_url)
            scenario["route"] = parsed.path or "/"

    if "reasoning" not in plan_data and "analysis" in plan_data:
        plan_data["reasoning"] = plan_data["analysis"].get("summary", "")
    if not plan_data.get("reasoning"):
        plan_data["reasoning"] = "AI 已完成分析，测试方案见下。"

    if "raw_plan" not in plan_data:
        plan_data["raw_plan"] = original_content if original_content else "无可用计划内容"

    # Light mode explicitly has no surface impacts / execution order
    plan_data.setdefault("surface_impacts", [])
    plan_data.setdefault("execution_order", [])

    # Logging hook
    if log_path:
        append_run_log(log_path, {
            "type": "result",
            "timestamp": datetime.now().strftime("%H:%M:%S"),
            "data": {"mode": "light", **plan_data},
        })

    return plan_data

def extract_json_from_text(text: str) -> str:
    """
    Extracts the JSON object from a string.
    1. Prioritize ```json ... ``` blocks.
    2. If generic ``` ... ``` blocks are found, ONLY extract if the content looks like JSON.
       Otherwise, assume the backticks are part of a Markdown document and return the full text.
    3. Fallback to finding outermost {} if no code blocks or extraction failed.
    """
    if not text:
        return ""
        
    text = text.strip()
    
    # 1. Try ```json
    if "```json" in text:
        try:
            return text.split("```json")[1].split("```")[0].strip()
        except IndexError:
            pass
            
    # 2. Try generic ```
    # Only if the content inside looks like JSON (starts with { or [)
    if "```" in text:
        try:
            # There might be multiple blocks; usually the JSON is the main output or the first relevant one.
            # But if the text IS a markdown plan containing code blocks, naively splitting is bad.
            
            # Heuristic: matches last code block or first? 
            # If the response is "Here is json: ```...```", it works.
            # If response is "**Plan** ... ```code``` ...", we shouldn't extract ```code```.
            
            # Let's try to extract the first block
            candidate = text.split("```")[1]
            # Handle language identifier removal (e.g. ```xml\n...)
            # Find first newline
            first_newline = candidate.find('\n')
            if first_newline != -1:
                # possible lang id line
                lang_line = candidate[:first_newline].strip()
                if not lang_line.startswith('{') and not lang_line.startswith('['):
                    # It's likely a language identifier (or empty), allow stripping it
                    candidate_body = candidate[first_newline+1:].strip()
                else:
                    candidate_body = candidate.strip()
            else:
                candidate_body = candidate.strip()
            
            # Check if it looks like JSON
            if candidate_body.startswith('{') or candidate_body.startswith('['):
                # Also need to handle the closing ```
                # Ideally we want the content between the matched ``` and the next ```
                return candidate.split("```")[0].strip() if "```" in candidate else candidate_body
                
        except IndexError:
            pass

    # 3. Fallback: find outer braces { }
    # Only do this if we haven't confirmed it's a markdown doc without JSON
    start_idx = text.find("{")
    if start_idx != -1:
        # Check if this brace is part of the text structure or the start of a JSON object
        # Simple heuristic: if it looks like the start of the whole content (ignoring intro text), use it.
        # But if the text starts with "# Test Plan", the { might be inside a scenario.
        # We only want to extract if it looks like the LLM INTENDED to return JSON.
        
        # If the text starts with "#" (Markdown header), it's probably Markdown. 
        # Don't aggressively extract JSON unless asked or extremely confident.
        if not text.startswith("#"):
             # Verify it's a valid JSON start
             # Find matching closing brace
             last_brace_idx = text.rfind("}")
             if last_brace_idx > start_idx:
                 candidate = text[start_idx:last_brace_idx+1]
                 return candidate

    # Return original text if no JSON structure detected, 
    # to allow Markdown fallback parser to handle it.
    return text

def _try_repair_json(content: str) -> Optional[str]:
    """
    尝试修复被截断的 JSON 字符串。
    
    常见情况：LLM 输出被 max_tokens 截断，导致 JSON 不完整。
    策略：
    1. 统计未闭合的括号，尝试补全
    2. 移除最后一个不完整的字段
    """
    import re
    
    if not content:
        return None
        
    # First ensure we only have the JSON part (remove prefixes if missed by extract)
    content = extract_json_from_text(content)
    
    # 移除尾部的不完整字符串（常见于截断）
    # 例如: "summary": "这是一个... 被截断
    # Improve regex to catch "key": "value (no closing quote)
    content = re.sub(r'("[^"]*"\s*:\s*"[^"]*)$', '', content)
    # Catch "key": (no value)
    content = re.sub(r'("[^"]*"\s*:\s*)$', '', content)
    # Catch trailing comma
    content = re.sub(r',\s*$', '', content)
    
    # 统计括号
    open_braces = content.count('{') - content.count('}')
    open_brackets = content.count('[') - content.count(']')
    
    # 补全括号
    repaired = content.rstrip()
    
    # 如果以逗号结尾，移除
    if repaired.endswith(','):
        repaired = repaired[:-1]
    
    # 补全数组和对象
    # Close brackets first (inner), then braces (outer) usually. 
    # But strictly, it depends on the stack. 
    # Simple heuristic:
    if open_brackets > 0:
        repaired += ']' * open_brackets
    if open_braces > 0:
        repaired += '}' * open_braces
    
    return repaired if repaired != content else None



def _parse_markdown_to_plan(content: str) -> Dict[str, Any]:
    """
    Fallback parser: if LLM returns pure Markdown instead of JSON,
    try to extract key sections using regex.
    """
    import re
    
    plan_data = {
        "analysis": {
            "summary": "",
            "complexity": "Medium",
            "key_findings": [],
            "risks": []
        },
        "scenarios": [],
        "reasoning": "",
        "raw_plan": content
    }
    
    # 1. Extract Summary (First non-header paragraph)
    # Accept headers like "## 分析" or bold labels like "**分析**:"
    summary_match = re.search(r'#+\s*(?:分析|Analysis)(.*?)(?=\n(?:#+|\*\*)|$)', content, re.DOTALL | re.IGNORECASE)
    if not summary_match:
        summary_match = re.search(r'\*\*\s*(?:分析|Analysis)\s*\*\*\s*[:：]?\s*(.*?)(?=\n\s*\*\*|\n#+|$)', content, re.DOTALL | re.IGNORECASE)
    if not summary_match:
        summary_match = re.search(r'\*\*\s*(?:应用概述|概述|Overview)\s*\*\*\s*[:：]?\s*(.*?)(?=\n\s*\*\*|\n#+|$)', content, re.DOTALL | re.IGNORECASE)
    if summary_match:
        text = summary_match.group(1).strip()
        # Take the first meaningful line
        for line in text.split('\n'):
            if line.strip():
                plan_data["analysis"]["summary"] = line.strip()[:500]
                break
    else:
        # Fallback: first non-header line
        for line in content.split('\n'):
            if line.strip() and not line.strip().startswith('#') and not line.strip().startswith('```'):
                plan_data["analysis"]["summary"] = line.strip()[:500]
                break
    
    # 2. Extract Lists
    def extract_list_items(section_title_regex, text):
        items = []
        matches = list(re.finditer(section_title_regex, text, re.IGNORECASE))
        if not matches:
            return []
        # Use first occurrence
        match = matches[0]
        start_idx = match.end()
        # Stop at next header or bold label
        next_section = re.search(r'\n(?:#+\s|\*\*[^*\n]+\*\*)', text[start_idx:])
        section_text = text[start_idx:start_idx + next_section.start()] if next_section else text[start_idx:]
        for line in section_text.split('\n'):
            line = line.strip()
            if re.match(r'^[-*]\s+', line) or re.match(r'^\d+\.\s+', line):
                cleaned = re.sub(r'^[-*]\s+|\d+\.\s+', '', line)
                if cleaned:
                    items.append(cleaned)
        return items

    plan_data["analysis"]["key_findings"] = extract_list_items(r'(?:#+\s*(?:关键发现|Key Findings)|\*\*\s*(?:关键发现|Key Findings)\s*\*\*\s*[:：]?)', content)
    plan_data["analysis"]["risks"] = extract_list_items(r'(?:#+\s*(?:风险|Risks)|\*\*\s*(?:风险|Risks)\s*\*\*\s*[:：]?)', content)
    
    # 3. Extract Complexity
    if "High" in content or "复杂度: 高" in content:
        plan_data["analysis"]["complexity"] = "High"
    elif "Low" in content or "复杂度: 低" in content:
        plan_data["analysis"]["complexity"] = "Low"
        
    # 4. Extract Scenarios
    # Pattern: ### Scenario 1 or ### 场景 1 or 1. **场景一**
    # We need to be very flexible here as LLM formatting varies wildy.
    
    # regex matches:
    # 1. Any level header (#, ##, ###)
    # 2. Optional numbering (1., 1:, etc)
    # 3. "Scenario" or "场景" or "Test Case"
    # 4. Content until newline
    
    # Try multiple patterns from specific to general
    patterns = [
        r'#+\s*(?:场景|Scenario|Test Case)\s*(\d*\s*[:：]?\s*.*?)\n', # Header style
        r'\d+\.\s*\*\*(?:场景|Scenario|Test Case).*?[:：]?\s*(.*?)\*\*', # Bold list style
        r'\*\*(?:场景|Scenario|Test Case).*?[:：]?\s*(.*?)\*\*' # Bold style
    ]
    
    scenario_matches = []
    for p in patterns:
        matches = list(re.finditer(p, content, re.IGNORECASE))
        if matches:
             scenario_matches = matches
             break
    
    # If no explicit scenarios found but we see "### Test Plan" or similar, maybe the list items are scenarios?
    # Skipping that complexity for now, sticking to scenario headers.
    
    for i, match in enumerate(scenario_matches):
        raw_name = match.group(1).strip()
        scenario_name = re.sub(r'^\d+[:：]\s*', '', raw_name)
        
        start = match.end()
        if i + 1 < len(scenario_matches):
            end = scenario_matches[i+1].start()
        else:
            end = len(content)
            
        scenario_text = content[start:end]
        
        route_match = re.search(r'(?:Route|测试路由)[\*]*[:：]\s*[`\'"]?(/[^`\'"\n\s]+)', scenario_text, re.IGNORECASE)
        route = route_match.group(1).strip() if route_match else ""
        
        steps = []
        steps_match = re.search(r'(?:Steps|操作步骤)[\*]*[:：\n](.*?)(?:Expected|预期结果|$)', scenario_text, re.DOTALL | re.IGNORECASE)
        if steps_match:
            raw_steps = steps_match.group(1).strip()
            for line in raw_steps.split('\n'):
                line = line.strip()
                if line and (line[0].isdigit() or line.startswith('-')):
                    steps.append(re.sub(r'^(\d+\.|-)\s*', '', line))
                    
        expected = ""
        exp_match = re.search(r'(?:ExpectedResult|Expected|预期结果)[\*]*[:：\n](.*?)(?:Boundary|Border|边界|#|$)', scenario_text, re.DOTALL | re.IGNORECASE)
        if exp_match:
            expected = exp_match.group(1).strip()
            expected = re.sub(r'\n[-*]\s*', '; ', expected)
            expected = expected.replace('\n', ' ').strip('; ')

        plan_data["scenarios"].append({
            "name": scenario_name,
            "route": route,
            "steps": steps,
            "expected": expected
        })

    # Fill reasoning if empty
    plan_data["reasoning"] = plan_data["analysis"]["summary"] or "AI 解析的 Markdown 计划"
    
    return plan_data

def _build_fallback_plan(content: str) -> Dict[str, Any]:
    """
    构造兜底的测试计划结构。
    优先尝试从 Markdown 解析，如果解析结果为空（例如内容根本不是 Plan），则使用简单兜底。
    """
    # 尝试智能解析
    parsed = _parse_markdown_to_plan(content)
    
    # 如果解析出了场景或有实质性分析，直接返回
    if parsed["scenarios"] or parsed["analysis"]["key_findings"]:
        print("[DEBUG] Successfully parsed Markdown fallback plan")
        print(f"[DEBUG] Found {len(parsed['scenarios'])} scenarios and {len(parsed['analysis']['key_findings'])} key findings")
        return parsed
        
    print(f"[DEBUG] Markdown parsing yielded minimal results (s={len(parsed['scenarios'])}, f={len(parsed['analysis']['key_findings'])}), using raw fallback")
    summary = (content or "").strip()
    if len(summary) > 1000:
        summary = summary[:1000] + "..."
    return {
        "analysis": {
            "summary": "LLM 返回非结构化内容，已转为原始视图",
            "complexity": "unknown",
            "key_findings": [summary[:200]] if summary else [],
            "risks": [],
        },
        "reasoning": summary or "AI 已完成分析，测试方案见下。",
        "scenarios": [],
        "raw_plan": summary or "无可用计划内容",
    }

@router.post("/api/generate-plan", response_model=TestPlan)
async def generate_plan(request: PlanRequest):
    """
    Generate a test plan based on user input, optional project scan results, and legacy LLM index.
    """
    print("--------------------------------------------------")
    print(f"DEBUG: GEMINI_BASE_URL='{os.getenv('GEMINI_BASE_URL')}'")
    print(f"DEBUG: GEMINI_MODEL='{os.getenv('GEMINI_MODEL')}'")
    print("--------------------------------------------------")

    log_dir = Path(os.getenv("AGENT_LOG_DIR", os.path.join(os.path.dirname(__file__), "..", "logs", "agent-runs"))).resolve()
    run_id = f"{datetime.now().strftime('%Y%m%d-%H%M%S')}-{uuid.uuid4().hex[:8]}"
    log_path = log_dir / f"run-{run_id}.jsonl"
    effective_intent = request.test_intent or "对当前页面进行标准视觉冒烟测试，验证核心功能可用性、页面布局正常、无明显错误。"

    append_run_log(log_path, {
        "type": "request",
        "timestamp": datetime.now().strftime("%H:%M:%S"),
        "target_url": request.target_url,
        "project_path": request.project_path,
        "test_intent": request.test_intent,
        "light_mode": request.light_mode,
        "request_payload": request.dict(by_alias=True, exclude_none=False),
        "effective_test_intent": effective_intent,
    })

    # Light Mode: skip all scanning/tool logic
    if request.light_mode:
        plan_data = await _generate_light_mode_plan(request, log_path)
        return TestPlan(**plan_data)

    # Active Exploration could be re-used via shared utils; here we only load legacy index if provided
    if not request.code_context:
        ctx = build_code_context()
        if ctx:
            request.code_context = ctx
            append_run_log(log_path, {"type": "status", "timestamp": datetime.now().strftime("%H:%M:%S"), "message": "✅ LLM 索引加载成功"})

    llm = get_llm()
    system_prompt = build_plan_system_prompt()

    user_prompt = f"Target URL: {request.target_url}\n"
    if request.previous_plan:
        user_prompt += f"Previous Plan (for refinement): {request.previous_plan}\n"
    if request.test_intent:
        user_prompt += f"Test Intent: {request.test_intent}\n"
    if request.user_feedback:
        user_prompt += f"""
CRITICAL INSTRUCTION: The user has provided specific feedback to ADJUST the plan.
You MUST prioritize the User Feedback below over the Previous Plan.
If the User Feedback conflicts with the Previous Plan, the User Feedback WINS.
Incorporating ALL points from the User Feedback is MANDATORY.

User Feedback: {request.user_feedback}
"""
    if request.code_context:
        user_prompt += f"\nSource Code Context:\n{request.code_context}\n"

    print("--- LLM Request Start ---")
    append_run_log(log_path, {"type": "status", "timestamp": datetime.now().strftime("%H:%M:%S"), "message": "🤖 调用 LLM 生成测试方案..."})
    try:
        json_mode_kwargs = {"response_format": {"type": "json_object"}} if _supports_json_mode(llm) else {}
        try:
            response = await llm.ainvoke([
                SystemMessage(content=system_prompt),
                HumanMessage(content=user_prompt)
            ], **json_mode_kwargs) if json_mode_kwargs else await llm.ainvoke([
                SystemMessage(content=system_prompt),
                HumanMessage(content=user_prompt)
            ])
        except Exception as e:
            print(f"[DEBUG generate-plan] JSON mode not supported, fallback to standard call: {e}")
            response = await llm.ainvoke([
                SystemMessage(content=system_prompt),
                HumanMessage(content=user_prompt)
            ])

        content = response.content
        content = extract_json_from_text(content)

        print(content)
        print("--- LLM Request End ---")

        try:
            plan_data = json.loads(content)
        except json.JSONDecodeError:
            # 兜底：LLM 返回 markdown/文本时，构造最简计划返回给前端
            plan_data = _build_fallback_plan(content)

        for scenario in plan_data.get("scenarios", []):
            if isinstance(scenario.get("expected"), list):
                scenario["expected"] = "; ".join(scenario["expected"])

        if "reasoning" not in plan_data and "analysis" in plan_data:
            plan_data["reasoning"] = plan_data["analysis"].get("summary", "")
        if not plan_data.get("reasoning"):
            plan_data["reasoning"] = "AI 已完成分析，测试方案见下。"

        # Attach surface impacts and execution order if available in code_context
        if request.code_context and "UI_CONTEXT_INDEX" in request.code_context:
            try:
                ctx_json = request.code_context.split("```json", 1)[1].split("```", 1)[0]
                ctx = json.loads(ctx_json)
                if ctx.get("surface_impacts"):
                    plan_data["surface_impacts"] = ctx.get("surface_impacts")
                if ctx.get("execution_order"):
                    plan_data["execution_order"] = ctx.get("execution_order")
            except Exception:
                pass

        # Auto-fill scenario.route if missing using execution_order
        try:
            exec_order = plan_data.get("execution_order") or []
            if exec_order and plan_data.get("scenarios"):
                for idx, scenario in enumerate(plan_data["scenarios"]):
                    if not scenario.get("route"):
                        scenario["route"] = exec_order[min(idx, len(exec_order) - 1)]
        except Exception:
            pass

        return TestPlan(**plan_data)

    except Exception as e:
        print(f"Error generating plan: {e}")
        append_run_log(log_path, {"type": "error", "timestamp": datetime.now().strftime("%H:%M:%S"), "message": f"⚠️ LLM 调用失败: {str(e)}"})
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/generate-plan-stream")
async def generate_plan_stream(request: PlanRequest):
    """
    SSE endpoint for streaming plan generation with real-time progress updates.
    Returns Server-Sent Events in the format:
        data: {"type": "status", "message": "..."}\n\n
        data: {"type": "result", "data": {...}}\n\n
    """
    import json as json_lib
    from datetime import datetime
    import asyncio
    
    log_dir = Path(os.getenv("AGENT_LOG_DIR", os.path.join(os.path.dirname(__file__), "..", "logs", "agent-runs"))).resolve()
    run_id = f"{datetime.now().strftime('%Y%m%d-%H%M%S')}-{uuid.uuid4().hex[:8]}"
    log_path = log_dir / f"run-{run_id}.jsonl"

    async def event_stream():
        def emit(event_type: str, message: str = None, data: dict = None):
            timestamp = datetime.now().strftime("%H:%M:%S")
            if event_type == "status":
                payload = {"type": "status", "timestamp": timestamp, "message": message}
            elif event_type == "error":
                payload = {"type": "error", "timestamp": timestamp, "message": message}
            elif event_type == "result":
                payload = {"type": "result", "timestamp": timestamp, "data": data}
            else:
                payload = {"type": event_type, "timestamp": timestamp, "message": message}
            append_run_log(log_path, payload)
            return f"data: {json_lib.dumps(payload, ensure_ascii=False)}\n\n"

        try:
            effective_intent = request.test_intent or "对当前页面进行标准视觉冒烟测试，验证核心功能可用性、页面布局正常、无明显错误。"

            append_run_log(log_path, {
                "type": "request",
                "timestamp": datetime.now().strftime("%H:%M:%S"),
                "target_url": request.target_url,
                "project_path": request.project_path,
                "test_intent": request.test_intent,
                "light_mode": request.light_mode,
                "request_payload": request.dict(by_alias=True, exclude_none=False),
                "effective_test_intent": effective_intent,
            })

            # Light Mode short-circuit: no Active Exploration / tools
            if request.light_mode:
                yield emit("status", "🚦 轻量模式: 跳过代码扫描，直接生成计划")
                plan_data = await _generate_light_mode_plan(request, log_path)
                yield emit("result", data=plan_data)
                return

            # =========================================================================
            # Active Exploration: Auto-scan project for UI context (with streaming)
            # =========================================================================
            code_context = request.code_context
            
            if not code_context:
                try:
                    from tools.codebase_indexer import (
                        scan_project_routes_impl,
                        scan_page_ui_elements_impl,
                        get_project_overview_impl,
                    )
                    
                    # Use project_path from request
                    target_project = request.project_path
                    
                    if target_project and os.path.exists(target_project):
                        yield emit("status", "🔍 启动 Active Exploration...")
                        await asyncio.sleep(0.1)  # Allow event to flush
                        
                        # Step 1: Get project overview
                        overview = await get_project_overview_impl(target_project)
                        tech_stack = overview.get("tech_stack", {})
                        framework = tech_stack.get('framework', 'Unknown')
                        language = tech_stack.get('language', '')
                        yield emit("status", f"✅ 检测到框架: {framework} + {language}")
                        await asyncio.sleep(0.1)
                        
                        # Step 2: Scan routes
                        yield emit("status", "🗺️  扫描路由中...")
                        await asyncio.sleep(0.1)
                        routes_result = await scan_project_routes_impl(target_project)
                        routes_raw = routes_result.get("routes", [])
                        # Guard against malformed entries
                        routes = [
                            r for r in routes_raw
                            if isinstance(r, dict) and "route" in r and "file_path" in r
                        ]
                        pages = [r for r in routes if r.get("type") == "page"]
                        yield emit("status", f"✅ 发现 {len(pages)} 个页面")
                        await asyncio.sleep(0.1)

                        change_details = await get_git_change_details(target_project)
                        if not change_details:
                            print("[DEBUG plan] change_details empty from git_utils")
                        changes = change_details.get("changes", {}) if change_details else {}
                        changed_files = (
                            changes.get("modified", []) +
                            changes.get("added", []) +
                            changes.get("untracked", [])
                        )

                        dependency_impacts_raw = change_details.get("dependency_impacts", []) if change_details else []
                        try:
                            if (not dependency_impacts_raw) and changed_files:
                                dependency_impacts_raw = compute_affected_entries(target_project, changed_files)
                        except Exception as e:
                            print(f"Dependency impact calculation failed: {e}")
                            dependency_impacts_raw = []

                        def _normalize_dependency_impacts(dep_list):
                            normalized = []
                            for item in dep_list or []:
                                if isinstance(item, dict):
                                    route = item.get("route")
                                    entry = item.get("entry", "")
                                    via = item.get("via", "")
                                elif isinstance(item, str):
                                    route = item
                                    entry = ""
                                    via = ""
                                else:
                                    continue
                                if not route:
                                    continue
                                normalized.append({
                                    "route": str(route),
                                    "entry": str(entry),
                                    "via": str(via),
                                })
                            return normalized

                        dependency_impacts = _normalize_dependency_impacts(dependency_impacts_raw)

                        # Logic Priority: 
                        # 1. Focus Routes (Smart Sampled by Git Tool)
                        # 2. Affected Routes (Explicitly returned by Git Tool)
                        # 3. Dependency Impacts (Implicit/Computed) - Fallback only
                        
                        git_focus_routes = change_details.get("focus_routes", []) if change_details else []
                        git_affected_routes = change_details.get("affected_routes", []) if change_details else []
                        base_branch = change_details.get("base_branch") if change_details else None
                        
                        dep_routes = [d["route"] for d in dependency_impacts if isinstance(d, dict) and d.get("route")]
                        
                        if git_focus_routes:
                             print(f"[DEBUG plan] Priority 1: Using focus_routes ({len(git_focus_routes)}) -> {git_focus_routes}")
                             affected_routes = git_focus_routes
                        elif git_affected_routes:
                             print(f"[DEBUG plan] Priority 2: Using git_affected_routes ({len(git_affected_routes)}) -> {git_affected_routes}")
                             affected_routes = git_affected_routes
                        else:
                             print(f"[DEBUG plan] Priority 3: Fallback to dependency_impacts ({len(dep_routes)}) -> {dep_routes}")
                             affected_routes = dep_routes

                        pages_to_scan = pages
                        scan_mode = "full"
                        
                        if affected_routes:
                            # Strict filtering based on affected_routes (which might be focus_routes)
                            filtered = [p for p in pages if p.get("route") in affected_routes]
                            
                            # SAFETY NET: Hard limit to prevent Token Overflow (400 Bad Request)
                            # Even if smart sampling fails or is missing, we MUST truncate here.
                            MAX_SCAN_PAGES = 3
                            if len(filtered) > MAX_SCAN_PAGES:
                                yield emit("status", f"⚠️ 变更页面过多 ({len(filtered)}), 强制采样前 {MAX_SCAN_PAGES} 个...")
                                # Sort by length (shallowest first) to keep critical pages
                                filtered.sort(key=lambda p: len(p.get("route", "")))
                                filtered = filtered[:MAX_SCAN_PAGES]
                            
                            if filtered:
                                pages_to_scan = filtered
                                scan_mode = "focused"
                                yield emit("status", f"🎯 依赖回溯命中 {len(filtered)} 个入口页面")
                                await asyncio.sleep(0.05)

                        if scan_mode == "focused":
                            yield emit("status", f"🎯 Focus mode: 扫描 {len(pages_to_scan)} 个变更页面")
                        else:
                            yield emit("status", f"📋 Full mode: 扫描全部 {len(pages_to_scan)} 页面")
                        await asyncio.sleep(0.1)

                        route_list = format_route_list([r.get("route", "") for r in pages_to_scan if isinstance(r, dict)])
                        if route_list:
                            yield emit("status", f"🧭 扫描列表: {route_list}")
                            await asyncio.sleep(0.1)
                        
                        # Step 3: Extract UI elements from each page
                        ui_surface_map = {}
                        for page in pages_to_scan:
                            route = page["route"]
                            yield emit("status", f"🔎 提取 {route} 页面 UI 元素...")
                            await asyncio.sleep(0.05)
                            elements = await scan_page_ui_elements_impl(page["file_path"])
                            ui_surface_map[route] = {
                                # Store decent amount of data for TOOLS to retrieve
                                "testids": [e["value"] if isinstance(e, dict) else str(e) for e in elements.get("elements", {}).get("testids", [])][:100],
                                "aria_labels": [e["value"] if isinstance(e, dict) else str(e) for e in elements.get("elements", {}).get("aria_labels", [])][:50],
                                "roles": [e["value"] if isinstance(e, dict) else str(e) for e in elements.get("elements", {}).get("roles", [])][:50],
                                "components": list(set(e["component"] if isinstance(e, dict) else str(e) for e in elements.get("elements", {}).get("components", [])))[:100]
                            }

                        # Step 3.5: Persist virtual anchors (project structure) for fixture-less projects
                        structure_map = {}
                        try:
                            from tools.scan_project_structure import build_structure_map
                            structure_map = build_structure_map(
                                target_project,
                                routes,
                                ui_surface_map,
                                tech_stack,
                                output_path="llm_index/project_structure.json",
                            )
                            yield emit("status", "✅ 虚拟锚点 (project_structure.json) 生成完成")
                        except Exception as e:
                            print(f"[DEBUG plan] build_structure_map failed: {e}")


                        # =================================================================
                        # Enhanced Semantic Analysis (AI Summarizer)
                        # =================================================================
                        from tools.summarizer import batch_summarize_changes
                        from tools.git_tools import get_file_diff_content

                        # 1. Get legacy hints (AST-based, fast but shallow)
                        legacy_hints = await get_change_hints(target_project, changed_files)
                        
                        # 2. Get AI Summary (Deep understanding of intent)
                        ai_summaries = await batch_summarize_changes(
                            target_project, 
                            changes, 
                            get_file_diff_content,
                            base_ref=base_branch or "HEAD"
                        )
                        
                        change_summary = legacy_hints or {}
                        
                        if ai_summaries:
                            mapped_semantic = []
                            for item in ai_summaries:
                                risk_level = "low"
                                descs = []
                                # Compress changes: Keep test_hint, truncate description
                                for ch in item.get("changes", [])[:5]: # Top 5 changes per file
                                    hint = ch.get('test_hint', '')
                                    desc = ch.get('description', '')[:100]  # Truncate desc
                                    if hint:
                                        descs.append(f"Hint: {hint} (Context: {desc})")
                                    else:
                                        descs.append(f"Change: {desc}")
                                    
                                    if ch.get("risk_level") == "High":
                                        risk_level = "high"
                                    elif ch.get("risk_level") == "Medium" and risk_level != "high":
                                        risk_level = "medium"
                                
                                mapped_semantic.append({
                                    "file": item.get("file"),
                                    "risk": risk_level,
                                    "summary": item.get("summary"),
                                    "changes": descs
                                })
                            
                            change_summary["semantic"] = mapped_semantic
                            yield emit("status", f"🧠 AI 完成代码意图分析: {len(mapped_semantic)} 个文件")
                            
                            # If we have AI summary, DROP legacy hints to save tokens
                            if "hints" in change_summary:
                                change_summary.pop("hints", None)
                            if "diffsitter" in change_summary:
                                change_summary.pop("diffsitter", None)

                        # Context Compression: Final Safety Check
                        if change_summary:
                            # Remove raw file lists
                            change_summary.pop("files", None)
                            if "semantic" in change_summary:
                                change_summary["semantic"] = change_summary["semantic"][:5] # Top 5 files only

                        # Build lightweight change index for prompt
                        change_index = []
                        if change_summary and change_summary.get("semantic"):
                            for item in change_summary.get("semantic", []):
                                change_index.append({
                                    "file": item.get("file"),
                                    "summary": item.get("summary"),
                                    "risk": item.get("risk", "medium"),
                                })

                        # Build Surface Impact Report
                        semantic_map = {}
                        if change_summary:
                            for item in change_summary.get("semantic", []):
                                semantic_map[item.get("file", "")] = item

                        def to_risk(entry_path: str, via_path: str) -> str:
                            if "layout.tsx" in entry_path:
                                return "high"
                            sem = semantic_map.get(via_path) or semantic_map.get(entry_path)
                            if sem:
                                return sem.get("risk", "medium")
                            return "medium"

                        surface_impacts_raw = []
                        seen_routes = set()
                        for impact in dependency_impacts:
                            if not isinstance(impact, dict):
                                continue
                            route = impact.get("route", "")
                            if not route or route in seen_routes:
                                continue
                            seen_routes.add(route)
                            entry = impact.get("entry", "")
                            via = impact.get("via", "")
                            sem = semantic_map.get(via) or semantic_map.get(entry)
                            surface_impacts_raw.append({
                                "route": route,
                                "entry": entry.split("/")[-1] if entry else "",
                                "risk": to_risk(entry, via)
                            })

                        # Execution order by risk
                        risk_rank = {"high": 3, "medium": 2, "low": 1}
                        surface_impacts_sorted = sorted(
                            surface_impacts_raw,
                            key=lambda x: risk_rank.get(x.get("risk", "medium"), 2),
                            reverse=True
                        )

                        MAX_SURFACE_IMPACTS = 10
                        surface_impacts = surface_impacts_sorted[:MAX_SURFACE_IMPACTS]
                        execution_order = [i["route"] for i in surface_impacts]

                        routes_context = pages_to_scan if scan_mode == "focused" else routes
                        
                        # Initialize the context store (FULL DATA for TOOLS)
                        initial_context = initialize_context_store(
                            ui_surface_map=ui_surface_map,
                            # routes: keep full list for lazy scanning even if focused mode only pre-scanned subset
                            routes=[{"route": r["route"], "type": r["type"], "file_path": r.get("file_path", "")} for r in routes],
                            tech_stack=tech_stack,
                            project_path=target_project,
                            base_ref=base_branch or "HEAD",
                            affected_routes=affected_routes or [],
                            structure_map=structure_map or {},
                        )
                        
                        initial_context["scan_mode"] = scan_mode
                        # initial_context["dependency_impacts"] = dependency_impacts # REMOVED: Too large/redundant
                        initial_context["surface_impacts"] = surface_impacts # Keep this (High Value)
                        initial_context["execution_order"] = execution_order
                        if change_index:
                            initial_context["change_index"] = change_index

                        # Log context size for debugging token limits
                        try:
                            # Detailed size breakdown
                            sizes = {k: len(str(v)) for k, v in initial_context.items()}
                            sorted_sizes = sorted(sizes.items(), key=lambda x: x[1], reverse=True)
                            print(f"[DEBUG plan] Initial Context Breakdown (chars): {sorted_sizes}")
                            
                            serialized = json_lib.dumps(initial_context, ensure_ascii=False)
                            hint_count = len(change_summary.get("hints", [])) if change_summary else 0
                            ci_count = len(change_index)
                            print(f"[DEBUG plan] initial_context size chars={len(serialized)} routes={len(routes_context)} hints={hint_count} change_index={ci_count}")
                        except Exception as e:
                            print(f"[DEBUG plan] Logging error: {e}")
                        
                        code_context = f"UI_CONTEXT_INDEX (Tool-Based Retrieval Enabled)\n```json\n{json_lib.dumps(initial_context, ensure_ascii=False, indent=2)}\n```"
                        yield emit("status", "✅ UI Context Index 生成完成 (Tool-Based Retrieval)")
                        await asyncio.sleep(0.1)
                    else:
                        yield emit("status", f"⚠️ 目标项目未找到: {target_project}")
                        
                except Exception as e:
                    import traceback
                    traceback.print_exc()
                    yield emit("status", f"⚠️ Active Exploration 失败: {str(e)}")
            
            # Fallback: Legacy LLM index
            if not code_context:
                try:
                    yield emit("status", "📚 尝试加载 LLM 索引...")
                    index_json = build_llm_index_json()
                    if index_json and index_json != "{}":
                        code_context = f"LLM_INDEX\n{index_json}"
                        yield emit("status", "✅ LLM 索引加载成功")
                except Exception as e:
                    yield emit("status", f"⚠️ LLM 索引加载失败: {str(e)}")

            # =========================================================================
            # LLM Call
            # =========================================================================
            yield emit("status", "🤖 调用 LLM 生成测试方案...")
            await asyncio.sleep(0.1)
            
            # Select LLM
            llm = get_llm()
            json_mode_kwargs = {"response_format": {"type": "json_object"}} if _supports_json_mode(llm) else {}
            
            # Build system prompt with tool instructions
            tool_instructions = get_tool_instructions()
            
            system_prompt = build_plan_system_prompt(tool_instructions)

            user_prompt = f"Target URL: {request.target_url}\n"
            if request.previous_plan:
                user_prompt += f"Previous Plan (for refinement): {request.previous_plan}\n"
            if request.test_intent:
                user_prompt += f"Test Intent: {request.test_intent}\n"
            if request.user_feedback:
                user_prompt += f"""
CRITICAL INSTRUCTION: The user has provided specific feedback to ADJUST the plan.
You MUST prioritize the User Feedback below over the Previous Plan.
If the User Feedback conflicts with the Previous Plan, the User Feedback WINS.
Incorporating ALL points from the User Feedback is MANDATORY.

User Feedback: {request.user_feedback}
"""
            if code_context:
                user_prompt += f"\nSource Code Context:\n{code_context}\n"

            # =========================================================================
            # Tool-Based Retrieval Loop
            # LLM can call tools to retrieve detailed context on-demand
            # =========================================================================
            tools_schema = get_tools_schema()
            messages = [
                SystemMessage(content=system_prompt),
                HumanMessage(content=user_prompt)
            ]
            
            max_tool_rounds = 5  # Prevent infinite loops
            tool_round = 0
            final_response = None
            
            while tool_round < max_tool_rounds:
                tool_round += 1
                
                # Check if LLM supports function calling
                if hasattr(llm, 'bind_tools'):
                    llm_with_tools = llm.bind_tools(tools_schema)
                    try:
                        print(f"--- Invoking LLM with Tools (Round {tool_round}) ---")
                        response = await llm_with_tools.ainvoke(messages, **json_mode_kwargs) if json_mode_kwargs else await llm_with_tools.ainvoke(messages)
                        print(f"--- LLM Response Received (Type: {type(response)}) Content-Len: {len(response.content)} ---")
                        # print(f"--- PREVIEW: {response.content[:200]} ---")
                    except Exception as e:
                        print(f"[DEBUG plan] JSON mode not supported for tools, fallback to standard call: {e}")
                        response = await llm_with_tools.ainvoke(messages)
                        print(f"--- LLM Response Received (Fallback) Content-Len: {len(response.content)} ---")
                else:
                    try:
                        print(f"--- Invoking LLM Standard (Round {tool_round}) ---")
                        response = await llm.ainvoke(messages, **json_mode_kwargs)
                        print(f"--- LLM Response Received (Type: {type(response)}) Content-Len: {len(response.content)} ---")
                    except Exception as e:
                        print(f"[DEBUG plan] JSON mode not supported, fallback to standard call: {e}")
                        response = await llm.ainvoke(messages)
                        print(f"--- LLM Response Received (Fallback) Content-Len: {len(response.content)} ---")
                    final_response = response
                    break
                
                tool_calls = getattr(response, 'tool_calls', None)
                
                if not tool_calls:
                    final_response = response
                    break
                
                # 工具名称到自然语言的映射
                TOOL_FRIENDLY_NAMES = {
                    "get_page_ui_details": "获取页面 UI 元素",
                    "get_file_content": "读取源码文件",
                    "list_page_files": "列出页面文件",
                    "get_story_url": "查询 Storybook 链接",
                    "get_page_snapshot": "获取页面快照",
                    "run_axe_check": "执行无障碍检测",
                    "semantic_act": "语义化操作",
                    "semantic_extract": "语义化提取",
                    "semantic_observe": "语义化观察",
                }
                
                yield emit("status", f"🔧 AI 正在深入分析...")
                await asyncio.sleep(0.05)
                
                messages.append(response)
                
                for tool_call in tool_calls:
                    tool_name = tool_call.get('name', '')
                    tool_args = tool_call.get('args', {})
                    tool_id = tool_call.get('id', '')
                    
                    # 使用友好名称
                    friendly_name = TOOL_FRIENDLY_NAMES.get(tool_name, tool_name)
                    arg_preview = list(tool_args.values())[0] if tool_args else ""
                    arg_display = f" ({arg_preview})" if arg_preview else ""
                    yield emit("status", f"  🔍 {friendly_name}{arg_display}")
                    await asyncio.sleep(0.05)
                    
                    tool_result = await execute_tool(tool_name, tool_args)
                    
                    from langchain_core.messages import ToolMessage
                    messages.append(ToolMessage(
                        content=json_lib.dumps(tool_result, ensure_ascii=False),
                        tool_call_id=tool_id
                    ))
                    
                    yield emit("status", f"  ✅ {friendly_name} 完成")
                    await asyncio.sleep(0.05)
            
            if not final_response:
                raise Exception("Tool loop exhausted without final response")
            
            yield emit("status", f"✅ LLM 响应完成 (共 {tool_round} 轮对话)")
            await asyncio.sleep(0.1)
            
            content = final_response.content if final_response else ""
            
            print(f"[DEBUG generate-plan] raw content length: {len(content)}")
            print(f"[DEBUG generate-plan] raw content preview: {content[:500] if content else '(empty)'}...")
            
            if not content or not content.strip():
                raise Exception("LLM 返回了空内容，请重试或检查 API 配置")
            
            # Store original content for fallback if needed
            original_content = content
            content_extracted = extract_json_from_text(content)
            
            if not content_extracted.strip():
                 # If extraction returned empty, try using original
                 content_extracted = content

            try:
                plan_data = json_lib.loads(content_extracted)
            except json_lib.JSONDecodeError as e:
                print(f"[DEBUG generate-plan] JSON parse error: {e}")
                print(f"[DEBUG generate-plan] content to parse: {content_extracted[:500]}...")
                
                # 尝试自动修复截断的 JSON
                repaired_content = _try_repair_json(content_extracted)
                if repaired_content:
                    try:
                        plan_data = json_lib.loads(repaired_content)
                        print("[DEBUG generate-plan] JSON auto-repaired successfully")
                    except json_lib.JSONDecodeError:
                        # Use ORIGINAL content for markdown fallback, as extraction might have stripped headers
                        plan_data = _build_fallback_plan(original_content)
                        yield emit("status", "⚠️ LLM 返回非 JSON，使用兜底计划")
                else:
                    # 彻底兜底：返回原始文本构造的计划，避免前端空白
                    # Use ORIGINAL content for markdown fallback
                    plan_data = _build_fallback_plan(original_content)
                    yield emit("status", "⚠️ LLM 返回非 JSON，使用兜底计划")
            
            for scenario in plan_data.get("scenarios", []):
                if isinstance(scenario.get("expected"), list):
                    scenario["expected"] = "; ".join(scenario["expected"])

            if "reasoning" not in plan_data and "analysis" in plan_data:
                plan_data["reasoning"] = plan_data["analysis"].get("summary", "")
            if not plan_data.get("reasoning"):
                # 尝试用语义摘要兜底
                if change_summary and change_summary.get("semantic"):
                    summaries = [s.get("summary", "") for s in change_summary["semantic"] if s.get("summary")]
                    summary_text = "; ".join(summaries[:3])
                    if summary_text:
                        plan_data["reasoning"] = summary_text
                # 最后兜底
                if not plan_data.get("reasoning"):
                    plan_data["reasoning"] = "AI 已完成分析，测试方案见下。"

            # Attach surface impacts and execution order if available in context
            if code_context and "UI_CONTEXT_INDEX" in code_context:
                # Best-effort parse, context already provides details to LLM; here we simply echo what was computed
                try:
                    ctx_json = code_context.split("```json", 1)[1].split("```", 1)[0]
                    ctx = json_lib.loads(ctx_json)
                    if ctx.get("surface_impacts"):
                        plan_data["surface_impacts"] = ctx.get("surface_impacts")
                    if ctx.get("execution_order"):
                        plan_data["execution_order"] = ctx.get("execution_order")
                except Exception:
                    pass

            # Auto-fill scenario.route if missing using execution_order
            try:
                exec_order = plan_data.get("execution_order") or []
                if exec_order and plan_data.get("scenarios"):
                    for idx, scenario in enumerate(plan_data["scenarios"]):
                        if not scenario.get("route"):
                            scenario["route"] = exec_order[min(idx, len(exec_order) - 1)]
            except Exception:
                pass

            # Ensure raw_plan is populated so frontend can display the markdown
            if "raw_plan" not in plan_data:
                plan_data["raw_plan"] = content
            
            yield emit("status", "📊 测试方案生成完成")
            await asyncio.sleep(0.1)
            
            yield emit("result", data=plan_data)

        except Exception as e:
            yield emit("error", message=str(e))

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        }
    )

@router.post("/api/generate-plan-dsl", response_model=PlanDsl)
async def generate_plan_dsl(request: PlanDslRequest):
    print("--------------------------------------------------")
    print(f"DEBUG: GEMINI_BASE_URL='{os.getenv('GEMINI_BASE_URL')}'")
    print(f"DEBUG: GEMINI_MODEL='{os.getenv('GEMINI_MODEL')}'")
    print("--------------------------------------------------")

    if not request.requirement.strip():
        raise HTTPException(status_code=400, detail="Requirement is required.")

    if not request.base_url:
        request.base_url = "http://127.0.0.1:3002"

    code_context = None
    ctx = build_code_context()
    if ctx:
        code_context = ctx

    llm = get_llm()
    system_prompt = build_plan_dsl_prompt()

    user_prompt = f"Requirement: {request.requirement}\nBase URL: {request.base_url}\n"
    if request.user_feedback:
        user_prompt += f"User Feedback: {request.user_feedback}\n"
    if code_context:
        user_prompt += f"\nContext Index:\n{code_context}\n"

    print("--- LLM Plan DSL Request Start ---")
    try:
        response = await llm.ainvoke([
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt)
        ])

        content = response.content
        content = extract_json_from_text(content)

        print(content)
        print("--- LLM Plan DSL Request End ---")

        plan_data = json.loads(content)
        if "baseUrl" not in plan_data:
            plan_data["baseUrl"] = request.base_url
        return PlanDsl(**plan_data)
    except Exception as e:
        print(f"Error generating plan DSL: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/generate-plan-patch", response_model=PlanPatchResponse)
async def generate_plan_patch(request: PlanPatchRequest):
    plan = request.plan
    run_result = request.run_result or {}
    steps = run_result.get("steps", [])
    failed_steps = [step for step in steps if step.get("status") == "failed"]

    if not failed_steps:
        return PlanPatchResponse(patch=[])

    llm = get_llm()
    system_prompt = build_plan_patch_prompt()

    plan_payload = plan.dict() if hasattr(plan, "dict") else plan
    user_prompt = (
        "Plan JSON:\n"
        f"{plan_payload}\n\n"
        "Failed Step Results (from PlanRunResult):\n"
        f"{failed_steps}\n"
    )

    print("--- LLM Plan Patch Request Start ---")
    try:
        response = await llm.ainvoke([
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt)
        ])

        content = response.content
        content = extract_json_from_text(content)

        print(content)
        print("--- LLM Plan Patch Request End ---")

        patch_data = json.loads(content)
        return PlanPatchResponse(**patch_data)
    except Exception as e:
        print(f"Error generating plan patch: {e}")
        raise HTTPException(status_code=500, detail=str(e))
