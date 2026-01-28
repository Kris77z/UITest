"""
Skill Base - 装饰器与数据模型

提供 @skill 装饰器用于注册 Skill Pack，
以及 SkillResult 数据模型用于统一返回格式。
"""
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional
import time
import functools

# 全局 Skill 注册表
_registry: Dict[str, Dict[str, Any]] = {}


@dataclass
class SkillResult:
    """Skill 执行结果"""
    skill_name: str
    passed: bool
    issues: List[str] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)
    details: Dict[str, Any] = field(default_factory=dict)
    execution_time_ms: int = 0
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "skill_name": self.skill_name,
            "passed": self.passed,
            "issues": self.issues,
            "warnings": self.warnings,
            "details": self.details,
            "execution_time_ms": self.execution_time_ms,
        }


def skill(
    name: str,
    description: str,
    category: str = "quality",
    deterministic: bool = True
):
    """
    Skill 装饰器 - 自动注册到全局 Registry
    
    Args:
        name: Skill 唯一标识符 (e.g. "console_check")
        description: Skill 描述，用于展示和 Agent 理解
        category: 分类 (quality, interaction, performance 等)
        deterministic: 是否为确定性 Skill (True=不需要LLM, False=需要Agent)
    
    Example:
        @skill(
            name="console_check",
            description="检测页面 Console 错误和警告",
            deterministic=True
        )
        async def console_check(page) -> SkillResult:
            ...
    """
    def decorator(func: Callable):
        @functools.wraps(func)
        async def wrapper(*args, **kwargs):
            start_time = time.time()
            try:
                result = await func(*args, **kwargs)
                # 自动填充执行时间
                if isinstance(result, SkillResult):
                    result.execution_time_ms = int((time.time() - start_time) * 1000)
                return result
            except Exception as e:
                # 异常时返回失败结果
                return SkillResult(
                    skill_name=name,
                    passed=False,
                    issues=[f"Skill execution error: {str(e)}"],
                    execution_time_ms=int((time.time() - start_time) * 1000)
                )
        
        # 注册到全局 Registry
        _registry[name] = {
            "name": name,
            "description": description,
            "category": category,
            "deterministic": deterministic,
            "function": wrapper,
        }
        
        return wrapper
    return decorator
