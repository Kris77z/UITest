
import asyncio
import os
import sys
from playwright.async_api import async_playwright
from dotenv import load_dotenv

# Add current dir to path to import tools
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from tools.retrieval_tools import _run_axe

async def smoke_test_axe():
    print("🚀 Starting Axe-core Smoke Test...")
    
    # 1. Start Browser
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=False)
        page = await browser.new_page()
        
        # 2. Navigate to Demo App
        target_url = "http://localhost:3000/login"
        print(f"👉 Navigating to {target_url}...")
        try:
            await page.goto(target_url)
        except Exception as e:
            print(f"❌ Failed to reach {target_url}. Is demo-app running?")
            print(f"Error: {e}")
            await browser.close()
            return

        print("✅ Page loaded.")

        # 3. Verify axe.min.js exists
        axe_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "resources", "axe.min.js")
        if not os.path.exists(axe_path):
            print(f"❌ Error: axe.min.js not found at {axe_path}")
            await browser.close()
            return

        # 4. Run Axe Check
        print("🔍 Injecting and running axe-core...")
        result = await _run_axe(page)
        
        if "error" in result:
            print(f"❌ Axe execution failed: {result['error']}")
        else:
            violations = result.get("violations", [])
            print(f"✅ Axe execution success!")
            print(f"📊 Found {len(violations)} accessibility violations.")
            
            if len(violations) > 0:
                print("\n--- Example Violation ---")
                v = violations[0]
                print(f"ID: {v['id']}")
                print(f"Impact: {v['impact']}")
                print(f"Description: {v['description']}")
                print("-------------------------")
            else:
                print("🎉 No violations found (Perfect page!)")

        await browser.close()

if __name__ == "__main__":
    asyncio.run(smoke_test_axe())
