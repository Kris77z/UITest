# UI/UX 设计与组件规划文档

## 1. 整体设计风格 (Design System)

*   **主题**: **"Tech Noir" (科技暗黑)**。默认深色模式 (Dark Mode)，搭配霓虹绿 (Success)、警示红 (Error) 和 这里的品牌色 (Primary Blue)。
*   **布局**: 经典的 **Sidebar Layout (侧边栏布局)**。
    *   左侧：固定导航栏 (Logo + 菜单)。
    *   右侧：内容主区域。
    *   全局：右下角悬浮 "AI Copilot" 触发器。
*   **交互原则**: 
    *   **即时反馈**: 点击按钮后必须立刻有 Loading 状态。
    *   **沉浸式日志**: 执行测试时，日志窗口应占据视觉重心。

## 2. 页面结构与呈现 (Sitemap & Wireframes)

### 2.1 🏠 首页 / 任务控制台 (Dashboard)
**视觉隐喻**: 飞船驾驶舱。
*   **顶部 (Status Bar)**: 
    *   [环境医生组件]: 显示 "System Ready" (绿灯) 或 "Driver Missing" (红灯)。点击可展开修复。
*   **核心区 (Action Center)**:
    *   三个巨大的 **Card (卡片)** 并排，分别代表 `Smoke Test`, `Full Regression`, `Visual Test`。
    *   每个卡片内有一个巨大的 **Play 按钮**。
*   **底部 (Recent Activity)**:
    *   简单的列表，显示最近 3 次运行的结果（通过/失败）、耗时、触发人。

```text
+------------------+------------------------------------------------+
|  LOGO  [Antigravity]|  [ ✅ System Operational ]   [ ⚙️ Settings ] |
|                  |                                                |
|  [🏠 Home]       |  +------------------------------------------+  |
|  [🚀 Runner]     |  |  [ ⚡️ Smoke ]  [ 🐢 Full ]  [ 👁️ Visual ]  |  |
|  [📊 Reports]    |  |   Run Quick      Run All      Px Perfect    |  |
|  [🧩 Catalog]    |  |    [ ▶ ]          [ ▶ ]         [ ▶ ]     |  |
|                  |  +------------------------------------------+  |
|                  |                                                |
|                  |  Recent Activity:                              |
|                  |  - [✅] Smoke Test #1024 (2m ago)              |
|                  |  - [❌] Full Test  #1023 (1h ago)              |
+------------------+------------------------------------------------+
```

### 2.2 🚀 执行页 (Runner)
**视觉隐喻**: 黑客终端。
*   **进入方式**: 点击首页的“运行”按钮后自动跳转到此页。
*   **布局**: 上下结构 或 左右结构。
    *   **左侧 (Progress)**: 测试用例列表（正在跑哪一个），跑完的打钩，失败的打叉。
    *   **右侧/中央 (Terminal)**: 一个巨大的黑色窗口，实时滚动显示 stdout/stderr 日志。支持 ANSI 彩色显示。
    *   **AI 浮层**: 当日志出现 `Error` 时，右侧自动弹出 Toast 提示 "检测到报错，点击由 AI 解释"。

### 2.3 ⚙️ 配置中心 (Environment)
**视觉隐喻**: 问卷表单。
*   **呈现**: 将 `.env` 文件扁平化。
    *   **Base URL**: 输入框。
    *   **Headless Mode**: Switch 开关 (开启/关闭)。
    *   **Account/Password**: 有眼眼睛图标的密码输入框。
*   **底部**: "保存并验证" 按钮。点击后不仅保存文件，还会尝试 Ping 一下 URL 通不通。

### 2.4 📊 报告与回放 (Reports)
**视觉隐喻**: 监控室。
*   **列表**: 历史运行记录 Table。
*   **详情 (Overlay)**: 点击某一行，弹出一个占据 90% 屏幕的 **Modal (模态框)**，里面直接嵌入 Playwright 的 HTML Report (iframe)。

---

## 3. 组件清单 (Component Inventory)

我们将使用 **shadcn/ui** (基于 Radix UI + Tailwind) 来快速实现。

### 基础组件 (Primitives)
1.  **Button**: 大号 Primary 按钮用于“运行”，Ghost 按钮用于导航。
2.  **Card**: 用于包裹各个模块（任务卡片、最近记录）。
3.  **Badge**: 用于状态标签 (Passed: Green, Failed: Red, Running: Blue)。
4.  **ScrollArea**: 用于包裹长长的日志终端。
5.  **Separator**: 分割线。
6.  **Switch**: 用于开关配置（如 Headless 模式）。
7.  **Input / Label**: 表单基础。
8.  **Toast**: 操作成功/失败的全局提示。

### 复合组件 (Complex Components)
1.  **TerminalBlock**: 
    *   封装用于展示日志的组件。
    *   需支持 `Auto-scroll to bottom` (自动滚到底部)。
    *   需支持 `ansi-to-html` 转换，保留控制台颜色。
2.  **StatusTrafficLight**: 
    *   环境医生的红绿灯组件。
3.  **TaskCard**: 
    *   包含图标、标题、描述、最后运行时间和“运行”按钮的复合卡片。

### 图标库 (Lucide React)
*   `Play`, `Square` (停止), `RotateCcw` (重试)
*   `Terminal`, `LayoutDashboard`, `Settings`, `FileText` (报告)
*   `CheckCircle2`, `XCircle`, `AlertTriangle`

## 4. 技术实现关键点

1.  **Websocket / SSE**: 前端需要通过 WebSocket 或 Server-Sent Events (SSE) 实时接收后端的 Shell 执行日志，不能用轮询，否则延迟太高，体验不好。
2.  **Iframe Resizing**: 嵌入 Playwright 报告时，需要处理好 iframe 的自适应高度。
