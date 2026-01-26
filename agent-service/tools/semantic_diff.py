"""
Lightweight semantic diff classifier for UI-focused repos.

Purpose: Given a git diff text for a single file, extract coarse semantic
signals that are useful for UI Surface Mapping (behavior vs. style vs. copy).

This is a heuristic MVP intended to be replaced/upgraded by ts-morph or
diffsitter-backed analysis. Keep it dependency-free so it runs everywhere.
"""

from __future__ import annotations

import re
from typing import Any, Dict, List


RISK_ORDER = {"high": 3, "medium": 2, "low": 1}


def _classify_line(line: str) -> List[Dict[str, str]]:
    """
    Classify a single diff line (without the leading +/-).
    Returns a list of semantic tags with confidence.
    """
    tags: List[Dict[str, str]] = []
    lower = line.lower()

    # Event / handler changes
    if any(tok in line for tok in ["onClick", "onSubmit", "onChange", "onBlur", "onKey", "handle", "submit", "click"]):
        tags.append({"type": "handler_change", "confidence": "high"})

    # Logic / guard changes
    if re.search(r"\bif\s*\(|\?\s*:", line) or "&&" in line or "||" in line:
        tags.append({"type": "logic_branch_change", "confidence": "high"})

    # Props / interaction toggles
    if re.search(r"\b(disabled|loading|variant|type|size|required|placeholder|label|aria-|data-testid)\b", lower):
        tags.append({"type": "prop_change", "confidence": "medium"})

    # Navigation / routing
    if re.search(r"\bhref=|router\.|useRouter|navigate|link\b", lower):
        tags.append({"type": "navigation_change", "confidence": "high"})

    # Text / copy
    if re.search(r"\"[^\"]+\"|'[^']+'", line) and not re.search(r"import |from ", line):
        tags.append({"type": "text_change", "confidence": "low"})

    # Styling
    if "className" in line or "style" in line:
        tags.append({"type": "style_change", "confidence": "low"})

    return tags


def _dedupe(changes: List[Dict[str, str]]) -> List[Dict[str, str]]:
    seen = set()
    result = []
    for item in changes:
        key = (item.get("type"), item.get("snippet"))
        if key in seen:
            continue
        seen.add(key)
        result.append(item)
    return result


def analyze_semantic_diff(file_path: str, diff_text: str) -> Dict[str, Any]:
    """
    Analyze a git diff (unified format) for a single file and return semantic signals.
    """
    changes: List[Dict[str, str]] = []

    for raw in diff_text.splitlines():
        if not raw or raw.startswith(("+++", "---", "@@")):
            continue
        op = raw[0]
        if op not in {"+", "-"}:
            continue
        line = raw[1:]
        for tag in _classify_line(line):
            changes.append({
                "type": tag["type"],
                "confidence": tag["confidence"],
                "op": "add" if op == "+" else "del",
                "snippet": line.strip()[:200],
            })

    changes = _dedupe(changes)

    if not changes:
        return {"file": file_path, "changes": [], "risk": "low"}

    top_risk = max((c["confidence"] for c in changes), key=lambda r: RISK_ORDER.get(r, 1))
    return {
        "file": file_path,
        "changes": changes,
        "risk": top_risk,
    }
