"""
Tool-Based Retrieval for UI Context

Implements the Agentic RAG pattern where LLM requests specific context on-demand
instead of receiving all context upfront. This significantly reduces token consumption
for large projects.

Inspired by: claude-agent-sdk-python's @tool decorator pattern

Usage:
    1. Send only route_index to LLM initially
    2. LLM calls get_page_ui_details/get_file_content when needed
    3. System returns specific context on-demand
"""

from dataclasses import dataclass
from typing import Any, Callable, Awaitable, Dict, List, Optional
import json
import os
import threading
import threading

from tools.codebase_indexer import scan_page_ui_elements_impl

# =============================================================================
# Tool Definition Infrastructure (inspired by claude-agent-sdk)
# =============================================================================

@dataclass
class ToolDefinition:
    """Definition for a retrieval tool."""
    name: str
    description: str
    parameters: Dict[str, Any]  # JSON Schema format
    handler: Callable[[Dict[str, Any]], Awaitable[Dict[str, Any]]]


def retrieval_tool(
    name: str, 
    description: str, 
    parameters: Dict[str, Any]
) -> Callable[[Callable], ToolDefinition]:
    """
    Decorator for defining retrieval tools.
    
    Similar to claude-agent-sdk's @tool decorator but optimized for
    our UI context retrieval use case.
    
    Example:
        @retrieval_tool(
            "get_page_ui_details",
            "Get UI elements for a specific page route",
            {"route": {"type": "string", "description": "Page route like /dashboard"}}
        )
        async def get_page_ui_details(args):
            return {"testids": [...], "components": [...]}
    """
    def decorator(handler: Callable[[Dict[str, Any]], Awaitable[Dict[str, Any]]]) -> ToolDefinition:
        return ToolDefinition(
            name=name,
            description=description,
            parameters={
                "type": "object",
                "properties": parameters,
                "required": list(parameters.keys())
            },
            handler=handler
        )
    return decorator


# =============================================================================
# Context Store (holds the full context, serves on-demand)
# =============================================================================

class UIContextStore:
    """
    Stores the full UI context and serves it on-demand via tools.
    
    Instead of dumping everything into the prompt, we:
    1. Store the full ui_surface_map here
    2. Return only a lightweight index to the LLM
    3. Serve detailed context when LLM calls our tools
    """
    
    def __init__(self):
        self.ui_surface_map: Dict[str, Dict] = {}
        self.routes: List[Dict] = []
        self.tech_stack: Dict = {}
        self.file_cache: Dict[str, str] = {}  # path -> content
        self.project_path: Optional[str] = None
        self.base_ref: Optional[str] = None
        self.fixtures_map: Dict[str, Any] = {}
        self.structure_map: Dict[str, Any] = {}
    
    def load(
        self, 
        ui_surface_map: Dict[str, Dict],
        routes: List[Dict],
        tech_stack: Dict,
        project_path: str,
        base_ref: Optional[str] = None,
        fixtures_map: Optional[Dict[str, Any]] = None,
        structure_map: Optional[Dict[str, Any]] = None,
    ):
        """Load full context into the store."""
        self.ui_surface_map = ui_surface_map
        self.routes = routes
        self.tech_stack = tech_stack
        self.project_path = project_path
        self.base_ref = base_ref
        self.fixtures_map = fixtures_map or {}
        self.structure_map = structure_map or {}
    
    def get_route_index(self, only_routes: Optional[List[str]] = None) -> Dict[str, Any]:
        """
        Generate a lightweight index for initial LLM prompt.
        
        This replaces the full ui_surface_map dump with a summary that's
        ~10x smaller in token count.
        """
        index = {}
        target_routes = set(only_routes) if only_routes else None
        for route, data in self.ui_surface_map.items():
            if target_routes and route not in target_routes:
                continue
            testids = data.get("testids", [])
            components = data.get("components", [])
            index[route] = {
                "testid_count": len(testids),
                "component_count": len(components),
                # Semantic hints (helps LLM understand what's on the page)
                "has_forms": any(
                    any(kw in tid.lower() for kw in ["input", "form", "field", "submit"])
                    for tid in testids
                ),
                "has_auth": any(
                    any(kw in tid.lower() for kw in ["login", "auth", "password", "email"])
                    for tid in testids
                ),
                "has_navigation": any(
                    any(kw in tid.lower() for kw in ["nav", "menu", "sidebar", "header"])
                    for tid in testids
                ),
                "has_data_display": any(
                    any(kw in tid.lower() for kw in ["table", "list", "card", "chart", "grid"])
                    for tid in testids
                ),
            }
        return index
    
    def get_initial_context(self, affected_routes: List[str] = None) -> Dict[str, Any]:
        """
        Generate the lightweight initial context to send to LLM.
        
        This is what replaces the full UI_SURFACE_MAP dump.
        """
        # Handle routes that could be List[str] or List[Dict]
        all_routes_full = []
        for r in self.routes:
            if isinstance(r, dict):
                all_routes_full.append(r.get("route", str(r)))
            else:
                all_routes_full.append(str(r))

        # Dedupe while preserving order
        seen_routes = set()
        all_routes_unique = []
        for rt in all_routes_full:
            if rt in seen_routes:
                continue
            seen_routes.add(rt)
            all_routes_unique.append(rt)

        # Limit exposure to avoid token bloat
        MAX_ROUTES_SAMPLE = 10
        all_routes = all_routes_unique[:MAX_ROUTES_SAMPLE]
        
        route_index = self.get_route_index(only_routes=affected_routes)

        fixtures_summary: Dict[str, Any] = {}
        if self.fixtures_map:
            storybook_items = self.fixtures_map.get("storybook", {}).get("components", []) or []
            cosmos_items = self.fixtures_map.get("react_cosmos", {}).get("fixtures", []) or []
            frameworks = self.fixtures_map.get("frameworks", [])
            samples = []
            for item in storybook_items[:3]:
                url = item.get("url")
                if url:
                    samples.append(url)
            for item in cosmos_items[:3]:
                url = item.get("playground_url")
                if url:
                    samples.append(url)
            fixtures_summary = {
                "frameworks": frameworks,
                "storybook_count": len(storybook_items),
                "react_cosmos_count": len(cosmos_items),
                "sample_urls": samples,
                "map_path": "llm_index/fixtures_map.json",
            }

        structure_summary: Dict[str, Any] = {}
        if self.structure_map:
            routes_data = self.structure_map.get("routes", []) or []
            structure_summary = {
                "route_count": len(routes_data),
                "sample": [
                    {
                        "route": r.get("route"),
                        "file": r.get("file_path"),
                        "testids": (r.get("testids") or [])[:3],
                        "components": (r.get("components") or [])[:3],
                    }
                    for r in routes_data[:3]
                    if isinstance(r, dict)
                ],
                "map_path": "llm_index/project_structure.json",
            }

        return {
            "project": {"tech_stack": self.tech_stack},
            "route_index": route_index,
            "all_routes": all_routes,
            "route_count": len(all_routes_unique),
            "affected_routes": affected_routes or [],
            "git": {"base_ref": self.base_ref},
            "fixtures": fixtures_summary,
            "structure": structure_summary,
            "available_tools": [
                "get_page_ui_details(route) - Get full UI elements for a page",
                "get_file_content(path) - Read a source file",
                "list_page_files(route) - List source files for a page route",
                "get_change_details(file_path) - Get git diff and analysis for a file",
                "get_story_url(component_path) - Lookup Storybook URL/id from story_map.json",
                "list_fixtures(framework?, limit?) - List Storybook/React Cosmos fixtures with preview URLs",
                "list_structure_routes(prefix?, limit?) - List discovered routes/components from AST scan",
                "run_axe_check() - Run axe-core on current page (requires active page)",
            ],
            "_note": "Use the tools above to retrieve detailed context for specific pages as needed.",
        }


# Global store instance
_context_store = UIContextStore()
_story_map_cache: Dict[str, Dict] = {}
_story_map_lock = threading.Lock()


# =============================================================================
# Tool Implementations
# =============================================================================

@retrieval_tool(
    "get_page_ui_details",
    "Get detailed UI elements (testids, aria-labels, roles, components) for a specific page route. Use this when you need to understand what elements are on a page for test generation.",
    {
        "route": {
            "type": "string", 
            "description": "The page route to retrieve, e.g., '/dashboard' or '/projects'"
        }
    }
)
async def get_page_ui_details(args: Dict[str, Any]) -> Dict[str, Any]:
    """Handler for get_page_ui_details tool."""
    route = args.get("route", "")

    # Resolve stored data or lazily scan if missing
    route_key = route
    data = _context_store.ui_surface_map.get(route_key)

    if data is None:
        # Fuzzy match existing cache first
        matches = [r for r in _context_store.ui_surface_map.keys() if route in r or r in route]
        if matches:
            route_key = matches[0]
            data = _context_store.ui_surface_map.get(route_key)

    if data is None:
        # Lazy scanning: locate the page file from routes list and scan on-demand
        candidates = [r for r in _context_store.routes if isinstance(r, dict)]
        route_info = next((r for r in candidates if r.get("route") == route), None)
        if not route_info:
            route_info = next((r for r in candidates if route in str(r.get("route", "")) or str(r.get("route", "")) in route), None)

        if not route_info:
            return {
                "error": f"Route '{route}' not found. Available routes: {list(_context_store.ui_surface_map.keys())[:10]}"
            }

        file_path = route_info.get("file_path")
        if not file_path:
            return {"error": f"Route '{route_info.get('route', route)}' missing file_path for scanning"}

        scan_result = await scan_page_ui_elements_impl(file_path)
        if scan_result.get("error"):
            return scan_result

        elements = scan_result.get("elements", {}) or {}
        data = {
            "testids": [e["value"] for e in elements.get("testids", [])][:100],
            "aria_labels": [e["value"] for e in elements.get("aria_labels", [])][:50],
            "roles": [e["value"] for e in elements.get("roles", [])][:50],
            "components": list({e["component"] for e in elements.get("components", [])})[:100],
        }

        route_key = route_info.get("route", route)
        _context_store.ui_surface_map[route_key] = data

    return {
        "route": route_key,
        "testids": data.get("testids", []),
        "aria_labels": data.get("aria_labels", []),
        "roles": data.get("roles", []),
        "components": data.get("components", []),
    }


@retrieval_tool(
    "get_file_content",
    "Read the source code of a specific file. Use this when you need to understand the implementation details of a component or page.",
    {
        "path": {
            "type": "string",
            "description": "Relative path to the file from project root, e.g., 'src/app/dashboard/page.tsx'"
        }
    }
)
async def get_file_content(args: Dict[str, Any]) -> Dict[str, Any]:
    """Handler for get_file_content tool."""
    import os
    
    path = args.get("path", "")
    
    if not _context_store.project_path:
        return {"error": "Project path not configured"}
    
    full_path = os.path.join(_context_store.project_path, path)
    
    if not os.path.exists(full_path):
        return {"error": f"File not found: {path}"}
    
    # Security: ensure path is within project
    real_project = os.path.realpath(_context_store.project_path)
    real_file = os.path.realpath(full_path)
    if not real_file.startswith(real_project):
        return {"error": "Access denied: path outside project"}
    
    try:
        with open(full_path, "r", encoding="utf-8") as f:
            content = f.read()
        
        # Truncate if too large (prevent token explosion)
        MAX_CHARS = 8000
        if len(content) > MAX_CHARS:
            content = content[:MAX_CHARS] + f"\n\n... [Truncated, showing first {MAX_CHARS} chars of {len(content)} total]"
        
        return {
            "path": path,
            "content": content,
            "size_bytes": len(content)
        }
    except Exception as e:
        return {"error": str(e)}


@retrieval_tool(
    "list_page_files",
    "List all source files associated with a page route. Useful for finding components and related files to inspect.",
    {
        "route": {
            "type": "string",
            "description": "The page route, e.g., '/dashboard'"
        }
    }
)
async def list_page_files(args: Dict[str, Any]) -> Dict[str, Any]:
    """Handler for list_page_files tool."""
    route = args.get("route", "")
    
    # Find matching route in routes list
    matching = [r for r in _context_store.routes if r.get("route") == route]
    
    if not matching:
        return {"error": f"Route '{route}' not found"}
    
    route_info = matching[0]
    files = [route_info.get("file_path", "")]
    
    # TODO: Could expand to find related files (components imported, etc.)
    
    return {
        "route": route,
        "files": files,
        "type": route_info.get("type", "unknown")
    }


@retrieval_tool(
    "get_change_details",
    "Get the detailed git diff and analysis for a specific file. Use this when a file is marked as 'affected' in the initial summary and you need to see exactly what changed to generate targeted tests.",
    {
        "file_path": {
            "type": "string",
            "description": "Relative path to the file, e.g., 'src/components/LoginForm.tsx'"
        }
    }
)
async def get_change_details(args: Dict[str, Any]) -> Dict[str, Any]:
    """Handler for get_change_details tool."""
    file_path = args.get("file_path", "")
    project_path = _context_store.project_path

    if not project_path:
        return {"error": "Project path not configured"}

    try:
        from tools.git_tools import get_file_diff_content
        preferred_base = args.get("base_ref") or _context_store.base_ref or "HEAD"

        diff = await get_file_diff_content(project_path, file_path, base_ref=preferred_base)

        if not diff and preferred_base != "HEAD":
            # Fallback: try HEAD comparison if preferred base yields nothing
            diff = await get_file_diff_content(project_path, file_path, base_ref="HEAD")

        return {
            "file_path": file_path,
            "diff": diff[:5000] + "\n...(truncated)" if diff and len(diff) > 5000 else diff,
            "note": "Diff truncated to 5000 chars" if diff and len(diff) > 5000 else ""
        }
    except Exception as e:
        return {"error": f"Failed to get diff: {str(e)}"}


@retrieval_tool(
    "list_fixtures",
    "List component fixtures from Storybook or React Cosmos so you can target stable preview URLs instead of full app pages.",
    {
        "framework": {
            "type": "string",
            "enum": ["storybook", "react-cosmos"],
            "description": "Optional filter. If omitted, returns both frameworks when available."
        },
        "limit": {
            "type": "integer",
            "description": "Maximum number of fixtures to return per framework (default 20).",
        }
    }
)
async def list_fixtures(args: Dict[str, Any]) -> Dict[str, Any]:
    """Return fixtures with preview URLs for component-level testing."""
    framework = args.get("framework")
    limit_raw = args.get("limit")
    try:
        limit = int(limit_raw) if limit_raw is not None else 20
    except Exception:
        limit = 20
    limit = max(1, min(limit, 100))

    fixtures_map = _context_store.fixtures_map or {}
    if not fixtures_map:
        return {"error": "Fixture map not available. Run scan_project_fixtures first."}

    storybook_items = fixtures_map.get("storybook", {}).get("components", []) or []
    cosmos_items = fixtures_map.get("react_cosmos", {}).get("fixtures", []) or []

    def _slice(items):
        return items[:limit] if len(items) > limit else items

    response: Dict[str, Any] = {
        "frameworks": fixtures_map.get("frameworks", []),
        "source": fixtures_map.get("detection", {}).get("package_json") or "llm_index/fixtures_map.json",
        "map_path": "llm_index/fixtures_map.json",
    }

    if framework in (None, "storybook"):
        response["storybook"] = {
            "count": len(storybook_items),
            "items": _slice(storybook_items),
        }

    if framework in (None, "react-cosmos"):
        response["react_cosmos"] = {
            "count": len(cosmos_items),
            "items": _slice(cosmos_items),
        }

    return response


@retrieval_tool(
    "list_structure_routes",
    "List discovered routes/components from the static project scan (virtual fixtures) to plan tests when no Storybook/Cosmos.",
    {
        "prefix": {
            "type": "string",
            "description": "Optional route prefix filter, e.g., '/dashboard'"
        },
        "limit": {
            "type": "integer",
            "description": "Maximum routes to return (default 20, max 100)"
        }
    }
)
async def list_structure_routes(args: Dict[str, Any]) -> Dict[str, Any]:
    """Expose project_structure.json entries as virtual fixtures."""
    prefix = args.get("prefix") or ""
    limit_raw = args.get("limit")
    try:
        limit = int(limit_raw) if limit_raw is not None else 20
    except Exception:
        limit = 20
    limit = max(1, min(limit, 100))

    structure = _context_store.structure_map or {}
    routes = structure.get("routes", [])
    if prefix:
        routes = [r for r in routes if isinstance(r, dict) and str(r.get("route", "")).startswith(prefix)]

    return {
        "count": len(routes),
        "items": routes[:limit],
        "map_path": "llm_index/project_structure.json",
    }


# =============================================================================
# Snapshot Tool (Accessibility Tree + Ref Protocol)
# =============================================================================

# Global browser/page reference for snapshot tool
# This needs to be set by main.py when browser is active
_active_page = None

def set_active_page(page):
    """Set the active Playwright page for snapshot operations."""
    global _active_page
    _active_page = page


def get_active_page():
    """Get the active Playwright page."""
    return _active_page


async def _run_axe(page) -> Dict[str, Any]:
    """Inject and run axe-core on the current page."""
    try:
        axe_path = os.path.join(os.path.dirname(__file__), "..", "resources", "axe.min.js")
        axe_path = os.path.abspath(axe_path)
        if not os.path.exists(axe_path):
            return {"error": f"axe.min.js not found at {axe_path}"}
        await page.add_script_tag(path=axe_path)
        results = await page.evaluate("async () => { return await axe.run(); }")
        violations = []
        for v in results.get("violations", []):
            violations.append({
                "id": v.get("id"),
                "impact": v.get("impact"),
                "description": v.get("description"),
                "help": v.get("help"),
                "nodes": [
                    {
                        "target": n.get("target", []),
                        "html": n.get("html", ""),
                        "failureSummary": n.get("failureSummary", "")
                    }
                    for n in v.get("nodes", [])
                ]
            })
        return {
            "violations": violations,
            "pass": len(violations) == 0,
            "impact_summary": {
                "critical": sum(1 for v in violations if v.get("impact") == "critical"),
                "serious": sum(1 for v in violations if v.get("impact") == "serious"),
                "moderate": sum(1 for v in violations if v.get("impact") == "moderate"),
                "minor": sum(1 for v in violations if v.get("impact") == "minor"),
            }
        }
    except Exception as e:
        return {"error": str(e)}


def _load_story_map(project_path: str) -> Dict[str, Any]:
    story_map_path = os.path.join(project_path, "llm_index", "story_map.json")
    if os.path.exists(story_map_path):
        with open(story_map_path, "r", encoding="utf-8") as f:
            return json.load(f)
    return {}


def _get_story_url(args: Dict[str, Any]) -> Dict[str, Any]:
    component_path = args.get("component_path", "")
    if not component_path:
        return {"error": "component_path is required"}

    project = _context_store.project_path or ""
    if not project:
        return {"error": "project_path not set in context store"}

    with _story_map_lock:
        story_map = _story_map_cache.get(project) or _load_story_map(project)
        if story_map:
            _story_map_cache[project] = story_map

    if not story_map:
        return {"error": "story_map.json not found or empty"}

    if story_map.get("status") == "storybook_missing":
        return {"error": "storybook_missing"}

    comps = story_map.get("components", [])
    matches = []
    for comp in comps:
        file_path = comp.get("file", "")
        if component_path in file_path or file_path.endswith(component_path):
            matches.append(comp)

    if not matches:
        return {"error": f"No story found for {component_path}"}

    return {"matches": matches}


async def _get_story_url_tool(args: Dict[str, Any]) -> Dict[str, Any]:
    return _get_story_url(args)


@retrieval_tool(
    "get_page_snapshot",
    """Get a semantic accessibility snapshot of the current page with element refs.
    
This returns an ARIA-based tree structure where interactive elements have ref IDs
(like [ref=e1], [ref=e2]). Use these refs to understand the page structure and
identify elements for testing.

Output format:
  - heading "Login" [ref=e1] [level=1]
  - textbox "Email" [ref=e2]
  - textbox "Password" [ref=e3]
  - button "Sign In" [ref=e4]

The refs can be used with get_ref_locator() to get the actual Playwright selector.""",
    {
        "interactive_only": {
            "type": "boolean",
            "description": "If true, only return interactive elements (buttons, inputs, links). Default: true"
        },
        "compact": {
            "type": "boolean",
            "description": "If true, remove empty structural elements. Default: true"
        }
    }
)
async def get_page_snapshot(args: Dict[str, Any]) -> Dict[str, Any]:
    """Handler for get_page_snapshot tool."""
    interactive_only = args.get("interactive_only", True)
    compact = args.get("compact", True)
    
    if _active_page is None:
        return {"error": "No active browser page. This tool requires an active browser session."}
    
    try:
        from tools.snapshot import get_enhanced_snapshot, SnapshotOptions, get_snapshot_stats, refs_to_dict
        
        options = SnapshotOptions(
            interactive=interactive_only,
            compact=compact
        )
        
        snapshot = await get_enhanced_snapshot(_active_page, options)
        stats = get_snapshot_stats(snapshot.tree, snapshot.refs)
        
        return {
            "tree": snapshot.tree,
            "refs": refs_to_dict(snapshot.refs),
            "stats": stats
        }
    except Exception as e:
        return {"error": str(e)}


@retrieval_tool(
    "get_ref_locator",
    """Get the Playwright locator selector for a specific ref ID.
    
Given a ref ID (like 'e1' or '@e1'), returns the Playwright locator that can
be used to interact with that element.

Example: get_ref_locator('@e3') -> getByRole('button', { name: "Sign In" })""",
    {
        "ref": {
            "type": "string",
            "description": "The ref ID, e.g., 'e1', '@e1', or 'ref=e1'"
        }
    }
)
async def get_ref_locator(args: Dict[str, Any]) -> Dict[str, Any]:
    """Handler for get_ref_locator tool."""
    ref_arg = args.get("ref", "")
    
    from tools.snapshot import parse_ref
    
    ref_id = parse_ref(ref_arg)
    if not ref_id:
        return {"error": f"Invalid ref format: {ref_arg}. Use 'e1', '@e1', or 'ref=e1'"}
    
    # Get the snapshot refs from context store (if available)
    # For now, return a message that snapshot must be called first
    return {
        "ref": ref_id,
        "note": "Ref locators are returned in get_page_snapshot() results. Call get_page_snapshot first, then use refs from its output."
    }


# =============================================================================
# Stagehand Semantic Actions (Fallback/Enhancement)
# =============================================================================

@retrieval_tool(
    "semantic_act",
    """Perform a browser action using natural language.

Use this as a fallback when standard selectors fail, or for complex interactions.
This is slower and uses LLM tokens, so prefer get_page_snapshot + refs for standard cases.

Example instructions:
  - "click the login button"
  - "scroll down to the pricing section"
  - "hover over the user avatar"
  - "type 'hello' in the search box"
""",
    {
        "instruction": {
            "type": "string",
            "description": "Natural language instruction for the action to perform"
        }
    }
)
async def semantic_act(args: Dict[str, Any]) -> Dict[str, Any]:
    instruction = args.get("instruction", "")
    if not instruction:
        return {"error": "instruction is required"}
    
    try:
        from tools.stagehand_actions import get_stagehand
        stagehand = get_stagehand()
        if not stagehand or not stagehand.is_initialized:
            return {"error": "Stagehand not initialized. Call init_stagehand() first."}
        
        result = await stagehand.act(instruction)
        return result
    except ImportError:
        return {"error": "Stagehand not installed. Run: pip install stagehand"}
    except Exception as e:
        return {"error": str(e)}


@retrieval_tool(
    "semantic_extract",
    """Extract structured data from the page using natural language.

Use this to extract complex data that would be hard to query with selectors.

Example:
  instruction: "extract the product name, price, and rating"
  schema: {"name": "string", "price": "string", "rating": "number"}
""",
    {
        "instruction": {
            "type": "string",
            "description": "What data to extract from the page"
        },
        "schema": {
            "type": "object",
            "description": "JSON schema defining the expected output structure"
        }
    }
)
async def semantic_extract(args: Dict[str, Any]) -> Dict[str, Any]:
    instruction = args.get("instruction", "")
    schema = args.get("schema", {})
    if not instruction:
        return {"error": "instruction is required"}
    
    try:
        from tools.stagehand_actions import get_stagehand
        stagehand = get_stagehand()
        if not stagehand or not stagehand.is_initialized:
            return {"error": "Stagehand not initialized. Call init_stagehand() first."}
        
        result = await stagehand.extract(instruction, schema)
        return result
    except ImportError:
        return {"error": "Stagehand not installed. Run: pip install stagehand"}
    except Exception as e:
        return {"error": str(e)}


@retrieval_tool(
    "semantic_observe",
    """Observe the page and find possible actions using natural language.

Use this to discover what actions are available on a page.

Example:
  instruction: "find all form inputs on this page"
""",
    {
        "instruction": {
            "type": "string",
            "description": "What to look for on the page"
        }
    }
)
async def semantic_observe(args: Dict[str, Any]) -> Dict[str, Any]:
    instruction = args.get("instruction", "")
    if not instruction:
        return {"error": "instruction is required"}
    
    try:
        from tools.stagehand_actions import get_stagehand
        stagehand = get_stagehand()
        if not stagehand or not stagehand.is_initialized:
            return {"error": "Stagehand not initialized. Call init_stagehand() first."}
        
        result = await stagehand.observe(instruction)
        return result
    except ImportError:
        return {"error": "Stagehand not installed. Run: pip install stagehand"}
    except Exception as e:
        return {"error": str(e)}


# =============================================================================
# Tool Registry & Execution
# =============================================================================

# All available tools
async def _run_axe_tool(_: Dict[str, Any]) -> Dict[str, Any]:
    page = get_active_page()
    if page is None:
        return {"error": "No active browser page. run_axe_check requires an active page/session."}
    result = await _run_axe(page)
    # Mirror to artifacts (non-blocking best-effort)
    try:
        url = page.url()
    except Exception:
        url = ""
    try:
        from artifacts_generator import ArtifactsGenerator
        generator = getattr(page.context(), "_artifacts_generator", None)
        if generator and hasattr(generator, "add_accessibility_record"):
            generator.add_accessibility_record({
                "url": url,
                "timestamp": __import__("datetime").datetime.now().isoformat(),
                "violations": result.get("violations", []),
                "impact_summary": result.get("impact_summary", {}),
            })
    except Exception as e:
        print(f"[run_axe_check] artifact mirror failed: {e}")
    return result


RETRIEVAL_TOOLS: List[ToolDefinition] = [
    # Context retrieval (pre-browse)
    get_page_ui_details,
    get_file_content,
    list_page_files,
    get_change_details,
    list_fixtures,
    list_structure_routes,
    # Storybook mapping
    ToolDefinition(
        name="get_story_url",
        description="Get Storybook URL by component story file path (from llm_index/story_map.json)",
        parameters={
            "type": "object",
            "properties": {
                "component_path": {
                    "type": "string",
                    "description": "Relative path to story file or component, e.g., src/components/Button/Button.stories.tsx"
                }
            },
            "required": ["component_path"]
        },
        handler=_get_story_url_tool,
    ),
    # Page snapshot (during browser session)
    get_page_snapshot,
    get_ref_locator,
    # Accessibility audit
    ToolDefinition(
        name="run_axe_check",
        description="Run axe-core on the current page and return violations",
        parameters={"type": "object", "properties": {}, "required": []},
        handler=_run_axe_tool,
    ),
    # Stagehand semantic actions (fallback/enhancement)
    semantic_act,
    semantic_extract,
    semantic_observe,
]



def get_tools_schema() -> List[Dict[str, Any]]:
    """
    Get JSON Schema definitions for all tools.
    
    This can be passed to OpenAI/Gemini function calling APIs.
    """
    return [
        {
            "type": "function",
            "function": {
                "name": tool.name,
                "description": tool.description,
                "parameters": tool.parameters
            }
        }
        for tool in RETRIEVAL_TOOLS
    ]


async def execute_tool(tool_name: str, arguments: Dict[str, Any]) -> Dict[str, Any]:
    """
    Execute a tool by name with given arguments.
    
    Returns the tool result or an error dict.
    """
    tool_map = {t.name: t for t in RETRIEVAL_TOOLS}
    
    if tool_name not in tool_map:
        return {"error": f"Unknown tool: {tool_name}"}
    
    try:
        result = await tool_map[tool_name].handler(arguments)
        return result
    except Exception as e:
        return {"error": str(e)}


# =============================================================================
# Integration Helper
# =============================================================================

def initialize_context_store(
    ui_surface_map: Dict[str, Dict],
    routes: List[Dict],
    tech_stack: Dict,
    project_path: str,
    base_ref: Optional[str] = None,
    affected_routes: Optional[List[str]] = None,
    structure_map: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Initialize the context store and return the lightweight initial context.
    
    Call this instead of the full ui_surface_map dump in main.py.
    
    Returns:
        A lightweight context dict suitable for LLM prompt injection.
    """
    fixtures_map: Dict[str, Any] = {}
    story_map_from_fixtures: Optional[Dict[str, Any]] = None
    try:
        from tools.scan_project_fixtures import scan_project_fixtures
        fixtures_map = scan_project_fixtures(project_path, output_path="llm_index/fixtures_map.json")
        story_map_from_fixtures = fixtures_map.get("storybook")
    except Exception as e:
        print(f"Fixture scan failed: {e}")

    _context_store.load(
        ui_surface_map,
        routes,
        tech_stack,
        project_path,
        base_ref=base_ref,
        fixtures_map=fixtures_map,
        structure_map=structure_map,
    )
    # Warm story map cache
    try:
        from tools.storybook_tools import generate_story_map
        story_map_path = os.path.join(project_path, "llm_index", "story_map.json")
        with _story_map_lock:
            _story_map_cache.clear()
            if story_map_from_fixtures:
                _story_map_cache[project_path] = story_map_from_fixtures
            elif os.path.exists(story_map_path):
                _story_map_cache[project_path] = json.load(open(story_map_path, "r", encoding="utf-8"))
            else:
                _story_map_cache[project_path] = generate_story_map(project_path, output_path="llm_index/story_map.json")
    except Exception as e:
        print(f"Story map preload failed: {e}")

    return _context_store.get_initial_context(affected_routes=affected_routes)


def get_tool_instructions() -> str:
    """
    Get instructions to append to the system prompt explaining available tools.
    """
    return """
## Available Retrieval Tools

You have access to the following tools to retrieve detailed UI context:

### Context Retrieval (Pre-browse)
1. **get_change_details(file_path)** - Pull git diff (based on base_ref) for a specific file. Use when change_index/affected_scope mentions a high-risk file.
   Example: get_change_details("src/components/LoginForm.tsx")

2. **get_page_ui_details(route)** - Get all testids, aria-labels, roles, and components for a specific page (lazy-scan if missing).
   Example: get_page_ui_details("/dashboard")

3. **get_file_content(path)** - Read the source code of a file.
   Example: get_file_content("src/app/dashboard/page.tsx")

4. **list_page_files(route)** - List all source files for a page route.
   Example: list_page_files("/projects")

5. **get_story_url(component_path)** - Get Storybook URL/id from the story map for a component or story file.
   Example: get_story_url("src/components/Button/Button.stories.tsx")

6. **list_fixtures(framework, limit)** - List Storybook or React Cosmos fixtures with preview URLs. Use these as deterministic entry points when fixture frameworks are present.
   Example: list_fixtures("react-cosmos", 10)

7. **list_structure_routes(prefix, limit)** - List “虚拟锚点” routes/components from static AST scan when no Storybook/Cosmos is available.
   Example: list_structure_routes("/dashboard", 10)

### Page Snapshot (During browser session)
8. **get_page_snapshot(interactive_only, compact)** - Get semantic accessibility snapshot with element refs.
   Returns an ARIA tree with ref IDs like [ref=e1], [ref=e2] for interactive elements.
   Example output:
   ```
   - heading "Login" [ref=e1] [level=1]
   - textbox "Email" [ref=e2]
   - button "Sign In" [ref=e3]
   ```

9. **get_ref_locator(ref)** - Get Playwright selector for a ref ID.
   Example: get_ref_locator("@e3") -> getByRole('button', { name: "Sign In" })

10. **run_axe_check()** - Inject axe.min.js from agent-service/resources and return violations (id, impact, description, nodes).

### Semantic Actions (Fallback - uses LLM, slower but more robust)
11. **semantic_act(instruction)** - Perform action using natural language.
   Example: semantic_act("click the login button")
   Use when standard selectors fail or for complex interactions.

12. **semantic_extract(instruction, schema)** - Extract data using natural language.
   Example: semantic_extract("extract product info", {"name": "string", "price": "number"})

13. **semantic_observe(instruction)** - Find possible actions on the page.
   Example: semantic_observe("find all form inputs")

**Strategy:**
- First review route_index/affected_routes/change_index to understand scope and risks
- Use get_change_details for files in change_index or surface_impacts when you need exact diffs/hints
- Use get_page_ui_details for pages you need to generate tests for (lazy-scan if missing)
- If fixtures.frameworks are present, call list_fixtures to enumerate Storybook/Cosmos entry URLs and plan per fixture instead of whole pages
- If fixtures are missing but structure.map_path exists, call list_structure_routes to use AST-scanned virtual anchors
- During browser execution, use get_page_snapshot to understand current page state
- Use refs from snapshot to interact with elements deterministically
- Use get_story_url to find Storybook stories for components when available
- Use semantic_* tools as fallback when standard methods fail
"""
