"""
Artifacts Generator
===================
生成测试执行的 Artifacts，包括：
- walkthrough.md: 验证报告
- execution_log.json: 执行日志
- screenshots/: 截图目录

借鉴 reverse-engineering-antigravity 的三阶段工作流设计。
"""

import json
import os
from dataclasses import dataclass, field, asdict
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional


@dataclass
class StepRecord:
    """单步执行记录"""
    step_number: int
    scenario_index: Optional[int] = None
    scenario_name: Optional[str] = None
    action: str = ""
    thought: Optional[str] = None
    url: Optional[str] = None
    title: Optional[str] = None
    timestamp: str = field(default_factory=lambda: datetime.now().isoformat())
    screenshot_path: Optional[str] = None
    success: bool = True
    error: Optional[str] = None


@dataclass
class ScenarioRecord:
    """场景执行记录"""
    index: int
    name: str
    steps: List[str]
    expected: str
    success: bool = False
    result: str = ""
    steps_taken: int = 0
    start_time: Optional[str] = None
    end_time: Optional[str] = None


@dataclass
class ExecutionRecord:
    """完整执行记录"""
    run_id: str
    target_url: str
    mode: str  # "single" or "orchestrated"
    start_time: str = field(default_factory=lambda: datetime.now().isoformat())
    end_time: Optional[str] = None
    status: str = "running"  # running, passed, failed, error
    total_steps: int = 0
    scenarios: List[ScenarioRecord] = field(default_factory=list)
    step_records: List[StepRecord] = field(default_factory=list)
    final_result: str = ""
    error_message: Optional[str] = None
    accessibility: List[Dict[str, Any]] = field(default_factory=list)


class ArtifactsGenerator:
    """
    Artifacts 生成器
    
    Usage:
        generator = ArtifactsGenerator(run_id="2026-01-09_20-00-00")
        generator.add_step(StepRecord(...))
        generator.add_scenario(ScenarioRecord(...))
        generator.finalize(status="passed", final_result="...")
        generator.save()
    """
    
    def __init__(
        self,
        run_id: Optional[str] = None,
        target_url: str = "",
        mode: str = "single",
        base_dir: str = "artifacts"
    ):
        self.run_id = run_id or datetime.now().strftime("%Y-%m-%d_%H-%M-%S")
        self.base_dir = Path(base_dir)
        self.run_dir = self.base_dir / self.run_id
        
        self.record = ExecutionRecord(
            run_id=self.run_id,
            target_url=target_url,
            mode=mode,
        )
        
        # 创建目录
        self.run_dir.mkdir(parents=True, exist_ok=True)
        (self.run_dir / "screenshots").mkdir(exist_ok=True)
        (self.run_dir / "traces").mkdir(exist_ok=True)
    
    @property
    def trace_dir(self) -> Path:
        """获取 tracing 输出目录"""
        return self.run_dir / "traces"
    
    @property  
    def screenshot_dir(self) -> Path:
        """获取截图输出目录"""
        return self.run_dir / "screenshots"
    
    def add_step(self, step: StepRecord) -> None:
        """添加步骤记录"""
        self.record.step_records.append(step)
        self.record.total_steps = len(self.record.step_records)
    
    def add_scenario(self, scenario: ScenarioRecord) -> None:
        """添加场景记录"""
        self.record.scenarios.append(scenario)
    
    def update_scenario(self, index: int, **kwargs) -> None:
        """更新场景记录"""
        for scenario in self.record.scenarios:
            if scenario.index == index:
                for key, value in kwargs.items():
                    if hasattr(scenario, key):
                        setattr(scenario, key, value)
                break

    def finalize(
        self,
        status: str,
        final_result: str = "",
        error_message: Optional[str] = None
    ) -> None:
        """完成执行记录"""
        self.record.end_time = datetime.now().isoformat()
        self.record.status = status
        self.record.final_result = final_result
        self.record.error_message = error_message

    def add_accessibility_record(self, data: Dict[str, Any]) -> None:
        """记录无障碍扫描结果"""
        self.record.accessibility.append(data)
    
    def save_screenshot(self, step_number: int, screenshot_data: bytes) -> str:
        """保存截图"""
        filename = f"step_{step_number:03d}.png"
        filepath = self.run_dir / "screenshots" / filename
        filepath.write_bytes(screenshot_data)
        return str(filepath)
    
    def save(self) -> Dict[str, str]:
        """保存所有 Artifacts"""
        paths = {}
        
        # 1. 保存执行日志 (JSON)
        log_path = self.run_dir / "execution_log.json"
        with open(log_path, "w", encoding="utf-8") as f:
            json.dump(self._to_dict(), f, ensure_ascii=False, indent=2)
        paths["execution_log"] = str(log_path)
        
        # 2. 生成并保存 Walkthrough (Markdown)
        walkthrough_path = self.run_dir / "walkthrough.md"
        walkthrough_content = self._generate_walkthrough()
        with open(walkthrough_path, "w", encoding="utf-8") as f:
            f.write(walkthrough_content)
        paths["walkthrough"] = str(walkthrough_path)
        
        print(f"[ArtifactsGenerator] Saved artifacts to: {self.run_dir}")
        return paths
    
    def _to_dict(self) -> Dict[str, Any]:
        """转换为字典"""
        return {
            "run_id": self.record.run_id,
            "target_url": self.record.target_url,
            "mode": self.record.mode,
            "start_time": self.record.start_time,
            "end_time": self.record.end_time,
            "status": self.record.status,
            "total_steps": self.record.total_steps,
            "final_result": self.record.final_result,
            "error_message": self.record.error_message,
            "scenarios": [asdict(s) for s in self.record.scenarios],
            "step_records": [asdict(s) for s in self.record.step_records],
            "accessibility": self.record.accessibility,
        }
    
    def _generate_walkthrough(self) -> str:
        """生成 Walkthrough Markdown 报告"""
        lines = []
        
        # Header
        lines.append(f"# 测试执行报告 (Walkthrough)")
        lines.append("")
        lines.append(f"> **Run ID**: `{self.record.run_id}`")
        lines.append(f"> **目标 URL**: {self.record.target_url}")
        lines.append(f"> **执行模式**: {self.record.mode}")
        lines.append(f"> **开始时间**: {self.record.start_time}")
        lines.append(f"> **结束时间**: {self.record.end_time or 'N/A'}")
        lines.append("")
        
        # Status Badge
        status_emoji = {
            "passed": "✅",
            "failed": "❌",
            "error": "⚠️",
            "running": "🔄",
        }.get(self.record.status, "❓")
        lines.append(f"## 执行状态: {status_emoji} {self.record.status.upper()}")
        lines.append("")

        # Accessibility Audit
        if self.record.accessibility:
            lines.append("## 无障碍审计报告 (Accessibility Audit)")
            lines.append("")
            total_violations = sum(len(item.get("violations", [])) for item in self.record.accessibility)
            if total_violations == 0:
                lines.append("✅ No accessibility violations.")
            else:
                lines.append("⚠️ Found Violations")
                lines.append("")
                lines.append("| 页面 URL | 违规总数 | Critical | Serious | Moderate | Minor |")
                lines.append("|:---|:---:|:---:|:---:|:---:|:---:|")
                for item in self.record.accessibility:
                    summary = item.get("impact_summary", {})
                    lines.append(
                        f"| `{item.get('url','')}` | **{len(item.get('violations', []))}** | "
                        f"{summary.get('critical',0)} | {summary.get('serious',0)} | "
                        f"{summary.get('moderate',0)} | {summary.get('minor',0)} |"
                    )
                lines.append("")
                lines.append("### 关键问题详情")
                for item in self.record.accessibility:
                    url = item.get("url", "")
                    violations = item.get("violations", [])
                    if not violations:
                        continue
                    lines.append(f"#### 页面 `{url}`")
                    for idx, v in enumerate(violations, start=1):
                        lines.append(f"{idx}. **{v.get('help','Issue')}** (`{url}`)")
                        lines.append(f"   - **Impact**: {v.get('impact','')}")
                        nodes = v.get("nodes", [])
                        elem = nodes[0].get("target", [])[0] if nodes and nodes[0].get("target") else ""
                        if elem:
                            lines.append(f"   - **Element**: `{elem}`")
                        summary = nodes[0].get("failureSummary", "") if nodes else ""
                        if summary:
                            lines.append(f"   - **Issue**: {summary}")
            lines.append("")
        
        # Summary Table
        if self.record.scenarios:
            passed = sum(1 for s in self.record.scenarios if s.success)
            failed = len(self.record.scenarios) - passed
            lines.append("## 执行摘要")
            lines.append("")
            lines.append("| 指标 | 数值 |")
            lines.append("|------|------|")
            lines.append(f"| 总场景数 | {len(self.record.scenarios)} |")
            lines.append(f"| 通过 | {passed} |")
            lines.append(f"| 失败 | {failed} |")
            lines.append(f"| 总步骤数 | {self.record.total_steps} |")
            lines.append("")
        
        # Scenarios Detail
        if self.record.scenarios:
            lines.append("## 场景详情")
            lines.append("")
            
            for scenario in self.record.scenarios:
                status_icon = "✅" if scenario.success else "❌"
                lines.append(f"### {status_icon} 场景 {scenario.index + 1}: {scenario.name}")
                lines.append("")
                lines.append(f"**预期结果**: {scenario.expected}")
                lines.append("")
                lines.append(f"**实际结果**: {scenario.result or 'N/A'}")
                lines.append("")
                lines.append(f"**执行步骤数**: {scenario.steps_taken}")
                lines.append("")
                
                # 相关步骤
                related_steps = [s for s in self.record.step_records if s.scenario_index == scenario.index]
                if related_steps:
                    lines.append("**执行步骤**:")
                    lines.append("")
                    for step in related_steps:
                        step_icon = "✓" if step.success else "✗"
                        lines.append(f"- [{step_icon}] Step {step.step_number}: {step.action}")
                        if step.thought:
                            lines.append(f"  - 思考: {step.thought[:100]}...")
                    lines.append("")
        
        # Steps Timeline (for single mode)
        if not self.record.scenarios and self.record.step_records:
            lines.append("## 执行步骤")
            lines.append("")
            for step in self.record.step_records:
                step_icon = "✓" if step.success else "✗"
                lines.append(f"### [{step_icon}] Step {step.step_number}")
                lines.append("")
                lines.append(f"- **操作**: {step.action}")
                if step.thought:
                    lines.append(f"- **思考**: {step.thought}")
                if step.url:
                    lines.append(f"- **URL**: {step.url}")
                if step.error:
                    lines.append(f"- **错误**: {step.error}")
                lines.append("")
        
        # Final Result
        if self.record.final_result:
            lines.append("## 最终结果")
            lines.append("")
            lines.append("```")
            lines.append(self.record.final_result)
            lines.append("```")
            lines.append("")
        
        # Error
        if self.record.error_message:
            lines.append("## 错误信息")
            lines.append("")
            lines.append("```")
            lines.append(self.record.error_message)
            lines.append("```")
            lines.append("")
        
        # Footer
        lines.append("---")
        lines.append("")
        lines.append(f"*Generated by ArtifactsGenerator at {datetime.now().isoformat()}*")
        
        return "\n".join(lines)
