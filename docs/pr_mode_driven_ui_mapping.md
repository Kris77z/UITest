# PR 模式驱动的 UI Surface Mapping 落地演进方案

> **状态**: Draft (2026-01-26)
> **目标**: 将 UI Surface Mapping 的应用场景从“本地开发辅助”扩展为“基于 PR/Commit 的质量门禁”，并引入 AI Summary 增强测试意图识别。

---

## 1. 背景与转变

### 1.1 核心问题
原有的方案更多关注开发者本地的 `Unstaged Changes`，适用于 Copilot 式的开发辅助。但在实际落地中，更标准、高价值的场景是 **"提测"** 或 **"Code Review"** 阶段。

### 1.2 "轻量化 PR 模式" 定义
我们不把自己定位为必须集成到 GitHub/GitLab CI 流水线的重型插件。
**"PR 模式"** 指的是工具的一种工作状态：
- **场景**：开发者/测试人员在本地拉取了 Feature 分支，准备合并或提测。
- **输入**：`git diff base_branch...HEAD` (即 PR 的变更内容)。
- **行为**：Agent 像一个 AI 测试员，在代码合并前，根据 Diff 自动定位受影响页面并执行测试。
- **优势**：无需配置 Webhook，由用户主动触发，保持工具的独立性和轻量化。

---

## 2. 总体架构演进 (UI Surface Mapping 2.0)

核心变化在于引入 **AI Code Summarizer** 层，将原本的 "Code -> Graph" 流程升级为 "Code -> Summary -> Graph"。

```mermaid
graph TD
    A[用户启动分析 (PR Mode)] -->|指定对比分支 (如 main)| B[Git Diff Analysis]
    
    B --> C{变更预处理}
    C -->|文件名列表| D[Dependency Graph Impact]
    C -->|代码 Diff 内容| E[AI Code Summarizer]
    
    E -->|自然语言摘要 & 测试线索| F[Change Summary Context]
    D -->|受影响页面/路由| G[Affected Surface Context]
    
    F & G --> H[Test Planner]
    H -->|生成测试用例| I[执行测试]
```

---

## 3. 核心模块设计

### 3.1 Git Tool 增强 (Infrastructure)

需要从仅获取“文件名状态”升级为获取“代码变更内容”。

- **新增功能**: `get_diff_content(base_ref, head_ref, file_paths)`
- **实现逻辑**: 使用 `git diff {base}...{head} -- {file}` 获取具体的 Patch。
- **策略**: 
  - 仅针对前端源码文件 (`.tsx`, `.ts`, `.css`) 获取内容。
  - 对于大文件或仅格式变更，进行过滤以节省 Token。

### 3.2 AI Code Summarizer (Intelligence)

参考 `Easy-AI-CodeReview`，但目标不同。Reviewer 找 Bug，Summarizer 找 **测试意图**。

**Prompt 原型 (Fusion of Dify Skills)**:

借鉴 Dify `frontend-code-review` 和 `frontend-testing` 的 Prompt 结构，采用 Explicit Categorization (明确分类维度) 和 Structured Reporting (结构化汇报)。

```yaml
system_prompt: |-
  你是一个专注于测试生成的前端技术专家。你的任务是分析代码变更（Git Diff）并生成“测试线索报告”。

  ### 1. 分析维度 (Analysis Dimensions)
  请扫描代码变更，重点关注以下对用户体验有影响的维度：
  - **Business Logic**: 核心业务流程变更（如：登录鉴权、支付流、数据提交）。
  - **User Interaction**: 交互行为变更（如：新增点击事件、表单校验规则变化）。
  - **UI States**: 显性状态变更（如：新增 Loading、Error、Empty 状态）。
  - **Visuals**: 显着的布局/结构调整（忽略微小的颜色/间距微调）。

  ### 2. 忽略项 (Ignore List)
  - 纯代码重构（Refactoring）但外部行为未变。
  - 仅变量命名、注释修改或格式化（Prettier）。
  - 仅测试文件（.test.ts, .spec.ts）修改。

  ### 3. 输出模板 (Report Template)
  请严格输出为以下 JSON 格式：
  {
    "summary": "简短的一句话描述核心变更（例如：登录接口增加了验证码校验逻辑）",
    "changes": [
      {
        "file": "src/components/LoginForm.tsx",
        "dimension": "User Interaction",
        "description": "提交按钮现在会在失败 3 次后禁用",
        "test_hint": "在 /login 页面尝试故意输错密码 3 次，验证按钮是否禁用",
        "risk_level": "High"
      }
    ]
  }
```

### 3.3 护城河：Mapping + Summary (Integration)

这是本方案的核心竞争力。单纯的 Reviewer 只能看代码，单纯的 Runner 只能瞎跑。结合后：

- **Mapping (Dependency Graph)** 提供 **"Where"**（去哪测？-> `/login`）。
- **Summary (AI)** 提供 **"What"**（测什么？-> `验证码逻辑`）。

**Example**:
1.  **Diff**: 修改了 `utils/auth.ts` 中的 `MAX_RETRY_COUNT` 从 5 改为 3。
2.  **Mapping**: 发现 `LoginForm.tsx` 引用了 `utils/auth.ts`，最终影响 `/login` 页面。
3.  **Summary**: 识别出 "修改了最大重试次数限制"。
4.  **Planner**: 生成测试计划 -> "在 /login 页面故意输错密码 3 次，验证账户由于重试次数过多被锁定"。

---

## 4. 增量 Review 与测试策略

为了保证执行效率，必须严格限制测试范围（增量策略）：

1.  **Filter**: 忽略Markdown、文档、纯样式的非布局变更。
2.  **Rank**: 根据 Summary 的 `risk_level` 对受影响页面排序。
3.  **Limit**: 对于一次 PR，默认只生成 Top-3 核心链路的测试用例，避免测试爆炸。

---

## 5. 执行路线图

1.  **Phase 1: 工具层增强**
    - [ ] `agent-service/tools/git_tools.py`: 实现 `get_file_diff_content`。
      - Function: `async def get_file_diff_content(project_path: str, file_path: str, base_ref: str = "HEAD") -> str`
      - Command: `git diff {base_ref}...HEAD -- {file_path}`
    - [ ] 验证本地分支对比功能的稳定性。

2.  **Phase 2: 引入 Summarizer**
    - [x] 新建 `agent-service/tools/summarizer.py`。
    - [x] 沉淀并调试 `CodeChangeSummarizer` 的 Prompt (融合 Dify 策略)。
    - [x] 在 `agent-service` 中实现 "Diff -> Summary" 的数据流。

3.  **Phase 3: 上层集成**
    - [x] 更新 `Test Planner` 的 Context 组装逻辑，注入 `Change Summary`。
    - [ ] 验证端到端效果：改代码 -> 选分支 -> 自动生成包含业务语义的测试用例。
