"""
Browser Session Manager
========================
借鉴 mcp-server-browserbase 的 SessionManager 设计。

Features:
- 会话复用：同一个 session_id 可以复用 Browser 实例
- Mutex 防并发：防止多个请求同时创建会话
- Stale 检测：会话过期后自动重建
- 优雅关闭：处理各种边界情况
"""

import asyncio
import os
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Dict, Optional
from uuid import uuid4


@dataclass
class BrowserSession:
    """浏览器会话信息"""
    session_id: str
    browser: Any  # Browser instance from browser-use
    created_at: datetime = field(default_factory=datetime.now)
    last_used_at: datetime = field(default_factory=datetime.now)
    is_alive: bool = True
    
    def touch(self):
        """更新最后使用时间"""
        self.last_used_at = datetime.now()


class BrowserSessionManager:
    """
    浏览器会话管理器
    
    Usage:
        manager = BrowserSessionManager()
        session = await manager.get_or_create_session()
        # ... use session.browser ...
        await manager.cleanup_session(session.session_id)
    """
    
    def __init__(self, default_timeout_seconds: int = 300):
        self._sessions: Dict[str, BrowserSession] = {}
        self._default_session_id: Optional[str] = None
        self._creation_lock = asyncio.Lock()
        self._cleanup_lock = asyncio.Lock()
        self._default_timeout = default_timeout_seconds
        
    @property
    def active_session_count(self) -> int:
        """当前活跃会话数"""
        return len([s for s in self._sessions.values() if s.is_alive])
    
    def _generate_session_id(self) -> str:
        """生成唯一会话 ID"""
        return f"session_{datetime.now().strftime('%Y%m%d_%H%M%S')}_{uuid4().hex[:8]}"
    
    async def get_or_create_session(
        self,
        session_id: Optional[str] = None,
        browser_kwargs: Optional[Dict[str, Any]] = None
    ) -> BrowserSession:
        """
        获取已有会话或创建新会话
        
        Args:
            session_id: 指定会话 ID，如果为 None 则使用默认会话
            browser_kwargs: Browser 初始化参数
            
        Returns:
            BrowserSession 对象
        """
        async with self._creation_lock:
            target_id = session_id or self._default_session_id
            
            # 尝试获取已有会话
            if target_id and target_id in self._sessions:
                session = self._sessions[target_id]
                if await self._is_session_alive(session):
                    session.touch()
                    print(f"[SessionManager] Reusing session: {target_id}")
                    return session
                else:
                    # 会话已失效，清理后重建
                    print(f"[SessionManager] Session {target_id} is stale, recreating...")
                    await self._close_session_internal(session)
                    del self._sessions[target_id]
            
            # 创建新会话
            new_id = session_id or self._generate_session_id()
            session = await self._create_session(new_id, browser_kwargs)
            
            # 如果是默认会话，记录 ID
            if session_id is None:
                self._default_session_id = new_id
            
            return session
    
    async def _create_session(
        self,
        session_id: str,
        browser_kwargs: Optional[Dict[str, Any]] = None
    ) -> BrowserSession:
        """内部方法：创建新会话"""
        try:
            from browser_use import Browser
        except ImportError:
            raise ImportError("browser-use library is not installed")
        
        # 默认 Browser 配置
        default_kwargs = {
            "headless": False,
            "disable_security": True,
            "enable_default_extensions": False,
            "args": ["--no-proxy-server"],
            "keep_alive": True,
            "wait_between_actions": 0.4,
            "window_size": {"width": 1280, "height": 800},
        }
        
        # 合并用户配置
        if browser_kwargs:
            default_kwargs.update(browser_kwargs)
        
        # 清理代理环境变量
        for key in ("http_proxy", "https_proxy", "all_proxy", "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"):
            os.environ.pop(key, None)
        os.environ["NO_PROXY"] = "127.0.0.1,localhost"
        
        print(f"[SessionManager] Creating new session: {session_id}")
        browser = Browser(**default_kwargs)
        
        session = BrowserSession(
            session_id=session_id,
            browser=browser,
        )
        
        self._sessions[session_id] = session
        print(f"[SessionManager] Session created successfully: {session_id}")
        
        return session
    
    async def _is_session_alive(self, session: BrowserSession) -> bool:
        """检查会话是否仍然有效"""
        if not session.is_alive:
            return False
        
        try:
            # 尝试获取当前页面来验证浏览器是否响应
            page = await session.browser.get_current_page()
            return page is not None
        except Exception as e:
            print(f"[SessionManager] Session {session.session_id} health check failed: {e}")
            session.is_alive = False
            return False
    
    async def _close_session_internal(self, session: BrowserSession) -> None:
        """内部方法：关闭单个会话"""
        if not session.is_alive:
            return
        
        session.is_alive = False
        
        try:
            print(f"[SessionManager] Closing browser for session: {session.session_id}")
            await session.browser.stop()
            print(f"[SessionManager] Session closed: {session.session_id}")
        except Exception as e:
            print(f"[SessionManager] Warning - Error closing session {session.session_id}: {e}")
    
    async def cleanup_session(self, session_id: str) -> None:
        """
        清理指定会话
        
        Args:
            session_id: 要清理的会话 ID
        """
        async with self._cleanup_lock:
            if session_id not in self._sessions:
                print(f"[SessionManager] Session not found: {session_id}")
                return
            
            session = self._sessions[session_id]
            await self._close_session_internal(session)
            del self._sessions[session_id]
            
            # 如果清理的是默认会话，重置默认 ID
            if self._default_session_id == session_id:
                self._default_session_id = None
    
    async def cleanup_all_sessions(self) -> None:
        """清理所有会话"""
        async with self._cleanup_lock:
            print(f"[SessionManager] Closing all {len(self._sessions)} sessions...")
            
            for session_id in list(self._sessions.keys()):
                session = self._sessions[session_id]
                await self._close_session_internal(session)
            
            self._sessions.clear()
            self._default_session_id = None
            print("[SessionManager] All sessions closed")
    
    async def cleanup_stale_sessions(self, max_idle_seconds: int = 300) -> int:
        """
        清理闲置超时的会话
        
        Args:
            max_idle_seconds: 最大闲置时间（秒）
            
        Returns:
            清理的会话数量
        """
        async with self._cleanup_lock:
            now = datetime.now()
            stale_ids = []
            
            for session_id, session in self._sessions.items():
                idle_seconds = (now - session.last_used_at).total_seconds()
                if idle_seconds > max_idle_seconds:
                    stale_ids.append(session_id)
            
            for session_id in stale_ids:
                session = self._sessions[session_id]
                print(f"[SessionManager] Cleaning up stale session: {session_id}")
                await self._close_session_internal(session)
                del self._sessions[session_id]
            
            if stale_ids:
                print(f"[SessionManager] Cleaned up {len(stale_ids)} stale sessions")
            
            return len(stale_ids)
    
    def get_session(self, session_id: str) -> Optional[BrowserSession]:
        """
        获取指定会话（不创建）
        
        Args:
            session_id: 会话 ID
            
        Returns:
            BrowserSession 或 None
        """
        return self._sessions.get(session_id)
    
    def get_default_session(self) -> Optional[BrowserSession]:
        """获取默认会话（不创建）"""
        if self._default_session_id:
            return self._sessions.get(self._default_session_id)
        return None
    
    def list_sessions(self) -> list[Dict[str, Any]]:
        """列出所有会话信息"""
        return [
            {
                "session_id": s.session_id,
                "created_at": s.created_at.isoformat(),
                "last_used_at": s.last_used_at.isoformat(),
                "is_alive": s.is_alive,
                "is_default": s.session_id == self._default_session_id,
            }
            for s in self._sessions.values()
        ]


# 全局单例
_global_session_manager: Optional[BrowserSessionManager] = None


def get_session_manager() -> BrowserSessionManager:
    """获取全局 SessionManager 单例"""
    global _global_session_manager
    if _global_session_manager is None:
        _global_session_manager = BrowserSessionManager()
    return _global_session_manager
