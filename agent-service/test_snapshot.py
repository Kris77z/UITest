#!/usr/bin/env python3
"""
Test script for snapshot.py in a real browser.

Usage:
    cd agent-service
    python3 test_snapshot.py [url]
    
Default URL: http://localhost:3002 (demo-app)
"""

import asyncio
import sys
import json
from playwright.async_api import async_playwright


async def test_snapshot(url: str = "http://localhost:3002"):
    """Test the snapshot module with a real browser."""
    
    print(f"\n{'='*60}")
    print(f"🧪 Snapshot 测试")
    print(f"{'='*60}")
    print(f"目标 URL: {url}")
    
    async with async_playwright() as p:
        print("\n📦 启动浏览器...")
        browser = await p.chromium.launch(
            headless=False,
            args=["--no-proxy-server"]
        )
        
        page = await browser.new_page()
        
        print(f"🌐 导航到 {url}...")
        try:
            await page.goto(url, timeout=30000)
            await page.wait_for_load_state("networkidle")
        except Exception as e:
            print(f"❌ 导航失败: {e}")
            print("💡 请确保目标服务已启动")
            await browser.close()
            return
        
        print(f"✅ 页面加载完成: {await page.title()}")
        
        # Test 1: Playwright ariaSnapshot (raw)
        print(f"\n{'─'*40}")
        print("📊 测试 1: Playwright ariaSnapshot (原始)")
        print(f"{'─'*40}")
        
        try:
            aria_tree = await page.locator(":root").aria_snapshot()
            print(f"ARIA 树长度: {len(aria_tree)} 字符")
            print(f"前 500 字符:\n{aria_tree[:500]}...")
        except Exception as e:
            print(f"❌ ariaSnapshot 失败: {e}")
            await browser.close()
            return
        
        # Test 2: Our snapshot module
        print(f"\n{'─'*40}")
        print("📊 测试 2: 我们的 snapshot.py (增强版)")
        print(f"{'─'*40}")
        
        from tools.snapshot import get_enhanced_snapshot, SnapshotOptions, get_snapshot_stats, refs_to_dict
        
        # Full tree
        snapshot = await get_enhanced_snapshot(page)
        stats = get_snapshot_stats(snapshot.tree, snapshot.refs)
        print(f"\n[完整树]")
        print(f"  行数: {stats['lines']}")
        print(f"  字符: {stats['chars']}")
        print(f"  Refs: {stats['refs']}")
        print(f"  交互元素: {stats['interactive']}")
        
        # Interactive only
        snapshot_i = await get_enhanced_snapshot(page, SnapshotOptions(interactive=True))
        stats_i = get_snapshot_stats(snapshot_i.tree, snapshot_i.refs)
        print(f"\n[仅交互元素]")
        print(f"  行数: {stats_i['lines']}")
        print(f"  字符: {stats_i['chars']}")
        print(f"  Refs: {stats_i['refs']}")
        print(f"  交互元素: {stats_i['interactive']}")
        
        # Show tree
        print(f"\n{'─'*40}")
        print("🌳 交互元素树:")
        print(f"{'─'*40}")
        print(snapshot_i.tree)
        
        # Show RefMap
        print(f"\n{'─'*40}")
        print("🗺️ RefMap (前 10 个):")
        print(f"{'─'*40}")
        refs_dict = refs_to_dict(snapshot_i.refs)
        for i, (ref_id, info) in enumerate(refs_dict.items()):
            if i >= 10:
                print(f"  ... 还有 {len(refs_dict) - 10} 个")
                break
            print(f"  {ref_id}: {info['role']} \"{info.get('name', '')}\"")
            print(f"       → {info['selector']}")
        
        # Test 3: Tool integration
        print(f"\n{'─'*40}")
        print("📊 测试 3: retrieval_tools 集成")
        print(f"{'─'*40}")
        
        from tools.retrieval_tools import set_active_page, execute_tool
        
        set_active_page(page)
        result = await execute_tool('get_page_snapshot', {'interactive_only': True})
        
        if 'error' in result:
            print(f"❌ 工具调用失败: {result['error']}")
        else:
            print(f"✅ 工具调用成功!")
            print(f"  tree 长度: {len(result['tree'])} 字符")
            print(f"  refs 数量: {len(result['refs'])}")
            print(f"  stats: {result['stats']}")
        
        # Cleanup
        print(f"\n{'='*60}")
        print("✅ 所有测试完成!")
        print(f"{'='*60}")
        
        input("\n按 Enter 关闭浏览器...")
        await browser.close()


if __name__ == "__main__":
    url = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3002"
    asyncio.run(test_snapshot(url))
