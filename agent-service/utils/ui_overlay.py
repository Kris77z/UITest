import base64
from typing import Any, Dict

from utils.ws_utils import safe_send_json


async def set_agent_overlay(browser: Any, status_text: str, active: bool = True) -> None:
    if browser is None:
        return
    try:
        page = await browser.get_current_page()
    except Exception:
        page = None
    if page is None:
        return

    inject_script = """
    () => {
      if (document.getElementById('agent-hud-root')) return;

      const style = document.createElement('style');
      style.id = 'agent-hud-styles';
      style.textContent = `
        @keyframes agent-scan {
          0% { transform: translateY(-100%); opacity: 0; }
          10% { opacity: 0.6; }
          90% { opacity: 0.6; }
          100% { transform: translateY(100vh); opacity: 0; }
        }
        @keyframes agent-pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.5; transform: scale(0.95); }
        }
        @keyframes agent-breathe {
          0%, 100% { box-shadow: 0 0 8px rgba(59, 130, 246, 0.4); }
          50% { box-shadow: 0 0 8px rgba(59, 130, 246, 0); }
        }
        @keyframes agent-slide-in {
          0% { opacity: 0; transform: translate(-50%, -20px); }
          100% { opacity: 1; transform: translate(-50%, 0); }
        }
        #agent-hud-root {
          position: fixed;
          inset: 0;
          pointer-events: none;
          z-index: 2147483647;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        }
        #agent-scan-line {
          position: absolute;
          left: 0; right: 0; top: 0;
          width: 100%;
          height: 3px;
          background: linear-gradient(90deg, transparent 0%, rgba(59, 130, 246, 0.3) 20%, rgba(59, 130, 246, 0.8) 50%, transparent 100%);
          opacity: 0;
          transform: translateY(-100%);
          pointer-events: none;
        }
        #agent-scan-line.scanning {
          display: block;
          opacity: 0.9;
          animation: agent-scan 2.5s linear infinite;
        }
        #agent-status-capsule {
          position: absolute;
          left: 50%;
          bottom: 20px;
          transform: translate(-50%, 0);
          animation: agent-slide-in 0.4s cubic-bezier(0.16, 1, 0.3, 1);
          z-index: 2147483646;
        }
        .agent-pill {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 10px 20px;
          background: rgba(15, 23, 42, 0.88);
          backdrop-filter: blur(16px);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 50px;
          color: #f1f5f9;
          box-shadow: 0 0 4px 0px rgba(0, 0, 0, 0.25), 0 10px 40px rgba(0, 0, 0, 0.05);
          font-size: 13px;
          font-weight: 500;
        }
        .agent-pill .status-dot {
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: #10b981;
          box-shadow: 0 0 0 12px rgba(16, 185, 129, 0.1);
          transition: all 0.3s ease;
        }
        .agent-pill .status-dot.error {
          background: #ef4444;
          box-shadow: 0 0 0 12px rgba(239, 68, 68, 0.1);
        }
        .agent-pill .status-dot.active {
          animation: agent-pulse 0.5s ease-in-out infinite;
        }
        .agent-content {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .agent-label {
          font-size: 9px;
          text-transform: uppercase;
          letter-spacing: 1.5px;
          color: rgba(148, 163, 184, 0.8);
        }
        .agent-message {
          color: #10b981;
          font-weight: 600;
          letter-spacing: 0.5px;
        }
        .agent-message.error {
          color: #ef4444;
        }
        .agent-pointer {
          position: fixed;
          width: 18px;
          height: 18px;
          background: #38bdf8;
          border-radius: 50%;
          box-shadow: 0 0 0 8px rgba(56, 189, 248, 0.15);
          transform: translate(-50%, -50%);
          pointer-events: none;
          z-index: 2147483647;
          opacity: 0;
          transition: opacity 0.2s ease;
        }
        .agent-pointer.visible {
          opacity: 1;
        }
      `;
      document.head.appendChild(style);

      const root = document.createElement('div');
      root.id = 'agent-hud-root';

      const scanLine = document.createElement('div');
      scanLine.id = 'agent-scan-line';
      root.appendChild(scanLine);

      const capsule = document.createElement('div');
      capsule.id = 'agent-status-capsule';

      const pill = document.createElement('div');
      pill.className = 'agent-pill';

      const dot = document.createElement('div');
      dot.className = 'status-dot active';
      pill.appendChild(dot);

      const content = document.createElement('div');
      content.className = 'agent-content';
      const label = document.createElement('div');
      label.className = 'agent-label';
      label.textContent = 'Agent';
      const message = document.createElement('div');
      message.className = 'agent-message';
      message.textContent = 'Initializing...';
      content.appendChild(label);
      content.appendChild(message);

      pill.appendChild(content);
      capsule.appendChild(pill);
      root.appendChild(capsule);

      const pointer = document.createElement('div');
      pointer.id = 'agent-pointer';
      pointer.className = 'agent-pointer';
      root.appendChild(pointer);

      document.body.appendChild(root);
    }
    """

    status_script = f"""
    () => {{
      const root = document.getElementById('agent-hud-root');
      if (!root) return;
      const msgEl = root.querySelector('.agent-message');
      const dotEl = root.querySelector('.status-dot');
      const scanLine = document.getElementById('agent-scan-line');
      if (msgEl) {{
        msgEl.textContent = {status_text!r};
        msgEl.classList.toggle('error', {str(not active).lower()});
      }}
      if (dotEl) {{
        dotEl.classList.toggle('active', {str(active).lower()});
        dotEl.classList.toggle('error', {str(not active).lower()});
      }}
      if (scanLine) {{
        scanLine.classList.toggle('scanning', {str(active).lower()});
      }}
    }}
    """

    try:
        await page.add_script_tag(content=inject_script)
        await page.evaluate(status_script)
    except Exception:
        return


async def set_agent_pointer(page: Any, x: float, y: float, visible: bool = True) -> None:
    if page is None:
        return
    script = f"""
    () => {{
      const pointer = document.getElementById('agent-pointer');
      if (!pointer) return;
      pointer.style.left = '{x}px';
      pointer.style.top = '{y}px';
      pointer.classList.toggle('visible', {str(visible).lower()});
    }}
    """
    try:
        await page.evaluate(script)
    except Exception:
        return


async def set_thought_stream(browser: Any, thought: str, visible: bool = True) -> None:
    if browser is None:
        return
    try:
        page = await browser.get_current_page()
    except Exception:
        page = None
    if page is None:
        return
    script = f"""
    () => {{
      const id = 'agent-thought-stream';
      let el = document.getElementById(id);
      if (!el) {{
        el = document.createElement('div');
        el.id = id;
        el.style.position = 'fixed';
        el.style.right = '12px';
        el.style.bottom = '12px';
        el.style.background = 'rgba(0, 0, 0, 0.85)';
        el.style.color = '#fff';
        el.style.padding = '10px 14px';
        el.style.borderRadius = '12px';
        el.style.maxWidth = '320px';
        el.style.fontSize = '12px';
        el.style.lineHeight = '1.5';
        el.style.zIndex = 2147483646;
        el.style.boxShadow = '0 8px 24px rgba(0,0,0,0.2)';
        document.body.appendChild(el);
      }}
      el.textContent = {thought!r};
      el.style.display = {str(visible).lower()} ? 'block' : 'none';
    }}
    """
    try:
        await page.evaluate(script)
    except Exception:
        return
