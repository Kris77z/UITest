"""
Git Tools for Change-Aware Exploration

Provides local-only Git operations to detect file changes.
These operations do NOT require network access - they work entirely
with the local .git directory.

Key Principle: No `git fetch`, `git pull`, or remote operations.
"""

import subprocess
from pathlib import Path
from typing import Dict, List, Optional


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
        
        return {
            "success": True,
            "changes": changes,
            "summary": summary,
            "affected_routes": affected_routes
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
    """
    routes = set()
    
    for path in file_paths:
        # Only consider page files
        if not path.endswith("page.tsx") and not path.endswith("page.jsx"):
            continue
        
        # Extract route from path
        # Pattern: src/app/[route]/page.tsx or app/[route]/page.tsx
        parts = Path(path).parts
        
        try:
            if "app" in parts:
                app_index = parts.index("app")
                route_parts = parts[app_index + 1:-1]  # Exclude 'app' and 'page.tsx'
                
                if not route_parts:
                    routes.add("/")
                else:
                    route = "/" + "/".join(route_parts)
                    routes.add(route)
        except (ValueError, IndexError):
            continue
    
    return sorted(list(routes))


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
        result = subprocess.run(
            ["git", "diff", "--name-status", branch],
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
        
        total = sum(len(v) for v in changes.values())
        
        return {
            "success": True,
            "changes": changes,
            "summary": f"Detected {total} changes compared to '{branch}' branch",
            "affected_routes": affected_routes,
            "base_branch": branch
        }
        
    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "changes": {}
        }
