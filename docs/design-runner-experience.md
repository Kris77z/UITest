# Runner Experience Upgrade: From Log Reader to Mission Control

## 1. 背景与挑战 (Problem Definition)

当前 **Antigravity** 平台的 Runner 界面主要为一个全屏的终端日志窗口 (`TerminalView`)。虽然能够实时展示执行日志，但存在以下问题：

*   **直观性差**: 对于非技术用户，密集的文本日志难以快速理解当前测试的进展。
*   **工具感弱**: 界面更像是一个被动的“显示器”，缺乏作为“控制台”的掌控感和交互性。
*   **偏离愿景**: 未能体现 "AI Native" 智能化、可视化的核心价值（如架构文档中所述的 "Visual Execution"）。

## 2. 设计理念 (Design Philosophy)

我们将 Runner 的体验重塑为 **Mission Control (任务控制台)**。

*   **可视化优先 (Visual First)**: 默认展示图形化的步骤流，文本日志作为底层细节按需查看。
*   **实时反馈 (Alive)**: 界面应像生物体一样有呼吸感（Pulsing effects），清晰传达系统“正在思考”或“正在行动”的状态。
*   **双模视图 (Dual Mode)**: 同时满足业务人员的“宏观掌控”需求和技术人员的“微观排查”需求。

## 3. 界面重构方案 (UI/UX Transformation)

界面布局将从单栏全屏重构为 **双栏+HUD** 结构：

### 3.1 总体布局

```
+---------------------------------------------------------------+
|  [HUD Header] Status: Running | Time: 00:12s | Coverage: 85%  |
+---------------------------------------------------------------+
|                               |                               |
|  [Left: Visual Task Stream]   |  [Right: The Matrix Console]  |
|                               |                               |
|  (O) Login Page               |  > initializing browser...    |
|   |                           |  > navigating to /login...    |
|  (✓) Enter Username           |  > [INFO] user found          |
|   |                           |  > typing credentials...      |
|  (⚡) AI Thinking...          |  > [DEBUG] selector #id       |
|   |                           |                               |
|  ( ) Check Dashboard          |                               |
|                               |                               |
+---------------------------------------------------------------+
```

### 3.2 核心组件详情

#### A. HUD (Head-Up Display) 顶部仪表盘
*   **功能**: 像飞行员的抬头显示器一样，展示关键指标。
*   **内容**:
    *   **Current Phase**: 清楚显示当前阶段 (e.g., "Initializing", "Executing", "AI Diagnosing").
    *   **Timer**: 任务运行耗时。
    *   **Resource**: (可选) 内存/CPU 占用模拟，增加科技感。
    *   **Stop/Pause**: 紧急停止按钮。

#### B. Visual Task Stream (可视化能力流) - 左侧主视区
*   **设计**: 垂直的时间轴 (Timeline)。
*   **状态映射**:
    *   **Pending (灰圈)**: 等待执行的步骤。
    *   **Running (蓝/紫色呼吸灯)**: 正在执行的步骤。如果是 AI 推理步骤，显示紫色粒子特效。
    *   **Success (绿勾)**: 执行成功。
    *   **Failure (红叉)**: 执行失败，自动展开显示错误摘要。
*   **交互**: 点击某个步骤，右侧终端会自动滚动到对应的日志区域。

#### C. The Matrix Console (黑客终端) - 右侧辅助视区
*   **定位**: 供开发者查看底层通信和调试信息。
*   **改进**:
    *   **语法高亮**: 区分 Info, Warning, Error, AI Robot logs。
    *   **折叠模式**: 默认可以半折叠，只显示最后一行（Ticker Mode），点击可展开全屏。
    *   **智能跟随**: 当左侧切换步骤时，右侧自动锚定到相关日志。

## 4. 技术实现策略 (Technical Strategy)

### 4.1 阶段一：前端日志解析 (Frontend Log Parsing)
为了快速落地，不需要立刻改造 Playwright 的底层 Reporter。我们可以在前端组件中对流式日志进行**正则解析 (Regex Parsing)**。

*   **原理**: 约定日志格式，例如 `[TASK] Login`, `[STEP] Click Submit`。
*   **实现**: `VisualRunner` 组件监听 `logs` 变化，实时提取结构化数据更新 Timeline 状态。

### 4.2 阶段二：结构化事件流 (Structured Event Stream)
长期方案是让后端 Runner 直接推送 JSON 格式的事件。

*   **Server**: 通过 WebSocket 推送 `{ type: 'STEP_START', name: 'Login', timestamp: ... }`。
*   **Client**: 前端完全基于 State 渲染 UI，而不再依赖正则解析字符串。

## 5. 组件拆分计划 (Detailed Tasks)

1.  **新建 `components/runner/visual-stream.tsx`**:
    *   实现 Timeline UI。
    *   实现步骤状态动画 (Framer Motion)。
2.  **改造 `components/runner/terminal-view.tsx`**:
    *   缩小尺寸，改为辅助组件。
    *   增加 `scrollToLine` 能力。
3.  **新建 `components/runner/mission-control.tsx`**:
    *   作为新的父容器，管理左右布局。
    *   负责解析日志流 (`LogParserHook`) 并分发给左右子组件。

## 6. 预期效果 (Expected Outcome)

改造后的界面将不再是冷冰冰的工具，而是一个**智能助手**。用户能直观看到“AI 正在输入密码”、“AI 正在检查页面”，这种“过程透明化”将极大地增加用户对 AI 测试工具的信任感和掌控感，回归我们 "AI Native Testing OS" 的核心愿景。
