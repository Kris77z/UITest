"""
Lightweight dependency graph walker to map changed files to Next.js entries.

Goal: given a list of changed files, find which `app/**/page.tsx|layout.tsx|route.ts`
files import (directly or transitively) those changes.

This is a simplified, dependency-free fallback to dependency-cruiser/skott. It
parses relative imports in TS/JS files and performs a reverse traversal.
"""

from __future__ import annotations

import os
import re
from pathlib import Path
from typing import Dict, List, Set

IGNORE_DIRS = {
    "node_modules",
    ".git",
    ".next",
    "dist",
    "build",
    "__pycache__",
    ".venv",
    "venv",
    ".turbo",
    ".cache",
}

EXTS = (".ts", ".tsx", ".js", ".jsx")

IMPORT_RE = re.compile(r"""import\s+[^'"]*['"]([^'"]+)['"]""")


def _should_skip(path: Path) -> bool:
    return any(part in IGNORE_DIRS for part in path.parts)


def _normalize(path: Path, root: Path) -> str:
    try:
        return str(path.resolve().relative_to(root.resolve()))
    except Exception:
        return str(path)


def _resolve_import(importer: Path, target: str) -> Path | None:
    if not target.startswith("."):
        return None
    base = (importer.parent / target).resolve()
    # Try with extensions and index files
    candidates = [
        base,
        base.with_suffix(".ts"),
        base.with_suffix(".tsx"),
        base.with_suffix(".js"),
        base.with_suffix(".jsx"),
        base / "index.ts",
        base / "index.tsx",
        base / "index.js",
        base / "index.jsx",
    ]
    for candidate in candidates:
        if candidate.exists():
            return candidate
    return None


def _scan_imports(project_root: Path) -> Dict[str, List[str]]:
    """
    Return forward graph: file -> [imports...], paths are relative to project_root.
    """
    graph: Dict[str, List[str]] = {}
    for path in project_root.rglob("*"):
        if _should_skip(path) or path.is_dir():
            continue
        if path.suffix not in EXTS:
            continue

        rel = _normalize(path, project_root)
        graph.setdefault(rel, [])

        try:
            text = path.read_text(encoding="utf-8", errors="ignore")
        except Exception:
            continue

        for match in IMPORT_RE.finditer(text):
            target = match.group(1)
            resolved = _resolve_import(path, target)
            if not resolved:
                continue
            rel_dep = _normalize(resolved, project_root)
            graph[rel].append(rel_dep)

    return graph


def _invert_graph(graph: Dict[str, List[str]]) -> Dict[str, List[str]]:
    rev: Dict[str, List[str]] = {}
    for src, deps in graph.items():
        for dep in deps:
            rev.setdefault(dep, []).append(src)
    return rev


def _route_from_entry(entry_path: Path, project_root: Path) -> str:
    parts = entry_path.relative_to(project_root).parts
    if "app" not in parts:
        return ""
    app_idx = parts.index("app")
    segments = list(parts[app_idx + 1 : -1])  # exclude filename
    if not segments:
        return "/"
    route_parts = []
    for seg in segments:
        if seg.startswith("[") and seg.endswith("]"):
            route_parts.append(":" + seg[1:-1].lstrip("..."))
        else:
            route_parts.append(seg)
    return "/" + "/".join(route_parts)


def _compute_via_ts_morph(project_path: str, changed_files: List[str]) -> List[Dict[str, str]]:
    """
    Attempt to use ts-morph JS helper (supports path aliases).
    """
    import json
    import subprocess
    helper = Path(__file__).parent / "ts_morph_impact.js"
    if not helper.exists():
        return []
    try:
        proc = subprocess.run(
            ["node", str(helper)],
            input=json.dumps({
                "projectPath": str(Path(project_path).resolve()),
                "changedFiles": changed_files,
            }),
            text=True,
            capture_output=True,
            timeout=20,
        )
        if proc.returncode != 0:
            print(f"ts-morph impact failed: {proc.stderr.strip()}")
            return []
        data = json.loads(proc.stdout or "{}")
        return data.get("entries", [])
    except Exception as e:
        print(f"ts-morph impact exception: {e}")
        return []


def compute_affected_entries(project_path: str, changed_files: List[str], max_depth: int = 10) -> List[Dict[str, str]]:
    """
    Given changed files (relative to project_path), return impacted Next.js entries.
    Prefers ts-morph helper (alias-aware); falls back to heuristic parser.
    """
    ts_morph_result = _compute_via_ts_morph(project_path, changed_files)
    if ts_morph_result:
        return ts_morph_result

    root = Path(project_path).resolve()
    graph = _scan_imports(root)
    rev = _invert_graph(graph)

    queue: List[str] = []
    for f in changed_files:
        queue.append(f)

    seen: Set[str] = set(queue)
    entries: List[Dict[str, str]] = []

    depth = 0
    while queue and depth < max_depth:
        next_queue: List[str] = []
        for dep in queue:
            parents = rev.get(dep, [])
            for parent in parents:
                if parent in seen:
                    continue
                seen.add(parent)
                next_queue.append(parent)

                # If parent is an entry file, record it
                parent_path = root / parent
                if parent_path.name in {"page.tsx", "layout.tsx", "route.ts"} and "app" in parent_path.parts:
                    route = _route_from_entry(parent_path, root)
                    entries.append({
                        "entry": parent,
                        "route": route,
                        "via": dep,
                        "reasons": [f"{dep} -> {parent}"],
                        "risk": "medium" if parent_path.name == "page.tsx" else "high",
                    })
        queue = next_queue
        depth += 1

    # De-duplicate by entry
    dedup: Dict[str, Dict[str, str]] = {}
    for item in entries:
        key = item["entry"]
        if key not in dedup:
            dedup[key] = item
    return list(dedup.values())
