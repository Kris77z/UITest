import os
import subprocess
import tempfile
from pathlib import Path
from typing import List, Dict, Any, Optional

try:
    from tools.semantic_diff import analyze_semantic_diff
except Exception:
    analyze_semantic_diff = None


def format_route_list(routes: List[str], max_count: int = 10) -> str:
    if not routes:
        return ""
    if len(routes) <= max_count:
        return ", ".join(routes)
    shown = routes[:max_count]
    return ", ".join(shown) + f" ... 等 {len(routes) - max_count} 个"


def _detect_base_branch(target_project: str) -> Optional[str]:
    try:
        for branch_name in ["main", "develop", "master"]:
            result = subprocess.run(
                ["git", "rev-parse", "--verify", branch_name],
                cwd=target_project,
                capture_output=True,
                text=True,
                timeout=5,
            )
            if result.returncode == 0:
                return branch_name
    except Exception as e:
        print(f"Git branch detection failed: {e}")
    return None


def _collect_change_hints(diff_text: str, max_items: int = 30) -> List[Dict[str, str]]:
    hints: List[Dict[str, str]] = []
    seen = set()
    signals = [
        "data-testid",
        "aria-label",
        "role=",
        "onClick",
        "onSubmit",
        "href=",
        "className",
        "variant=",
        "size=",
        "disabled",
        "loading",
        "<Button",
        "<Link",
    ]

    for line in diff_text.splitlines():
        if not line or line.startswith("+++ ") or line.startswith("--- "):
            continue
        op = line[0]
        if op not in {"+", "-"}:
            continue
        content = line[1:].strip()
        if not content or not any(s in content for s in signals):
            continue
        key = (op, content)
        if key in seen:
            continue
        seen.add(key)
        hints.append({
            "op": "add" if op == "+" else "del",
            "snippet": content[:200],
        })
        if len(hints) >= max_items:
            break
    return hints


def _run_diffsitter(bin_path: str, project_root: str, base_ref: str, head_ref: str, rel_path: str) -> Optional[str]:
    """
    Run diffsitter between base_ref:file and head_ref:file.
    Returns stdout text if successful.
    """
    try:
        with tempfile.TemporaryDirectory() as td:
            old_file = Path(td) / "old.tmp"
            new_file = Path(td) / "new.tmp"

            def _write_rev(rev: str, dest: Path) -> bool:
                try:
                    res = subprocess.run(
                        ["git", "show", f"{rev}:{rel_path}"],
                        cwd=project_root,
                        capture_output=True,
                        text=True,
                        timeout=10,
                    )
                    if res.returncode != 0:
                        return False
                    dest.write_text(res.stdout, encoding="utf-8")
                    return True
                except Exception:
                    return False

            old_ok = _write_rev(base_ref, old_file)
            # Prefer working tree for head to capture unstaged changes if present
            abs_new = Path(project_root) / rel_path
            if abs_new.exists():
                new_file.write_text(abs_new.read_text(encoding="utf-8"), encoding="utf-8")
                new_ok = True
            else:
                new_ok = _write_rev(head_ref, new_file)

            if not (old_ok and new_ok):
                return None

            proc = subprocess.run(
                [bin_path, str(old_file), str(new_file)],
                capture_output=True,
                text=True,
                timeout=20,
            )
            if proc.returncode != 0:
                return None
            return proc.stdout
    except Exception:
        return None


async def get_git_change_details(target_project: str) -> Dict[str, Any]:
    try:
        from tools.git_tools import get_local_changes_impl, get_diff_against_branch_impl
    except Exception as e:
        print(f"Git tools unavailable: {e}")
        return {}

    base_branch = _detect_base_branch(target_project)
    print(f"[DEBUG git-utils] target_project={target_project}, base_branch={base_branch}")

    try:
        if base_branch:
            print(f"[DEBUG git-utils] Using base...HEAD diff against {base_branch}")
            result = await get_diff_against_branch_impl(target_project, base_branch)
        else:
            print("[DEBUG git-utils] No base branch detected, using local changes (HEAD working tree)")
            result = await get_local_changes_impl(target_project)
    except Exception as e:
        print(f"Git change detection failed: {e}")
        return {}

    if not result.get("success"):
        print("[DEBUG git-utils] git change detection returned success=False")
        return {}

    dbg_changes = result.get("changes", {}) or {}
    dbg_routes = result.get("affected_routes", []) or []
    dbg_focus = result.get("focus_routes", []) or []
    print(
        f"[DEBUG git-utils] changes: modified={len(dbg_changes.get('modified', []))}, "
        f"added={len(dbg_changes.get('added', []))}, "
        f"untracked={len(dbg_changes.get('untracked', []))}, "
        f"affected_routes={len(dbg_routes)}, focus_routes={len(dbg_focus)}"
    )

    return {
        "affected_routes": result.get("affected_routes", []) or [],
        "focus_routes": result.get("focus_routes", []),  # Pass through smart sampling
        "changes": result.get("changes", {}) or {},
        "base_branch": result.get("base_branch", base_branch),
        "dependency_impacts": result.get("dependency_impacts", []) or [],
    }


async def get_change_hints(target_project: str, file_paths: List[str]) -> Dict[str, Any]:
    if not file_paths:
        return {}

    base_branch = _detect_base_branch(target_project)
    diffsitter_bin = os.getenv("DIFFSITTER_BIN")
    ui_exts = (
        ".tsx", ".ts", ".jsx", ".js", ".vue", ".svelte",
        ".css", ".scss", ".less", ".styled", ".mdx", ".md",
    )
    files = [f for f in file_paths if f.endswith(ui_exts)]
    files = files[:40]

    hints: List[Dict[str, str]] = []
    semantic: List[Dict[str, Any]] = []
    for path in files:
        try:
            cmd = ["git", "diff", "--unified=0", "HEAD", "--", path]
            if base_branch:
                # Use 3-dot diff to ignore upstream noise
                cmd = ["git", "diff", "--unified=0", f"{base_branch}...HEAD", "--", path]
            result = subprocess.run(
                cmd,
                cwd=target_project,
                capture_output=True,
                text=True,
                timeout=10,
            )
            if result.returncode != 0:
                continue
            diff_text = result.stdout
            file_hints = _collect_change_hints(diff_text, max_items=10)
            for hint in file_hints:
                hints.append({"file": path, **hint})

            if analyze_semantic_diff:
                semantic_result = analyze_semantic_diff(path, diff_text)
                if diffsitter_bin and base_branch:
                    ds_output = _run_diffsitter(
                        diffsitter_bin,
                        target_project,
                        base_branch,
                        "HEAD",
                        path,
                    )
                    if ds_output:
                        semantic_result = semantic_result or {"file": path, "changes": []}
                        semantic_result["engine"] = "diffsitter"
                        semantic_result["diffsitter"] = ds_output
                if semantic_result and semantic_result.get("changes"):
                    semantic.append(semantic_result)

            if len(hints) >= 40:
                break
        except Exception:
            continue

    if not hints:
        resp = {"files": files}
        if semantic:
            resp["semantic"] = semantic
        return resp

    resp = {"files": files, "hints": hints}
    if semantic:
        resp["semantic"] = semantic
    return resp
