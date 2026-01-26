"""
Verify Storybook Tools Integration

Checks if the storybook scanner correctly identifies stories
and produces a valid story_map.json.
"""
import sys
import os
import json
from pathlib import Path

# Add current dir to path to import tools
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from tools.storybook_tools import generate_story_map

def verify_storybook_scan():
    demo_app_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "demo-app"))
    print(f"🔍 Scanning project: {demo_app_path}")
    
    # Run scan
    result = generate_story_map(demo_app_path)
    
    # Check status
    if result["status"] == "storybook_found":
        print(f"✅ Storybook detected")
        print(f"📦 Found {len(result['components'])} story files")
        
        # Verify Button story
        button_stories = [c for c in result["components"] if "Button" in c["file"]]
        if button_stories:
            print(f"✅ Found Button stories: {len(button_stories)}")
            for story in button_stories:
                print(f"   - File: {story['file']}")
                print(f"   - ID:   {story['story_id']}")
                print(f"   - URL:  {story['url']}")
        else:
            print("❌ Button stories NOT found")
            
        # Verify persistence
        json_path = os.path.join(demo_app_path, "llm_index", "story_map.json")
        if os.path.exists(json_path):
            print(f"✅ story_map.json persisted at {json_path}")
        else:
            print(f"❌ story_map.json NOT found")
            
    else:
        print(f"⚠️ Storybook not found (Status: {result.get('status')})")
        print(f"   Notes: {result.get('notes')}")

if __name__ == "__main__":
    verify_storybook_scan()
