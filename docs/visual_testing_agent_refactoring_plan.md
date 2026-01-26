# Visual Testing Agent 重构方案：基于 React Cosmos 与 Selenide 的思考与演进

## 1. 背景与痛点分析

随着测试目标项目复杂度的提升，我们的自动化测试 Agent 目前遭遇了两个核心瓶颈：

1.  **大项目方案生成难 (Complexity Overload)**
    *   **现状**：Agent 试图“理解整个代码库”来生成测试计划。对于简单的 Demo 项目可行，但对于几十万行代码的大型项目，上下文窗口限制和复杂的依赖关系导致 Agent 无法生成有效的测试方案，甚至出现幻觉。
    *   **表现**：生成的测试计划遗漏核心链路，或因为无法理解复杂的路由/状态管理而卡在第一步。

2.  **测试执行极不稳定 (Flaky Execution)**
    *   **现状**：生成的测试脚本（基于 Playwright/Selenium 原生 API）充斥着硬编码的等待 (`sleep`) 或脆弱的选择器。
    *   **表现**：页面渲染稍慢、动画未结束、网络抖动等微小环境差异都会导致测试失败，尽管功能本身是正常的。

## 2. 核心改进策略与设计哲学

基于对 **React Cosmos**（组件隔离思想）和 **Selenide**（稳定执行思想）的分析，我们需要引入新的设计范式：

### 2.1 引入“锚点驱动” (Fixtureid-Driven) 的测试生成 —— 借鉴 React Cosmos

**核心思想**：**“分而治之”与“组件沙箱”**。
不要让 Agent 直接去测“大页面”，而是利用项目已有的组件隔离机制。

*   **策略 A：主动 AST 分析与路由映射 (Main Path) —— 借鉴 ts-morph / React Cosmos 解析逻辑**
    *   **逻辑**：大部分目标服务没有配置 Storybook。我们需要让 Agent 扮演“轻量级编译器”，通过静态分析构建“虚拟组件树”。
    *   **改进**：开发基于 AST 的扫描工具（参考 `ts-morph`），自动扫描 `pages` (Next.js) 或 `routes` (React Router) 目录，提取页面入口组件。
    *   **价值**：不依赖项目是否安装了组件库工具，普适性最强。直接输出 `URL -> Component` 映射表。
    *   **行动**：编写 `scan_project_ast.py`，参考 `ts-morph` 快速解析 TypeScript/JavaScript 依赖树，提取顶层页面组件。

*   **策略 B：适配既有 Storybook/Cosmos (Bonus Path)**
    *   **逻辑**：如果幸运地遇到配置了 Storybook 的项目，直接利用。
    *   **行动**：保留检测逻辑，检测到 `package.json` 含相关依赖时，优先读取其配置文件。

### 2.2 构建“DSL 中间层”与“智能等待” —— 借鉴 Selenide

**核心思想**：**“意图优先”与“流式断言”**。
不再让 Agent 直接生成底层的 Driver 代码，而是使用高阶的 Fluent API。

*   **引入 Python 版 Selenide (Selene)**
    *   **逻辑**：Selenide (Java) 和 Selene (Python) 的核心价值在于内置了 **Smart Waiting** (智能等待) 和 **Automatic Retries** (自动重试)。
    *   **对比**：
        *   *Before (Fragile)*: `driver.find_element(By.ID, "submit").click()` —— 如果元素还没渲染出来，直接报错。
        *   *After (Stable)*: `browser.element("#submit").should(be.visible).click()` —— 框架会自动等待元素出现、可点击、无遮挡，直到超时。
    *   **行动**：
        1.  在 Agent 的环境依赖中加入 `selene`。
        2.  修改 System Prompt，强制 Agent 生成基于 Selene 的测试脚本，禁止使用原生的 `time.sleep()`。

## 3. 实施路线图 (Roadmap)

我们采取“最小侵入性”的原则，先验证效果，再逐步推广。

### Phase 1: 稳定性验证 (The "Stable Execution" Pilot)
*   **目标**：解决“脚本跑不通”的问题。
*   **动作**：
    1.  选择一个目前反复失败的复杂测试场景。
    2.  调整 Prompt，让 Agent 使用 `selene` 语法重写该场景的测试脚本。
    3.  对比新旧脚本的通过率和代码简洁度。

    **验证进展 (2026-01-26)**:
    - 已在 demo-app 上完成 Selene 开箱即用验证 (POC)。
    - **结果**: 使用 `selene` 编写的登录脚本仅 15 行，无 `sleep`，一次跑通。
    - **结论**: **无需改动 Agent 架构**，只需修改 System Prompt 要求 Agent 输出 Selene 代码，即可立即获得稳定性收益。无需等待后端重构。

    **手动落地检查 (Code Review - 2026-01-26)**:
    - **A. Storybook URL 准确性**: `_infer_story_id` 使用简单推测逻辑，对于复杂项目可能不准。
        - *建议*: 短期通过 Prompt 引导 Agent 容错；长期应解析 `stories.json`.
    - **B. 模块依赖**: `retrieval_tools.py` 动态导入 `scan_project_fixtures`，需确保 `tools` 目录含有 `__init__.py`.
    - **C. 参数校验**: `list_fixtures` 已做基本边界检查，鲁棒性良好。
    - **D. Fixture/Storybook 可用性检测**: 目前代码已涵盖 Storybook 与 React Cosmos 的检测，并提供 URL 列表，但若项目未配置 Storybook (如 `demo-app`)，列表将为空，需无缝回退到 AST 分析方案。

### Phase 2: “虚拟锚点”发现 (Virtual Fixture Discovery)
*   **目标**：解决“大项目无从下手”且“无 Storybook”的问题。
*   **参考**：基于 `ts-morph` (快速 AST 分析) 和 `react-cosmos` (组件发现逻辑)。
*   **动作**：
    1.  编写 `scan_project_structure.py` 工具。
    2.  功能：
        *   **AST 分析**: 扫描 `src/pages` 或 `app/` (Next.js App Router)，提取导出组件。
        *   **路由推导**: 根据文件路径自动映射 URL (e.g., `src/pages/login.tsx` -> `/login`)。
    3.  输出：生成一份 `project_structure.json`，作为 Agent 的“作战地图”。

### Phase 3: 全面集成
*   **目标**：形成新的 Agent 工作流。
*   **动作**：
    1.  `Scan`: Agent 启动 -> 扫描 AST -> 生成路由映射表。
    2.  `Plan`: Agent 遍历映射表，针对每个页面/组件生成独立的测试方案。
    3.  `Execute`: 使用 Selene 生成高稳定性的测试脚本。
    4.  `Report`: 汇总各路由的测试结果。

---
## 4. 预期收益

1.  **代码稳定性提升 90%**：通过 Selene 的自动等待机制，彻底消除因渲染延迟导致的随机失败。
2.  **大项目“零依赖”适配**：即使项目没有 Storybook，也能通过 AST 分析自动拆解测试任务，极大降低 Agent 的认知负荷。
3.  **开发成本降低**：直接利用现有的参考实现 (ts-morph, selene)，避免重复造轮子。
