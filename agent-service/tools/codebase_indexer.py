"""
Codebase Indexer Tools for UI/UX Testing Agent.

These tools provide "Active Exploration" capabilities, allowing the LLM Agent
to autonomously scan and understand a target project's UI structure without
requiring users to write documentation.

Designed for use with claude-agent-sdk's @tool decorator pattern.
"""

import os
import re
import json
from pathlib import Path
from typing import Any, Dict, List, Optional

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

# Directories to always ignore during scanning
IGNORE_DIRS = {
    "node_modules", ".git", ".next", "dist", "build", "__pycache__",
    ".venv", "venv", ".cache", "coverage", ".turbo", ".vercel",
    ".output", ".nuxt", ".svelte-kit", "out"
}

# File extensions relevant for UI/UX testing
UI_EXTENSIONS = {".tsx", ".jsx", ".vue", ".svelte"}

# Patterns for extracting UI elements
TESTID_PATTERN = re.compile(r'data-testid=["\']([^"\']+)["\']')
ARIA_LABEL_PATTERN = re.compile(r'aria-label=["\']([^"\']+)["\']')
ROLE_PATTERN = re.compile(r'role=["\']([^"\']+)["\']')
# Match any tag starting with Uppercase letter (React Component convention)
COMPONENT_PATTERN = re.compile(r'<([A-Z][a-zA-Z0-9]*)')


# ---------------------------------------------------------------------------
# Core Scanning Functions
# ---------------------------------------------------------------------------

def _is_ignored(path: Path) -> bool:
    """Check if a path should be ignored."""
    return any(part in IGNORE_DIRS for part in path.parts)


def _find_routes_nextjs_app_router(app_dir: Path) -> List[Dict[str, str]]:
    """
    Scan Next.js App Router structure to extract routes.
    Returns list of {route, file_path, type} dicts.
    """
    routes = []
    
    if not app_dir.exists():
        return routes
    
    for page_file in app_dir.rglob("page.tsx"):
        if _is_ignored(page_file):
            continue
        
        # Convert file path to route
        relative = page_file.relative_to(app_dir)
        route_parts = list(relative.parts[:-1])  # Remove 'page.tsx'
        
        # Handle dynamic routes
        route = "/" + "/".join(
            f":{p[1:-1]}" if p.startswith("[") and p.endswith("]") else p
            for p in route_parts
        )
        route = route if route != "/" else "/"
        
        routes.append({
            "route": route,
            "file_path": str(page_file),
            "type": "page"
        })
    
    # Also look for layout files
    for layout_file in app_dir.rglob("layout.tsx"):
        if _is_ignored(layout_file):
            continue
        relative = layout_file.relative_to(app_dir)
        route_parts = list(relative.parts[:-1])
        route = "/" + "/".join(route_parts) if route_parts else "/"
        routes.append({
            "route": route,
            "file_path": str(layout_file),
            "type": "layout"
        })
    
    return routes


def _find_routes_nextjs_pages_router(pages_dir: Path) -> List[Dict[str, str]]:
    """
    Scan Next.js Pages Router structure to extract routes.
    """
    routes = []
    
    if not pages_dir.exists():
        return routes
    
    for tsx_file in pages_dir.rglob("*.tsx"):
        if _is_ignored(tsx_file):
            continue
        if tsx_file.name.startswith("_"):  # Skip _app.tsx, _document.tsx
            continue
        
        relative = tsx_file.relative_to(pages_dir)
        route_parts = list(relative.parts)
        route_parts[-1] = route_parts[-1].replace(".tsx", "")
        
        if route_parts[-1] == "index":
            route_parts = route_parts[:-1]
        
        route = "/" + "/".join(
            f":{p[1:-1]}" if p.startswith("[") and p.endswith("]") else p
            for p in route_parts
        )
        route = route if route else "/"
        
        routes.append({
            "route": route,
            "file_path": str(tsx_file),
            "type": "page"
        })
    
    return routes


def _extract_ui_elements(file_path: Path) -> List[Dict[str, Any]]:
    """
    Extract testable UI elements from a single file.
    Returns list of elements with their selectors and approximate line numbers.
    """
    elements = []
    
    try:
        content = file_path.read_text(encoding="utf-8")
    except Exception:
        return elements
    
    lines = content.split("\n")
    
    for line_num, line in enumerate(lines, start=1):
        # Extract data-testid
        for match in TESTID_PATTERN.finditer(line):
            elements.append({
                "type": "testid",
                "selector": f'[data-testid="{match.group(1)}"]',
                "value": match.group(1),
                "line": line_num
            })
        
        # Extract aria-label
        for match in ARIA_LABEL_PATTERN.finditer(line):
            elements.append({
                "type": "aria-label",
                "selector": f'[aria-label="{match.group(1)}"]',
                "value": match.group(1),
                "line": line_num
            })
        
        # Extract role
        for match in ROLE_PATTERN.finditer(line):
            elements.append({
                "type": "role",
                "selector": f'[role="{match.group(1)}"]',
                "value": match.group(1),
                "line": line_num
            })
        
        # Extract common UI components
        for match in COMPONENT_PATTERN.finditer(line):
            elements.append({
                "type": "component",
                "component": match.group(1),
                "line": line_num
            })
    
    return elements


def _detect_tech_stack(project_root: Path) -> Dict[str, Any]:
    """
    Detect the project's technology stack by reading config files.
    """
    stack = {
        "framework": None,
        "styling": None,
        "language": None,
        "ui_library": None
    }
    
    package_json_path = project_root / "package.json"
    if package_json_path.exists():
        try:
            pkg = json.loads(package_json_path.read_text(encoding="utf-8"))
            deps = {**pkg.get("dependencies", {}), **pkg.get("devDependencies", {})}
            
            # Detect framework
            if "next" in deps:
                stack["framework"] = "Next.js"
            elif "react" in deps:
                stack["framework"] = "React"
            elif "vue" in deps:
                stack["framework"] = "Vue"
            elif "svelte" in deps:
                stack["framework"] = "Svelte"
            
            # Detect styling
            if "tailwindcss" in deps:
                stack["styling"] = "Tailwind CSS"
            elif "styled-components" in deps:
                stack["styling"] = "Styled Components"
            elif "@emotion/react" in deps:
                stack["styling"] = "Emotion"
            
            # Detect UI libraries
            if "@radix-ui/react-dialog" in deps or any(k.startswith("@radix-ui") for k in deps):
                stack["ui_library"] = "Radix UI (likely shadcn/ui)"
            elif "@chakra-ui/react" in deps:
                stack["ui_library"] = "Chakra UI"
            elif "@mantine/core" in deps:
                stack["ui_library"] = "Mantine"
            elif "antd" in deps:
                stack["ui_library"] = "Ant Design"
        except Exception:
            pass
    
    # Detect TypeScript
    if (project_root / "tsconfig.json").exists():
        stack["language"] = "TypeScript"
    else:
        stack["language"] = "JavaScript"
    
    return stack


# ---------------------------------------------------------------------------
# Tool Implementations (claude-agent-sdk compatible)
# ---------------------------------------------------------------------------

async def scan_project_routes_impl(project_path: str) -> Dict[str, Any]:
    """
    Scan a project directory to discover all UI routes.
    
    Args:
        project_path: Absolute or relative path to the project root.
        
    Returns:
        Dictionary containing routes and detected framework.
    """
    root = Path(project_path).resolve()
    routes = []
    
    # Try Next.js App Router first (app/ directory)
    app_dir = root / "app"
    src_app_dir = root / "src" / "app"
    
    if app_dir.exists():
        routes.extend(_find_routes_nextjs_app_router(app_dir))
    elif src_app_dir.exists():
        routes.extend(_find_routes_nextjs_app_router(src_app_dir))
    
    # Try Next.js Pages Router (pages/ directory)
    pages_dir = root / "pages"
    src_pages_dir = root / "src" / "pages"
    
    if pages_dir.exists():
        routes.extend(_find_routes_nextjs_pages_router(pages_dir))
    elif src_pages_dir.exists():
        routes.extend(_find_routes_nextjs_pages_router(src_pages_dir))
    
    # Detect tech stack
    stack = _detect_tech_stack(root)
    
    return {
        "project_root": str(root),
        "tech_stack": stack,
        "routes": routes,
        "total_routes": len([r for r in routes if r["type"] == "page"])
    }


async def scan_page_ui_elements_impl(file_path: str) -> Dict[str, Any]:
    """
    Scan a specific page/component file for testable UI elements.
    
    Args:
        file_path: Path to the file to scan.
        
    Returns:
        Dictionary containing extracted UI elements.
    """
    path = Path(file_path).resolve()
    
    if not path.exists():
        return {"error": f"File not found: {file_path}"}
    
    if path.suffix not in UI_EXTENSIONS:
        return {"error": f"Unsupported file type: {path.suffix}. Expected: {UI_EXTENSIONS}"}
    
    elements = _extract_ui_elements(path)
    
    # Group by type for easier consumption
    grouped = {
        "testids": [e for e in elements if e["type"] == "testid"],
        "aria_labels": [e for e in elements if e["type"] == "aria-label"],
        "roles": [e for e in elements if e["type"] == "role"],
        "components": [e for e in elements if e["type"] == "component"]
    }
    
    return {
        "file_path": str(path),
        "total_elements": len(elements),
        "elements": grouped
    }


async def read_file_snippet_impl(file_path: str, lines: int = 50) -> Dict[str, Any]:
    """
    Read the first N lines of a file for context.
    
    Args:
        file_path: Path to the file to read.
        lines: Number of lines to read (default: 50, max: 200).
        
    Returns:
        Dictionary containing file content snippet.
    """
    path = Path(file_path).resolve()
    lines = min(lines, 200)  # Cap at 200 lines
    
    if not path.exists():
        return {"error": f"File not found: {file_path}"}
    
    try:
        content_lines = path.read_text(encoding="utf-8").split("\n")[:lines]
        return {
            "file_path": str(path),
            "lines_read": len(content_lines),
            "total_lines": len(path.read_text(encoding="utf-8").split("\n")),
            "content": "\n".join(content_lines)
        }
    except Exception as e:
        return {"error": str(e)}


async def get_project_overview_impl(project_path: str) -> Dict[str, Any]:
    """
    Get a high-level overview of the project structure.
    
    Args:
        project_path: Path to the project root.
        
    Returns:
        Dictionary containing project overview.
    """
    root = Path(project_path).resolve()
    
    if not root.exists():
        return {"error": f"Project not found: {project_path}"}
    
    stack = _detect_tech_stack(root)
    
    # Build file tree (limited depth)
    tree = []
    for item in sorted(root.iterdir()):
        if item.name.startswith(".") or item.name in IGNORE_DIRS:
            continue
        
        if item.is_dir():
            # Count children
            try:
                children = len([f for f in item.iterdir() if not f.name.startswith(".")])
            except PermissionError:
                children = 0
            tree.append({"name": item.name, "type": "directory", "children": children})
        else:
            tree.append({"name": item.name, "type": "file", "size": item.stat().st_size})
    
    return {
        "project_root": str(root),
        "tech_stack": stack,
        "structure": tree
    }


# ---------------------------------------------------------------------------
# SDK Tool Wrapper (for use with claude-agent-sdk @tool decorator)
# ---------------------------------------------------------------------------

def _to_tool_response(data: Dict[str, Any]) -> Dict[str, Any]:
    """Convert implementation response to MCP tool response format."""
    return {
        "content": [{"type": "text", "text": json.dumps(data, ensure_ascii=False, indent=2)}]
    }


# These functions are designed to be used directly with @tool decorator
# from claude_agent_sdk if installed, otherwise they work as standalone async functions.

try:
    from claude_agent_sdk import tool, create_sdk_mcp_server

    @tool("scan_project_routes", "Scan project directory to discover all UI routes (pages, layouts)", {"project_path": str})
    async def scan_project_routes(args: Dict[str, Any]) -> Dict[str, Any]:
        result = await scan_project_routes_impl(args["project_path"])
        return _to_tool_response(result)

    @tool("scan_page_ui_elements", "Scan a page/component file for testable UI elements (data-testid, aria-label, roles)", {"file_path": str})
    async def scan_page_ui_elements(args: Dict[str, Any]) -> Dict[str, Any]:
        result = await scan_page_ui_elements_impl(args["file_path"])
        return _to_tool_response(result)

    @tool("read_file_snippet", "Read the first N lines of a file for context", {"file_path": str, "lines": int})
    async def read_file_snippet(args: Dict[str, Any]) -> Dict[str, Any]:
        result = await read_file_snippet_impl(args["file_path"], args.get("lines", 50))
        return _to_tool_response(result)

    @tool("get_project_overview", "Get high-level project structure and tech stack detection", {"project_path": str})
    async def get_project_overview(args: Dict[str, Any]) -> Dict[str, Any]:
        result = await get_project_overview_impl(args["project_path"])
        return _to_tool_response(result)

    def create_codebase_indexer_server():
        """Create an MCP server with all codebase indexer tools."""
        return create_sdk_mcp_server(
            name="codebase_indexer",
            version="1.0.0",
            tools=[
                scan_project_routes,
                scan_page_ui_elements,
                read_file_snippet,
                get_project_overview
            ]
        )

except ImportError:
    # Fallback: SDK not installed, expose raw implementations
    scan_project_routes = scan_project_routes_impl
    scan_page_ui_elements = scan_page_ui_elements_impl
    read_file_snippet = read_file_snippet_impl
    get_project_overview = get_project_overview_impl

    def create_codebase_indexer_server():
        raise ImportError("claude-agent-sdk is required. Install with: pip install claude-agent-sdk")


# ---------------------------------------------------------------------------
# CLI Test Entry Point
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import asyncio
    import sys
    
    async def test():
        # Test with demo-app
        demo_app_path = Path(__file__).parent.parent.parent / "demo-app"
        
        print("=" * 60)
        print("Testing Codebase Indexer Tools")
        print("=" * 60)
        
        print("\n1. Project Overview:")
        overview = await get_project_overview_impl(str(demo_app_path))
        print(json.dumps(overview, indent=2, ensure_ascii=False))
        
        print("\n2. Route Scan:")
        routes = await scan_project_routes_impl(str(demo_app_path))
        print(json.dumps(routes, indent=2, ensure_ascii=False))
        
        if routes.get("routes"):
            first_page = next((r for r in routes["routes"] if r["type"] == "page"), None)
            if first_page:
                print(f"\n3. UI Elements in {first_page['route']}:")
                elements = await scan_page_ui_elements_impl(first_page["file_path"])
                print(json.dumps(elements, indent=2, ensure_ascii=False))
    
    asyncio.run(test())
