"""
Console Check Skill

检测页面的 Console 错误和警告。
这是一个确定性 Skill，不需要 LLM。
"""
from typing import List, Dict, Any
from playwright.async_api import Page, ConsoleMessage

from .base import skill, SkillResult


# 收集 Console 日志的容器
_console_logs: List[Dict[str, Any]] = []


def _on_console(msg: ConsoleMessage):
    """Console 事件处理器"""
    _console_logs.append({
        "type": msg.type,
        "text": msg.text,
        "location": str(msg.location) if msg.location else None,
    })


def _on_page_error(error: Exception):
    """页面错误事件处理器 (未捕获的异常)"""
    _console_logs.append({
        "type": "pageerror",
        "text": str(error),
        "location": None,
    })


def setup_console_listeners(page: Page):
    """
    为页面设置 Console 监听器
    应在页面导航前调用
    """
    global _console_logs
    _console_logs = []  # 清空之前的日志
    
    page.on("console", _on_console)
    page.on("pageerror", _on_page_error)


def clear_console_logs():
    """清空收集的日志"""
    global _console_logs
    _console_logs = []


@skill(
    name="console_check",
    description="检测页面 Console 错误和警告，识别 JavaScript 运行时问题",
    category="quality",
    deterministic=True
)
async def console_check(page: Page) -> SkillResult:
    """
    检测页面 Console 错误和警告
    
    Args:
        page: Playwright Page 对象 (已导航到目标页面)
    
    Returns:
        SkillResult 包含检测到的错误和警告
    """
    global _console_logs
    
    errors: List[str] = []
    warnings: List[str] = []
    info_count = 0
    
    for log in _console_logs:
        log_type = log.get("type", "")
        log_text = log.get("text", "")
        
        if log_type == "error" or log_type == "pageerror":
            # 过滤掉一些常见的无害错误
            if _should_ignore_error(log_text):
                continue
            errors.append(log_text)
        elif log_type == "warning":
            warnings.append(log_text)
        elif log_type in ("log", "info"):
            info_count += 1
    
    passed = len(errors) == 0
    
    return SkillResult(
        skill_name="console_check",
        passed=passed,
        issues=errors,
        warnings=warnings,
        details={
            "total_logs": len(_console_logs),
            "error_count": len(errors),
            "warning_count": len(warnings),
            "info_count": info_count,
        }
    )


def _should_ignore_error(text: str) -> bool:
    """
    判断是否应该忽略某些常见的无害错误
    """
    ignore_patterns = [
        "favicon.ico",
        "Failed to load resource: net::ERR_FAVICON",
        # Chrome DevTools 相关
        "DevTools",
        # 第三方追踪脚本常见错误
        "googletagmanager",
        "analytics",
        # CORS 预检请求
        "Access-Control-Allow-Origin",
    ]
    
    text_lower = text.lower()
    for pattern in ignore_patterns:
        if pattern.lower() in text_lower:
            return True
    
    return False
