import json
import os
import re
from typing import Any, Dict, List, Optional


FRONT_MATTER_BOUNDARY = "---"


def _parse_front_matter(lines: List[str]) -> Dict[str, str]:
    data: Dict[str, str] = {}
    for line in lines:
        if ":" not in line:
            continue
        key, value = line.split(":", 1)
        data[key.strip()] = value.strip().strip('"').strip("'")
    return data


def _extract_section(lines: List[str], heading: str) -> List[str]:
    captured: List[str] = []
    in_section = False
    for line in lines:
        if line.startswith("## "):
            in_section = line.strip() == f"## {heading}"
            continue
        if in_section:
            if line.startswith("## "):
                break
            captured.append(line.rstrip())
    return captured


def _parse_key_elements(lines: List[str]) -> List[Dict[str, str]]:
    items: List[Dict[str, str]] = []
    for line in lines:
        line = line.strip()
        if not line.startswith("- "):
            continue
        match = re.search(r'data-testid="([^"]+)"', line)
        if match:
            test_id = match.group(1)
            desc = line.split(":", 1)[1].strip() if ":" in line else ""
            items.append({"testId": test_id, "description": desc})
    return items


def _load_markdown(path: str) -> Dict[str, Any]:
    with open(path, "r", encoding="utf-8") as handle:
        raw = handle.read()
    parts = raw.split(FRONT_MATTER_BOUNDARY)
    front_matter = {}
    body = raw
    if len(parts) >= 3:
        front_matter = _parse_front_matter(parts[1].strip().splitlines())
        body = FRONT_MATTER_BOUNDARY.join(parts[2:]).lstrip()
    lines = body.splitlines()
    key_elements = _parse_key_elements(_extract_section(lines, "关键元素"))
    return {
        "front_matter": front_matter,
        "key_elements": key_elements,
    }


def _load_docs(dir_path: str) -> List[Dict[str, Any]]:
    items: List[Dict[str, Any]] = []
    if not os.path.isdir(dir_path):
        return items
    for filename in os.listdir(dir_path):
        if not filename.endswith(".md"):
            continue
        path = os.path.join(dir_path, filename)
        data = _load_markdown(path)
        items.append({"filename": filename, **data})
    return items


def build_llm_index(base_dir: Optional[str] = None) -> Dict[str, Any]:
    project_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    docs_dir = base_dir or os.path.join(project_root, "llm-docs")
    pages_dir = os.path.join(docs_dir, "pages")
    components_dir = os.path.join(docs_dir, "components")
    flows_dir = os.path.join(docs_dir, "flows")

    routes: List[Dict[str, str]] = []
    selector_hints: List[Dict[str, str]] = []
    page_surface: List[Dict[str, Any]] = []
    component_catalog: List[Dict[str, Any]] = []
    flow_catalog: List[Dict[str, Any]] = []

    if not os.path.isdir(docs_dir):
        return {
            "routes": routes,
            "selectorHints": selector_hints,
            "pageSurface": page_surface,
            "componentCatalog": component_catalog,
            "flowCatalog": flow_catalog,
        }

    for item in _load_docs(pages_dir):
        front = item["front_matter"]
        route = front.get("route")
        title = front.get("title", item["filename"].replace(".md", ""))
        source = front.get("source", "")
        primary_flow = front.get("primary_flow", "")

        if route:
            routes.append({"route": route, "title": title, "source": source})

        if item["key_elements"]:
            for element in item["key_elements"]:
                selector_hints.append({
                    "route": route or "",
                    "testId": element["testId"],
                    "description": element["description"],
                })

        page_surface.append({
            "route": route or "",
            "title": title,
            "primaryFlow": primary_flow,
            "elements": item["key_elements"],
        })

    for item in _load_docs(components_dir):
        front = item["front_matter"]
        component_catalog.append({
            "name": front.get("name", item["filename"].replace(".md", "")),
            "source": front.get("source", ""),
            "props": front.get("props", ""),
            "elements": item["key_elements"],
        })

    for item in _load_docs(flows_dir):
        front = item["front_matter"]
        flow_catalog.append({
            "name": front.get("name", item["filename"].replace(".md", "")),
            "summary": front.get("summary", ""),
            "route": front.get("route", ""),
            "elements": item["key_elements"],
        })

    return {
        "routes": routes,
        "selectorHints": selector_hints,
        "pageSurface": page_surface,
        "componentCatalog": component_catalog,
        "flowCatalog": flow_catalog,
    }


def build_llm_index_json() -> str:
    return json.dumps(build_llm_index(), ensure_ascii=True, indent=2)
