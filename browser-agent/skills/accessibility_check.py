"""
Accessibility Check Skill (axe-core 版本)

使用业界标准 axe-core 引擎进行专业无障碍检测。
axe-core 是 Deque Systems 开源的 WCAG 2.1 合规检测工具。

https://github.com/dequelabs/axe-core
"""
from pathlib import Path
from typing import List, Dict, Any
from playwright.async_api import Page

from .base import skill, SkillResult


# 加载 axe.min.js 脚本
AXE_SCRIPT_PATH = Path(__file__).parent / "axe.min.js"


def _load_axe_script() -> str:
    """加载 axe-core JavaScript"""
    if not AXE_SCRIPT_PATH.exists():
        raise FileNotFoundError(f"axe.min.js not found at {AXE_SCRIPT_PATH}")
    return AXE_SCRIPT_PATH.read_text(encoding="utf-8")


# 映射 Impact 等级到严重程度
IMPACT_SEVERITY = {
    "critical": "🔴",
    "serious": "🟠",
    "moderate": "🟡",
    "minor": "🟢",
}


@skill(
    name="accessibility_check",
    description="使用 axe-core 引擎检测 WCAG 2.1 无障碍问题 (专业级)",
    category="accessibility",
    deterministic=True
)
async def accessibility_check(page: Page) -> SkillResult:
    """
    使用 axe-core 进行专业无障碍检测
    
    axe-core 检测范围包括:
    - WCAG 2.0/2.1 Level A 和 AA 规则
    - 颜色对比度
    - 图片 alt 属性
    - 表单标签
    - 键盘可访问性
    - ARIA 属性
    - 链接目的
    - 等 100+ 条规则
    
    Args:
        page: Playwright Page 对象 (已导航到目标页面)
    
    Returns:
        SkillResult 包含 axe-core 检测结果
    """
    try:
        # 1. 注入 axe-core 脚本
        axe_script = _load_axe_script()
        await page.evaluate(axe_script)
        
        # 2. 运行 axe 检测
        # 配置: 只运行 WCAG 2.1 A/AA 规则
        results = await page.evaluate("""
            async () => {
                const options = {
                    runOnly: {
                        type: 'tag',
                        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']
                    }
                };
                return await axe.run(document, options);
            }
        """)
        
        # 3. 解析结果
        violations = results.get("violations", [])
        passes = results.get("passes", [])
        incomplete = results.get("incomplete", [])
        inapplicable = results.get("inapplicable", [])
        
        # 4. 构建问题列表
        issues: List[str] = []
        warnings: List[str] = []

        # axe 规则：任何 violation 都视为失败；严重度仅用于呈现
        for v in violations:
            impact = v.get("impact", "minor")
            rule_id = v.get("id", "unknown")
            description = v.get("description", "")
            nodes_count = len(v.get("nodes", []))

            icon = IMPACT_SEVERITY.get(impact, "⚪")
            msg = f"{icon} [{impact}] {rule_id}: {description} ({nodes_count} 处)"
            issues.append(msg)

        if incomplete:
            warnings.append(f"有 {len(incomplete)} 条规则需要人工确认 (incomplete)")
        if inapplicable:
            warnings.append(f"有 {len(inapplicable)} 条规则不适用 (inapplicable)")
        
        # 5. 构建详细信息
        violation_details = []
        for v in violations[:10]:  # 最多显示 10 条
            nodes = v.get("nodes", [])[:3]  # 每条规则最多 3 个节点
            violation_details.append({
                "id": v.get("id"),
                "impact": v.get("impact"),
                "description": v.get("description"),
                "help": v.get("help"),
                "helpUrl": v.get("helpUrl"),
                "tags": v.get("tags", []),
                "nodes_count": len(v.get("nodes", [])),
                "sample_nodes": [
                    {
                        "html": n.get("html", "")[:200],
                        "target": n.get("target", []),
                        "failureSummary": n.get("failureSummary", ""),
                    }
                    for n in nodes
                ],
            })
        
        details = {
            "engine": "axe-core",
            "version": results.get("testEngine", {}).get("version", "unknown"),
            "url": results.get("url", ""),
            "timestamp": results.get("timestamp", ""),
            "violations_count": len(violations),
            "passes_count": len(passes),
            "incomplete_count": len(incomplete),
            "inapplicable_count": len(inapplicable),
            "violations": violation_details,
        }
        
        # 任意 violation 即失败
        passed = len(violations) == 0
        
        return SkillResult(
            skill_name="accessibility_check",
            passed=passed,
            issues=issues,
            warnings=warnings,
            details=details
        )
        
    except Exception as e:
        return SkillResult(
            skill_name="accessibility_check",
            passed=False,
            issues=[f"axe-core 检测失败: {str(e)}"],
            details={"error": str(e)}
        )
