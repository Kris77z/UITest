
import os
import requests
import json
from dotenv import load_dotenv

load_dotenv()

def test_rest():
    base_url = os.getenv("GEMINI_BASE_URL") # https://ai.co.link/gemini-global
    model = os.getenv("GEMINI_MODEL")       # gemini-3-pro-preview
    api_key = os.getenv("OPENAI_API_KEY")

    if not base_url: return

    # Construct URL roughly based on Google API pattern, but adapted for custom host
    # 1. Try direct append (Common for proxies)
    url = f"{base_url}/{model}:generateContent"
    
    print(f"Testing URL: {url}")
    
    headers = {
        "Content-Type": "application/json",
        "x-auth-key": api_key
    }
    
    # Google Native Format
    data = {
        "contents": [{
            "role": "user", 
            "parts": [{"text": "Hello, are you standard Gemini?"}]
        }]
    }

    try:
        resp = requests.post(url, headers=headers, json=data, timeout=10)
        print(f"Status: {resp.status_code}")
        print(f"Response: {resp.text[:500]}")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    test_rest()
