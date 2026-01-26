import json
from pathlib import Path
from typing import Any, Dict


def append_run_log(log_path: Path, payload: Dict[str, Any]) -> None:
    try:
        log_path.parent.mkdir(parents=True, exist_ok=True)
        with log_path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(payload, ensure_ascii=False) + "\n")
    except Exception as e:
        print(f"Run log write failed: {e}")
