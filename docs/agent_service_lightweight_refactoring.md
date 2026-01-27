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
