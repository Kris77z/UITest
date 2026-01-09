
import os
import base64
import uvicorn
import asyncio
import requests
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, SecretStr
from typing import Optional, List, Dict, Any
from dotenv import load_dotenv

from llm_index import build_llm_index_json

# LangChain imports
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.callbacks import StreamingStdOutCallbackHandler


# Custom Gemini Imports
from custom_llm import CustomGeminiLLM
from gemini_native import GeminiNativeWrapper, GeminiProxyWrapper

# Browser Use Imports
try:
    from browser_use import Agent, Browser, ChatOpenAI as BrowserUseOpenAI
except ImportError:
    print("Warning: browser-use not installed or import failed.")
    Agent = None
    Browser = None
    BrowserUseOpenAI = None

# Load environment variables
load_dotenv()

app = FastAPI()

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- CONFIGURATION ---
GEMINI_BASE_URL = os.getenv("GEMINI_BASE_URL", "https://ai.co.link/gemini-global")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3-pro-preview")
GEMINI_API_KEY = os.getenv("OPENAI_API_KEY") # Reuse OpenAI key for proxy if needed

# --- MODELS ---
class PlanRequest(BaseModel):
    target_url: str
    previous_plan: Optional[str] = None
    user_feedback: Optional[str] = None
    code_context: Optional[str] = None # New field for source code

class TestScenario(BaseModel):
    name: str
    steps: List[str]
    expected: str # Changed to string to match simple output

class TestPlan(BaseModel):
    reasoning: str
    scenarios: List[TestScenario]
    raw_plan: str

class PlanDslRequest(BaseModel):
    requirement: str
    base_url: Optional[str] = None
    user_feedback: Optional[str] = None

class PlanDsl(BaseModel):
    suite: str
    baseUrl: Optional[str] = None
    steps: List[Dict[str, Any]]

class PlanPatch(BaseModel):
    op: str
    stepIndex: int
    step: Optional[Dict[str, Any]] = None
    reason: Optional[str] = None

class PlanPatchRequest(BaseModel):
    plan: PlanDsl
    run_result: Dict[str, Any]

class PlanPatchResponse(BaseModel):
    patch: List[PlanPatch]

# --- CUSTOM WRAPPER FOR BROWSER-USE ---
# --- ENDPOINTS ---

@app.get("/")
async def root():
    return {"status": "ok", "service": "agent-service"}

@app.post("/api/generate-plan", response_model=TestPlan)
async def generate_plan(request: PlanRequest):
    print("--------------------------------------------------")
    print(f"DEBUG: GEMINI_BASE_URL='{GEMINI_BASE_URL}'")
    print(f"DEBUG: GEMINI_MODEL='{GEMINI_MODEL}'")
    print("--------------------------------------------------")

    # Auto-load structured LLM index if not provided
    if not request.code_context:
        try:
            index_json = build_llm_index_json()
            if index_json and index_json != "{}":
                request.code_context = f"LLM_INDEX\n{index_json}"
                print("Loaded LLM index for context.")
        except Exception as e:
            print(f"Warning: Failed to load LLM index: {e}")

    # Fallback to local source code snippets if index is unavailable
    if not request.code_context:
        try:
            project_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
            demo_app_path = os.path.join(project_root, "demo-app", "src", "app")

            code_snippets = []
            files_to_read = [
                "page.tsx",
                "layout.tsx",
                "login/page.tsx",
                "dashboard/page.tsx",
                "components/ui/button.tsx",
                "components/ui/input.tsx",
            ]

            for file_name in files_to_read:
                file_path = os.path.join(demo_app_path, file_name)
                if os.path.exists(file_path):
                    with open(file_path, "r", encoding="utf-8") as f:
                        content = f.read()
                        if len(content) > 5000:
                            content = content[:5000] + "...(truncated)"
                        code_snippets.append(f"--- {file_name} ---\n{content}\n")

            if code_snippets:
                request.code_context = "\n".join(code_snippets)
                print(f"Loaded {len(code_snippets)} source files for context.")
            else:
                print("No source files found in expected locations.")

        except Exception as e:
            print(f"Warning: Failed to read local source code: {e}")

    # Use Custom Gemini LLM if configured, otherwise fallback to OpenAI
    if os.getenv("GEMINI_BASE_URL") and os.getenv("GEMINI_MODEL"): 
        print(f"Generate Plan using Custom Gemini: {GEMINI_MODEL} at {GEMINI_BASE_URL}")
        llm = CustomGeminiLLM(
            model_name=GEMINI_MODEL,
            api_key=GEMINI_API_KEY,
            base_url=GEMINI_BASE_URL,
            temperature=0.2
        )
    else:
        print("Generate Plan using Standard OpenAI")
        llm = ChatOpenAI(
            model="gpt-4",
            temperature=0.2
        )

    system_prompt = """
    You are an expert QA Automation Engineer acting as an autonomous agent.
    Your goal is to analyze a web application based on provided source code context AND user description, then generate a comprehensive regression test plan.
    Respond in Simplified Chinese for reasoning and raw_plan.

    You must output a JSON object with the following structure:
    {
        "reasoning": "Brief analysis of the application logic and why you chose these tests. (Max 3 sentences)",
        "scenarios": [
            {
                "name": "Scenario Name",
                "steps": ["Step 1", "Step 2", ...],
                "expected": "Expected result description"
            }
        ],
        "raw_plan": "A markdown formatted detailed test plan representation."
    }
    
    Important:
    - Adapt the test steps to the provided source code (e.g. use specific data-testids if seen in code).
    - If source code is provided, REASON about the logic (e.g. 'I see a validation check for email format in page.tsx, so I will test invalid emails').
    """

    user_prompt = f"Target URL: {request.target_url}\n"
    if request.previous_plan:
        user_prompt += f"Previous Plan (for refinement): {request.previous_plan}\n"
    if request.user_feedback:
        user_prompt += f"User Feedback: {request.user_feedback}\n"
    
    if request.code_context:
        user_prompt += f"\nSource Code Context:\n{request.code_context}\n"

    print("--- LLM Request Start ---")
    try:
        response = await llm.ainvoke([
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt)
        ])
        
        content = response.content
        # Extract JSON if wrapped in markdown code blocks
        if "```json" in content:
            content = content.split("```json")[1].split("```")[0].strip()
        elif "```" in content:
             content = content.split("```")[1].split("```")[0].strip()
        
        print(content)
        print("--- LLM Request End ---")
        
        import json
        plan_data = json.loads(content)
        
        # Ensure 'expected' is a string in scenarios
        for scenario in plan_data.get("scenarios", []):
            if isinstance(scenario.get("expected"), list):
                scenario["expected"] = "; ".join(scenario["expected"])

        return TestPlan(**plan_data)

    except Exception as e:
        print(f"Error generating plan: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/generate-plan-dsl", response_model=PlanDsl)
async def generate_plan_dsl(request: PlanDslRequest):
    print("--------------------------------------------------")
    print(f"DEBUG: GEMINI_BASE_URL='{GEMINI_BASE_URL}'")
    print(f"DEBUG: GEMINI_MODEL='{GEMINI_MODEL}'")
    print("--------------------------------------------------")

    if not request.requirement.strip():
        raise HTTPException(status_code=400, detail="Requirement is required.")

    if not request.base_url:
        request.base_url = "http://127.0.0.1:3002"

    code_context = None
    try:
        index_json = build_llm_index_json()
        if index_json and index_json != "{}":
            code_context = f"LLM_INDEX\n{index_json}"
    except Exception as e:
        print(f"Warning: Failed to load LLM index: {e}")

    if os.getenv("GEMINI_BASE_URL") and os.getenv("GEMINI_MODEL"):
        print(f"Generate Plan DSL using Custom Gemini: {GEMINI_MODEL} at {GEMINI_BASE_URL}")
        llm = CustomGeminiLLM(
            model_name=GEMINI_MODEL,
            api_key=GEMINI_API_KEY,
            base_url=GEMINI_BASE_URL,
            temperature=0.2
        )
    else:
        print("Generate Plan DSL using Standard OpenAI")
        llm = ChatOpenAI(
            model="gpt-4",
            temperature=0.2
        )

    system_prompt = """
    You are a QA automation planner. Output ONLY a JSON object matching this DSL:
    {
      "suite": "string",
      "baseUrl": "http://127.0.0.1:3002",
      "steps": [
        { "op": "goto", "url": "/" },
        { "op": "type", "target": { "testId": "email-input" }, "text": "user@example.com" },
        { "op": "click", "target": { "testId": "submit-button" } },
        { "op": "expect", "type": "visible", "target": { "testId": "dashboard-title" } }
      ]
    }

    Rules:
    - Prefer target.testId, then role/name, then text, then css.
    - Use only ops: goto, click, type, expect, wait.
    - expect.type must be one of: visible, hidden, text, url, title, enabled, disabled.
    - Base URL must match the provided base_url.
    - Keep steps minimal and deterministic.
    """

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
        if "```json" in content:
            content = content.split("```json")[1].split("```")[0].strip()
        elif "```" in content:
            content = content.split("```")[1].split("```")[0].strip()

        print(content)
        print("--- LLM Plan DSL Request End ---")

        import json
        plan_data = json.loads(content)
        if "baseUrl" not in plan_data:
            plan_data["baseUrl"] = request.base_url
        return PlanDsl(**plan_data)
    except Exception as e:
        print(f"Error generating plan DSL: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/generate-plan-patch", response_model=PlanPatchResponse)
async def generate_plan_patch(request: PlanPatchRequest):
    plan = request.plan
    run_result = request.run_result or {}
    steps = run_result.get("steps", [])
    failed_steps = [step for step in steps if step.get("status") == "failed"]

    if not failed_steps:
        return PlanPatchResponse(patch=[])

    if os.getenv("GEMINI_BASE_URL") and os.getenv("GEMINI_MODEL"):
        print(f"Generate Plan Patch using Custom Gemini: {GEMINI_MODEL} at {GEMINI_BASE_URL}")
        llm = CustomGeminiLLM(
            model_name=GEMINI_MODEL,
            api_key=GEMINI_API_KEY,
            base_url=GEMINI_BASE_URL,
            temperature=0.2
        )
    else:
        print("Generate Plan Patch using Standard OpenAI")
        llm = ChatOpenAI(
            model="gpt-4",
            temperature=0.2
        )

    system_prompt = """
    You are a QA automation fixer. Output ONLY a JSON object with this schema:
    {
      "patch": [
        {
          "op": "insert_before|insert_after|replace|delete",
          "stepIndex": 0,
          "step": { "op": "wait", "ms": 300 },
          "reason": "short reason"
        }
      ]
    }

    Rules:
    - Only use ops: goto, click, type, drag, expect, wait.
    - expect.type must be one of: visible, hidden, text, url, title, enabled, disabled.
    - Only propose patches relevant to failed steps.
    - Keep patches minimal and deterministic.
    """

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
        if "```json" in content:
            content = content.split("```json")[1].split("```")[0].strip()
        elif "```" in content:
            content = content.split("```")[1].split("```")[0].strip()

        print(content)
        print("--- LLM Plan Patch Request End ---")

        import json
        patch_data = json.loads(content)
        return PlanPatchResponse(**patch_data)
    except Exception as e:
        print(f"Error generating plan patch: {e}")
        raise HTTPException(status_code=500, detail=str(e))

def _summarize_actions(model_output: Any) -> str:
    if not model_output:
        return "thinking"
    action_items = []
    actions = getattr(model_output, "action", None)
    if not actions:
        return "thinking"
    for action in actions:
        try:
            data = action.model_dump(exclude_unset=True)
        except Exception:
            data = {}
        if data:
            action_items.append(next(iter(data.keys())))
    return ", ".join(action_items) if action_items else "thinking"

async def _safe_send_json(websocket: WebSocket, payload: Dict[str, Any]) -> None:
    try:
        await websocket.send_json(payload)
    except (WebSocketDisconnect, RuntimeError):
        return
    except Exception:
        return

async def _set_agent_overlay(browser: Any, status_text: str, active: bool = True) -> None:
    if browser is None:
        return
    try:
        page = await browser.get_current_page()
    except Exception:
        page = None
    if page is None:
        return

    script = """
    () => {
      if (document.getElementById('agent-overlay-root')) return;
      const style = document.createElement('style');
      style.textContent = `
        @keyframes agentPulse {
          0% { box-shadow: 0 0 0 0 rgba(59,130,246,0.15), inset 0 0 0 1px rgba(59,130,246,0.35); }
          50% { box-shadow: 0 0 0 10px rgba(59,130,246,0.2), inset 0 0 0 1px rgba(59,130,246,0.55); }
          100% { box-shadow: 0 0 0 0 rgba(59,130,246,0.15), inset 0 0 0 1px rgba(59,130,246,0.35); }
        }
        @keyframes agentBlink {
          0%, 100% { opacity: 0.3; }
          50% { opacity: 1; }
        }
      `;
      document.head.appendChild(style);

      const root = document.createElement('div');
      root.id = 'agent-overlay-root';
      root.style.position = 'fixed';
      root.style.inset = '0';
      root.style.pointerEvents = 'none';
      root.style.zIndex = '2147483647';

      const frame = document.createElement('div');
      frame.id = 'agent-overlay-frame';
      frame.style.position = 'absolute';
      frame.style.inset = '12px';
      frame.style.borderRadius = '18px';
      frame.style.animation = 'agentPulse 1.4s ease-in-out infinite';

      const status = document.createElement('div');
      status.id = 'agent-overlay-status';
      status.style.position = 'absolute';
      status.style.left = '50%';
      status.style.bottom = '18px';
      status.style.transform = 'translateX(-50%)';
      status.style.padding = '6px 12px';
      status.style.background = 'rgba(15, 23, 42, 0.9)';
      status.style.color = '#e2e8f0';
      status.style.border = '1px solid rgba(148, 163, 184, 0.4)';
      status.style.borderRadius = '999px';
      status.style.fontSize = '12px';
      status.style.display = 'flex';
      status.style.alignItems = 'center';
      status.style.gap = '8px';
      status.style.boxShadow = '0 8px 24px rgba(0,0,0,0.35)';

      const dot = document.createElement('span');
      dot.id = 'agent-overlay-status-dot';
      dot.textContent = '●';
      dot.style.color = '#ef4444';
      dot.style.animation = 'agentBlink 1s ease-in-out infinite';
      status.appendChild(dot);

      const text = document.createElement('span');
      text.id = 'agent-overlay-status-text';
      text.textContent = 'AI Running';
      status.appendChild(text);

      const pointer = document.createElement('div');
      pointer.id = 'agent-overlay-pointer';
      pointer.style.position = 'absolute';
      pointer.style.width = '14px';
      pointer.style.height = '14px';
      pointer.style.borderRadius = '999px';
      pointer.style.background = 'rgba(248, 250, 252, 0.95)';
      pointer.style.border = '2px solid rgba(15, 23, 42, 0.9)';
      pointer.style.boxShadow = '0 6px 16px rgba(0,0,0,0.25)';
      pointer.style.transform = 'translate(-50%, -50%)';
      pointer.style.display = 'none';

      root.appendChild(frame);
      root.appendChild(status);
      root.appendChild(pointer);
      document.body.appendChild(root);
    }
    """

    try:
        await page.evaluate(script)
        await page.evaluate(
            "(statusText, isActive) => {"
            "const statusEl = document.getElementById('agent-overlay-status');"
            "const textEl = document.getElementById('agent-overlay-status-text');"
            "const frameEl = document.getElementById('agent-overlay-frame');"
            "if (textEl) textEl.textContent = statusText;"
            "if (statusEl) statusEl.style.display = isActive ? 'flex' : 'none';"
            "if (frameEl) frameEl.style.display = isActive ? 'block' : 'none';"
            "}",
            status_text,
            active,
        )
    except Exception:
        return

async def _set_agent_pointer(page: Any, x: float, y: float, visible: bool = True) -> None:
    try:
        await page.evaluate(
            "(x, y, visible) => {"
            "const el = document.getElementById('agent-overlay-pointer');"
            "if (!el) return;"
            "el.style.left = `${x}px`;"
            "el.style.top = `${y}px`;"
            "el.style.display = visible ? 'block' : 'none';"
            "}",
            x,
            y,
            visible,
        )
    except Exception:
        return

async def _animate_agent_pointer(page: Any, start: Dict[str, float], end: Dict[str, float]) -> None:
    steps = 18
    for i in range(steps + 1):
        t = i / steps
        x = start["x"] + (end["x"] - start["x"]) * t
        y = start["y"] + (end["y"] - start["y"]) * t
        await _set_agent_pointer(page, x, y, True)
        await asyncio.sleep(0.03)

async def _maybe_perform_visual_drag(task: str, browser: Any, websocket: WebSocket) -> bool:
    task_lower = task.lower()
    if "drag" not in task_lower or "/lab" not in task_lower:
        return False
    if "drag list" not in task_lower and "drag the first item" not in task_lower:
        return False

    try:
        page = await browser.get_current_page()
    except Exception:
        page = None

    if page is None:
        try:
            page = await browser.new_page("http://localhost:3002/lab")
        except Exception:
            return False

    try:
        current_url = await page.get_url()
    except Exception:
        current_url = ""

    if "/lab" not in current_url:
        try:
            await page.goto("http://localhost:3002/lab")
            await asyncio.sleep(1.0)
        except Exception:
            return False

    try:
        await page.evaluate(
            "() => { const el = document.querySelector('[data-testid=\"drag-list\"]');"
            "if (el) el.scrollIntoView({ behavior: 'instant', block: 'center' }); }"
        )
    except Exception:
        pass

    try:
        items = await page.get_elements_by_css_selector('[data-testid^="drag-item-"]')
    except Exception:
        items = []

    if len(items) < 2:
        return False

    source = items[0]
    target = items[-1]
    source_box = await source.get_bounding_box()
    target_box = await target.get_bounding_box()
    if not source_box or not target_box:
        return False

    await _safe_send_json(websocket, {"type": "log", "message": "Manual drag: performing visible drag action."})
    await _set_agent_overlay(browser, "AI Running · drag", True)

    start = {
        "x": source_box["x"] + source_box["width"] / 2,
        "y": source_box["y"] + source_box["height"] / 2,
    }
    end = {
        "x": target_box["x"] + target_box["width"] / 2,
        "y": target_box["y"] + target_box["height"] / 2,
    }
    await _set_agent_pointer(page, start["x"], start["y"], True)
    await _animate_agent_pointer(page, start, end)

    try:
        await source.drag_to(target)
    except Exception:
        return False

    await asyncio.sleep(0.4)
    await _set_agent_pointer(page, end["x"], end["y"], False)
    return True


@app.websocket("/ws/run")
async def run_agent(websocket: WebSocket):
    await websocket.accept()
    
    real_api_key = os.getenv("OPENAI_API_KEY")
    base_url = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1")

    # Prioritize ENV model over default
    default_model = os.getenv("OPENAI_MODEL", "gpt-4o")
    provider = os.getenv("AGENT_LLM_PROVIDER", "openai").lower()
    
    try:
        data = await websocket.receive_json()
        task = data.get("task", "")
        max_steps = data.get("max_steps", 30)
        keep_open = bool(data.get("keep_open", False))
        
        # Determine model: Env > Request > Default
        model_name = os.getenv("OPENAI_MODEL")
        if not model_name:
            model_name = data.get("model", default_model)
        
        guardrail = (
            "Rules:\n"
            "1) Execute only the single scenario described in the user task; do not expand into multiple scenarios.\n"
            "2) After you verify the required assertion, stop and report success/failure.\n"
            "3) If the form is loading or the submit button is disabled, do NOT re-type or re-click; wait until idle.\n"
            "4) Final output must be in Simplified Chinese and Markdown, using this template:\n"
            "   # 最终结论\n"
            "   - 结论状态: PASS/FAIL\n"
            "   - 场景范围: <简述>\n"
            "   - 关键发现: <要点列表>\n"
            "   - 风险与影响: <要点列表>\n"
            "   - 建议补测: <要点列表>\n"
            "   - 建议修复: <要点列表>\n"
            "   - 下一步: <要点列表>\n"
        )
        task = f"{guardrail}\nUser task:\n{task}"

        await websocket.send_json({"type": "log", "message": f"🚀 Starting task: {task}"})
        
        if provider in ("gemini", "google"):
            gemini_key = os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY") or os.getenv("OPENAI_API_KEY")
            if not gemini_key:
                raise ValueError("Missing GOOGLE_API_KEY, GEMINI_API_KEY, or OPENAI_API_KEY for Gemini provider.")

            request_model = data.get("model")
            gemini_model = os.getenv("GEMINI_MODEL")
            if not gemini_model:
                if isinstance(request_model, str) and request_model.startswith("gemini"):
                    gemini_model = request_model
                else:
                    gemini_model = "gemini-3-pro-preview"
            gemini_base_url = os.getenv("GEMINI_BASE_URL")
            if gemini_base_url:
                print(f"Run Agent using Gemini proxy: {gemini_model} at {gemini_base_url}")
                llm = GeminiProxyWrapper(
                    model=gemini_model,
                    base_url=gemini_base_url,
                    api_key=gemini_key,
                    temperature=0.0,
                )
            else:
                print(f"Run Agent using Gemini: {gemini_model}")
                llm = GeminiNativeWrapper(
                    model=gemini_model,
                    api_key=gemini_key,
                    temperature=0.0,
                )
        else:
            print(f"Run Agent using OpenAI: {model_name} at {base_url}")

            # Use browser-use native OpenAI wrapper for structured outputs.
            if BrowserUseOpenAI is None:
                raise ImportError("browser-use ChatOpenAI is not available.")
            llm = BrowserUseOpenAI(
                model=model_name,
                api_key="dummy-key",  # dummy key if using proxy with custom headers
                base_url=base_url,
                default_headers={"x-auth-key": real_api_key} if real_api_key else {},
                temperature=0.0,
            )
        
        # Check Browser import
        if Browser is None:
            raise ImportError("browser-use library is not properly installed.")

        async def handle_step(browser_state, model_output, step_number):
            action_summary = _summarize_actions(model_output)
            await _set_agent_overlay(browser, f"AI Running · {action_summary}", True)
            screenshot = getattr(browser_state, "screenshot", None)
            if not screenshot:
                try:
                    page = await browser.get_current_page()
                    if page is not None:
                        buffer = await page.screenshot(full_page=True)
                        screenshot = base64.b64encode(buffer).decode("utf-8")
                except Exception:
                    screenshot = None
            payload = {
                "type": "step",
                "data": {
                    "step": step_number,
                    "url": getattr(browser_state, "url", None),
                    "title": getattr(browser_state, "title", None),
                    "action": action_summary,
                    "thought": getattr(model_output, "next_goal", None),
                    "screenshot": screenshot,
                },
            }
            await _safe_send_json(websocket, payload)

        # Initialize Browser (new API)
        
        # Unset proxy env vars to prevent interference with local CDP connection
        for key in ("http_proxy", "https_proxy", "all_proxy", "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"):
            os.environ.pop(key, None)
        os.environ["NO_PROXY"] = "127.0.0.1,localhost"

        # Initialize Browser with proxy bypass
        browser_kwargs = {
            "headless": False,
            "disable_security": True,
            "enable_default_extensions": False,
            "args": ["--no-proxy-server"],
            "keep_alive": keep_open,
            "wait_between_actions": 0.4,
            "window_size": {"width": 1280, "height": 800},
        }

        # Some browser-use versions don't accept demo_mode; remove it unconditionally for compatibility.
        browser_kwargs.pop("demo_mode", None)
        # Older versions also don't support interaction_highlight_duration.
        browser_kwargs.pop("interaction_highlight_duration", None)

        browser = Browser(**browser_kwargs)
        
        try:
            await _safe_send_json(websocket, {"type": "log", "message": "Initializing browser..."})
            
            # Initialize Agent (new API)
            manual_drag_done = await _maybe_perform_visual_drag(task, browser, websocket)
            if manual_drag_done:
                task = (
                    f"{task}\n\n"
                    "Note: The drag action has already been performed with a visible mouse path. "
                    "Now verify the order changed and report the result."
                )
            agent = Agent(
                task=task,
                llm=llm,
                browser=browser,
                register_new_step_callback=handle_step,
            )
            
            await _safe_send_json(websocket, {"type": "log", "message": "Agent is executing the task (Auto-Pilot Mode)..."})
            
            # Run Agent
            # Note: v2 run() returns history at the end. Step updates are via callbacks (init param), 
            # but we skipped them for stability for now.
            history = await agent.run(max_steps=max_steps)

            await _safe_send_json(websocket, {
                "type": "done",
                "data": {
                    "success": history.is_successful(),
                    "final_result": str(history.final_result()),
                    "steps_taken": len(history.history),
                }
            })
            await _set_agent_overlay(browser, "AI Completed", True)
            
        finally:
            # Cleanup (new API uses stop())
            if keep_open:
                await _safe_send_json(websocket, {"type": "log", "message": "Browser left open for manual inspection."})
            else:
                await browser.stop()
        
    except WebSocketDisconnect as e:
        try:
            print(f"Client disconnected: code={getattr(e, 'code', None)} reason={getattr(e, 'reason', None)}")
        except Exception:
            print("Client disconnected")
    except Exception as e:
        import traceback
        traceback.print_exc()
        try:
            await _set_agent_overlay(browser, "AI Paused", True)
        except Exception:
            pass
        await _safe_send_json(websocket, {"type": "error", "message": str(e)})
        print(f"Error: {e}")
    finally:
        try:
            if 'browser' in locals() and browser is not None:
                await browser.stop()
        except Exception:
            pass
        try:
            await websocket.close()
        except:
            pass

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
