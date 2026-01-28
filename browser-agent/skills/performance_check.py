"""
Performance Metrics Skill

收集 Core Web Vitals 和其他性能指标。
这是一个确定性 Skill，不需要 LLM。
"""
from typing import Dict, Any
from playwright.async_api import Page

from .base import skill, SkillResult


# 用于收集 LCP 的 JavaScript
LCP_SCRIPT = """
() => {
    return new Promise((resolve) => {
        let lcpValue = 0;
        const observer = new PerformanceObserver((list) => {
            const entries = list.getEntries();
            const lastEntry = entries[entries.length - 1];
            lcpValue = lastEntry.startTime;
        });
        observer.observe({ type: 'largest-contentful-paint', buffered: true });
        
        // 等待一小段时间收集 LCP
        setTimeout(() => {
            observer.disconnect();
            resolve(lcpValue);
        }, 1000);
    });
}
"""

# 用于收集 CLS 的 JavaScript
CLS_SCRIPT = """
() => {
    return new Promise((resolve) => {
        let clsValue = 0;
        const observer = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
                if (!entry.hadRecentInput) {
                    clsValue += entry.value;
                }
            }
        });
        observer.observe({ type: 'layout-shift', buffered: true });
        
        // 等待一小段时间收集 CLS
        setTimeout(() => {
            observer.disconnect();
            resolve(clsValue);
        }, 1000);
    });
}
"""

# 获取基础性能指标的 JavaScript
PERF_SCRIPT = """
() => {
    const navigation = performance.getEntriesByType('navigation')[0] || {};
    const paint = performance.getEntriesByType('paint');
    
    const fcp = paint.find(p => p.name === 'first-contentful-paint');
    const fp = paint.find(p => p.name === 'first-paint');
    
    return {
        // Navigation Timing
        domContentLoaded: navigation.domContentLoadedEventEnd - navigation.startTime,
        loadComplete: navigation.loadEventEnd - navigation.startTime,
        ttfb: navigation.responseStart - navigation.startTime,
        
        // Paint Timing
        firstPaint: fp ? fp.startTime : null,
        firstContentfulPaint: fcp ? fcp.startTime : null,
        
        // Resource counts
        resourceCount: performance.getEntriesByType('resource').length,
        
        // Memory (if available)
        jsHeapSize: performance.memory ? performance.memory.usedJSHeapSize : null,
    };
}
"""


@skill(
    name="performance_check",
    description="收集 Core Web Vitals (LCP, FCP, CLS) 和其他性能指标",
    category="performance",
    deterministic=True
)
async def performance_check(page: Page) -> SkillResult:
    """
    收集页面性能指标
    
    Args:
        page: Playwright Page 对象 (已导航到目标页面)
    
    Returns:
        SkillResult 包含各项性能指标
    """
    issues = []
    warnings = []
    
    try:
        # 收集基础性能指标
        perf = await page.evaluate(PERF_SCRIPT)
        
        # 收集 LCP
        try:
            lcp = await page.evaluate(LCP_SCRIPT)
        except Exception:
            lcp = None
        
        # 收集 CLS
        try:
            cls_value = await page.evaluate(CLS_SCRIPT)
        except Exception:
            cls_value = None
        
        # 整理数据
        fcp = perf.get('firstContentfulPaint')
        
        details = {
            # Core Web Vitals
            'lcp_ms': round(lcp, 2) if lcp else None,
            'fcp_ms': round(fcp, 2) if fcp else None,
            'cls': round(cls_value, 4) if cls_value is not None else None,
            
            # Other metrics
            'ttfb_ms': round(perf.get('ttfb', 0), 2),
            'dom_content_loaded_ms': round(perf.get('domContentLoaded', 0), 2),
            'load_complete_ms': round(perf.get('loadComplete', 0), 2),
            'first_paint_ms': round(perf.get('firstPaint', 0), 2) if perf.get('firstPaint') else None,
            'resource_count': perf.get('resourceCount', 0),
            'js_heap_size_mb': round(perf.get('jsHeapSize', 0) / 1024 / 1024, 2) if perf.get('jsHeapSize') else None,
        }
        
        # 评估 Core Web Vitals
        # LCP: Good ≤2500ms, Needs Improvement 2500-4000ms, Poor >4000ms
        if lcp is not None:
            if lcp > 4000:
                issues.append(f"LCP 过慢: {lcp:.0f}ms (目标 ≤2500ms)")
            elif lcp > 2500:
                warnings.append(f"LCP 需改进: {lcp:.0f}ms (目标 ≤2500ms)")
        
        # FCP: Good ≤1800ms, Needs Improvement 1800-3000ms, Poor >3000ms
        if fcp is not None:
            if fcp > 3000:
                issues.append(f"FCP 过慢: {fcp:.0f}ms (目标 ≤1800ms)")
            elif fcp > 1800:
                warnings.append(f"FCP 需改进: {fcp:.0f}ms (目标 ≤1800ms)")
        
        # CLS: Good ≤0.1, Needs Improvement 0.1-0.25, Poor >0.25
        if cls_value is not None:
            if cls_value > 0.25:
                issues.append(f"CLS 过高: {cls_value:.3f} (目标 ≤0.1)")
            elif cls_value > 0.1:
                warnings.append(f"CLS 需改进: {cls_value:.3f} (目标 ≤0.1)")
        
        passed = len(issues) == 0
        
        return SkillResult(
            skill_name="performance_check",
            passed=passed,
            issues=issues,
            warnings=warnings,
            details=details
        )
        
    except Exception as e:
        return SkillResult(
            skill_name="performance_check",
            passed=False,
            issues=[f"性能指标收集失败: {str(e)}"],
            details={}
        )
