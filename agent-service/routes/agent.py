import os
import uuid
import base64
import asyncio
from datetime import datetime
from pathlib import Path
from typing import Any, Dict

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, HTTPException

from utils.log_utils import append_run_log
from utils.ws_utils import safe_send_json
from utils.ui_overlay import set_agent_overlay, set_agent_pointer, set_thought_stream
from utils.drag_utils import maybe_perform_visual_drag
from tools.retrieval_tools import set_active_page

router = APIRouter()


def summarize_actions(model_output: Any) -> str:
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


@router.websocket("/ws/run")
async def run_agent(websocket: WebSocket):
    await websocket.accept()
    
    log_dir = Path(os.getenv("AGENT_LOG_DIR", os.path.join(os.path.dirname(__file__), "..", "logs", "agent-runs"))).resolve()
    run_id = f"exec-{datetime.now().strftime('%Y%m%d-%H%M%S')}-{uuid.uuid4().hex[:8]}"
    log_path = log_dir / f"run-{run_id}.jsonl"
    try:
        websocket.state.log_path = str(log_path)
    except Exception:
        pass

    real_api_key = os.getenv("OPENAI_API_KEY")
    base_url = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1")

    default_model = os.getenv("OPENAI_MODEL", "gpt-4o")
    provider = os.getenv("AGENT_LLM_PROVIDER", "openai").lower()
    
    try:
        data = await websocket.receive_json()
        task = data.get("task", "")
        max_steps = data.get("max_steps", 30)
        keep_open = bool(data.get("keep_open", False))
        append_run_log(log_path, {
            "type": "request",
            "timestamp": datetime.now().strftime("%H:%M:%S"),
            "mode": "run",
            "max_steps": max_steps,
            "keep_open": keep_open,
        })
        wait_between_actions = float(os.getenv("AGENT_WAIT_BETWEEN_ACTIONS", "0.8"))
        page_settle_seconds = float(os.getenv("AGENT_PAGE_SETTLE_SECONDS", "2.0"))
        min_wait_page_load = float(os.getenv("AGENT_MIN_WAIT_PAGE_LOAD", "0.25"))
        network_idle_timeout = float(os.getenv("AGENT_NETWORK_IDLE_TIMEOUT", "0.5"))
        
        model_name = os.getenv("OPENAI_MODEL") or data.get("model", default_model)
        
        guardrail = (
            "Rules:\n"
            "1) You must execute ALL scenarios listed in the user task sequentially. Do NOT stop after the first scenario.\n"
            "2) For each scenario, perform the steps and verify the assertion.\n"
            "3) If a scenario fails, log the failure but continue to the next scenario if possible.\n"
            "4) If the form is loading or the submit button is disabled, do NOT re-type or re-click; wait until idle.\n"
            "5) Final output must be in Simplified Chinese and Markdown, using this template:\n"
            "   # 最终结论\n"
            "   - 结论状态: PASS/FAIL\n"
            "   - 场景范围: <已执行的场景列表>\n"
            "   - 关键发现: <要点列表>\n"
            "   - 风险与影响: <要点列表>\n"
            "   - 建议补测: <要点列表>\n"
            "   - 建议修复: <要点列表>\n"
            "   - 下一步: <要点列表>\n"
        )
        task = f"{guardrail}\nUser task:\n{task}"

        await websocket.send_json({"type": "log", "message": f"🚀 Starting task: {task}"})
        
        # LLM selection for browser-use agent
        from gemini_native import GeminiNativeWrapper, GeminiProxyWrapper
        try:
            from browser_use import Agent, Browser, ChatOpenAI as BrowserUseOpenAI
        except ImportError:
            Agent = None
            Browser = None
            BrowserUseOpenAI = None

        if provider in ("gemini", "google"):
            gemini_key = os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY") or os.getenv("OPENAI_API_KEY")
            if not gemini_key:
                raise ValueError("Missing GOOGLE_API_KEY, GEMINI_API_KEY, or OPENAI_API_KEY for Gemini provider.")

            request_model = data.get("model")
            gemini_model = os.getenv("GEMINI_MODEL") or (request_model if isinstance(request_model, str) and request_model.startswith("gemini") else "gemini-3-pro-preview")
            gemini_base_url = os.getenv("GEMINI_BASE_URL") or "https://ai.co.link/gemini-global"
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

            if BrowserUseOpenAI is None:
                raise ImportError("browser-use ChatOpenAI is not available.")
            llm = BrowserUseOpenAI(
                model=model_name,
                api_key="dummy-key",
                base_url=base_url,
                default_headers={"x-auth-key": real_api_key} if real_api_key else {},
                temperature=0.0,
            )
        
        if Agent is None or Browser is None:
            raise ImportError("browser-use library is not properly installed.")

        async def handle_step(browser_state, model_output, step_number):
            action_summary = summarize_actions(model_output)
            status = f"正在执行 · {action_summary}" if action_summary != "thinking" else "正在思考..."
            await set_agent_overlay(browser, status, True)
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
            await safe_send_json(websocket, payload)

        # Prepare browser
        for key in ("http_proxy", "https_proxy", "all_proxy", "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"):
            os.environ.pop(key, None)
        os.environ["NO_PROXY"] = "127.0.0.1,localhost"

        browser_kwargs = {
            "headless": False,
            "disable_security": True,
            "enable_default_extensions": False,
            "args": ["--no-proxy-server"],
            "keep_alive": keep_open,
            "wait_between_actions": wait_between_actions,
            "window_size": {"width": 1280, "height": 800},
            "minimum_wait_page_load_time": min_wait_page_load,
            "wait_for_network_idle_page_load_time": network_idle_timeout,
        }
        browser_kwargs.pop("demo_mode", None)
        browser_kwargs.pop("interaction_highlight_duration", None)

        browser = Browser(**browser_kwargs)
        
        try:
            await safe_send_json(websocket, {"type": "log", "message": "Initializing browser..."})
            
            manual_drag_done = await maybe_perform_visual_drag(task, browser, websocket, set_agent_pointer)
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
            
            try:
                page = await browser.get_current_page()
                if page:
                    set_active_page(page)
            except Exception:
                pass
            
            await safe_send_json(websocket, {"type": "log", "message": "Agent is executing the task (Auto-Pilot Mode)..."})
            if page_settle_seconds > 0:
                await safe_send_json(websocket, {"type": "log", "message": f"⏳ 等待页面稳定 {page_settle_seconds:.1f}s"})
                await asyncio.sleep(page_settle_seconds)
            
            history = await agent.run(max_steps=max_steps)

            await safe_send_json(websocket, {
                "type": "done",
                "data": {
                    "success": history.is_successful(),
                    "final_result": str(history.final_result()),
                    "steps_taken": len(history.history),
                }
            })
            await set_agent_overlay(browser, "✓ 执行完成", True)
            
        finally:
            if keep_open:
                await safe_send_json(websocket, {"type": "log", "message": "Browser left open for manual inspection."})
            else:
                await browser.stop()
        
    except WebSocketDisconnect:
        pass
    except Exception as e:
        import traceback
        traceback.print_exc()
        try:
            await set_agent_overlay(browser, "执行错误 · 已暂停", True)
        except Exception:
            pass
        await safe_send_json(websocket, {"type": "error", "message": str(e)})
        print(f"Error: {e}")
    finally:
        try:
            if 'browser' in locals() and browser is not None:
                await browser.stop()
        except Exception:
            pass
        try:
            await websocket.close()
        except Exception:
            pass

# NOTE: For brevity, the orchestrated endpoint remains in main.py; can be moved similarly if needed.
