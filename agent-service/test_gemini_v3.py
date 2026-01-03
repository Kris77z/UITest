from google import genai
from google.genai import types
import os
from dotenv import load_dotenv
import asyncio

load_dotenv()

api_key = os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY")

def run_test():
    print("🔄 Testing gemini-3-pro-preview with google-genai SDK...")
    try:
        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model="gemini-3-pro-preview",
            contents="Hello, just testing connectivity.",
        )
        print(f"✅ Success! Response: {response.text}")
    except Exception as e:
        print(f"❌ Failed: {e}")

if __name__ == "__main__":
    run_test()
