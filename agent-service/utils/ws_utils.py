import asyncio
from pathlib import Path
from typing import Dict, Any
from fastapi import WebSocket, WebSocketDisconnect
from utils.log_utils import append_run_log


async def safe_send_json(websocket: WebSocket, payload: Dict[str, Any]) -> None:
    try:
        await websocket.send_json(payload)
        try:
            log_path = getattr(getattr(websocket, "state", None), "log_path", None)
            if log_path:
                append_run_log(Path(log_path), {
                    "type": "ws",
                    "timestamp": asyncio.get_event_loop().time(),
                    "payload": payload,
                })
        except Exception:
            pass
    except (WebSocketDisconnect, RuntimeError):
        return
    except Exception:
        return
