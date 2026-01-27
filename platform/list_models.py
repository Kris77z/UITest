import os
import sys
import requests


def main():
    base_url = os.getenv("OPENAI_BASE_URL") or os.getenv("AI_BASE_URL") or "http://bedroc-proxy-dh1fsjo6ma3a-1005305369.us-east-1.elb.amazonaws.com/api/v1"
    api_key = os.getenv("OPENAI_API_KEY") or os.getenv("AI_API_KEY")
    prefix = sys.argv[1] if len(sys.argv) > 1 else None

    if not api_key:
        raise SystemExit("Missing OPENAI_API_KEY/AI_API_KEY in environment.")

    url = base_url.rstrip("/") + "/models"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "x-auth-key": api_key,
    }

    resp = requests.get(url, headers=headers, timeout=30)
    print(f"GET {url} -> {resp.status_code}")

    try:
        payload = resp.json()
    except Exception:
        print(resp.text)
        return

    models = payload.get("data", []) if isinstance(payload, dict) else []
    if not models:
        print(payload)
        return

    if prefix:
        models = [m for m in models if str(m.get("id", "")).startswith(prefix)]

    # Sort for stable output
    models = sorted(models, key=lambda m: m.get("id", ""))

    for m in models:
        mid = m.get("id", "<unknown>")
        owner = m.get("owned_by", "")
        print(f"- {mid} (owner={owner})")


if __name__ == "__main__":
    main()
