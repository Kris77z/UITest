"""
Virtual fixture discovery for projects without Storybook/Cosmos.

Outputs llm_index/project_structure.json with route->component/testid hints
to serve as "virtual anchors" for planning.
"""
from __future__ import annotations

import asyncio
import json
from pathlib import Path
from typing import Dict, List

if __name__ == "__main__":
    import sys
    sys.path.append(str(Path(__file__).resolve().parents[1]))  # Add agent-service root to path

from tools.codebase_indexer import (
    scan_project_routes_impl,
    scan_page_ui_elements_impl,
    get_project_overview_impl,
)


def build_structure_map(
    project_root: str,
    routes: List[Dict],
    ui_surface_map: Dict[str, Dict],
    tech_stack: Dict,
    output_path: str = "llm_index/project_structure.json",
) -> Dict:
    """
    Persist a lightweight project_structure.json based on pre-scanned routes/UI elements.
    """
    root = Path(project_root).resolve()
    entries = []
    for route in routes:
        if not isinstance(route, dict):
            continue
        rt = route.get("route", "")
        ui = ui_surface_map.get(rt, {})
        entries.append({
            "route": rt,
            "file_path": str(Path(route.get("file_path", "")).resolve().relative_to(root)) if route.get("file_path") else "",
            "type": route.get("type", ""),
            "testids": ui.get("testids", [])[:50],
            "components": ui.get("components", [])[:50],
            "aria_labels": ui.get("aria_labels", [])[:30],
            "roles": ui.get("roles", [])[:30],
        })

    data = {
        "project_root": str(root),
        "tech_stack": tech_stack,
        "routes": entries,
        "total_routes": len([r for r in entries if r.get("type") == "page"]),
    }

    out_path = root / output_path
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return data


async def scan_project_structure_async(project_root: str, output_path: str = "llm_index/project_structure.json") -> Dict:
    """
    End-to-end scan to build virtual anchors (routes + UI hints) for planning.
    """
    overview = await get_project_overview_impl(project_root)
    tech_stack = overview.get("tech_stack", {})

    routes_result = await scan_project_routes_impl(project_root)
    routes = routes_result.get("routes", []) or []

    ui_surface_map: Dict[str, Dict] = {}
    for route in routes:
        file_path = route.get("file_path")
        if not file_path:
            continue
        page_scan = await scan_page_ui_elements_impl(file_path)
        elements = page_scan.get("elements", {}) or {}
        ui_surface_map[route.get("route", "")] = {
            "testids": [e["value"] for e in elements.get("testids", [])][:100],
            "aria_labels": [e["value"] for e in elements.get("aria_labels", [])][:50],
            "roles": [e["value"] for e in elements.get("roles", [])][:50],
            "components": list({e["component"] for e in elements.get("components", [])})[:100],
        }

    return build_structure_map(project_root, routes, ui_surface_map, tech_stack, output_path=output_path)


def scan_project_structure(project_root: str, output_path: str = "llm_index/project_structure.json") -> Dict:
    """
    Synchronous wrapper for CLI usage.
    """
    return asyncio.run(scan_project_structure_async(project_root, output_path=output_path))


if __name__ == "__main__":
    project = Path(__file__).resolve().parents[1]
    result = scan_project_structure(str(project))
    print(json.dumps(result, ensure_ascii=False, indent=2))
