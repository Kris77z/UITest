"""
Storybook utilities for component→story mapping.

Minimal implementation:
- Scan for `.storybook` folder and `*.stories.*` files
- Persist a story_map.json for LLM retrieval / fallback logic

If no Storybook assets are found, writes a sentinel with `status: storybook_missing`.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Dict, List


STORY_EXTS = (".stories.tsx", ".stories.ts", ".stories.jsx", ".stories.js", ".stories.mdx")
IGNORE_DIRS = {
    "node_modules",
    ".git",
    ".next",
    "dist",
    "build",
    "__pycache__",
    "reference_code",  # avoid sample code noise
}


def _scan_story_files(project_root: Path) -> List[Path]:
    files: List[Path] = []
    for path in project_root.rglob("*"):
        if any(part in IGNORE_DIRS for part in path.parts):
            continue
        if path.suffixes and "".join(path.suffixes) in STORY_EXTS:
            files.append(path)
    return files


def _infer_story_id(story_path: Path, project_root: Path) -> str:
    """
    Derive a best-effort story id path, used to build Storybook URL.
    Example: src/components/Button/Button.stories.tsx -> example/button--primary (placeholder)
    """
    rel = story_path.relative_to(project_root)
    stem = story_path.stem.replace(".stories", "")
    # Basic kebab-case
    story = stem.replace("_", "-").replace(" ", "-").lower()
    # Use parent parts as namespace
    parents = [p for p in rel.parent.parts if p not in ("src", "components", "stories")]
    ns = "-".join(parents).lower()
    if ns:
        return f"{ns}-{story}--default"
    return f"{story}--default"


def generate_story_map(project_root: str, output_path: str = "llm_index/story_map.json") -> Dict:
    """
    Scan project for Storybook stories and persist a map JSON.
    Returns the map dict.
    """
    root = Path(project_root).resolve()
    stories = _scan_story_files(root)
    storybook_dir = root / ".storybook"

    if not stories:
        data = {
            "status": "storybook_missing",
            "components": [],
            "notes": [
                "No .storybook directory or *.stories.* files detected.",
                "Fallback: use dependency graph reverse lookup for page-level testing.",
            ],
        }
    else:
        items = []
        for story in stories:
            items.append({
                "file": str(story.relative_to(root)),
                "story_id": _infer_story_id(story, root),
                "url": f"http://localhost:6006/?path=/story/{_infer_story_id(story, root)}",
            })
        data = {
            "status": "storybook_found",
            "components": items,
            "storybook_dir": str(storybook_dir.relative_to(root)) if storybook_dir.exists() else None,
        }

    out_path = Path(project_root) / output_path
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return data


if __name__ == "__main__":
    generate_story_map(Path(__file__).resolve().parents[1])
