from typing import Any, Dict, Optional
from llm_index import build_llm_index_json


def build_code_context() -> Optional[str]:
    """Load legacy LLM index context if available."""
    try:
        index_json = build_llm_index_json()
        if index_json and index_json != "{}":
            return f"LLM_INDEX\n{index_json}"
    except Exception as e:
        print(f"Warning: Failed to load LLM index: {e}")
    return None
