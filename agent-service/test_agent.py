
import os
import asyncio
import json
import urllib.request
from dotenv import load_dotenv
from langchain_openai import ChatOpenAI
from browser_use import Agent, Browser
from playwright.async_api import async_playwright
from pydantic import Field, SecretStr

import logging
load_dotenv()
logging.basicConfig(level=logging.INFO)
logging.getLogger("browser_use").setLevel(logging.DEBUG)

class BrowserUseChatOpenAI(ChatOpenAI):
    model_config = {"extra": "allow"}
    provider: str = Field(default="openai")
    model: str = Field(default="")
    
    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.provider = "openai"
        self.model = kwargs.get("model_name", "gpt-4o")

    async def ainvoke(self, input, config=None, **kwargs):
        # 1. Inspect and Convert Input Messages
        from langchain_core.messages import SystemMessage, HumanMessage, AIMessage

        def convert_content(content):
            if isinstance(content, str):
                return content
            if isinstance(content, list):
                new_list = []
                for item in content:
                    # Check for browser-use specific content objects by attribute
                    if hasattr(item, 'text'):
                        new_list.append({"type": "text", "text": item.text})
                    elif hasattr(item, 'image_data'):
                        img_data = item.image_data
                        media_type = getattr(item, 'media_type', 'image/png')
                        url = f"data:{media_type};base64,{img_data}"
                        new_list.append({"type": "image_url", "image_url": {"url": url}})
                    else:
                        new_list.append({"type": "text", "text": str(item)})
                return new_list
            return str(content)

        converted_input = []
        if isinstance(input, list):
            for msg in input:
                msg_type = type(msg).__name__
                content = convert_content(msg.content) if hasattr(msg, 'content') else ""
                
                if "SystemMessage" in msg_type:
                    converted_input.append(SystemMessage(content=content))
                elif ("HumanMessage" in msg_type or "UserMessage" in msg_type):
                    converted_input.append(HumanMessage(content=content))
                elif "AIMessage" in msg_type:
                    converted_input.append(AIMessage(content=content))
                else:
                    converted_input.append(msg)
        else:
            converted_input = input

        # 2. Handle Config Hack
        if config is not None and not isinstance(config, dict):
             config = None
        
        # 3. Sanitize kwargs for OpenAI SDK
        safe_kwargs = kwargs.copy()
        for unsafe_key in ["session_id", "user_id"]:
            if unsafe_key in safe_kwargs:
                del safe_kwargs[unsafe_key]

        result = await super().ainvoke(converted_input, config=config, **safe_kwargs)
        
        # 4. Patch usage attribute for browser-use compatibility
        if not hasattr(result, 'usage'):
            # Try to extract from response_metadata
            usage_data = result.response_metadata.get("token_usage", {})
            if not usage_data:
                usage_data = {"input_tokens": 0, "output_tokens": 0}
            
            # Browser-use expects an object with specific fields
            # We pass a dict so Pydantic can parse it
            prompt_tokens = usage_data.get("prompt_tokens", 0)
            completion_tokens = usage_data.get("completion_tokens", 0)
            total_tokens = usage_data.get("total_tokens", prompt_tokens + completion_tokens)
            
            mapped_usage = {
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
                "total_tokens": total_tokens,
                # Fields that might be required by stricter Pydantic models
                "prompt_cached_tokens": 0,
                "prompt_cache_creation_tokens": 0,
                "prompt_image_tokens": 0,
                # Some versions might look for input_tokens too, providing both is safe
                "input_tokens": prompt_tokens,
                "output_tokens": completion_tokens
            }
            
            result.usage = mapped_usage
            
            result.usage = mapped_usage
        
        # 5. Patch completion attribute for browser-use (AgentOutput)
        print(f"🔎 DEBUG: LLM Response Content: {result.content[:200]}...")
        print(f"🔎 DEBUG: LLM Tool Calls: {result.tool_calls}")

        if not hasattr(result, 'completion'):
            try:
                from browser_use.agent.views import AgentOutput
                import json
                print("🔎 SCHEMA START")
                print(json.dumps(AgentOutput.model_json_schema(), indent=2))
                print("🔎 SCHEMA END")
            except: pass

            parsed_args = None
            
            # Case A: Tool Calls exist
            # Case A: Tool Calls exist
            if result.tool_calls:
                try:
                    tool_call = result.tool_calls[0]
                    args = tool_call.get('args', {})
                    import json
                    if isinstance(args, str):
                        parsed_args = json.loads(args)
                    else:
                        parsed_args = args
                except Exception as e:
                    print(f"⚠️ Failed to parse tool call: {e}")

            # Case B: Check for JSON in content (Fallback)
            if not parsed_args and result.content:
                try:
                    content_str = result.content.strip()
                    # Remove markdown code blocks if present
                    if content_str.startswith("```json"):
                        content_str = content_str[7:]
                    if content_str.startswith("```"):
                        content_str = content_str[3:]
                    if content_str.endswith("```"):
                        content_str = content_str[:-3]
                    
                    content_str = content_str.strip()
                    import json
                    parsed_args = json.loads(content_str)
                    print("✅ Successfully parsed JSON from content fallback")
                except Exception:
                     # print(f"⚠️ Failed to parse JSON from content: {e}")
                     pass
            
            # Construct Mock AgentOutput to bypass strict validation
            if parsed_args:
                try:
                    from types import SimpleNamespace
                    
                    # Define a Mock Class that mimics Pydantic behavior
                    class MockObject(SimpleNamespace):
                        def model_dump(self, **kwargs):
                            # Recursively convert back to dict
                            def dump(obj):
                                if hasattr(obj, 'model_dump'):
                                    return obj.model_dump()
                                elif isinstance(obj, SimpleNamespace):
                                    return {k: dump(v) for k, v in obj.__dict__.items()}
                                elif isinstance(obj, list):
                                    return [dump(i) for i in obj]
                                elif isinstance(obj, dict):
                                    return {k: dump(v) for k, v in obj.items()}
                                else:
                                    return obj
                            return dump(self)

                    # Helper to convert dict to MockObject recursively
                    def dict_to_obj(d):
                        if isinstance(d, dict):
                            return MockObject(**{k: dict_to_obj(v) for k, v in d.items()})
                        elif isinstance(d, list):
                            return [dict_to_obj(i) for i in d]
                        else:
                            return d

                    # Ensure required fields exist (defaults)
                    defaults = {
                        "thinking": None,
                        "evaluation_previous_goal": None,
                        "memory": None,
                        "next_goal": None,
                        "action": []
                    }
                    # Merge defaults with parsed_args
                    final_data = defaults.copy()
                    final_data.update(parsed_args)
                    
                    # Handle specific case where 'action' items need to be objects too
                    # and browser-use expects them to be ActionModel instances.
                    # SimpleNamespace should suffice if they just access .input or .click
                    
                    mock_output = dict_to_obj(final_data)
                    
                    # 6. Patch for 'current_state' attribute error
                    # browser_use logic expects response.current_state.thinking
                    # But schema suggests top-level thinking used to be there?
                    # We just alias it to be safe.
                    if not hasattr(mock_output, 'current_state'):
                        # Create a dummy state object that mirrors top-level fields
                        mock_output.current_state = SimpleNamespace(
                            thinking=getattr(mock_output, 'thinking', None),
                            evaluation_previous_goal=getattr(mock_output, 'evaluation_previous_goal', None),
                            memory=getattr(mock_output, 'memory', None),
                            next_goal=getattr(mock_output, 'next_goal', None)
                        )

                    result.completion = mock_output
                    print("✅ Successfully patched completion with Mock Object")
                    
                except Exception as e:
                    print(f"⚠️ Failed to construct Mock AgentOutput: {e}")

        return result

async def run_test():
    print(">>> Starting Custom Connection Test")

    # Cleanup Env just in case
    for key in ["http_proxy", "https_proxy", "all_proxy"]:
        if os.environ.get(key): del os.environ[key]
    
    # FORCE NO PROXY for localhost
    os.environ["NO_PROXY"] = "127.0.0.1,localhost"

    api_key = os.getenv("OPENAI_API_KEY")
    # Updated Base URL and Model as per user instruction
    base_url = "https://ai.co.link/openai/v1" 
    model_name = "gpt-5.1"
    
    # Ensure x-auth-key is passed if required by the proxy
    headers = {"x-auth-key": api_key} if api_key else None

    llm = BrowserUseChatOpenAI(
        model_name=model_name,
        api_key=SecretStr(api_key) if api_key else None,
        base_url=base_url,
        temperature=0.0,
        default_headers=headers
    )

    async with async_playwright() as p:
        print("🚀 Launching Chrome via Playwright...")
        cdp_port = 9222
        browser_app = await p.chromium.launch(
            headless=False,
            args=[
                f"--remote-debugging-port={cdp_port}",
                "--remote-debugging-address=127.0.0.1",
                "--no-proxy-server"
            ]
        )
        
        # 1. Fetch WebSocket URL using standard library (bypass httpx issues)
        print("ℹ️  Fetching WebSocket URL via urllib...")
        await asyncio.sleep(2) # Wait for startup
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{cdp_port}/json/version") as response:
                data = json.loads(response.read().decode())
                ws_url = data["webSocketDebuggerUrl"]
                print(f"✅ Found WS URL: {ws_url}")
        except Exception as e:
            print(f"❌ Failed to fetch WS URL: {e}")
            await browser_app.close()
            return

        # 2. Initialize Browser with WS URL
        # We hope browser-use detects 'ws://' and skips the HTTP version check.
        # If not, we might get an error, but it's worth a try.
        try:
            browser = Browser(
                cdp_url=ws_url, # Pass WS URL directly!
                disable_security=True
            )

            task = "Go to google.com and search for 'OpenAI'. Print the title of the first search result."
            print(f"ℹ️  Task: {task}")

            agent = Agent(task=task, llm=llm, browser=browser)
            history = await agent.run()
            
            print("\n✅ Task Complete!")
            print(f"Result: {history.final_result()}")
            
        except Exception as e:
            print("\n❌ execution failed:")
            import traceback
            traceback.print_exc()
        finally:
            print("\n🛑 Closing browser...")
            await browser_app.close()

if __name__ == "__main__":
    asyncio.run(run_test())
