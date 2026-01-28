"""
Skill Pack Discovery & Registry

自动扫描 skills/ 目录下所有 @skill 装饰的函数并注册。
"""
import importlib
import pkgutil
from pathlib import Path
from typing import Dict, Any, List

from .base import _registry, SkillResult


def discover_skills() -> Dict[str, Any]:
    """
    自动扫描 skills/ 目录下所有模块，触发 @skill 装饰器注册
    返回已注册的所有 Skills
    """
    skills_dir = Path(__file__).parent
    
    for module_info in pkgutil.iter_modules([str(skills_dir)]):
        # 跳过 base 和 __init__
        if module_info.name not in ('base', '__init__'):
            try:
                importlib.import_module(f'.{module_info.name}', package='skills')
            except Exception as e:
                print(f"[SkillDiscovery] Failed to load skill module '{module_info.name}': {e}")
    
    return _registry


def get_all_skills() -> Dict[str, Any]:
    """获取所有已注册的 Skills"""
    return _registry


def get_deterministic_skills() -> Dict[str, Any]:
    """获取所有确定性 Skills (不需要 LLM)"""
    return {k: v for k, v in _registry.items() if v.get("deterministic", True)}


def get_skill_names() -> List[str]:
    """获取所有 Skill 名称列表"""
    return list(_registry.keys())


# 模块加载时自动发现
discover_skills()
