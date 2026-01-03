import asyncio
from langchain_google_genai import ChatGoogleGenerativeAI
import os
from dotenv import load_dotenv

load_dotenv()

api_key = os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY")

async def test_conn(proxy=None):
    if proxy:
        os.environ["HTTPS_PROXY"] = proxy
        os.environ["HTTP_PROXY"] = proxy
        print(f"🔄 Testing with Proxy: {proxy}")
    else:
        print("🔄 Testing Direct Connection (No Proxy settings in script)...")

    try:
        llm = ChatGoogleGenerativeAI(
            model="gemini-1.5-flash",
            google_api_key=api_key
        )
        msg = await llm.ainvoke("Hello, are you there?")
        print(f"✅ Success! Response: {msg.content}")
        return True
    except Exception as e:
        print(f"❌ Failed: {e}")
        return False

async def main():
    # 1. Try Direct
    if await test_conn():
        return

    # 2. Try Common Ports
    proxies = [
        "http://127.0.0.1:7890", # Clash / V2Ray default
        "http://127.0.0.1:1080", # Socks default (http often mirrors)
        "http://127.0.0.1:1087", # Shadowrocket default
    ]
    
    for p in proxies:
        if await test_conn(p):
            print(f"🚀 Found working proxy: {p}")
            print(f"👉 Please set 'export HTTPS_PROXY={p}' or add strictly to your code.")
            return

if __name__ == "__main__":
    asyncio.run(main())
