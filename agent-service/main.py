import os
import base64
import uvicorn
import asyncio
import uuid
from pathlib import Path
from datetime import datetime
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from typing import Any
from dotenv import load_dotenv

from utils.log_utils import append_run_log
from utils.ws_utils import safe_send_json
from routes import plan as plan_routes
from routes import git as git_routes
from routes import agent as agent_routes

# Snapshot integration helper
from tools.retrieval_tools import set_active_page

# Custom Gemini Imports
from gemini_native import GeminiNativeWrapper, GeminiProxyWrapper

# Artifacts Generator (for VERIFICATION phase output)
from artifacts_generator import ArtifactsGenerator, StepRecord, ScenarioRecord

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
app.include_router(plan_routes.router)
app.include_router(git_routes.router)
app.include_router(agent_routes.router)


# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- ENDPOINTS ---

@app.get("/")
async def root():
    return {"status": "ok", "service": "agent-service"}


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

async def _set_agent_overlay(browser: Any, status_text: str, active: bool = True) -> None:
    """
    V2 HUD Overlay - Glassmorphism 风格的现代化状态显示
    
    Features:
    - 顶部居中的状态胶囊 (Pill)
    - 毛玻璃背景效果
    - 扫描线动画 (思考时激活)
    - 状态灯呼吸效果
    - 虚拟鼠标指针 (待激活)
    """
    if browser is None:
        return
    try:
        page = await browser.get_current_page()
    except Exception:
        page = None
    if page is None:
        return

    # Inject HUD DOM and Styles (idempotent)
    inject_script = """
    () => {
      if (document.getElementById('agent-hud-root')) return;

      const style = document.createElement('style');
      style.id = 'agent-hud-styles';
      style.textContent = `
        /* === Agent HUD V2 Styles === */
        
        @keyframes agent-scan {
          0% { transform: translateY(-100%); opacity: 0; }
          10% { opacity: 0.6; }
          90% { opacity: 0.6; }
          100% { transform: translateY(100vh); opacity: 0; }
        }
        
        @keyframes agent-pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.5; transform: scale(0.95); }
        }
        
        @keyframes agent-breathe {
          0%, 100% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0.4); }
          50% { box-shadow: 0 0 0 8px rgba(59, 130, 246, 0); }
        }
        
        @keyframes agent-slide-in {
          0% { opacity: 0; transform: translate(-50%, -20px); }
          100% { opacity: 1; transform: translate(-50%, 0); }
        }

        #agent-hud-root {
          position: fixed;
          inset: 0;
          pointer-events: none;
          z-index: 2147483647;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        }

        /* Scan Line */
        #agent-scan-line {
          position: absolute;
          left: 0;
          top: 0;
          width: 100%;
          height: 3px;
          background: linear-gradient(90deg, 
            transparent 0%, 
            rgba(59, 130, 246, 0.3) 20%, 
            rgba(59, 130, 246, 0.8) 50%, 
            rgba(59, 130, 246, 0.3) 80%, 
            transparent 100%
          );
          box-shadow: 0 0 20px rgba(59, 130, 246, 0.5);
          opacity: 0;
          display: none;
        }
        #agent-scan-line.scanning {
          display: block;
          animation: agent-scan 2.5s linear infinite;
        }

        /* Status Capsule - Bottom position */
        #agent-status-capsule {
          position: absolute;
          bottom: 20px;
          left: 50%;
          transform: translateX(-50%);
          animation: agent-slide-in 0.4s cubic-bezier(0.16, 1, 0.3, 1);
          z-index: 2147483646;
        }

        .agent-pill {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 10px 20px;
          background: rgba(15, 23, 42, 0.88);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 50px;
          box-shadow: 
            0 4px 6px rgba(0, 0, 0, 0.1),
            0 10px 40px rgba(0, 0, 0, 0.25),
            inset 0 1px 0 rgba(255, 255, 255, 0.05);
          color: #f1f5f9;
          font-size: 13px;
          font-weight: 500;
        }

        /* Status Dot */
        .agent-dot {
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: #10b981;
          box-shadow: 0 0 12px rgba(16, 185, 129, 0.6);
          transition: all 0.3s ease;
        }
        .agent-dot.thinking {
          background: #3b82f6;
          box-shadow: 0 0 12px rgba(59, 130, 246, 0.6);
          animation: agent-breathe 1.5s ease-in-out infinite;
        }
        .agent-dot.error {
          background: #ef4444;
          box-shadow: 0 0 12px rgba(239, 68, 68, 0.6);
          animation: agent-pulse 0.5s ease-in-out infinite;
        }

        /* Content */
        .agent-content {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .agent-label {
          font-size: 9px;
          text-transform: uppercase;
          letter-spacing: 1.5px;
          color: rgba(148, 163, 184, 0.8);
          font-weight: 600;
        }
        .agent-message {
          display: none; /* hide detailed status text */
        }

        /* Ghost Pointer */
        #agent-pointer {
          position: absolute;
          width: 20px;
          height: 20px;
          pointer-events: none;
          display: none;
          z-index: 2147483647;
        }
        #agent-pointer::before {
          content: '';
          position: absolute;
          width: 0;
          height: 0;
          border-left: 8px solid transparent;
          border-right: 8px solid transparent;
          border-bottom: 16px solid #3b82f6;
          transform: rotate(-30deg);
          filter: drop-shadow(0 2px 4px rgba(0,0,0,0.3));
        }
        #agent-pointer::after {
          content: '';
          position: absolute;
          top: 16px;
          left: 4px;
          width: 12px;
          height: 12px;
          background: radial-gradient(circle, rgba(59,130,246,0.4) 0%, transparent 70%);
          border-radius: 50%;
        }

        /* Thought Stream - Above capsule */
        #agent-thought-stream {
          position: absolute;
          bottom: 75px;
          left: 50%;
          transform: translateX(-50%);
          max-width: 450px;
          padding: 10px 16px;
          background: rgba(15, 23, 42, 0.75);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 12px;
          color: rgba(203, 213, 225, 0.9);
          font-size: 12px;
          line-height: 1.5;
          display: none;
          animation: agent-slide-in 0.3s ease-out;
          z-index: 2147483645;
        }
        #agent-thought-stream::before {
          content: '💭';
          margin-right: 8px;
        }
        #agent-thought-stream.visible {
          display: block;
        }
      `;
      document.head.appendChild(style);

      // Build DOM
      const root = document.createElement('div');
      root.id = 'agent-hud-root';

      // Scan Line
      const scanLine = document.createElement('div');
      scanLine.id = 'agent-scan-line';
      root.appendChild(scanLine);

      // Status Capsule
      const capsule = document.createElement('div');
      capsule.id = 'agent-status-capsule';

      const pill = document.createElement('div');
      pill.className = 'agent-pill';

      const dot = document.createElement('div');
      dot.className = 'agent-dot';
      dot.id = 'agent-status-dot';

      const content = document.createElement('div');
      content.className = 'agent-content';

      const label = document.createElement('span');
      label.className = 'agent-label';
      label.textContent = 'AI AGENT';

      const message = document.createElement('span');
      message.className = 'agent-message';
      message.id = 'agent-status-text';
      message.textContent = '';

      content.appendChild(label);
      content.appendChild(message);
      pill.appendChild(dot);
      pill.appendChild(content);
      capsule.appendChild(pill);
      root.appendChild(capsule);

      // Thought Stream
      const thoughtStream = document.createElement('div');
      thoughtStream.id = 'agent-thought-stream';
      thoughtStream.textContent = '';
      root.appendChild(thoughtStream);

      // Ghost Pointer
      const pointer = document.createElement('div');
      pointer.id = 'agent-pointer';
      root.appendChild(pointer);

      document.body.appendChild(root);
    }
    """

    # Update HUD State
    update_script = """
    (statusText, isActive, isThinking, isError) => {
      const root = document.getElementById('agent-hud-root');
      const scanLine = document.getElementById('agent-scan-line');
      const capsule = document.getElementById('agent-status-capsule');
      const dotEl = document.getElementById('agent-status-dot');

      if (!root) return;

      // Toggle visibility
      root.style.display = isActive ? 'block' : 'none';
      if (capsule) capsule.style.display = isActive ? 'block' : 'none';

      // Scan line for thinking state
      if (scanLine) {
        if (isThinking) {
          scanLine.classList.add('scanning');
        } else {
          scanLine.classList.remove('scanning');
        }
      }

      // Dot state
      if (dotEl) {
        dotEl.classList.remove('thinking', 'error');
        if (isThinking) dotEl.classList.add('thinking');
        if (isError) dotEl.classList.add('error');
      }
    }
    """

    try:
        # Inject HUD
        await page.evaluate(inject_script)
        
        # Determine state from status text
        status_lower = status_text.lower()
        is_thinking = any(kw in status_lower for kw in ['thinking', 'analyzing', '分析', '思考', '正在'])
        is_error = any(kw in status_lower for kw in ['error', 'failed', '失败', '错误'])
        
        # Update state
        await page.evaluate(update_script, status_text, active, is_thinking, is_error)
        
    except Exception:
        return

async def _set_thought_stream(browser: Any, thought: str, visible: bool = True) -> None:
    """
    更新 Thought Stream 显示
    
    Args:
        browser: Browser 实例
        thought: Agent 的思考内容（自然语言）
        visible: 是否显示
    """
    if browser is None:
        return
    try:
        page = await browser.get_current_page()
    except Exception:
        page = None
    if page is None:
        return
    
    # Truncate long thoughts
    display_thought = thought[:200] + "..." if len(thought) > 200 else thought
    
    try:
        await page.evaluate(
            """
            (thought, visible) => {
                const el = document.getElementById('agent-thought-stream');
                if (!el) return;
                el.textContent = thought;
                if (visible && thought) {
                    el.classList.add('visible');
                } else {
                    el.classList.remove('visible');
                }
            }
            """,
            display_thought,
            visible,
        )
    except Exception:
        return



"""
Orchestrated Execution: /ws/run-orchestrated remains here for now.
"""

@app.websocket("/ws/run-orchestrated")
async def run_orchestrated(websocket: WebSocket):
    """
    Orchestrated multi-scenario execution endpoint.
    
    Request format:
    {
        "scenarios": [
            {"name": "登录测试", "steps": ["Step 1", "Step 2"], "expected": "..."},
            {"name": "创建项目", "steps": ["Step 1", "Step 2"], "expected": "..."}
        ],
        "base_url": "http://localhost:3002",
        "max_steps_per_scenario": 15,
        "keep_open": false
    }
    
    Response messages:
    - {type: "log", message: "..."}
    - {type: "scenario_start", data: {index, name, total}}
    - {type: "step", data: {scenario_index, step, url, title, action, thought, screenshot}}
    - {type: "scenario_done", data: {index, name, success, result, steps_taken}}
    - {type: "done", data: {summary, passed, failed, total, scenarios: [...]}}
    - {type: "error", message: "..."}
    """
    await websocket.accept()
    
    log_dir = Path(os.getenv("AGENT_LOG_DIR", os.path.join(os.path.dirname(__file__), "logs", "agent-runs")))
    run_id = f"exec-{datetime.now().strftime('%Y%m%d-%H%M%S')}-{uuid.uuid4().hex[:8]}"
    log_path = log_dir / f"run-{run_id}.jsonl"
    try:
        websocket.state.log_path = str(log_path)
    except Exception:
        pass

    browser = None
    scenario_results = []
    keep_open = False
    
    try:
        import re

        def infer_route_from_steps(steps: list) -> str:
            for step in steps or []:
                if not isinstance(step, str):
                    continue
                m = re.search(r"https?://[^/]+(/[^\\s\"']*)", step)
                if m:
                    return m.group(1) or "/"
                m2 = re.search(r"\s(/[^\\s\"']+)", step)
                if m2:
                    return m2.group(1)
            return ""

        data = await websocket.receive_json()
        scenarios = data.get("scenarios", [])
        execution_order = data.get("execution_order", [])
        surface_impacts = data.get("surface_impacts", [])
        base_url = data.get("base_url", "http://localhost:3002")
        max_steps_per_scenario = data.get("max_steps_per_scenario", 15)
        keep_open = bool(data.get("keep_open", False))
        silent_mode = bool(data.get("silent_mode", False))  # 静默模式：只推送关键事件
        append_run_log(log_path, {
            "type": "request",
            "timestamp": datetime.now().strftime("%H:%M:%S"),
            "mode": "run-orchestrated",
            "base_url": base_url,
            "scenario_count": len(scenarios),
            "max_steps_per_scenario": max_steps_per_scenario,
            "keep_open": keep_open,
            "silent_mode": silent_mode,
        })
        wait_between_actions = float(os.getenv("AGENT_WAIT_BETWEEN_ACTIONS", "0.8"))
        page_settle_seconds = float(os.getenv("AGENT_PAGE_SETTLE_SECONDS", "2.0"))
        
        if not scenarios:
            await safe_send_json(websocket, {"type": "error", "message": "No scenarios provided"})
            return
        
        total_scenarios = len(scenarios)
        
        # Initialize Artifacts Generator for VERIFICATION phase
        artifacts = ArtifactsGenerator(
            target_url=base_url,
            mode="orchestrated"
        )
        
        # [Disable Sorting] Respect LLM's scenario order (Login -> Tasks) to prevent dependency breaking.
        # if scenarios:
        #     risk_rank = {"high": 3, "medium": 2, "low": 1}
        #     impact_map = {si.get("route"): risk_rank.get(si.get("risk", "medium"), 2) for si in surface_impacts if si.get("route")}
        #     order_index = {r: i for i, r in enumerate(execution_order)}
        #
        #     def sort_key(s):
        #         route = s.get("route") or infer_route_from_steps(s.get("steps", []))
        #         ord_idx = order_index.get(route, 999)
        #         risk = impact_map.get(route, 1)
        #         return (-risk, ord_idx)
        #
        #     scenarios = sorted(scenarios, key=sort_key)

        # Register all scenarios (after ordering)
        for idx, scenario in enumerate(scenarios):
            artifacts.add_scenario(ScenarioRecord(
                index=idx,
                name=scenario.get("name", f"场景 {idx + 1}"),
                steps=scenario.get("steps", []),
                expected=scenario.get("expected", ""),
                start_time=None,
                end_time=None,
            ))
        
        await safe_send_json(websocket, {
            "type": "log", 
            "message": f"🚀 开始编排执行：共 {total_scenarios} 个场景"
        })
        
        # --- LLM Setup (same as /ws/run) ---
        real_api_key = os.getenv("OPENAI_API_KEY")
        api_base_url = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1")
        default_model = os.getenv("OPENAI_MODEL", "gpt-4o")
        provider = os.getenv("AGENT_LLM_PROVIDER", "openai").lower()
        
        if provider in ("gemini", "google"):
            gemini_key = os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY") or os.getenv("OPENAI_API_KEY")
            if not gemini_key:
                raise ValueError("Missing GOOGLE_API_KEY, GEMINI_API_KEY, or OPENAI_API_KEY for Gemini provider.")
            gemini_model = os.getenv("GEMINI_MODEL", "gemini-3-pro-preview")
            gemini_base_url = os.getenv("GEMINI_BASE_URL") or "https://ai.co.link/gemini-global"
            if gemini_base_url:
                llm = GeminiProxyWrapper(
                    model=gemini_model,
                    base_url=gemini_base_url,
                    api_key=gemini_key,
                    temperature=0.0,
                )
            else:
                llm = GeminiNativeWrapper(
                    model=gemini_model,
                    api_key=gemini_key,
                    temperature=0.0,
                )
        else:
            if BrowserUseOpenAI is None:
                raise ImportError("browser-use ChatOpenAI is not available.")
            llm = BrowserUseOpenAI(
                model=default_model,
                api_key="dummy-key",
                base_url=api_base_url,
                default_headers={"x-auth-key": real_api_key} if real_api_key else {},
                temperature=0.0,
            )
        
        # --- Browser Setup (shared across all scenarios) ---
        if Browser is None:
            raise ImportError("browser-use library is not properly installed.")
        
        for key in ("http_proxy", "https_proxy", "all_proxy", "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"):
            os.environ.pop(key, None)
        os.environ["NO_PROXY"] = "127.0.0.1,localhost"
        
        # New: page load timeouts for slow-rendering targets
        min_wait_page_load = float(os.getenv("AGENT_MIN_WAIT_PAGE_LOAD", "0.25"))
        network_idle_timeout = float(os.getenv("AGENT_NETWORK_IDLE_TIMEOUT", "0.5"))
        
        browser_kwargs = {
            "headless": False,
            "disable_security": True,
            "enable_default_extensions": False,
            "args": ["--no-proxy-server"],
            "keep_alive": True,  # Always keep alive during orchestration
            "wait_between_actions": wait_between_actions,
            "window_size": {"width": 1280, "height": 800},
            # Page load timeouts for slow-rendering targets
            "minimum_wait_page_load_time": min_wait_page_load,
            "wait_for_network_idle_page_load_time": network_idle_timeout,
        }
        
        browser = Browser(**browser_kwargs)
        await safe_send_json(websocket, {"type": "log", "message": "🌐 浏览器已启动"})
        
        # Set active page for snapshot tool integration
        try:
            page = await browser.get_current_page()
            if page:
                set_active_page(page)
                # Inject artifacts generator into browser context for tool access
                page.context()._artifacts_generator = artifacts
        except Exception:
            pass  # Snapshot tool will gracefully handle missing page
        
        # --- Execute Scenarios Sequentially ---
        passed_count = 0
        failed_count = 0
        
        for idx, scenario in enumerate(scenarios):
            scenario_name = scenario.get("name", f"场景 {idx + 1}")
            scenario_steps = scenario.get("steps", [])
            scenario_expected = scenario.get("expected", "")
            is_blocking = scenario.get("blocking", False)  # Disable default blocking to ensure all scenarios attempt to run

            # Notify scenario start
            await safe_send_json(websocket, {
                "type": "scenario_start",
                "data": {
                    "index": idx,
                    "name": scenario_name,
                    "total": total_scenarios
                }
            })
            
            # Build scenario-specific task
            steps_text = "\n".join([f"  {i+1}. {step}" for i, step in enumerate(scenario_steps)])
            scenario_task = (
                f"执行以下测试场景：\n"
                f"场景名称：{scenario_name}\n"
                f"目标 URL：{base_url}\n"
                f"测试步骤：\n{steps_text}\n"
                f"预期结果：{scenario_expected}\n\n"
                f"规则：\n"
                f"1) 只执行这一个场景，不要扩展或执行其他场景。\n"
                f"2) 完成步骤后验证预期结果，然后停止并报告成功/失败。\n"
                f"3) 如果表单正在加载或按钮禁用，请等待而不是重复操作。\n"
                f"4) 最终输出简洁的中文结果摘要。"
            )
            
            # Create step callback for this scenario
            current_scenario_idx = idx
            
            async def make_step_callback(scenario_idx: int, scenario_name: str):
                async def handle_step(browser_state, model_output, step_number):
                    action_summary = _summarize_actions(model_output)
                    # Use '正在' prefix to trigger scanning animation
                    status = f"正在执行场景 {scenario_idx + 1} · {action_summary}" if action_summary != "thinking" else f"场景 {scenario_idx + 1} · 正在思考..."
                    await _set_agent_overlay(browser, status, True)
                    
                    # Update Thought Stream with Agent's reasoning
                    thought = getattr(model_output, "next_goal", None) or getattr(model_output, "thought", None)
                    if thought:
                        await _set_thought_stream(browser, thought, True)
                    
                    screenshot = getattr(browser_state, "screenshot", None)
                    if not screenshot:
                        try:
                            page = await browser.get_current_page()
                            if page is not None:
                                buffer = await page.screenshot(full_page=True)
                                screenshot = base64.b64encode(buffer).decode("utf-8")
                        except Exception:
                            screenshot = None
                    
                    # Record step for walkthrough generation
                    artifacts.add_step(StepRecord(
                        step_number=step_number,
                        scenario_index=scenario_idx,
                        scenario_name=scenario_name,
                        action=action_summary,
                        thought=getattr(model_output, "next_goal", None),
                        url=getattr(browser_state, "url", None),
                        title=getattr(browser_state, "title", None),
                    ))
                    
                    # In silent mode, skip step-by-step WebSocket messages
                    if not silent_mode:
                        payload = {
                            "type": "step",
                            "data": {
                                "scenario_index": scenario_idx,
                                "step": step_number,
                                "url": getattr(browser_state, "url", None),
                                "title": getattr(browser_state, "title", None),
                                "action": action_summary,
                                "thought": getattr(model_output, "next_goal", None),
                                "screenshot": screenshot,
                            },
                        }
                        await safe_send_json(websocket, payload)
                return handle_step
            
            step_callback = await make_step_callback(idx, scenario_name)
            
            try:
                # Create Agent for this scenario
                agent = Agent(
                    task=scenario_task,
                    llm=llm,
                    browser=browser,
                    register_new_step_callback=step_callback,
                )
                
                await safe_send_json(websocket, {
                    "type": "log", 
                    "message": f"▶️ 执行场景 {idx + 1}/{total_scenarios}: {scenario_name}"
                })
                if page_settle_seconds > 0:
                    await safe_send_json(websocket, {"type": "log", "message": f"⏳ 等待页面稳定 {page_settle_seconds:.1f}s"})
                    await asyncio.sleep(page_settle_seconds)
                
                # Run scenario
                history = await agent.run(max_steps=max_steps_per_scenario)
                
                success = history.is_successful()
                result_text = str(history.final_result())
                steps_taken = len(history.history)
                
                # Update scenario in artifacts
                artifacts.update_scenario(
                    idx,
                    success=success,
                    result=result_text,
                    steps_taken=steps_taken,
                    end_time=datetime.now().isoformat()
                )
                
                scenario_result = {
                    "index": idx,
                    "name": scenario_name,
                    "success": success,
                    "result": result_text,
                    "steps_taken": steps_taken,
                }
                scenario_results.append(scenario_result)
                
                if success:
                    passed_count += 1
                else:
                    failed_count += 1
                
                # Notify scenario done
                await safe_send_json(websocket, {
                    "type": "scenario_done",
                    "data": scenario_result
                })
                
                # Hide Thought Stream after scenario completes
                await _set_thought_stream(browser, "", False)
                
                status_emoji = "✅" if success else "❌"
                await safe_send_json(websocket, {
                    "type": "log",
                    "message": f"{status_emoji} 场景 {idx + 1} 完成: {scenario_name} - {'通过' if success else '失败'}"
                })
                
                # If blocking scenario failed, stop execution
                if not success and is_blocking:
                    await safe_send_json(websocket, {
                        "type": "log",
                        "message": f"⚠️ 阻塞性场景失败，跳过后续场景"
                    })
                    break
                    
            except Exception as e:
                import traceback
                traceback.print_exc()
                
                scenario_result = {
                    "index": idx,
                    "name": scenario_name,
                    "success": False,
                    "result": f"执行错误: {str(e)}",
                    "steps_taken": 0,
                }
                scenario_results.append(scenario_result)
                failed_count += 1
                
                await safe_send_json(websocket, {
                    "type": "scenario_done",
                    "data": scenario_result
                })
                
                await safe_send_json(websocket, {
                    "type": "log",
                    "message": f"❌ 场景 {idx + 1} 执行出错: {str(e)}"
                })
                
                if is_blocking:
                    await safe_send_json(websocket, {
                        "type": "log",
                        "message": f"⚠️ 阻塞性场景失败，跳过后续场景"
                    })
                    break
        
        # --- Final Summary (Enhanced Report) ---
        # Determine overall status
        overall_status = "PASS" if failed_count == 0 else "FAIL"
        
        # Build scenario details
        passed_scenarios = [s for s in scenario_results if s["success"]]
        failed_scenarios = [s for s in scenario_results if not s["success"]]
        
        # Generate detailed report
        summary_lines = [
            f"# 最终结论",
            f"",
            f"- **结论状态**: {overall_status}",
            f"- **场景范围**: {', '.join([s['name'] for s in scenario_results])}",
            f"",
            f"## 执行统计",
            f"",
            f"| 指标 | 数值 |",
            f"|------|------|",
            f"| 总场景数 | {total_scenarios} |",
            f"| 已执行 | {len(scenario_results)} |",
            f"| 通过 | {passed_count} |",
            f"| 失败 | {failed_count} |",
            f"",
        ]
        
        # Add passed scenarios summary
        if passed_scenarios:
            summary_lines.append("## ✅ 通过的场景")
            summary_lines.append("")
            for s in passed_scenarios:
                summary_lines.append(f"### {s['name']}")
                summary_lines.append(f"- 执行步骤: {s['steps_taken']} 步")
                result_text = s.get('result', '')
                if result_text:
                    summary_lines.append(f"- 结果摘要:")
                    summary_lines.append(f"```")
                    summary_lines.append(result_text)
                    summary_lines.append(f"```")
                summary_lines.append("")
        
        # Add failed scenarios with details
        if failed_scenarios:
            summary_lines.append("## ❌ 失败的场景")
            summary_lines.append("")
            for s in failed_scenarios:
                summary_lines.append(f"### {s['name']}")
                summary_lines.append(f"- 执行步骤: {s['steps_taken']} 步")
                result_text = s.get('result', '未知错误')
                # Show more details for failures
                summary_lines.append(f"- 失败原因:")
                summary_lines.append(f"```")
                summary_lines.append(result_text[:500] if len(result_text) > 500 else result_text)
                summary_lines.append(f"```")
                summary_lines.append("")
        
        # Add recommendations
        summary_lines.append("## 建议")
        summary_lines.append("")
        if failed_count > 0:
            summary_lines.append("### 建议补测")
            for s in failed_scenarios:
                summary_lines.append(f"- 重新验证场景「{s['name']}」的测试步骤和预期结果")
            summary_lines.append("")
            summary_lines.append("### 建议修复")
            summary_lines.append("- 检查失败场景的目标元素是否存在变更")
            summary_lines.append("- 确认测试数据和环境状态是否正确")
            summary_lines.append("- 查看详细日志定位具体失败点")
        else:
            summary_lines.append("- 所有场景均已通过，建议将当前测试用例纳入回归测试套件")
            summary_lines.append("- 考虑补充边界条件和异常场景的测试覆盖")
        
        summary_lines.append("")
        summary_lines.append("## 下一步")
        summary_lines.append("")
        if failed_count > 0:
            summary_lines.append("- 优先修复失败场景后重新执行")
            summary_lines.append("- 检查目标应用的功能实现是否符合预期")
        else:
            summary_lines.append("- 继续执行更多测试场景扩大覆盖范围")
            summary_lines.append("- 将通过的测试用例固化为自动化回归入口")
        
        summary = "\n".join(summary_lines)
        
        await safe_send_json(websocket, {
            "type": "done",
            "data": {
                "summary": summary,
                "passed": passed_count,
                "failed": failed_count,
                "total": total_scenarios,
                "executed": len(scenario_results),
                "scenarios": scenario_results,
            }
        })
        
        # Finalize and save artifacts (VERIFICATION phase output)
        overall_status = "passed" if failed_count == 0 else "failed"
        artifacts.finalize(status=overall_status, final_result=summary)
        artifact_paths = artifacts.save()
        
        await safe_send_json(websocket, {
            "type": "log",
            "message": f"📄 测试报告已保存: {artifact_paths.get('walkthrough', 'N/A')}"
        })
        
        if keep_open:
            await _set_agent_overlay(browser, "✓ 编排执行完成", True)
        
    except WebSocketDisconnect as e:
        print(f"Client disconnected during orchestration: code={getattr(e, 'code', None)}")
    except Exception as e:
        import traceback
        traceback.print_exc()
        await safe_send_json(websocket, {"type": "error", "message": str(e)})
        print(f"Orchestration error: {e}")
    finally:
        # Cleanup browser
        if browser is not None:
            try:
                if keep_open:
                    await safe_send_json(websocket, {"type": "log", "message": "浏览器保持打开状态"})
                else:
                    await browser.stop()
            except Exception:
                pass
        try:
            await websocket.close()
        except:
            pass


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
