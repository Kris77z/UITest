"""
Fixture discovery for Storybook and React Cosmos.

Produces a fixtures_map.json that lists stable preview URLs so the agent can
target component-level entry points instead of full pages.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Dict, List, Optional, Tuple
from urllib.parse import quote

if __name__ == "__main__":
    import sys
    sys.path.append(str(Path(__file__).resolve().parents[1]))  # Add agent-service root to path
    from tools.storybook_tools import generate_story_map
else:
    from tools.storybook_tools import generate_story_map

IGNORE_DIRS = {
    "node_modules",
    ".git",
    ".next",
    "dist",
    "build",
    "__pycache__",
    "reference_code",
    "venv",
    ".venv",
}

# Cosmos supports JSX/TSX/MDX fixtures
COSMOS_FIXTURE_EXTS = {".js", ".jsx", ".ts", ".tsx", ".md", ".mdx"}


def _load_package_json(root: Path) -> Tuple[Dict, Optional[Path]]:
    pkg_path = root / "package.json"
    if not pkg_path.exists():
        return {}, None
    try:
        return json.loads(pkg_path.read_text(encoding="utf-8")), pkg_path
    except Exception:
        return {}, pkg_path


def _find_cosmos_config(root: Path) -> Optional[Path]:
    for name in ("cosmos.config.json", "cosmos.config.js", "cosmos.config.ts"):
        candidate = root / name
        if candidate.exists():
            return candidate
    return None


def detect_fixture_framework(project_root: str) -> Dict[str, Dict]:
    root = Path(project_root).resolve()
    pkg, pkg_path = _load_package_json(root)
    deps = {**pkg.get("dependencies", {}), **pkg.get("devDependencies", {})}

    def _has_storybook() -> bool:
        return any("storybook" in name.lower() for name in deps.keys())

    def _has_cosmos() -> bool:
        return any("react-cosmos" in name.lower() or name.lower() == "cosmos" for name in deps.keys())

    cosmos_config = _find_cosmos_config(root)

    return {
        "storybook": {
            "detected": _has_storybook(),
        },
        "react_cosmos": {
            "detected": _has_cosmos() or cosmos_config is not None,
            "config_path": str(cosmos_config) if cosmos_config else None,
        },
        "package_json": str(pkg_path) if pkg_path else None,
    }


def _should_ignore(path: Path) -> bool:
    return any(part in IGNORE_DIRS for part in path.parts)


def _load_cosmos_config(root: Path) -> Tuple[Dict, Optional[Path], List[str]]:
    """
    Load cosmos.config.json if present.
    Returns (config, path, notes)
    """
    notes: List[str] = []
    config_path = _find_cosmos_config(root)
    if not config_path:
        return {}, None, notes
    if config_path.suffix != ".json":
        notes.append(f"Cosmos config at {config_path.name} is not JSON; using defaults.")
        return {}, config_path, notes
    try:
        data = json.loads(config_path.read_text(encoding="utf-8"))
        return data, config_path, notes
    except Exception as e:
        notes.append(f"Failed to parse cosmos.config.json: {e}")
        return {}, config_path, notes


def _iter_cosmos_fixture_files(root: Path, fixtures_dir: str, fixture_suffix: str) -> List[Path]:
    files: List[Path] = []
    for path in root.rglob("*"):
        if _should_ignore(path):
            continue
        if not path.is_file():
            continue
        if path.suffix not in COSMOS_FIXTURE_EXTS:
            continue
        name = path.name
        if fixtures_dir and fixtures_dir in path.parts:
            files.append(path)
            continue
        if f".{fixture_suffix}." in name:
            files.append(path)
            continue
        if name.startswith("fixture.") and path.suffix in COSMOS_FIXTURE_EXTS:
            files.append(path)
    return files


def _build_fixture_urls(renderer_base: str, playground_base: str, fixture_id: str) -> Dict[str, str]:
    renderer_sep = "&" if "?" in renderer_base else "?"
    playground_sep = "&" if "?" in playground_base else "?"
    return {
        "renderer_url": f"{renderer_base}{renderer_sep}fixtureId={fixture_id}",
        "playground_url": f"{playground_base}{playground_sep}fixtureId={fixture_id}",
    }


def _scan_react_cosmos(root: Path) -> Dict:
    config, config_path, notes = _load_cosmos_config(root)
    fixtures_dir = config.get("fixturesDir", "__fixtures__")
    fixture_suffix = config.get("fixtureFileSuffix", "fixture")
    hostname = config.get("hostname", "localhost")
    port = config.get("port", 5000)
    base_url = config.get("publicUrl") or f"http://{hostname}:{port}"
    renderer_base = config.get("rendererUrl") or f"{base_url}/renderer.html"
    playground_base = config.get("playgroundUrl") or base_url

    fixtures = []
    for file_path in _iter_cosmos_fixture_files(root, fixtures_dir, fixture_suffix):
        rel = str(file_path.relative_to(root)).replace(os.sep, "/")
        fixture_id = quote(json.dumps({"path": rel, "name": None}))
        urls = _build_fixture_urls(renderer_base, playground_base, fixture_id)
        fixtures.append({
            "file": rel,
            "fixture_id": fixture_id,
            **urls,
        })

    status = "detected" if fixtures else "not_found"
    return {
        "status": status,
        "config_path": str(config_path) if config_path else None,
        "renderer_base": renderer_base,
        "playground_base": playground_base,
        "fixtures": fixtures,
        "notes": notes,
    }


def scan_project_fixtures(project_root: str, output_path: str = "llm_index/fixtures_map.json") -> Dict:
    """
    Scan the project for Storybook/Cosmos fixtures and persist a fixtures_map.json.
    """
    root = Path(project_root).resolve()
    detection = detect_fixture_framework(str(root))

    # Storybook reuse existing generator
    storybook_map = generate_story_map(str(root), output_path="llm_index/story_map.json")

    # React Cosmos (best-effort)
    cosmos_map = _scan_react_cosmos(root)

    frameworks = []
    if storybook_map.get("status") == "storybook_found":
        frameworks.append("storybook")
    if cosmos_map.get("status") == "detected":
        frameworks.append("react-cosmos")

    result = {
        "frameworks": frameworks,
        "storybook": storybook_map,
        "react_cosmos": cosmos_map,
        "detection": detection,
    }

    out_path = root / output_path
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    return result


if __name__ == "__main__":
    project = Path(__file__).resolve().parents[1]
    data = scan_project_fixtures(str(project))
    print(json.dumps(data, ensure_ascii=False, indent=2))
