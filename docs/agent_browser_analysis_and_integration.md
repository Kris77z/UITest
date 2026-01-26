# agent-browser 项目分析与集成方案

## 1. 概述

通过对 [agent-browser](../../reference_code/agent-browser) 项目（特别是其 `src/snapshot.ts`, `src/browser.ts`, `src/actions.ts`）的深入分析，我们发现该项目为我们的 [Llm 驱动的可视化测试 Agent 方案](./Llm%20%E9%A9%B1%E5%8A%A8%E7%9A%84%E5%8F%AF%E8%A7%86%E5%8C%96%E6%B5%8B%E8%AF%95%20Agent%20%E6%96%B9%E6%A1%88.md) 提供了极佳的 **Runtime 基础设施** 参考实现。

其核心价值在于解决了 **Page Context（页面上下文）如何高效喂给 LLM** 这一关键难题，并提供了一套成熟的 AI 交互协议。

---

## 2. 核心参考点：上下文感知 (Context Awareness)

我们的方案中提到了 **"Page Surface Map" (Section 5.1)**，即如何让 LLM 理解当前页面结构。`agent-browser` 的 `snapshot.ts` 提供了一个生产级的实现方案。

### 2.1 问题背景
直接将 HTML DOM 传给 LLM 存在以下问题：
*   **Token 消耗巨大**：包含大量无用的样式、脚本和嵌套标签。
*   **噪音多**：LLM 难以区分哪些是可交互元素，哪些只是布局容器。
*   **定位困难**：LLM 生成的 Selector 往往不稳定（依赖层级或类名）。

### 2.2 解决方案：Enhanced Snapshot Protocol
`agent-browser` 采用了一种 **"Snapshot + Ref"** 的机制，我们应直接移植并由其基础进行扩展。

#### 核心逻辑 (`src/snapshot.ts`)
1.  **基于 Accessibility Tree**：
    不使用原始 DOM，而是调用 Playwright 的 `ariaSnapshot`。这天然过滤了对用户不可见的元素，只保留语义化结构。
    
2.  **交互元素筛选 (`INTERACTIVE_ROLES`)**：
    只对关键交互元素（Button, Link, Input 等）分配 **Ref ID** (如 `@e1`, `@e2`)。
    *   *优势*：极大幅度减少 Token 占用，引导 LLM 关注可操作区域。

3.  **Ref 映射表 (`RefMap`)**：
    系统维护一个 `Ref ID` -> `Playwright Locator` 的映射表。
    ```typescript
    // 映射表示例
    refs: {
      "e1": {
        role: "button",
        name: "Login",
        selector: "getByRole('button', { name: 'Login' })" 
      }
    }
    ```
    *   *关键点*：它不仅存了临时的 ID，**还生成了底层的 Selector**。这对我们将操作转化为持久化 Test Plan 至关重要。

4.  **Token 优化**：
    输出给 LLM 的是一个类似于 Markdown 的树状文本：
    ```text
    - heading "Login" [level=1]
    - textbox "Email" [ref=e1]
    - textbox "Password" [ref=e2]
    - button "Sign In" [ref=e3]
    ```

---

## 3. 定位策略集成：从 Runtime 到 Persistent

这是我们的方案与 `agent-browser` 的主要区别点：`agent-browser` 用于一次性执行，我们需要生成 **可维护的测试代码**。

### 3.1 双层定位策略
我们将借鉴 `browser.ts` 的 `getLocator` 逻辑，建立双层定位系统：

1.  **探索阶段 (Exploration Phase)**：
    *   Agent 像人类一样浏览，使用 **Ref ID** (`@e1`) 进行操作。
    *   *指令*：`click @e3`
    *   *优势*：速度快，无需 LLM 费脑去写复杂的 Selector，减少幻觉。

2.  **生成阶段 (Codegen Phase)**：
    *   当 Agent 确认操作成功后，系统需要将 `@e3` 翻译回 **稳定的 Selector**。
    *   *逻辑*：
        *   优先查找 `RefMap["e3"]` 中是否包含 `data-testid`。
        *   其次使用语义化 Selector (`role`, `name`)。
        *   最后才考虑 CSS/XPath。
    *   *产出*：生成到 `plan.json` 中的步骤不会是 `click @e3`，而是：
        ```json
        { "op": "click", "target": { "role": "button", "name": "Sign In" } }
        ```

---

## 4. 错误处理与反馈 (Feedback Loop)

`agent-browser` 在 `src/actions.ts` 中实现了一个非常棒的 `toAIFriendlyError` 函数，这直接对应我们方案的 **Section 7.3**。

### 4.1 智能错误清洗
LLM 不需要看几十行的 Stack Trace。我们需要封装 Playwright 的报错：

*   **Strict Mode Violation** -> "匹配到多个元素，请提供更具体的属性或使用 nth。"
*   **Timeout/Not Visible** -> "元素存在但在当前视口不可见，尝试 scroll 或检查是否有遮挡。"
*   **Intercepts Pointer** -> "点击被拦截，可能有 Modal 或 Overlay 遮挡。"

**集成建议**：在执行层（Runner）捕获所有 Playwright 异常，经过此层清洗后再喂给 LLM 进行 Patch 分析。

---

## 5. 实施路线图 (MVP Integration)

结合上述分析，调整我们的 MVP 开发优先流：

### Step 1: 移植 Snapshot 模块 (P0)
*   复制并改造 `src/snapshot.ts` 至我们的 `agent-service`。
*   添加对 `data-testid` 的提取权重（原版主要关注 ARIA，我们需要增强 TestID 的优先级）。
*   **目标**：输入 URL，输出 Token 极简的“页面地图”。

### Step 2: 构建 Browser Manager (P0)
*   参考 `src/browser.ts`，封装 Playwright 实例。
*   实现 `Headful` 模式（默认开启）和 `Overlay`（在页面上绘制高亮框，对应当前操作的 Ref）。
*   **目标**：用户能看到浏览器自动打开，并且元素上有 `@e1`, `@e2` 的标签浮层。

### Step 3: 实现 Planner <-> Runtime 协议 (P1)
*   定义 Action 接口，支持混合输入：
    ```typescript
    type ActionTarget = 
      | { type: 'ref', id: string }       // 探索用
      | { type: 'selector', val: string } // 回归用
    ```

### Step 4: 错误反馈循环 (P1)
*   引入 `toAIFriendlyError` 逻辑。
*   在 Test Plan 执行失败时，自动提取当前 Snapshot + 错误简述，Query LLM 获取修复建议。

## 6. 总结
`agent-browser` 验证了 **基于 Accessibility Tree 的可视化 Agent** 是一条由于传统 DOM Dump 的可行路径。我们不需要重新发明轮子，而是应当基于其 **Context 提取算法** 和 **执行原语**，在其之上构建我们的 **Test Plan 生成与管理系统**。
