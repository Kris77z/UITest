# Browser Agent Debugging Summary & Roadmap

## 1. Project Status
We are in the process of replacing the unstable OpenAI proxy with the **Official Google Gemini API** (`gemini-3-pro-preview`) to power the `browser-use` automation agent.

### ✅ What Works
- **Network Connectivity:** Successfully established a direct connection to Google servers via system VPN, resolving previous `httpx.RemoteProtocolError`.
- **Model Availability:** Verified that `gemini-3-pro-preview` is accessible and responsive using the raw `google-genai` SDK.
- **Browser Automation:** The agent can successfully launch Chrome, connect via CDP, and execute the initial navigation action (`navigate` to google.com).
- **Environment Config:** Cleaned up `.env` proxy settings (removed dead port 7890) and configured `NO_PROXY` to protect local browser control.

### ❌ Current Blocker
**`AttributeError: items` / `Result failed: items`**

- **Cause:** A deep incompatibility between `browser-use`'s expectation of the LLM object and `langchain-google-genai`'s implementation.
- `browser-use` requires Monkey-Patching the LLM instance (to track tokens).
- `ChatGoogleGenerativeAI` is a rigid Pydantic model that resists modification.
- Attempting to bypass this via inheritance triggers internal Pydantic configuration errors (`items` error), likely due to a version mismatch (Pydantic V1 vs V2 behavior) in the environment.

---

## 2. Roadmap to Completion (Gap Analysis)

We are **90%** there. All external dependencies (Google API, Chrome, Network) are functional. The only broken link is the internal Python object adapter.

| Component | Status | Note |
| :--- | :--- | :--- |
| **Browser Control** | 🟢 Ready | Playwright/Chrome connection is stable. |
| **API Connection** | 🟢 Ready | Direct link to Gemini is working. |
| **Model Logic** | 🟢 Ready | `gemini-3-pro-preview` is smart enough. |
| **LLM Adapter** | 🔴 Broken | LangChain wrapper classes are crashing Pydantic. |

---

## 3. The Final Fix: "Native Wrapper Strategy"

To cross the finish line, we must stop fighting the library conflicts and **implement a custom adapter**.

### Plan:
Create a `GeminiNativeWrapper` class that:
1.  **Is NOT a Pydantic Model:** A plain Python class that `browser-use` can modify freely (adds `provider`, `model_name`, patches `ainvoke`).
2.  **Uses Raw SDK:** Internally calls `google.genai.Client` (which we proved works in `test_gemini_v3.py`), bypassing `langchain-google-genai` entirely.
3.  **Handles Conversion:** Manually converts:
    - LangChain `input_messages` -> Gemini `contents`.
    - Gemini `response` -> LangChain `AIMessage` + `tool_calls`.

**Estimate:** This requires writing ~50 lines of conversion code. Once implemented, the agent should function immediately without library errors.

---

## 9. 执行逻辑问题总结 (当前阻塞点 2026-01-09)

### 现象
尽管测试计划中生成了多个场景（如：登录、项目创建、实验室功能等），Agent 在执行时**仅完成了第一个场景（通常是登录）**后就停止了，并输出了最终报告。

### 尝试方案
我们尝试修改了 System Prompt (Guardrails)，明确要求：
> "You must execute ALL scenarios... Do NOT stop after the first scenario."

**结果**：依然无效。Agent 在登录成功跳转到 Dashboard 后，仍然判定任务已完成。

### 根本原因分析
1.  **Agent 的"短视"特性**：基于 LLM 的 Browser Agent 倾向于在完成一个明确的、高回报的动作（如登录成功、页面跳转）后，产生强烈的"任务完成"幻觉，从而忽略 Prompt 中后续的文本指令。
2.  **架构局限性**：目前我们是将整个复杂的测试计划作为一个长文本 Prompt 一次性投喂给 Agent。这在 AI Agent 设计中属于**反模式**。对于多步骤、多阶段、状态跨度大的任务，依赖单次 Prompt 的约束力极其有限。
3.  **状态干扰**：登录后的页面 DOM 结构完全改变，Agent 的上下文焦点被新页面吸引，丢失了对原始长计划的追踪。

### 建议解决方案 (Refactoring Required)
**不能继续依赖 Prompt 修复，必须重构后端执行逻辑。**

我们需要从 **"单次执行 (Single Session)"** 转向 **"编排执行 (Orchestrated Execution)"**：
1.  **解析计划**：后端 Python 服务不直接把 Plan 给 Agent，而是先解析 JSON，提取出 `scenarios` 列表。
2.  **循环执行**：在后端代码中遍历 `scenarios`。
3.  **优势**：
    - **专注**：Agent 每次只关注一个任务，不会被干扰。
    - **可控**：我们可以精确控制每个步骤的超时和重试。
    - **稳定**：即使某个场景失败，也不会影响后续场景的执行（如果不是阻塞性的）。

---## 10. 编排执行架构实现 (已完成 2026-01-09)

### 实现内容

#### 后端：新增 `/ws/run-orchestrated` 端点
文件：`agent-service/main.py`

新增了专门用于多场景编排执行的 WebSocket 端点，核心特性：
- **Browser 实例复用**：整个执行流程共享一个浏览器实例，保持登录态
- **Agent 短生命周期**：每个场景创建独立 Agent，避免状态污染
- **失败隔离**：单个场景失败不阻塞后续场景（除非是登录等阻塞性场景）
- **实时推送**：通过 WebSocket 推送场景开始/结束/步骤等事件请求格式：
```json
{
    "scenarios": [
        {"name": "登录测试", "steps": ["Step 1", "Step 2"], "expected": "..."},
        {"name": "创建项目", "steps": ["Step 1", "Step 2"], "expected": "..."}
    ],
    "base_url": "http://localhost:3002",
    "max_steps_per_scenario": 15,
    "keep_open": false
}
```消息类型：
| type | 描述 | payload |
|------|------|---------|
| `scenario_start` | 场景开始 | `{index, name, total}` |
| `scenario_done` | 场景结束 | `{index, name, success, result, steps_taken}` |
| `step` | 步骤执行 | `{scenario_index, step, url, title, action, thought, screenshot}` |
| `done` | 全部完成 | `{summary, passed, failed, total, executed, scenarios[]}` |#### 前端：ExecutionView 适配编排模式
文件：`platform/components/unified-test-flow.tsx`- 根据 `plan.scenarios` 是否存在自动选择执行模式
- 新增场景进度卡片，展示每个场景的状态（待执行/执行中/通过/失败）
- 处理新的消息类型（`scenario_start`、`scenario_done`）
- 汇总展示通过/失败统计### 向后兼容
- 保留原有 `/ws/run` 端点不变
- 前端根据是否有 `scenarios` 数组自动选择调用哪个端点
- 无 scenarios 时回退到原有单任务模式
