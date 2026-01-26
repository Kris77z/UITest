"""
Smoke test for Dependency Graph (Component -> Page mapping)
"""
import asyncio
import sys
import os

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from tools.git_tools import build_dependency_graph, get_affected_pages_from_components

async def main():
    # Test on demo-app
    demo_app_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "demo-app")
    demo_app_path = os.path.abspath(demo_app_path)
    
    print(f"🔍 Scanning project: {demo_app_path}")
    print()
    
    # Build dependency graph
    print("📊 Building dependency graph...")
    graph = build_dependency_graph(demo_app_path)
    
    print(f"✅ Graph built! Found {len(graph)} components with page dependencies.")
    print()
    
    # Show sample mappings
    if graph:
        print("--- Sample Component -> Page Mappings ---")
        for component, pages in list(graph.items())[:5]:
            print(f"  📦 {component}")
            for page in pages:
                print(f"      → {page}")
        print()
    
    # Simulate a component change
    print("--- Testing Affected Pages Lookup ---")
    
    # Find a component that has dependencies
    test_component = None
    for comp in graph.keys():
        if 'component' in comp.lower() or 'ui' in comp.lower():
            test_component = comp
            break
    
    if test_component:
        print(f"🧪 Simulating change to: {test_component}")
        result = await get_affected_pages_from_components(demo_app_path, [test_component])
        
        if result["success"]:
            print(f"✅ Affected pages: {result['affected_pages']}")
            print(f"✅ Affected routes: {result['affected_routes']}")
        else:
            print(f"❌ Error: {result.get('error')}")
    else:
        print("⚠️ No component files found for testing. Using first available file.")
        if graph:
            test_file = list(graph.keys())[0]
            result = await get_affected_pages_from_components(demo_app_path, [test_file])
            print(f"  Test file: {test_file}")
            print(f"  Affected routes: {result.get('affected_routes', [])}")

if __name__ == "__main__":
    asyncio.run(main())
