# AI Agent 驱动的 UI 自动化测试：RAG & Pull-Mode 架构演进方案

> **状态**: Draft (2026-01-26)
> **目标**: 解决 Context Window 瓶颈，从 Push 模式转型为 Tool-Driven 的 Pull 模式，实现对大规模项目变更的高效、精准测试生成。

---

## 1. 核心挑战复盘

在实施 "PR 模式驱动的 UI Mapping" 时，我们遇到了经典的 **Context Length Exceeded (400)** 问题。

- **根本原因**: 试图将所有相关信息（Diff、AST、UI Map、Element Lists）一次性**Push** (注入) 到 LLM 的 Initial Prompt 中。
- **瓶颈**: 即使是中小型变更，叠加后的 Token 量也轻易突破 8k/16k 限制。
- **结论**: 依赖 Prompt Engineering 进行物理压缩（截断/精简）已到达边际效应递减点，必须进行架构级重构。

---

## 2. 架构转型：从 Push 到 Pull (RAG)

借鉴 **HyperAgent** 和 **Agentic RAG** 的设计理念，我们将 Agent 的工作流从“全知全能”转变为“按需探索”。

| 维度 | 旧架构 (Push Mode) | 新架构 (Pull Mode / RAG) |
| :--- | :--- | :--- |
| **Context 策略** | **Eager Loading**: 计算所有可能用到的数据，一次性喂给 LLM。 | **Lazy Loading (Index-First)**: 只提供轻量级索引，数据存储在 Backend Context Store。 |
| **LLM 角色** | **Processor**: 拿到所有数据，直接计算输出。 | **Explorer**: 拿到地图（索引），自主决定去哪里在这个数据仓库中“翻阅”详情，最后输出。 |
| **Token 消耗** | 初始极高 (10k+)，随项目规模线性膨胀。 | 初始极低 (1k)，随探索深度按需增加，可控性强。 |
| **扩展性** | 差，难以支持大文件或多页面变更。 | 优，理论上支持无限规模项目（只要索引不爆）。 |

### 2.1 核心组件设计

#### A. The Index (初始上下文)
仅仅告诉 Agent “发生了什么”，而不提供细节。

```json
{
  "task": "Generate test plan for PR #123",
  "affected_scope": [
    {
      "route": "/login",
      "reason": "Import dependency: src/components/LoginForm.tsx"
    },
    {
      "route": "/dashboard",
      "reason": "Direct layout change"
    }
  ],
  "change_summary_index": [
    {
      "file": "src/components/LoginForm.tsx",
      "summary": "Added retry limit logic",
      "risk": "High"
    }
  ]
}
```
> **Token 预估**: < 500 tokens。

#### B. The Tools (探索工具)
赋予 Agent “查阅”细节的能力。

1.  **`get_change_details(file_path)`**
    *   **输入**: `"src/components/LoginForm.tsx"`
    *   **输出**: 该文件的具体 `git diff` 片段 + AI 深度分析建议（Test Hints）。
    *   **场景**: 当 Agent 看到 Index 里说这个文件有高风险变更，决定深入了解具体改了代码的哪一行时调用。

2.  **`get_page_ui_details(route)`**
    *   **输入**: `"/login"`
    *   **输出**: 该页面的完整 UI 元素列表 (`data-testid`, `aria-label`, Components)。
    *   **场景**: 当 Agent 决定为 `/login` 编写测试步骤，需要知道“用户名输入框”的具体 testid 时调用。

#### C. The Brain (System Prompt)
教会 Agent 新的工作方式。

> "你是一个专业的测试工程师。你拥有一个庞大的项目知识库，但我只给了你一份目录（Index）。
> 
> **你的工作流：**
> 1.  **Analyze (分析目录)**: 查看 `affected_scope`，决定哪些变更值得关注。
> 2.  **Retrieve (按需检索)**: 
>     - 不知道代码改了什么？调用 `get_change_details`。
>     - 不知道页面上有哪些元素？调用 `get_page_ui_details`。
> 3.  **Plan (生成计划)**: 基于收集到的信息，生成测试计划。"

---

## 3. 落地实施路线图

### Phase 1: 基础设施增强 (Backend)
- [x] **Context Store**: 确保 `UIContextStore` 存储了全量的 `ui_surface_map` 和 `git_analysis_result`，而不是仅作为 Prompt 的临时变量。
- [x] **Retrieval Tools**: 实现 `get_change_details` 和 `get_page_ui_details`，并确保它们能从 Store 中准确取数。

### Phase 2: 上下文瘦身 (Context Diet)
- [ ] 修改 `agent-service/routes/plan.py`。
- [ ] **移除** `initial_context` 中的 `testids`, `components`, `full_diff`, `semantic_details`。
- [ ] **保留** `affected_routes` (仅 List[str]) 和 `change_index` (File + One-line Summary)。

### Phase 3: Prompt 升级 (Instruction Tuning)
- [x] 更新 `SYSTEM_PROMPT`，明确 Tool-Use 的必要性。
- [x] 增加 Few-Shot 示例，演示 "Index -> Tool -> Plan" 的思考链 (Chain of Thought)。(已集成到 `prompts.py`)

---

## 4. 预期效果

1.  **稳定性**: 彻底消除 400 Context Length Exceeded 错误。
2.  **准确性**: 因为 Agent 是针对具体文件/页面去获取的“全量细节”（而不是被截断的摘要），生成的 Selector 和测试步骤将更加精准。
3.  **成本**: 虽然 Tool Calls 会增加往返次数（Round-trips），但总 Token 消耗会更平稳，避免了大量无效信息的输入。

---

## 6. 最终落地实现细节 (Implementation Notes)

### 6.1 工具增强 (Retrieval Tools)
我们实现了三个关键增强来支持 RAG 模式：

1.  **`get_change_details`**: 支持 `base_ref` 参数，优先使用 Store 中的检测基线（如 `main` 或 `develop`），确保 Diff 不为空。
2.  **`get_page_ui_details` (Lazy Scanning)**:
    - 逻辑：当 LLM 请求某个未在 Initial Context 中预扫描的路由时，工具会现场定位文件 -> 触发扫描 -> 更新 Store -> 返回数据。
    - 价值：无需在 Plan 阶段全量扫描所有页面，极大降低了初始化延迟。
3.  **Diff 基线贯通**: `UIContextStore` 现在存储了 `base_ref`，确保工具和 Plan 阶段使用一致的对比基准。

### 6.2 Prompt Engineering (Few-Shot)
我们在 `PLAN_PROMPT` 中注入了显式的思维链示例，引导 Agent：
1.  **Analyze Index**: "我看到 auth.ts 有高风险变更..."
2.  **Identify Gaps**: "我不知道具体的重试次数限制..."
3.  **Tool Retrieval**: "调用 `get_change_details`..."
4.  **Plan Generation**: "获取信息后生成测试用例..."

此示例有效防止了 Agent 在信息不足时“幻觉”出测试步骤。

### 6.3 遗留工作 (TODO)
- **代码清理**: `agent-service/routes/plan.py` 中的 `initial_context` 构建逻辑仍需手动完成“极致瘦身”（移除 `testids`/`full_diff`，只留 `change_index`）。

---

## 7. 遇到的问题与解决方案 (Issue Log)

### 7.1 Context Size Solved (✅ 已解决)
- **症状**: `400 Context Length Exceeded` (8600+ tokens)。
- **根因**: `surface_impacts` 包含冗长的 `reasons` (import chain)，`all_routes` 包含全量路由列表。
- **解决**: 
  - 移除 `surface_impacts.reasons`，仅保留 risk 等级。
  - 移除 `all_routes`，仅保留 Top 10 或完全移除。
  - 移除 `initial_context.change_summary.semantic` 的详细描述，仅保留精简后的 `change_index`。
- **结果**: `initial_context` 压缩至 **2891 字符** (< 600 tokens)，彻底解决。

### 7.2 Active Exploration Failure (🔴 待修复)
- **症状**: 日志报错 `Active Exploration 失败: string indices must be integers, not 'str'`。后续导致 LLM 幻觉（分析错误的项目）。
- **根因**: `dependency_impacts` 数据结构不一致。代码假设它是 `list[dict]`，但上游可能返回了 `list[str]` 或其他结构，导致 `impact["route"]` 或 `impact.get()` 抛出 `TypeError`。
- **计划修复**:
  - 在 `agent-service/routes/plan.py` 中对 `dependency_impacts` 迭代逻辑增加类型检查。
  - 兼容 `dict` 和 `str` 两种格式，确保循环不崩溃。
  - 增加全局 `try...except` 捕获数据组装过程中的异常，避免整个 Exploration 流程中断。

---

## 5. 参考链接
- [HyperAgent Architecture](Reference/HyperAgent) - 动态 DOM 探索模式
- [Claude Agent SDK](Reference/claude-agent-sdk) - Tool 定义与编排最佳实践
