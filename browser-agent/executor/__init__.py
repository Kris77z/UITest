"""
Skill Executor - 统一执行 Skills

提供执行单个 Skill 或批量执行的能力。
"""
import asyncio
from typing import List, Dict, Any, Optional
from playwright.async_api import async_playwright, Page, Browser

from skills import get_all_skills, get_deterministic_skills
from skills.base import SkillResult
from skills.console_check import setup_console_listeners, clear_console_logs


async def execute_skill(
    skill_name: str,
    url: str,
    headless: bool = True,
    options: dict = None
) -> SkillResult:
    """
    执行单个 Skill
    
    Args:
        skill_name: Skill 名称
        url: 目标 URL
        headless: 是否无头模式
        options: 额外参数 (如 screenshot 的 as_baseline)
    
    Returns:
        SkillResult
    """
    if options is None:
        options = {}
    
    skills = get_all_skills()
    
    if skill_name not in skills:
        return SkillResult(
            skill_name=skill_name,
            passed=False,
            issues=[f"Skill '{skill_name}' not found"],
        )
    
    skill_info = skills[skill_name]
    skill_func = skill_info["function"]
    
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=headless)
        context = await browser.new_context()
        page = await context.new_page()
        
        try:
            # 为 Console Check 设置监听器
            if skill_name == "console_check":
                setup_console_listeners(page)
            
            # 导航到目标页面
            await page.goto(url, wait_until="networkidle", timeout=30000)
            
            # 等待页面稳定
            await asyncio.sleep(1)
            
            # 执行 Skill (传递 options 给需要的 Skills)
            if skill_name == "screenshot_capture" and options:
                result = await skill_func(
                    page,
                    full_page=options.get("full_page", True),
                    as_baseline=options.get("as_baseline", False)
                )
            else:
                result = await skill_func(page)
            
            return result
            
        finally:
            await browser.close()


async def execute_all_deterministic_skills(
    url: str,
    headless: bool = True
) -> List[SkillResult]:
    """
    执行所有确定性 Skills (不需要 LLM 的)
    
    Args:
        url: 目标 URL
        headless: 是否无头模式
    
    Returns:
        List[SkillResult]
    """
    skills = get_deterministic_skills()
    results: List[SkillResult] = []
    
    if not skills:
        return results
    
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=headless)
        context = await browser.new_context()
        page = await context.new_page()
        
        try:
            # 为 Console Check 设置监听器
            if "console_check" in skills:
                setup_console_listeners(page)
            
            # 导航到目标页面
            await page.goto(url, wait_until="networkidle", timeout=30000)
            
            # 等待页面稳定
            await asyncio.sleep(1)
            
            # 执行所有确定性 Skills
            for skill_name, skill_info in skills.items():
                skill_func = skill_info["function"]
                try:
                    result = await skill_func(page)
                    results.append(result)
                except Exception as e:
                    results.append(SkillResult(
                        skill_name=skill_name,
                        passed=False,
                        issues=[f"Execution error: {str(e)}"],
                    ))
            
        finally:
            await browser.close()
    
    return results


def summarize_results(results: List[SkillResult]) -> Dict[str, Any]:
    """
    汇总多个 Skill 执行结果
    
    Returns:
        {
            "passed": bool,       # 是否全部通过
            "total": int,         # 总 Skill 数
            "passed_count": int,  # 通过数
            "failed_count": int,  # 失败数
            "total_issues": int,  # 问题总数
            "total_warnings": int,# 警告总数
            "skills": [...]       # 各 Skill 详情
        }
    """
    passed_count = sum(1 for r in results if r.passed)
    failed_count = len(results) - passed_count
    total_issues = sum(len(r.issues) for r in results)
    total_warnings = sum(len(r.warnings) for r in results)
    
    return {
        "passed": failed_count == 0,
        "total": len(results),
        "passed_count": passed_count,
        "failed_count": failed_count,
        "total_issues": total_issues,
        "total_warnings": total_warnings,
        "skills": [r.to_dict() for r in results],
    }
