"""
PoC: Change-Aware Exploration Agent for UI/UX Testing

This script demonstrates the upgraded Agent that:
1. Detects local Git changes (no network required)
2. Infers affected routes from changed files
3. Scans only relevant UI elements
4. Generates focused test plans

Usage:
    # With virtual environment
    source .venv/bin/activate
    python poc_active_exploration.py
"""

import asyncio
import json
import os
from pathlib import Path
from dotenv import load_dotenv

# Load environment
load_dotenv()

# Import our tools
from tools.codebase_indexer import (
    scan_project_routes_impl,
    scan_page_ui_elements_impl,
    get_project_overview_impl,
)
    get_local_changes_impl,
    get_diff_against_branch_impl,
    get_affected_pages_from_components,
)

# Try to use langchain for LLM calls (already in requirements)
try:
    from langchain_openai import ChatOpenAI
    from langchain_core.messages import HumanMessage, SystemMessage
    HAS_LANGCHAIN = True
except ImportError:
    HAS_LANGCHAIN = False
    print("Warning: langchain not installed. Will output context only.")


# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

# Target project to analyze (relative to agent-service)
TARGET_PROJECT = Path(__file__).parent.parent / "demo-app"

# System prompt for the agent
SYSTEM_PROMPT = """你是一个专业的 UI/UX 测试专家，负责为 Web 应用生成高质量的测试方案。

你会收到一份"变更感知报告"，包含：
1. 项目的技术栈信息
2. **本次变更的文件列表** (Git 检测)
3. **受影响的路由** (自动推断)
4. 各受影响页面上的 UI 元素

基于这些信息，你需要：
1. 分析本次变更的测试重点
2. 针对变更的功能生成测试计划
3. 确保覆盖新增/修改的交互点

输出格式要求：
{
  "analysis": {
    "summary": "一句话总结本次变更",
    "complexity": "High/Medium/Low",
    "changed_features": ["功能1", "功能2"],
    "risks": ["风险1", "风险2"]
  },
  "plan": {
    "suite": "测试套件名称",
    "baseUrl": "http://localhost:3002",
    "steps": [
      {"op": "goto", "url": "/"},
      {"op": "type", "target": {"testId": "email-input"}, "text": "test@example.com"},
      {"op": "click", "target": {"testId": "submit-button"}},
      {"op": "expect", "type": "visible", "target": {"testId": "error-message"}}
    ]
  }
}
"""


# ---------------------------------------------------------------------------
# Phase 0: Git Change Detection
# ---------------------------------------------------------------------------

async def detect_changes(project_path: Path) -> dict:
    """
    Detect local Git changes (no network required).
    """
    print("=" * 60)
    print("🔄 Phase 0: Change Detection (Local Git)")
    print("=" * 60)
    
    # Phase 0.1: Git Diff (using 3-dot comparison to main)
    # This filters out upstream noise
    result = await get_diff_against_branch_impl(str(project_path), branch="main")
    
    if not result.get("success"):
        print(f"   ⚠️  Git detection failed: {result.get('error')}")
        print("   Falling back to full scan...")
        return {"affected_routes": [], "changes": {}}
    
    changes = result.get("changes", {})
    affected_routes = result.get("affected_routes", [])
    focus_routes = []

    # Phase 0.2: Dependency Analysis & Smart Sampling
    all_changed = (
        changes.get("modified", []) + 
        changes.get("added", []) + 
        changes.get("untracked", [])
    )
    
    if all_changed:
        print("\n   🕸️  Analyzing dependencies...")
        dep_result = await get_affected_pages_from_components(str(project_path), all_changed)
        if dep_result.get("success"):
            # Merge routes
            dep_routes = dep_result.get("affected_routes", [])
            affected_routes = sorted(list(set(affected_routes) | set(dep_routes)))
            
            # Application of SMART SAMPLING (The "Fix")
            focus_routes = dep_result.get("focus_routes", [])
            
            # Fallback if focus_routes empty but we have affected routes
            if not focus_routes and affected_routes:
                from tools.git_tools import _rank_and_sample_routes
                focus_routes = _rank_and_sample_routes(affected_routes)
                
            print(f"   found {len(dep_routes)} additional routes via dependencies.")

    # Print summary
    print(f"\n📊 {result.get('summary')}")
    
    if changes.get("modified"):
        print(f"\n   📝 Modified files:")
        for f in changes["modified"][:5]:
            print(f"      - {f}")
        if len(changes["modified"]) > 5:
            print(f"      ... and {len(changes['modified']) - 5} more")
    
    if changes.get("untracked"):
        print(f"\n   ✨ New files (untracked):")
        for f in changes["untracked"][:5]:
            print(f"      - {f}")
        if len(changes["untracked"]) > 5:
            print(f"      ... and {len(changes['untracked']) - 5} more")
    
    if focus_routes:
        print(f"\n   🎯 Focus Routes (Smart Sampled): {focus_routes}")
        print(f"      (Selected from {len(affected_routes)} total affected candidate pages)")
    elif affected_routes:
        print(f"\n   🎯 Affected routes: {affected_routes}")
    else:
        print(f"\n   ℹ️  No route pages detected in changes. Will scan all routes.")
    
    return {
        "affected_routes": affected_routes,
        "focus_routes": focus_routes,
        "changes": changes,
        "all_changed_files": all_changed
    }


# ---------------------------------------------------------------------------
# Phase 1: Context Builder (Focused Scan)
# ---------------------------------------------------------------------------

async def build_ui_context(project_path: Path, affected_routes: list = None) -> str:
    """
    Build UI context by scanning the project.
    If affected_routes is provided, focus scan on those routes.
    """
    print("\n" + "=" * 60)
    print("🔍 Phase 1: Active Exploration")
    print("=" * 60)
    
    # Step 1: Get project overview
    print("\n📁 Scanning project structure...")
    overview = await get_project_overview_impl(str(project_path))
    tech_stack = overview.get("tech_stack", {})
    print(f"   Framework: {tech_stack.get('framework', 'Unknown')}")
    print(f"   Styling: {tech_stack.get('styling', 'Unknown')}")
    print(f"   Language: {tech_stack.get('language', 'Unknown')}")
    
    # Step 2: Scan routes
    print("\n🗺️  Discovering routes...")
    routes_result = await scan_project_routes_impl(str(project_path))
    routes = routes_result.get("routes", [])
    pages = [r for r in routes if r["type"] == "page"]
    print(f"   Found {len(pages)} pages: {[r['route'] for r in pages]}")
    
    # Step 3: Determine which pages to scan
    if affected_routes:
        # Focus mode: only scan affected routes
        pages_to_scan = [p for p in pages if p["route"] in affected_routes]
        print(f"\n   🎯 Focus mode: Scanning {len(pages_to_scan)} affected pages")
    else:
        # Full mode: scan all pages
        pages_to_scan = pages
        print(f"\n   📋 Full mode: Scanning all {len(pages_to_scan)} pages")
    
    # Step 4: Extract UI elements from relevant pages
    print("\n🔎 Extracting UI elements...")
    page_elements = {}
    for page in pages_to_scan:
        elements = await scan_page_ui_elements_impl(page["file_path"])
        route = page["route"]
        page_elements[route] = elements
        testids = elements.get("elements", {}).get("testids", [])
        print(f"   {route}: {len(testids)} testids")
    
    # Step 5: Compose context document
    context = {
        "project": {
            "root": str(project_path),
            "tech_stack": tech_stack
        },
        "scan_mode": "focused" if affected_routes else "full",
        "affected_routes": affected_routes or [],
        "routes": [{"route": r["route"], "type": r["type"]} for r in routes],
        "ui_surface_map": {}
    }
    
    for route, elements in page_elements.items():
        context["ui_surface_map"][route] = {
            "testids": [e["value"] for e in elements.get("elements", {}).get("testids", [])],
            "components": list(set(e["component"] for e in elements.get("elements", {}).get("components", [])))
        }
    
    return json.dumps(context, ensure_ascii=False, indent=2)


async def generate_plan_with_llm(context: str, change_summary: str) -> str:
    """
    Use LLM to generate a test plan based on the UI context and changes.
    """
    if not HAS_LANGCHAIN:
        return "LangChain not installed. Skipping LLM call."
    
    print("\n" + "=" * 60)
    print("🤖 Phase 2: LLM Plan Generation")
    print("=" * 60)
    
    # Build the LLM
    api_key = os.getenv("OPENAI_API_KEY")
    base_url = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1")
    
    if not api_key:
        return "Error: OPENAI_API_KEY not set in environment."
    
    llm = ChatOpenAI(
        model="gpt-4o",
        temperature=0.2,
        api_key="dummy",  # Using proxy with headers
        base_url=base_url,
        default_headers={"x-auth-key": api_key}
    )
    
    # Compose the prompt
    user_prompt = f"""
## 变更摘要 (由 Git 自动检测)
{change_summary}

## UI 资产清单 (由 Agent 自动扫描生成)
```json
{context}
```

请基于以上变更信息和资产清单，为受影响的功能生成测试方案。
优先测试新增/修改的页面和交互点。
"""
    
    print(f"\n📝 Change Summary: {change_summary}")
    print("\n⏳ Calling LLM...")
    
    try:
        response = await llm.ainvoke([
            SystemMessage(content=SYSTEM_PROMPT),
            HumanMessage(content=user_prompt)
        ])
        return response.content
    except Exception as e:
        return f"LLM Error: {str(e)}"


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

async def main():
    print("\n" + "🚀 " * 20)
    print("PoC: Change-Aware Exploration Agent for UI/UX Testing")
    print("🚀 " * 20 + "\n")
    
    # Phase 0: Detect changes
    change_result = await detect_changes(TARGET_PROJECT)
    affected_routes = change_result.get("affected_routes", [])
    focus_routes = change_result.get("focus_routes", [])
    all_changed_files = change_result.get("all_changed_files", [])
    
    # Build change summary for LLM
    if all_changed_files:
        change_summary = f"检测到 {len(all_changed_files)} 个文件变更"
        if affected_routes:
            change_summary += f"，影响路由: {', '.join(affected_routes)}"
    else:
        change_summary = "未检测到本地变更，执行全量扫描"
    
    # Phase 1: Build context (focused or full)
    # Use focus_routes if available (Smart Sampling), otherwise fallback to all affected_routes
    target_routes = focus_routes if focus_routes else affected_routes
    context = await build_ui_context(TARGET_PROJECT, target_routes if target_routes else None)
    
    print("\n📋 Generated UI Context:")
    print("-" * 40)
    print(context)
    print("-" * 40)
    
    # Phase 2: Generate plan
    if HAS_LANGCHAIN and os.getenv("OPENAI_API_KEY"):
        plan = await generate_plan_with_llm(context, change_summary)
        print("\n📊 Generated Test Plan:")
        print("-" * 40)
        print(plan)
        print("-" * 40)
    else:
        print("\n⚠️  Skipping LLM call (API key not configured or LangChain missing)")
        print("   To enable, set OPENAI_API_KEY in your .env file")
    
    print("\n✅ PoC Complete!")


if __name__ == "__main__":
    asyncio.run(main())
