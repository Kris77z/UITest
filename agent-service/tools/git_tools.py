"""
Git Tools for Change-Aware Exploration

Provides local-only Git operations to detect file changes.
These operations do NOT require network access - they work entirely
with the local .git directory.

Key Principle: No `git fetch`, `git pull`, or remote operations.
"""

import subprocess
from pathlib import Path
from typing import Dict, List, Optional, Any, Set

from tools.dependency_graph import compute_affected_entries


async def get_local_changes_impl(project_path: str, base_ref: str = "HEAD") -> Dict:
    """
    Get local file changes in a Git repository.
    
    This is a LOCAL-ONLY operation that compares:
    - Working directory vs staged (uncommitted changes)
    - Staged vs HEAD (staged but not committed)
    - Untracked files (new files not yet added)
    
    Args:
        project_path: Path to the Git repository root
        base_ref: Git ref to compare against (default: HEAD)
                  Use "main" or "master" to compare against main branch
    
    Returns:
        {
            "success": True/False,
            "changes": {
                "modified": ["path/to/file.tsx", ...],
                "added": ["path/to/new_file.tsx", ...],
                "deleted": ["path/to/removed.tsx", ...],
                "untracked": ["path/to/untracked.tsx", ...]
            },
            "summary": "Human-readable summary",
            "affected_routes": ["/projects", "/dashboard", ...]  # Inferred from paths
        }
    """
    project = Path(project_path)
    
    # Find the Git repository root (handles monorepo case where project is a subdirectory)
    try:
        result = subprocess.run(
            ["git", "rev-parse", "--show-toplevel"],
            cwd=project_path,
            capture_output=True,
            text=True,
            timeout=5
        )
        if result.returncode != 0:
            return {
                "success": False,
                "error": f"Not a Git repository: {project_path}",
                "changes": {}
            }
        git_root = Path(result.stdout.strip())
    except Exception as e:
        return {
            "success": False,
            "error": f"Git detection failed: {e}",
            "changes": {}
        }
    
    # Calculate the relative path from git root to project (for filtering)
    try:
        relative_prefix = project.relative_to(git_root)
    except ValueError:
        relative_prefix = Path(".")  # project is at git root
    
    changes = {
        "modified": [],
        "added": [],
        "deleted": [],
        "untracked": []
    }
    
    try:
        # Get status using porcelain format (machine-readable)
        # Run from git root to get all changes, then filter
        result = subprocess.run(
            ["git", "status", "--porcelain", "-uall"],
            cwd=str(git_root),
            capture_output=True,
            text=True,
            timeout=10
        )
        
        if result.returncode != 0:
            return {
                "success": False,
                "error": f"Git command failed: {result.stderr}",
                "changes": {}
            }
        
        # Parse porcelain output
        # Format: XY PATH (where X=index status, Y=worktree status)
        prefix_str = str(relative_prefix)
        for line in result.stdout.strip().split("\n"):
            if not line:
                continue
            
            status = line[:2]
            file_path = line[3:].strip()
            
            # Handle renames (format: "R  old -> new")
            if " -> " in file_path:
                file_path = file_path.split(" -> ")[1]
            
            # Filter: only include files under the project subdirectory
            if prefix_str != "." and not file_path.startswith(prefix_str + "/") and file_path != prefix_str:
                continue
            
            # Strip the prefix for cleaner output
            if prefix_str != ".":
                file_path = file_path[len(prefix_str) + 1:] if file_path.startswith(prefix_str + "/") else file_path
            
            # Categorize by status
            if status == "??":
                changes["untracked"].append(file_path)
            elif status[0] == "A" or status[1] == "A":
                changes["added"].append(file_path)
            elif status[0] == "D" or status[1] == "D":
                changes["deleted"].append(file_path)
            elif status[0] == "M" or status[1] == "M":
                changes["modified"].append(file_path)
        
        # Infer affected routes from file paths
        affected_routes = _infer_routes_from_paths(
            changes["modified"] + changes["added"] + changes["untracked"]
        )
        focus_routes = _rank_and_sample_routes(affected_routes, max_count=3)
        
        # Generate summary
        total = sum(len(v) for v in changes.values())
        summary_parts = []
        if changes["modified"]:
            summary_parts.append(f"{len(changes['modified'])} modified")
        if changes["added"]:
            summary_parts.append(f"{len(changes['added'])} added")
        if changes["untracked"]:
            summary_parts.append(f"{len(changes['untracked'])} new (untracked)")
        if changes["deleted"]:
            summary_parts.append(f"{len(changes['deleted'])} deleted")
        
        summary = f"Detected {total} changed files: " + ", ".join(summary_parts) if summary_parts else "No changes detected"
        
        # Dependency impacts: reverse lookup to affected entries/routes
        dependency_impacts = []
        affected_routes_dep: List[str] = []
        try:
            changed_all = changes["modified"] + changes["added"] + changes["untracked"]
            if changed_all:
                dependency_impacts = compute_affected_entries(str(project), changed_all)
                affected_routes_dep = [d["route"] for d in dependency_impacts if d.get("route")]
        except Exception as e:
            print(f"dependency impacts failed: {e}")

        return {
            "success": True,
            "changes": changes,
            "summary": summary,
            "affected_routes": affected_routes_dep or affected_routes,
            "focus_routes": focus_routes,
            "dependency_impacts": dependency_impacts,
        }
        
    except subprocess.TimeoutExpired:
        return {
            "success": False,
            "error": "Git command timed out",
            "changes": {}
        }
    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "changes": {}
        }


def _infer_routes_from_paths(file_paths: List[str]) -> List[str]:
    """
    Infer Next.js routes from file paths.
    
    Examples:
        "src/app/projects/page.tsx" -> "/projects"
        "src/app/dashboard/page.tsx" -> "/dashboard"
        "src/app/page.tsx" -> "/"
        "src/pages/projects/index.tsx" -> "/projects"
        "src/pages/[slug].tsx" -> "/:slug"
    """
    routes = set()
    
    for path in file_paths:
        parts = Path(path).parts

        if ("app" in parts) and (path.endswith("page.tsx") or path.endswith("page.jsx")):
            try:
                app_index = parts.index("app")
                route_parts = parts[app_index + 1:-1]  # Exclude 'app' and 'page.tsx'

                if not route_parts:
                    routes.add("/")
                else:
                    route = "/" + "/".join(_normalize_route_segment(p) for p in route_parts)
                    routes.add(route)
            except (ValueError, IndexError):
                continue
            continue

        if ("pages" in parts) and (path.endswith(".tsx") or path.endswith(".jsx")):
            try:
                pages_index = max(i for i, part in enumerate(parts) if part == "pages")
            except ValueError:
                continue

            route_parts = list(parts[pages_index + 1:])
            if not route_parts:
                continue

            filename = route_parts[-1]
            if filename.startswith("_"):
                continue

            if route_parts[0] == "api":
                continue

            name = filename.rsplit(".", 1)[0]
            if name == "index":
                route_parts = route_parts[:-1]
            else:
                route_parts[-1] = name

            if not route_parts:
                routes.add("/")
            else:
                route = "/" + "/".join(_normalize_route_segment(p) for p in route_parts)
                routes.add(route)
    
    return sorted(list(routes))


def _normalize_route_segment(segment: str) -> str:
    if segment.startswith("[") and segment.endswith("]"):
        inner = segment[1:-1]
        if inner.startswith("..."):
            inner = inner[3:]
        return f":{inner}"
    return segment


def _rank_and_sample_routes(routes: List[str], max_count: int = 3) -> List[str]:
    """
    Smart sampling of routes to avoid testing explosion.
    
    Strategy:
    1. Sort by depth (shortest URL first).
    2. Pick top N-1 (shallowest) - usually critical paths like /login, /.
    3. Pick 1 deepest (most complex) - to test deep nesting.
    """
    if not routes:
        return []
    
    unique_routes = sorted(list(set(routes)))
    if len(unique_routes) <= max_count:
        return unique_routes
        
    # Sort by depth (number of '/') then by length
    sorted_by_depth = sorted(unique_routes, key=lambda x: (x.count('/'), len(x)))
    
    # Pick top N-1
    selected = sorted_by_depth[:max_count-1]
    
    # Pick 1 deepest (if not already selected)
    deepest = sorted_by_depth[-1]
    if deepest not in selected:
        selected.append(deepest)
        
    return sorted(selected)



async def get_diff_against_branch_impl(
    project_path: str, 
    branch: str = "main"
) -> Dict:
    """
    Get diff between current HEAD and a branch (LOCAL only).
    
    This compares local commits, not remote. The branch must exist locally.
    
    Args:
        project_path: Path to the Git repository
        branch: Branch name to compare against (must exist locally)
    
    Returns:
        Similar structure to get_local_changes_impl
    """
    project = Path(project_path)
    
    try:
        # Check if branch exists locally
        result = subprocess.run(
            ["git", "rev-parse", "--verify", branch],
            cwd=project_path,
            capture_output=True,
            text=True,
            timeout=5
        )
        
        if result.returncode != 0:
            # Branch doesn't exist locally, fall back to working changes
            return await get_local_changes_impl(project_path)
        
        # Get diff against branch
        # Use 3-dot diff (merge-base) to isolate feature branch changes
        # This compares the common ancestor vs HEAD, ignoring changes on 'branch' 
        # that haven't been merged into our feature branch yet.
        # Equivalent to: git diff --name-status branch...HEAD
        diff_target = f"{branch}...HEAD"
        
        result = subprocess.run(
            ["git", "diff", "--name-status", diff_target],
            cwd=project_path,
            capture_output=True,
            text=True,
            timeout=10
        )
        
        changes = {
            "modified": [],
            "added": [],
            "deleted": [],
            "untracked": []
        }
        
        for line in result.stdout.strip().split("\n"):
            if not line:
                continue
            
            parts = line.split("\t")
            if len(parts) < 2:
                continue
                
            status, file_path = parts[0], parts[-1]
            
            if status.startswith("M"):
                changes["modified"].append(file_path)
            elif status.startswith("A"):
                changes["added"].append(file_path)
            elif status.startswith("D"):
                changes["deleted"].append(file_path)
        
        # Also include untracked files
        untracked_result = subprocess.run(
            ["git", "ls-files", "--others", "--exclude-standard"],
            cwd=project_path,
            capture_output=True,
            text=True,
            timeout=10
        )
        
        if untracked_result.returncode == 0:
            changes["untracked"] = [
                f for f in untracked_result.stdout.strip().split("\n") if f
            ]
        
        affected_routes = _infer_routes_from_paths(
            changes["modified"] + changes["added"] + changes["untracked"]
        )
        focus_routes = _rank_and_sample_routes(affected_routes, max_count=3)
        
        total = sum(len(v) for v in changes.values())
        
        return {
            "success": True,
            "changes": changes,
            "summary": f"Detected {total} changes compared to '{branch}' branch",
            "affected_routes": affected_routes,
            "focus_routes": focus_routes,
            "base_branch": branch
        }
        

    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "changes": {}
        }


async def get_file_diff_content(
    project_path: str,
    file_path: str,
    base_ref: str = "HEAD"
) -> str:
    """
    Get the specific code changes (diff) for a file.
    
    This helps the AI understand HOW the file changed, not just THAT it changed.
    
    Args:
        project_path: Path to project root
        file_path: Relative path to the file
        base_ref: Git ref to compare against (e.g., "main").
                  Uses 'git diff base...HEAD' (merge-base diff).
    
    Returns:
        Raw diff string or empty string if failed/no changes.
    """
    try:
        # Use 3-dot diff to see what changed in our branch compared to base
        # effectively: "What have I done since I branched off base?"
        diff_target = f"{base_ref}...HEAD"
        
        # If comparing against HEAD (local changes), just use HEAD
        # This handles the case where we might want local diffs later
        if base_ref == "HEAD":
            diff_target = "HEAD"

        result = subprocess.run(
            ["git", "diff", diff_target, "--", file_path],
            cwd=project_path,
            capture_output=True,
            text=True,
            timeout=5
        )
        
        if result.returncode != 0:
            return ""
            
        return result.stdout
        
    except Exception as e:
        print(f"Error getting diff content for {file_path}: {e}")
        return ""


async def get_diff_content(
    project_path: str,
    file_paths: List[str],
    base_ref: str = "HEAD",
    head_ref: str = "HEAD",
) -> Dict[str, str]:
    """
    Batch get diff contents for multiple files using merge-base 3-dot diff.
    Only returns entries for files with non-empty diffs.
    """
    diffs: Dict[str, str] = {}
    # Restrict to typical FE files to save tokens
    source_exts = (".ts", ".tsx", ".js", ".jsx", ".css", ".scss")
    filtered = [p for p in file_paths if p.endswith(source_exts)]

    diff_target = f"{base_ref}...{head_ref}"
    if base_ref == head_ref == "HEAD":
        diff_target = "HEAD"

    for file_path in filtered:
        try:
            result = subprocess.run(
                ["git", "diff", diff_target, "--", file_path],
                cwd=project_path,
                capture_output=True,
                text=True,
                timeout=5,
            )
            if result.returncode != 0:
                continue
            if result.stdout.strip():
                diffs[file_path] = result.stdout
        except Exception as e:
            print(f"Error getting batch diff for {file_path}: {e}")
            continue

    return diffs


# =============================================================================
# Dependency Graph: Component -> Page Reverse Lookup
# =============================================================================

import re
# (Set, Tuple already imported at top)

# Regex to match import statements (handles various formats)
IMPORT_PATTERN = re.compile(
    r"""
    (?:import\s+(?:[\w{},\s*]+)\s+from\s+['"]([^'"]+)['"])  # import X from 'path'
    |(?:import\s*\(['"]([^'"]+)['"]\))                       # import('path')
    |(?:require\s*\(['"]([^'"]+)['"]\))                      # require('path')
    """,
    re.VERBOSE
)


def _resolve_import_path(importer_path: Path, import_specifier: str, project_root: Path) -> Optional[Path]:
    """
    Resolve an import specifier to an actual file path.
    
    Handles:
    - Relative imports: './Button', '../components/Button'
    - Alias imports: '@/components/Button' (assumes @/ = src/)
    - Index files: './components' -> './components/index.tsx'
    """
    if not import_specifier:
        return None
    
    # Skip external packages
    if not import_specifier.startswith('.') and not import_specifier.startswith('@/'):
        return None
    
    # Handle @/ alias (common in Next.js)
    if import_specifier.startswith('@/'):
        import_specifier = 'src/' + import_specifier[2:]
        base_dir = project_root
    else:
        base_dir = importer_path.parent
    
    # Try different extensions
    extensions = ['', '.tsx', '.ts', '.jsx', '.js', '/index.tsx', '/index.ts', '/index.jsx', '/index.js']
    
    for ext in extensions:
        candidate = base_dir / (import_specifier + ext)
        if candidate.exists() and candidate.is_file():
            return candidate.resolve()
    
    return None


def _is_page_file(file_path: Path) -> bool:
    """Check if a file is a Next.js page entry point."""
    parts = file_path.parts
    name = file_path.name
    
    # App Router: app/**/page.tsx
    if 'app' in parts and name in ('page.tsx', 'page.jsx', 'page.ts', 'page.js'):
        return True
    
    # Pages Router: pages/**/*.tsx (excluding _app, _document, api)
    if 'pages' in parts:
        if name.startswith('_'):
            return False
        if 'api' in parts:
            return False
        if name.endswith(('.tsx', '.jsx', '.ts', '.js')):
            return True
    
    return False


def _extract_imports(file_path: Path) -> List[str]:
    """Extract all import specifiers from a file."""
    try:
        content = file_path.read_text(encoding='utf-8')
        matches = IMPORT_PATTERN.findall(content)
        # Flatten and filter empty strings
        return [m for group in matches for m in group if m]
    except Exception:
        return []


def build_dependency_graph(project_path: str) -> Dict[str, Set[str]]:
    """
    Build a reverse dependency graph: Component -> Set of Pages that import it.
    
    This scans all .tsx/.jsx files and tracks which pages import which components.
    
    Returns:
        {
            "src/components/Button.tsx": {"src/app/login/page.tsx", "src/app/dashboard/page.tsx"},
            ...
        }
    """
    project = Path(project_path)
    
    # Find all source files
    source_files = list(project.glob('**/*.tsx')) + list(project.glob('**/*.jsx'))
    source_files = [f for f in source_files if 'node_modules' not in str(f)]
    
    # Build forward graph: file -> set of files it imports
    forward_graph: Dict[Path, Set[Path]] = {}
    
    for file_path in source_files:
        imports = _extract_imports(file_path)
        resolved = set()
        for imp in imports:
            resolved_path = _resolve_import_path(file_path, imp, project)
            if resolved_path:
                resolved.add(resolved_path)
        forward_graph[file_path.resolve()] = resolved
    
    # Identify all page files
    pages = {f.resolve() for f in source_files if _is_page_file(f)}
    
    # Build reverse graph: component -> pages that depend on it
    # We need to trace transitive dependencies (page imports X, X imports Y -> Y affects page)
    reverse_graph: Dict[str, Set[str]] = {}
    
    def get_dependents(target: Path, visited: Set[Path] = None) -> Set[Path]:
        """Find all files that import the target (directly or transitively)."""
        if visited is None:
            visited = set()
        
        if target in visited:
            return set()
        visited.add(target)
        
        dependents = set()
        for file_path, imports in forward_graph.items():
            if target in imports:
                dependents.add(file_path)
                # Recursively find who imports this file
                dependents.update(get_dependents(file_path, visited))
        
        return dependents
    
    # For each non-page file, find which pages depend on it
    for file_path in source_files:
        resolved = file_path.resolve()
        if resolved in pages:
            continue
        
        dependents = get_dependents(resolved)
        affected_pages = dependents & pages
        
        if affected_pages:
            rel_path = str(resolved.relative_to(project))
            reverse_graph[rel_path] = {str(p.relative_to(project)) for p in affected_pages}
    
    return reverse_graph


async def get_affected_pages_from_components(
    project_path: str,
    changed_files: List[str]
) -> Dict[str, Any]:
    """
    Given a list of changed files, find all pages that might be affected.
    
    This is the main entry point for Component -> Page mapping.
    
    Args:
        project_path: Path to the project root
        changed_files: List of changed file paths (relative to project)
    
    Returns:
        {
            "success": True,
            "affected_pages": ["src/app/login/page.tsx", ...],
            "affected_routes": ["/login", ...],
            "affected_routes": ["/login", ...],
            "focus_routes": ["/login", ...],  # Subset of affected_routes (smart sampled)
            "component_page_map": {
                "src/components/Button.tsx": ["src/app/login/page.tsx"]
            }
        }
        }
    """
    try:
        project = Path(project_path)
        
        # Build dependency graph
        reverse_graph = build_dependency_graph(project_path)
        
        affected_pages: Set[str] = set()
        component_page_map: Dict[str, List[str]] = {}
        
        for changed_file in changed_files:
            # Check if this file is directly a page
            file_path = project / changed_file
            if file_path.exists() and _is_page_file(file_path):
                affected_pages.add(changed_file)
                continue
            
            # Check if any pages depend on this file
            if changed_file in reverse_graph:
                pages = reverse_graph[changed_file]
                affected_pages.update(pages)
                component_page_map[changed_file] = list(pages)
        
        # Convert pages to routes
        affected_routes = _infer_routes_from_paths(list(affected_pages))
        
        # Apply Smart Sampling
        focus_routes = _rank_and_sample_routes(affected_routes, max_count=5)
        
        return {
            "success": True,
            "affected_pages": sorted(affected_pages),
            "affected_routes": affected_routes,
            "focus_routes": focus_routes,
            "component_page_map": component_page_map,
            "graph_size": len(reverse_graph)
        }
    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "affected_pages": [],
            "affected_routes": []
        }
