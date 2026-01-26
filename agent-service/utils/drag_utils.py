import asyncio
from typing import Any, Dict

from utils.ui_overlay import set_agent_pointer, set_agent_overlay


async def _get_pointer_position(browser: Any) -> Dict[str, float]:
    try:
        page = await browser.get_current_page()
        pos = await page.evaluate("""
        () => {
          const pointer = document.getElementById('agent-pointer');
          if (!pointer) return null;
          return {
            x: parseFloat(pointer.style.left || '0'),
            y: parseFloat(pointer.style.top || '0'),
            visible: pointer.classList.contains('visible')
          };
        }
        """)
        return pos or {}
    except Exception:
        return {}


async def _set_agent_pointer(page: Any, x: float, y: float, visible: bool = True) -> None:
    await set_agent_pointer(page, x, y, visible)


async def _maybe_drag_between(page: Any, start: Dict[str, float], end: Dict[str, float]) -> bool:
    if not page or not start or not end:
        return False
    try:
        source = await page.query_selector(f"[data-testid='{start.get('testid')}']") if start.get("testid") else None
        target = await page.query_selector(f"[data-testid='{end.get('testid')}']") if end.get("testid") else None
        if not source or not target:
            return False
        await _set_agent_pointer(page, start["x"], start["y"], True)
        await asyncio.sleep(0.25)
        await source.drag_to(target)
        await asyncio.sleep(0.4)
        await _set_agent_pointer(page, end["x"], end["y"], False)
        return True
    except Exception:
        return False


async def maybe_perform_visual_drag(task: str, browser: Any, websocket: Any, set_pointer_func=None) -> bool:
    """
    If the task contains 'drag' intent, try to perform a visual drag between two points.
    This is a simplified placeholder; real implementation should parse task for coordinates/testids.
    """
    if "drag" not in task.lower():
        return False
    set_pointer = set_pointer_func or _set_agent_pointer
    try:
        page = await browser.get_current_page()
    except Exception:
        page = None
    if page is None:
        return False

    # Placeholder drag positions; in real cases parse task or config
    start = {"x": 200, "y": 200}
    end = {"x": 400, "y": 200}

    try:
        await set_agent_overlay(browser, "执行拖拽中...", True)
        await set_pointer(page, start["x"], start["y"], True)
        await asyncio.sleep(0.3)
        await page.mouse.move(start["x"], start["y"])
        await page.mouse.down()
        await page.mouse.move(end["x"], end["y"], steps=15)
        await page.mouse.up()
        await set_pointer(page, end["x"], end["y"], False)
        await asyncio.sleep(0.2)
        await set_agent_overlay(browser, "拖拽完成，继续执行...", True)
        return True
    except Exception:
        return False
