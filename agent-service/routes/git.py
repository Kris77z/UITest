import os
from typing import Optional
from fastapi import APIRouter


router = APIRouter()


@router.get("/api/git-changes")
async def get_git_changes(project_path: Optional[str] = None, compare_branch: Optional[str] = None):
    """
    Detect Git changes in a project.
    
    Query params:
        project_path: Path to the Git repository (REQUIRED)
        compare_branch: Branch to compare against (optional, defaults to auto-detect main/develop/master)
    
    This is a LOCAL-ONLY operation - no network/fetch required.
    """
    print(f"[DEBUG git-changes] project_path={project_path}, compare_branch={compare_branch}")
    
    if not project_path:
        return {
            "success": False,
            "error": "请提供项目路径 (project_path)"
        }
    
    if not os.path.exists(project_path):
        return {
            "success": False,
            "error": f"项目路径不存在: {project_path}"
        }
    
    target_project = project_path
    print(f"[DEBUG git-changes] Using path: {target_project}")
    
    try:
        from tools.git_tools import get_local_changes_impl, get_diff_against_branch_impl, get_affected_pages_from_components
        
        if compare_branch:
            base_branch = compare_branch
        else:
            import subprocess
            base_branch = None
            for branch_name in ["main", "develop", "master"]:
                result = subprocess.run(
                    ["git", "rev-parse", "--verify", branch_name],
                    cwd=target_project,
                    capture_output=True,
                    text=True,
                    timeout=5
                )
                if result.returncode == 0:
                    base_branch = branch_name
                    break
        
        if base_branch:
            result = await get_diff_against_branch_impl(target_project, base_branch)
        else:
            result = await get_local_changes_impl(target_project)
        
        result["project_path"] = target_project
        if base_branch and not result.get("base_branch"):
            result["base_branch"] = base_branch
        
        # === NEW: Enhance with Dependency Graph ===
        # If there are changed files, analyze component -> page dependencies
        if result.get("success") and result.get("changes"):
            all_changed = (
                result["changes"].get("modified", []) +
                result["changes"].get("added", []) +
                result["changes"].get("untracked", [])
            )
            
            if all_changed:
                try:
                    dep_result = await get_affected_pages_from_components(target_project, all_changed)
                    
                    if dep_result.get("success"):
                        # Merge affected routes from dependency analysis
                        existing_routes = set(result.get("affected_routes", []))
                        dep_routes = set(dep_result.get("affected_routes", []))
                        all_routes = sorted(existing_routes | dep_routes)
                        result["affected_routes"] = all_routes
                        
                        # Add Smart Sampling routes
                        # If dependency analysis provided focus_routes, use them.
                        # Otherwise, re-calculate sampling on the merged list.
                        if dep_result.get("focus_routes"):
                            # Combine existing non-dep routes with dep focus routes, then re-sample just in case
                            from tools.git_tools import _rank_and_sample_routes
                            result["focus_routes"] = _rank_and_sample_routes(list(existing_routes) + dep_result["focus_routes"])
                        else:
                             from tools.git_tools import _rank_and_sample_routes
                             result["focus_routes"] = _rank_and_sample_routes(all_routes)

                        # Add component -> page mapping for UI display
                        result["component_page_map"] = dep_result.get("component_page_map", {})
                        result["affected_pages"] = dep_result.get("affected_pages", [])
                        result["dependency_graph_size"] = dep_result.get("graph_size", 0)
                        
                        print(f"[DEBUG git-changes] Dependency graph enhanced: {len(dep_routes)} additional routes. Focus on {len(result['focus_routes'])} routes.")
                except Exception as dep_error:
                    print(f"[WARN git-changes] Dependency analysis failed (non-fatal): {dep_error}")
                    import traceback
                    traceback.print_exc()
                    # Non-fatal - continue with basic route detection
        
        return result
        
    except Exception as e:
        print(f"Git changes detection failed: {e}")
        import traceback
        traceback.print_exc()
        return {
            "success": False,
            "error": str(e)
        }
