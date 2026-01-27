
import os
import asyncio
from dotenv import load_dotenv

# 加载环境变量
load_dotenv()

async def test_llm_connection():
    print("--------------------------------------------------")
    print("🔍 Testing LLM Connection Configuration...")
    print("--------------------------------------------------")
    
    # Check Environment Variables
    gemini_model = os.getenv("GEMINI_MODEL")
    gemini_base = os.getenv("GEMINI_BASE_URL")
    openai_model = os.getenv("OPENAI_MODEL")
    openai_base = os.getenv("OPENAI_BASE_URL")
    api_key = os.getenv("OPENAI_API_KEY") or os.getenv("GEMINI_API_KEY")
    
    print(f"Environment Config:")
    print(f"  GEMINI_MODEL: {gemini_model}")
    print(f"  GEMINI_BASE_URL: {gemini_base}")
    print(f"  OPENAI_MODEL: {openai_model}")
    print(f"  OPENAI_BASE_URL: {openai_base}")
    print(f"  API_KEY Detected: {'Yes' if api_key else 'No'}")
    
    if not api_key:
        print("❌ ERROR: No API Key found (OPENAI_API_KEY or GEMINI_API_KEY needed)")
        return

    print("\n--------------------------------------------------")
    print("🚀 Instantiating LLM via llm_utils.get_llm()...")
    print("--------------------------------------------------")
    
    try:
        # Import your actual util
        from llm_utils import get_llm
        from langchain_core.messages import HumanMessage
        
        llm = get_llm()
        
        # Verify the type of LLM returned
        llm_type = type(llm).__name__
        print(f"✅ LLM Instance Created: {llm_type}")
        
        # Inspection
        if hasattr(llm, "model_name"):
             print(f"   Model Name: {llm.model_name}")
        elif hasattr(llm, "model"):
             print(f"   Model: {llm.model}")
             
        if hasattr(llm, "openai_api_base"):
             print(f"   Base URL: {llm.openai_api_base}")
        elif hasattr(llm, "base_url"):
             print(f"   Base URL: {llm.base_url}")
             
        print("\n--------------------------------------------------")
        print("🔍 Debugging Gemini Proxy Response Issues...")
        print("--------------------------------------------------")
        
        # Test 1: Ultra-simple Hello
        print("\n[Test 1] Simple Check...")
        try:
            r1 = await llm.ainvoke([HumanMessage(content="Hello. Just say 'Hi'.")])
            print(f"   Response 1 (Raw): {repr(r1.content)}")
        except Exception as e:
            print(f"   Test 1 FAILED: {e}")

        # Test 2: Structured JSON Request
        print("\n[Test 2] JSON Generation Check...")
        prompt = """
        Return a JSON object: {"status": "ok", "msg": "hello"}
        Do not allow any markdown formatting. Just raw JSON.
        """
        try:
            r2 = await llm.ainvoke([HumanMessage(content=prompt)])
            print(f"   Response 2 (Raw): {repr(r2.content)}")
            
            # Try parsing
            import json
            try:
                # Clean potential markdown
                clean_r2 = r2.content.replace("```json", "").replace("```", "").strip()
                parsed = json.loads(clean_r2)
                print(f"   Test 2 parse SUCCESS: {parsed}")
            except Exception as pe:
                print(f"   Test 2 parse FAILED: {pe}")
        except Exception as e:
            print(f"   Test 2 FAILED: {e}")

        print("--------------------------------------------------")
        
    except Exception as e:
        import traceback
        print(f"\n❌ Test FAILED with error:")
        print(str(e))
        traceback.print_exc()

if __name__ == "__main__":
    asyncio.run(test_llm_connection())
