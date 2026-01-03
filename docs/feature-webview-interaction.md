# Webview 交互展示功能设计文档 (Webview Interaction Display Design)

## 1. 背景与现状 (Context)

目前的 AIC Test Platform 已经实现了 Playwright 测试的后端执行，并通过 SSE (Server-Sent Events) 将文本日志（Logs）实时流式传输到了前端 `ExecutionView` 组件。

**当前缺失的功能**：
虽然前端有一个 `WebPreview` 组件，但它目前仅显示静态 URL 或只有在日志包含特定关键词时才更新 URL。用户无法看到 AI Agent（Playwright）在浏览器中的实际操作画面（如点击、输入、滚动等）。

## 2. 设计目标 (Objectives)

实现一个"所见即所得"的 AI 测试执行视图：
1.  **实时画面同步**：当 Playwright 在后台执行时，前端 `WebPreview` 应实时显示浏览器当前截图或画面流。
2.  **交互动作可视化**：在画面上叠加高亮显示当前操作的元素（例如：点击时在对应坐标显示红点或边框）。
3.  **低延迟**：尽可能减少传输延迟，保证画面与日志同步。

## 3. 为什么不能直接使用现成库？(Why not just use them?)

我们深入分析了三个项目，结论是必须**自己实现前端展示层**，但可以借鉴核心算法：

| 库/项目 | 类型 | 为什么不能直接用？ | 对我们的价值 |
|---------|------|-------------------|-------------|
| **Browser-Use (WebUI)** | **Python Web App** | 它的 UI 是基于 Gradio 生成的，后端是 Python，无法集成到 Next.js。 | **核心方案验证**：它使用了"Polling/Streaming Screenshot"方案（每0.1s截屏一次），证明了这是展示 headless 浏览器状态的最有效手段。 |
| **Pinokio** | **桌面应用 (Electron)** | 它是独立的桌面软件，内嵌浏览器，无法通过 Web 协议嵌入到网页中。 | **任务编排参考**：学习它如何组织复杂的 AI Workflow。 |
| **Stagehand** | **自动化框架 (TS)** | 它是底层的 SDK，专注于更准确地操作浏览器（Smart Actions），不提供 UI 可视化组件。 | **未来扩展**：可以作为我们 Playwright 脚本的底层驱动，提升测试稳定性。 |

### 3.4 关于 MCP (Model Context Protocol) 的澄清 (Clarification on MCP)

**疑问**：为什么 AI IDE (如 Cursor, Windsurf) 可以直接通过 MCP 调用 Playwright 并具备交互能力，我们还需要自己写展示层？

**解答**：
1.  **MCP 是后端协议，不是前端 UI**：
    *   `browser-use` 的 MCP Server (`mcp/server.py`) 确实提供了 `browser_get_state` 工具，可以返回当前页面的 Base64 截图。
    *   但是，MCP 协议本身只负责"传输数据"，不负责"渲染画面"。
2.  **AI IDE 是如何做的？**
    *   IDE 内置了一个 **MCP Client**，它会主动调用 `browser_get_state`，并将返回的 Base64 图片渲染在自己的侧边栏或内置 WebView 中。
    *   这意味着：**即便使用了 MCP，我们仍然需要在前端 (Next.js) 实现一个 Viewer** 来消费这些数据。
3.  **结论**：
    *   我们的 **SSE Screenshot Stream** 方案本质上就是一个简化版的、专用的 MCP Client 实现。
    *   相比于引入完整的 MCP SDK（目前通常用于连接 LLM 而非前端 UI），直接通过 SSE 推送图片对于目前的 Web App 架构更加轻量且高效。

## 4. 详细设计方案 (Proposed Solution: Event-Driven Screenshot Stream)

我们采用 **SSE 实时图片流 (Base64)** 方案，这与 `browser-use/web-ui` 的思路一致，但在架构上更适合 Next.js。

### 4.1 架构图

```mermaid
sequenceDiagram
    participant User (Frontend)
    participant API (Next.js Route)
    participant PW (Playwright Wrapper)

    User->>API: GET /api/run-tests (Connect SSE)
    API->>PW: Spawn Test Process
    
    loop Every Test Step (Action/Assert)
        PW->>PW: Capture Screenshot (Buffer)
        PW->>API: STDOUT JSON { type: 'snapshot', image: 'base64...' }
        API->>User: SSE Event { type: 'snapshot', data: 'base64...' }
        User->>User: Update <img src="data:image...">
    end
```

### 4.2 Step 1: 后端实现 (Custom Reporter/Helper)

我们需要一种方式在 Playwright 运行时不断输出截图。

**方法 A: 注入式 Helper (MVP 方案 - 本次实施)**
编写一个 `ScreenshotHelper`，在测试代码中显式调用。

```typescript
// utils/screenshot.ts
export async function capture(page: Page, stepName: string) {
  const buffer = await page.screenshot({ quality: 50, type: 'jpeg', scale: 'css' });
  const base64 = buffer.toString('base64');
  // 使用特殊的 JSON 格式输出，以便 API 路由捕获
  console.log(`%%SNAPSHOT%%${JSON.stringify({ step: stepName, image: base64 })}`);
}
```

### 4.3 Step 2: 前端实现 (WebPreview Update)

在 `platform/components/ai-elements/web-preview.tsx` 中增加图片渲染层。

```tsx
// 接收到 SSE type='snapshot' 时
setSnapshot(event.data.image);

// Render
{snapshot ? <img src={`data:image/jpeg;base64,${snapshot}`} /> : <iframe ... />}
```

## 5. 实施路线图 (Implementation Roadmap)

1.  **后端**：
    *   创建 `platform/utils/capture.ts` (Playwright Helper)。
    *   更新 `platform/tests/demo-app.spec.ts` 引入 helper。
    *   更新 `platform/app/api/run-tests/route.ts` 解析 `%%SNAPSHOT%%` 前缀的日志。
2.  **前端**：
    *   更新 `platform/components/unified-test-flow.tsx` 处理 snapshot 事件。
    *   更新 `platform/components/ai-elements/web-preview.tsx` 增加 `snapshot` prop 和渲染逻辑。

## 6. 终极愿景

**Phase 1** 验证了基本的截图流逻辑后，我们将向 **"Real-time Stream"** 演进，最终实现不仅能看，还能让 AI 控制的真正浏览器体验。
