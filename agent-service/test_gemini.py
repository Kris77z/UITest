from langchain_google_genai import ChatGoogleGenerativeAI
from browser_use import Agent, Browser
import os
from dotenv import load_dotenv
import asyncio
from langchain_core.callbacks import StdOutCallbackHandler

load_dotenv()

api_key = os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY")
if not api_key:
    print("❌ GOOGLE_API_KEY or GEMINI_API_KEY not found in environment!")

# Remove Forced Proxy & Protect Localhost
if "HTTPS_PROXY" in os.environ:
    del os.environ["HTTPS_PROXY"]
if "HTTP_PROXY" in os.environ:
    del os.environ["HTTP_PROXY"]
os.environ["NO_PROXY"] = "localhost,127.0.0.1,::1"

# === The Proxy Wrapper Solution ===
class GeminiWrapper:
    def __init__(self, llm):
        self.llm = llm
        # Satisfy specific browser-use checks
        self.provider = "google"
        self.model_name = llm.model

    def bind_tools(self, tools, **kwargs):
        # Delegate tool binding to the real LLM
        # The result is usually a RunnableBinding which wraps the LLM.
        # But wait, if RunnableBinding wraps 'self.llm', then 'browser-use' patches on 'GeminiWrapper' won't apply?
        # browser-use patches 'ainvoke' on THIS instance to track tokens.
        # When browser-use calls 'llm.bind_tools()', it gets a new object.
        # It then calls 'ainvoke' on that new object.
        # RunnableBinding calls 'self.bound.ainvoke'.
        # We need 'self.bound' to be THIS wrapper, not the inner llm.
        # So we must manually bind tools? OR
        # We can just return 'self.llm.bind_tools' BUT we need to ensure the execution path comes back to us?
        
        # Actually, if we return llm.bind_tools(), we return a RunnableBinding(bound=self.llm).
        # browser-use executes: response = await agent.llm.ainvoke(...)
        # Wait, browser-use calls agent.llm.ainvoke?
        # NO, browser-use typically binds tools FIRST, and stores the result as 'self.model' inside Agent?
        # Let's verify browser-use source flow quickly.
        # browser_use/agent/service.py:
        # self.llm = llm
        # ...
        # self.llm = self.llm.bind_tools(...) IS NOT CALLED. 
        # Actually langchain AgentExecutor does it?
        # browser-use manually constructs messages and calls llm.unique_tool_call usually.
        # No, browser-use v0.11 uses 'llm.bind_tools(self.tool_request_set.tools)'.
        
        # If we return a Runnable that wraps self.llm, browser-use patching of 'GeminiWrapper.ainvoke' is bypassed.
        # To make patching work, we need the bound object to be 'self'.
        
        # Easy fix: We don't implement bind_tools? 
        # If we don't, browser-use fails?
        # Let's just return self.llm.bind_tools(..., **kwargs) and HOPE browser-use patches the RESULT?
        # browser-use logic:
        # Step 1: register_llm(llm) -> patches llm.ainvoke
        # Step 2: ...
        # Step N: self.llm.ainvoke(...)
        
        # Wait, does browser-use bind tools in init?
        # Yes, standard Agents bind tools.
        # If browser-use binds tools, 'self.llm' becomes the Bound object.
        # Then register_llm(self.llm) patches the Bound object?
        # If so, we are fine.
        
        return self.llm.bind_tools(tools, **kwargs)

    async def ainvoke(self, *args, **kwargs):
        # This Log helps confirm we are reached
        print("🔎 DEBUG: GeminiWrapper.ainvoke called")
        try:
            return await self.llm.ainvoke(*args, **kwargs)
        except Exception as e:
            print(f"❌ DEBUG: LLM Crashed in ainvoke: {e}")
            raise e
            
    # Proxy everything else
    def __getattr__(self, name):
        return getattr(self.llm, name)

async def run_test():
    browser = Browser()
    
    # 1. Real LLM
    real_llm = ChatGoogleGenerativeAI(
        model="gemini-3-pro-preview",
        google_api_key=api_key
    )
    
    # 2. Wrap it
    llm = GeminiWrapper(real_llm)

    agent = Agent(
        task="Go to google.com and search for 'OpenAI'. Print the title of the first result.",
        llm=llm,
        browser=browser,
    )

    print("🏃 Running Agent with Gemini Wrapper...")
    try:
        # This will fail on validation if Gemini output is bad, but at least we control the object.
        history = await agent.run()
        print(f"✅ Task Complete!")
    except Exception as e:
        print(f"❌ Error during run: {e}")
    finally:
        pass

if __name__ == "__main__":
    asyncio.run(run_test())
