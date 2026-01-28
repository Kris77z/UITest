# Agent Service 轻量化重构方案 (Lightweight Agent Service Refactoring)

## 1. 目标 (Goal)
将 `agent-service` 从一个“重型静态代码分析引擎”转型为“轻量级意图驱动的浏览器执行器”。
核心原则：**移除所有非必要的本地代码扫描**，完全依赖用户输入的 Intent 和 LLM 的常识推理来驱动浏览器进行视觉测试。

## 2. 核心调整点 (Key Changes)

### 2.1 规划模块 (Planning Module) - **改动较大**
现状：依赖 `tools/git_tools.py` 和 `tools/ast_tools.py` 进行全量或增量代码扫描，构建依赖图。
调整：
*   **移除**：`analyze_changes`, `scan_project`, `find_affected_routes` 等函数。
*   **重构**：`generate_plan` API 仅接收 `target_url` 和 `test_intent`。
*   **逻辑**：完全基于 Prompt。LLM 根据 `test_intent` 直接生成基于自然语言的测试步骤 (Test Scenarios)，不再尝试精确映射到具体代码文件。

### 2.2 工具链 (Toolchain) - **大幅瘦身**
现状：包含大量用于文件系统操作和代码解析的 Tools。
调整：
*   **移除**:
    *   `grep_search`
    *   `find_by_name`
    *   `view_file` (除了在极少数 debugging 场景，基本不需要)
    *   `read_file`
    *   `ast_parse`
*   **保留/增强**:
    *   `browser_tools` (Playwright 封装)
    *   `vision_tools` (截图分析)

### 2.3 API 接口 (API Endpoints) - **简化**
现状：`/api/git-changes`, `/api/service-status` (包含本地服务检查)
调整：
*   **废弃**: `/api/git-changes` (不再需要前端去检测 Git)。
*   **简化**: `/api/service-status` 仅检查 Agent 自身健康状态，不再去 `ping` 目标服务的本地端口。
*   **核心**: `/api/generate-plan` 和 `/api/execute-plan` (WebSocket)。

### 2.4 前端适配 (Frontend) - **同步简化**
调整：
*   `UnifiedTestFlow` 移除 git 检测、本地路径配置相关 UI。
*   只保留 "Target URL" 和 "Test Intent" 输入框。

---

## 3. 改动规模评估 (Impact Assessment)

| 模块 | 改动类型 | 规模 | 说明 |
| :--- | :--- | :--- | :--- |
| **`platform/components/unified-test-flow.tsx`** | 删减 | 中 | 移除 Git/FilePath UI，简化为 Intent 输入框。 |
| **`agent-service/routes/plan.py`** | 重写 | 大 | 移除代码扫描逻辑，改为纯 Prompt 生成。 |
| **`agent-service/routes/git.py`** | 删除 | 小 | 彻底移除，不再需要。 |
| **`agent-service/tools/*`** | 删减 | 大 | 删除 AST/File search 相关工具，仅保留 Browser 相关。 |
| **`agent-service/core/orchestrator.py`** | 调整 | 中 | 调整 Agent 执行循环，由“代码驱动”改为“视觉驱动”。 |

**总体评估**：代码量将**大幅减少** (预计减少 60% 以上的 Python 代码)。虽然改动涉及核心逻辑，但大部分是“做减法”，因此技术风险可控，且能显著提升系统稳定性和响应速度。

## 4. 实施计划 (Step-by-Step)

### 阶段一：稳健过渡 (Soft Landing with Light Mode)
**风险提示**：
*   **依赖断裂**：直接删除 `tools/` 会导致大量 `ImportError`，服务无法启动。
*   **契约破坏**：UI 强依赖 `surface_impacts` 等旧字段，直接返回空可能导致前端崩溃。
*   **上下文缺失**：去掉静态扫描后，LLM 失去了生成 CSS Selector 的依据，必须提示其转向“视觉描述”。

**策略**：不直接删除旧代码，而是引入 `LIGHT_MODE` 分支。

1.  **Backend Branching**:
    *   在 `routes/plan.py` 入口处增加 `request.light_mode` 判断。
    *   实现 `generate_lightweight_plan`：
        *   仅依赖 `test_intent` 和 `target_url`。
        *   使用全新的 Prompt (Vision-oriented)。
        *   返回符合旧 Schema 的 Dummy Data (如 `analysis.summary` 正常填充，`surface_impacts` 为空)。
2.  **Frontend Adaptation**:
    *   `UnifiedTestFlow` 默认请求时带上 `light_mode=true`。
    *   隐藏旧的 Git/Path UI。

### 阶段二：清理遗产 (Legacy Cleanup)
*在 Light Mode 验证通过后执行：*
1.  **Code Removal**: 删除 `tools/git_tools.py`, `tools/ast_tools.py` 等重型工具。
2.  **Stubbing**: 如果某些 utility 被 `main.py` 引用，将其替换为 `No-op` (空操作) 存根，而不是直接物理删除，防止启动报错。
3.  **Prompt Refining**: 彻底优化 Prompt，移除所有关于“代码引用”的指令，强化“视觉感知”。

这个重构将使整个系统变得极其轻便和专注。

## 6. 实施进展 (Implementation Status - 2026-01-28)

### 已完成 (Completed)
1.  **Light Mode Core**:
    *   后端 `_generate_light_mode_plan` 实现，支持纯意图驱动。
    *   API `generate-plan-stream` 修复字段转发问题，确保 `test_intent` 到达 LLM。
    *   Prompt 优化：将 User Feedback 提升为最高优先级，解决 Plan 更新不听指挥的问题。

2.  **Frontend UX**:
    *   `UnifiedTestFlow` 改造：引入 Tabs (Codebase vs Light Mode)。
    *   **Git-to-Intent**: 支持从本地 Git 变更自动生成 Summary 并填入 Intent 框，实现了"代码变更"到"自然语言意图"的桥接。
    *   Auto-Exploration: 支持空 Intent 自动探索模式。

### 验证情况 (Verification)
*   ✅ **数据流**: 前端 -> API Proxy -> Agent Service -> LLM 全链路打通。
*   ✅ **回退机制**: 若 Git 检测失败或用户未输入，能平滑降级到通用冒烟测试。

---

## 7. 下一步产品演进讨论 (Future Roadmap Discussion)

基于当前痛点（代码扫描噪音大、本地环境不稳定），未来的演进方向讨论：

### 痛点一：精准度与覆盖面的矛盾 (Precision vs Coverage)
*   **现状**: 全量扫描代码导致 Token 爆炸且噪音大；仅扫 Diff 则上下文不足，需人工补充。
*   **破局思路**: **依赖图引导的语义采样 (Structure-Guided Sampling)**。
    *   不再把源码直接 dump 给 LLM。
    *   先生成 **Impact Graph** (File A -> imports File B)。
    *   仅提取受影响组件的 **Interface/Props** 变化，而非实现细节。
    *   Target: 实现 "改动哪怕一行代码，也能自动推导出受影响的 3 个页面路径"。

### 痛点二：本地环境脆弱性 (Localhost Fragility)
*   **现状**: 本地服务启动慢、端口冲突、渲染失败，极大消耗测试稳定性。
*   **破局思路**: **拥抱 Preview 环境 (Shift Right to Preview)**。
    *   承认"本地完美测试"的成本过高。
    *   战略性放弃 Localhost 测试，专注于 **Staging / Vercel Preview URL** 测试。
    *   **价值**: 这里的环境更接近生产，测出来的 Bug 更真实。虽然牺牲了"改一行代码立刻测"的极致反馈速度，但换来了极高的稳定性及可复现性。

### 痛点三：执行力不足 (Execution Adherence)
*   **现状**: Plan 很好，但 Executor (Browser Agent) 有时"自我发挥"，不严格照做。
*   **破局思路**: **引入成熟执行引擎 (e.g., browser-use)**。
    *   将 `agent-service` 定位为 **Orchestrator (大脑)**：负责理解 Git 变更、生成 Plan。
    *   将 Execution 委托给 `browser-use` 或类似成熟库 (四肢)：它们在 DOM 操作、视觉定位上的鲁棒性远优于手写脚本。
