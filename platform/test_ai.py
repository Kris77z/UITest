import requests
import json
import os

url = "https://ai.co.link/openai/v1/chat/completions"
api_key = "82b032c8-9a43-4637-8f47-2982b3b989b3"

headers = {
    "x-auth-key": api_key,
    "Content-Type": "application/json",
    "Authorization": f"Bearer {api_key}" # Some clients need this standard header too
}

payload = {
    "model": "gpt-5.1",
    "messages": [
        {"role": "system", "content": "You are a helpful assistant."},
        {"role": "user", "content": "Hello! Please respond with a JSON object: {\"status\": \"ok\", \"message\": \"AI is working\"}"}
    ],
    "stream": True 
}

print(f"Testing connection to {url}...")

try:
    response = requests.post(url, headers=headers, json=payload, stream=True)
    
    print(f"Status Code: {response.status_code}")
    
    if response.status_code == 200:
        print("Response Stream:")
        for line in response.iter_lines():
            if line:
                decoded_line = line.decode('utf-8')
                print(decoded_line)
                if "[DONE]" in decoded_line:
                    break
    else:
        print("Error Response:", response.text)

except Exception as e:
    print(f"Request Failed: {e}")
