
import asyncio
from playwright.async_api import async_playwright

async def run():
    print("Starting Playwright Direct Test...")
    async with async_playwright() as p:
        print("Launching browser...")
        try:
            # Use same args as we tried in main.py
            browser = await p.chromium.launch(
                headless=False,
                args=["--no-proxy-server"]
            )
            print("Browser launched successfully!")
            
            page = await browser.new_page()
            print("Page created. Navigating to google.com...")
            
            await page.goto("https://www.google.com")
            print(f"Page Title: {await page.title()}")
            
            await browser.close()
            print("Test PASS: Playwright works correctly.")
            
        except Exception as e:
            print(f"Test FAIL: Playwright error: {e}")
            import traceback
            traceback.print_exc()

if __name__ == "__main__":
    asyncio.run(run())
