
import os
import uvicorn
import asyncio
import requests
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, SecretStr
from typing import Optional, List, Dict, Any
from dotenv import load_dotenv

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

    # Auto-read local source code if not provided
    if not request.code_context:
        try:
            # Assuming demo-app is a sibling directory: agent-service/../demo-app/src/app
            project_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
            demo_app_path = os.path.join(project_root, "demo-app", "src", "app")
            
            code_snippets = []
            # Common Next.js app router files to scan
            files_to_read = [
                "page.tsx", 
                "layout.tsx", 
                "login/page.tsx", 
                "dashboard/page.tsx",
                "components/ui/button.tsx",
                "components/ui/input.tsx"
            ]
            
            # Recursive or list specific files can be added here
            for file_name in files_to_read:
                file_path = os.path.join(demo_app_path, file_name)
                if os.path.exists(file_path):
                    with open(file_path, "r", encoding="utf-8") as f:
                        content = f.read()
                        # Limit content length to prevent token overflow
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
            payload = {
                "type": "step",
                "data": {
                    "step": step_number,
                    "url": getattr(browser_state, "url", None),
                    "title": getattr(browser_state, "title", None),
                    "action": action_summary,
                    "thought": getattr(model_output, "next_goal", None),
                    "screenshot": getattr(browser_state, "screenshot", None),
                },
            }
            await websocket.send_json(payload)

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
            await websocket.send_json({"type": "log", "message": "Initializing browser..."})
            
            # Initialize Agent (new API)
            agent = Agent(
                task=task,
                llm=llm,
                browser=browser,
                register_new_step_callback=handle_step,
            )
            
            await websocket.send_json({"type": "log", "message": "Agent is executing the task (Auto-Pilot Mode)..."})
            
            # Run Agent
            # Note: v2 run() returns history at the end. Step updates are via callbacks (init param), 
            # but we skipped them for stability for now.
            history = await agent.run(max_steps=max_steps)
            
            await websocket.send_json({
                "type": "done",
                "data": {
                    "success": history.is_successful(),
                    "final_result": str(history.final_result()),
                    "steps_taken": len(history.history),
                }
            })
            
        finally:
            # Cleanup (new API uses stop())
            if keep_open:
                await websocket.send_json({"type": "log", "message": "Browser left open for manual inspection."})
            else:
                await browser.stop()
        
    except WebSocketDisconnect:
        print("Client disconnected")
    except Exception as e:
        import traceback
        traceback.print_exc()
        try:
            await websocket.send_json({"type": "error", "message": str(e)})
        except:
            pass
        print(f"Error: {e}")
    finally:
        try:
            await websocket.close()
        except:
            pass

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
