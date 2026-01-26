
from typing import Dict, List, Any
import json
import logging
import re

from langchain_core.messages import SystemMessage, HumanMessage
from llm_utils import get_llm

logger = logging.getLogger(__name__)

SUMMARY_PROMPT_TEMPLATE = """
你是一个专注于测试生成的前端技术专家。你的任务是分析代码变更（Git Diff）并生成“测试线索报告”。

### 1. 分析维度 (Analysis Dimensions)
请扫描代码变更，重点关注以下对用户体验有影响的维度：
- **Business Logic**: 核心业务流程变更（鉴权、支付流、数据提交、状态流转）。
- **User Interaction**: 交互行为变更（点击事件、表单校验规则、跳转逻辑）。
- **UI States**: 显性状态变更（Loading 态、Error 态、Empty 态、Success 态）。
- **Visuals**: 显着的布局/结构调整（忽略微小的颜色/间距微调）。

### 2. 忽略项 (Ignore List)
- 纯代码重构（Refactoring）但外部行为未变。
- 仅变量命名、注释修改或格式化（Prettier）。
- 仅测试文件（.test.ts, .spec.ts）修改。
- 配置文件（.json, .yaml）除非影响 Build/Runtime 行为。

### 3. 输入数据
File: {file_path}
Diff Content:
```diff
{diff_content}
```

### 4. 输出模板 (JSON)
请严格输出为 JSON 格式（不要包含 markdown 代码块标记，如 ```json ... ```）：
{{
  "summary": "简短的一句话描述此文件的核心变更",
  "changes": [
    {{
      "dimension": "User Interaction", 
      "description": "变更的自然语言描述",
      "test_hint": "具体的测试建议",
      "risk_level": "High" 
    }}
  ]
}}

如果该文件没有值得测试的变更（如纯重构或注释），请返回:
{{ "summary": "No functional changes", "changes": [] }}
"""


async def summarize_file_change(file_path: str, diff_content: str) -> Dict[str, Any]:
    """
    Summarize a single file's changes using LLM to extract test hints.
    """
    if not diff_content or len(diff_content.strip()) == 0:
        return {"summary": "Empty diff", "changes": []}
        
    # Simple token length safeguard
    if len(diff_content) > 15000:
        diff_content = diff_content[:15000] + "\n... (truncated)"
    
    prompt = SUMMARY_PROMPT_TEMPLATE.format(
        file_path=file_path, 
        diff_content=diff_content
    )
    
    try:
        llm = get_llm(temperature=0.2)
        messages = [
            SystemMessage(content="你是一个辅助自动化测试生成的 AI Agent。"),
            HumanMessage(content=prompt)
        ]
        
        response = await llm.ainvoke(messages)
        content = response.content
        
        # Clean up potential markdown formatting
        content = re.sub(r"^```json\s*", "", content)
        content = re.sub(r"\s*```$", "", content)
        
        return json.loads(content)
        
    except json.JSONDecodeError:
        logger.warning(f"Failed to parse JSON for {file_path}. Content: {content[:100]}...")
        return {"summary": "Parse error", "changes": []}
        
    except Exception as e:
        logger.error(f"Failed to summarize {file_path}: {e}")
        return {"summary": "Analysis failed", "changes": [], "error": str(e)}


async def batch_summarize_changes(project_path: str, changes: Dict, get_content_fn, base_ref: str = "HEAD") -> List[Dict]:
    """
    Batch process multiple files. 
    
    Args:
        project_path: Root
        changes: Dict from git_tools (modified/added lists)
        get_content_fn: Async function to fetch diff content
    """
    results = []
    
    # Priority: Modified files first
    files_to_scan = changes.get("modified", []) + changes.get("added", [])
    
    # Filter for source code only
    source_exts = ('.ts', '.tsx', '.js', '.jsx', '.py', '.css', '.scss')
    files_to_scan = [f for f in files_to_scan if f.endswith(source_exts)]
    
    # Limit to avoid token explosion (e.g. top 5 files)
    # in real-world, we might prioritize by dependency graph depth
    for file_path in files_to_scan[:5]: 
        diff_content = await get_content_fn(project_path, file_path, base_ref=base_ref)
        if diff_content:
            summary = await summarize_file_change(file_path, diff_content)
            
            # Only keep if there are meaningful changes
            if summary.get("changes"): 
                summary["file"] = file_path
                results.append(summary)
            elif summary.get("summary") and summary.get("summary") != "No functional changes":
                 # sometimes changes list is empty but summary has info
                 summary["file"] = file_path
                 results.append(summary)
                
    return results
