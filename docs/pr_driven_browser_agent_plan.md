# PR 驱动的“零本地依赖”浏览器 Agent 方案 (Zero-Local-Dependency PR-Driven Browser Agent)

## 1. 背景与动机 (Background & Motivation)

### 核心转变
经过深入讨论，我们确认了 **“线上 URL + 视觉驱动”** 为最佳路径。这意味着 **“本地代码库”对于 Agent 来说不再是必要的**。我们不再依赖本地的 `git diff` 或 AST 分析，而是彻底解耦，将 Agent 打造为一个独立的、智能的 **自动化 QA**。

**新战略：**
*   **Target**: 仅测试 **线上/测试环境 URL** (Remote URL)。
*   **Context**: 通过 **自然语言 (Intent)** 或 **PR 描述/Diff 文本** 获取测试意图。
*   **Execution**: 纯黑盒、视觉驱动的浏览器操作。

这种模式被称为 **"Intent-Driven Browser Agent" (意图驱动的浏览器 Agent)**。

---

## 2. 核心理念 (Core Concept)

### "彻底解耦，回归测试本质"
*   **无需本地环境**：Agent 不需要你的代码，不需要 Node环境，不需要数据库，只需要一个 URL。
*   **无需精确代码映射**：我们不关心 `Button.tsx` 在哪个文件夹。只关心测试意图：“验证提交按钮变红了”。
*   **视觉即真理**：通过 Vision Model (如 GPT-4o-V) 像人眼一样直接识别页面元素，而非通过脆弱的 CSS Selector。

---

## 3. 架构设计 (Architecture)

### 3.1 极简工作流 (Simplified Workflow)

```mermaid
graph TD
    A[用户输入] -->|Target URL + Test Intent| B(AI 规划层)
    B -->|自然语言理解| C{生成测试剧本}
    C -->|人工微调| D[确认方案]
    D -->|Browser Use/Langchain| E(执行层)
    E -->|Playwright + Vision| F[线上页面]
    F -->|操作与验证| G[生成报告]
```

### 3.2 关键模块

#### A. 输入层 (Input Layer) - 大幅简化
*   **Target URL**: **必填**。测试目标的入口地址。
*   **Test Intent / PR Context**: **必填**。纯自然语言描述，或者粘贴的 Git Diff 文本。
    *   *Example 1*: "测试登录流程，尝试错误密码和正确密码。"
    *   *Example 2*: "修复了购物车计算错误的 Bug，请重点验证折扣叠加场景。"

#### B. 规划层 (Planner) - 意图理解
*   **Tool**: `Plan Generator` (Prompt based).
*   **Logic**: 将非结构化的 Intent 转化为结构化的 **User Journey**。
*   **不再使用**: `git_tools`, `ast_analyzer`。

#### C. 执行层 (Executor) - 集成 `browser-use`
我们将在 `agent-service` 中深度集成开源的 `browser-use` (或类似 `stagehand`) 逻辑：
*   **Vision-First**: 截图 -> 标记元素 ID -> LLM 决策 -> 操作。
*   **Robustness**: 自动处理弹窗、Loading 状态、页面跳转。
*   **Self-Correction**: “我想点 Checkout，但没找到，我尝试滚动一下页面。”

---

## 4. 实施计划 (Implementation Plan)

### 第一阶段：清理与输入重构 (Cleanup & Input Refactoring)
**目标**: 完全移除“本地 Git/AST”相关代码，建立新的 Intent 输入流。

1.  **Frontend (`UnifiedTestFlow`)**:
    *   🗑️ **删除**: `GitChangesCard`, `detectGitChanges`, `Project Path` 输入框, `Localhost` 检查。
    *   ✨ **新增**: 大号的 `Test Intent` 文本域 (支持 Markdown/Diff 粘贴)。
    *   ✨ **保留**: `Target URL` 输入框。
2.  **Backend**:
    *   🗑️ **删除**: `tools/git_tools.py`, `tools/ast_tools.py`。
    *   🛠️ **调整**: `generate_plan` API 仅接受 `test_intent` 和 `target_url`。

### 第二阶段：引入 Browser Use 核心 (Core Integration)
**目标**: 把参考代码里的核心能力“搬”进来。

1.  **Core Agent**: 建立一个基于 LangChain + Playwright 的 Agent Class。
2.  **Action Space**: 定义 `click`, `type`, `scroll`, `wait`, `screenshot`, `verify` 等原子操作。
3.  **Vision Prompting**: 实现这一关键循环：`Screenshot -> "Where is the [Submit] button?" -> Coordinates -> Click`。

### 第三阶段：体验优化 (Experience)
1.  **Live View**: 在前端实时展示 Agent 的“眼睛”看到的画面（截图流）。
2.  **Streamed Logs**: 实时通过 WebSocket 推送 Agent 的思考过程 ("Thinking: I see a login form...")。

---

## 5. 参考资源 & 技术栈
*   **Core Logic**: `UITest/reference_code/browser-use` (Python) - **主要参考**。
*   **Alternative**: `UITest/reference_code/stagehand` (TypeScript/Playwright)。
*   **Vision Model**: OpenAI GPT-4o / Claude 3.5 Sonnet (具备极强的 UI 理解能力)。

