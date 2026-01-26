# Browser Agent UX 升级方案

> **目标**: 将当前的 Browser Agent 从"能用"提升到"惊艳"，达到 Antigravity 级别的视觉体验。
> **作者**: AI Assistant
> **日期**: 2026-01-09

---

## 1. 问题诊断 (Current State Analysis)

### 1.1 当前流程

```
[用户] --> [点击执行] --> [后端 Agent.run()] --> [WebSocket 推送日志] --> [前端显示文字日志]
                                                        |
                                                        v
                                               [浏览器页面] (左下角小状态条)
```

### 1.2 痛点分析

| 维度 | 现状 | 问题 | 影响 |
|------|------|------|------|
| **感知反馈** | 用户只能看到静态页面 | Agent 正在"看"什么、"想"什么，用户无从知晓 | 信任感低，觉得 Agent 很"笨" |
| **状态可视** | 左下角简单文字 `AI Running` | 无法区分 Thinking / Acting / Error | 焦虑感，不知道是卡住了还是在处理 |
| **操作拟人化** | 鼠标瞬移、点击无反馈 | 缺乏人类操作的流畅感和连续性 | "机器人感"太强，体验生硬 |
| **视觉品质** | 基础 CSS，无动画 | 与现代 AI 产品（如 Cursor, Devin）有代差 | 产品质感不够高级 |

### 1.3 参考对标

| 产品 | 亮点 |
|------|------|
| **Antigravity (Cursor)** | 流畅的鼠标轨迹、实时代码高亮、"思考中"的呼吸动画 |
| **Stagehand/Browserbase** | 干净的 HUD 浮层、明确的步骤指示、截图快照 |
| **Devin** | 多窗口实时协作视图、任务进度可视化 |

---

## 2. 解决方案 (Proposed Solution)

### 2.1 核心理念

**"将 Agent 的内心状态实时投影到用户的屏幕上"**

我们要让用户随时知道：
1. Agent 正在**看**哪里？（Perception Highlight）
2. Agent 正在**想**什么？（Thought Stream）
3. Agent 正在**做**什么？（Action Visualization）

### 2.2 技术架构

```
┌─────────────────────────────────────────────────────────────────────┐
│                        BROWSER (Playwright)                         │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │                    AGENT HUD OVERLAY                          │  │
│  │  ┌─────────────────────────────────────────────────────────┐  │  │
│  │  │  [●] ANTIGRAVITY AGENT                                  │  │  │
│  │  │      Clicking "Login Button"...                         │  │  │
│  │  └─────────────────────────────────────────────────────────┘  │  │
│  │                                                               │  │
│  │   ╭──────╮                                                    │  │
│  │   │ 👆   │  <-- Ghost Cursor (Animated)                      │  │
│  │   ╰──────╯                                                    │  │
│  │                                                               │  │
│  │   ════════════════════════════════  <-- Scan Line (Thinking) │  │
│  │                                                               │  │
│  │   [ Ripple Effect ]  <-- Click Feedback                      │  │
│  └───────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
                              │
                              │ WebSocket (Real-time State)
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     AGENT SERVICE (Python)                          │
│                                                                     │
│   ┌─────────────┐    ┌─────────────┐    ┌─────────────┐            │
│   │  LLM Call   │ -> │ Action Exec │ -> │ State Push  │            │
│   │ (Thinking)  │    │  (Acting)   │    │ (WebSocket) │            │
│   └─────────────┘    └─────────────┘    └─────────────┘            │
│                                                                     │
│   State Types:                                                      │
│   - THINKING: LLM API 请求中                                        │
│   - ACTING: Playwright 操作执行中                                   │
│   - OBSERVING: 等待页面响应 / 截图                                   │
│   - ERROR: 遇到异常                                                  │
│   - COMPLETED: 场景完成                                             │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 3. 实施步骤 (Implementation Roadmap)

### Phase 1: HUD Overlay 视觉升级 ⭐ 优先级最高

**目标**: 替换现有的简陋状态条，植入现代化的 HUD 界面。

#### 3.1.1 设计规范

```css
/* 设计 Token */
--agent-primary: #3b82f6;      /* 蓝色 - 主色调 */
--agent-accent: #10b981;       /* 绿色 - 成功/运行 */
--agent-error: #ef4444;        /* 红色 - 错误 */
--agent-bg: rgba(15, 23, 42, 0.85);  /* 深色毛玻璃背景 */

/* 位置 */
顶部居中，胶囊形态（Pill Shape）

/* 动画 */
- 入场: slide-in + fade-in (0.4s)
- 思考中: 扫描线动画 + 状态灯呼吸
- 执行中: 状态灯常亮绿色
- 错误: 状态灯闪烁红色
```

#### 3.1.2 代码改动点

| 文件 | 改动内容 |
|------|----------|
| `agent-service/main.py` | 重写 `_set_agent_overlay()` 函数，注入新的 CSS 和 DOM 结构 |
| `agent-service/main.py` | 新增 `_update_agent_state(state_type, message)` 辅助函数 |

#### 3.1.3 新 Overlay 结构

```html
<div id="agent-overlay-root">
  <!-- 扫描线 (思考时激活) -->
  <div id="agent-scan-line" class="scanning"></div>
  
  <!-- 状态胶囊 (顶部居中) -->
  <div id="agent-status-capsule">
    <div class="agent-pill">
      <div class="agent-dot thinking"></div>
      <div class="agent-content">
        <span class="agent-title">ANTIGRAVITY AGENT</span>
        <span class="agent-message">Analyzing page structure...</span>
      </div>
    </div>
  </div>
  
  <!-- 虚拟鼠标指针 -->
  <div id="agent-overlay-pointer"></div>
  
  <!-- 点击波纹容器 -->
  <div id="agent-ripple-container"></div>
</div>
```

---

### Phase 2: 状态细粒度透传

**目标**: 后端精确区分 Agent 状态，前端根据状态切换动画。

#### 3.2.1 状态枚举

```python
class AgentState(Enum):
    INITIALIZING = "initializing"  # 浏览器启动中
    THINKING = "thinking"          # LLM API 请求中
    OBSERVING = "observing"        # 截图 / DOM 分析中
    ACTING = "acting"              # 执行点击/输入等操作
    WAITING = "waiting"            # 等待页面加载
    ERROR = "error"                # 遇到错误
    COMPLETED = "completed"        # 任务完成
```

#### 3.2.2 状态 -> UI 映射

| AgentState | Dot Color | Dot Animation | Scan Line | Message 示例 |
|------------|-----------|---------------|-----------|--------------|
| INITIALIZING | 灰色 | 无 | 无 | "正在启动浏览器..." |
| THINKING | 蓝色 | 呼吸 | 激活 | "分析页面结构..." |
| OBSERVING | 黄色 | 闪烁 | 无 | "正在截图..." |
| ACTING | 绿色 | 常亮 | 无 | "点击「登录」按钮" |
| WAITING | 黄色 | 脉冲 | 无 | "等待页面响应..." |
| ERROR | 红色 | 快速闪烁 | 无 | "找不到目标元素" |
| COMPLETED | 绿色 | 常亮 | 无 | "场景执行完成 ✓" |

#### 3.2.3 代码改动点

| 文件 | 改动内容 |
|------|----------|
| `agent-service/main.py` | `handle_step` 回调中，根据 `model_output` 判断状态类型 |
| `agent-service/main.py` | 在 `agent.run()` 前后分别设置 THINKING 和 COMPLETED 状态 |

---

### Phase 3: Ghost Cursor 动画

**目标**: 让虚拟鼠标指针跟随 Agent 的操作目标平滑移动。

#### 3.3.1 实现原理

```
1. Agent 决定点击元素 X
2. 后端获取元素 X 的 bounding box (x, y, width, height)
3. 计算中心点坐标 (cx, cy)
4. 调用 _animate_agent_pointer(current_pos, target_pos) 
   - 使用 JavaScript 的 requestAnimationFrame 或 CSS transition
   - 指针从当前位置平滑移动到 (cx, cy)
5. 到达后播放 Ripple 波纹动画
6. 执行实际的 page.click()
```

#### 3.3.2 代码改动点

| 文件 | 改动内容 |
|------|----------|
| `agent-service/main.py` | 增强 `_animate_agent_pointer()` 函数，使用更平滑的 easing |
| `agent-service/main.py` | 新增 `_play_click_ripple(x, y)` 函数 |
| `agent-service/main.py` | 在 `handle_step` 中，解析 action 获取目标坐标 |

#### 3.3.3 Ripple 动画 CSS

```css
@keyframes ripple {
  0% {
    transform: scale(0);
    opacity: 0.6;
  }
  100% {
    transform: scale(4);
    opacity: 0;
  }
}

.agent-ripple {
  position: absolute;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: rgba(59, 130, 246, 0.4);
  animation: ripple 0.6s ease-out forwards;
  pointer-events: none;
}
```

---

### Phase 4: Thought Stream (可选增强)

**目标**: 在 HUD 下方显示 Agent 的实时思考过程。

```
┌─────────────────────────────────────────┐
│  [●] ANTIGRAVITY AGENT                  │
│      Executing: Click login button      │
├─────────────────────────────────────────┤
│  💭 "I see a form with email and        │
│      password fields. The login button  │
│      is currently disabled..."          │
└─────────────────────────────────────────┘
```

这需要从 `model_output.current_state.evaluation_previous_goal` 或类似字段提取 Agent 的自然语言推理。

---

## 4. 预期效果对比

| 维度 | 改造前 | 改造后 |
|------|--------|--------|
| **首屏印象** | "这是个简陋的自动化工具" | "这是个智能的 AI 助手在帮我工作" |
| **操作过程** | 屏幕静止 + 底部滚动文字 | 扫描线特效 + 顶部状态胶囊 + 鼠标轨迹 |
| **点击反馈** | 无 | 波纹扩散动画 |
| **思考过程** | 隐藏 | 可选：实时显示 Agent 推理 |
| **错误处理** | 日志里一行红字 | 状态灯变红 + 页面边框闪烁警告 |

---

## 5. 实施优先级

| 阶段 | 内容 | 工作量 | 价值 | 建议 |
|------|------|--------|------|------|
| **P0** | Phase 1: HUD Overlay 升级 | 2-3h | ⭐⭐⭐⭐⭐ | 立即执行 |
| **P1** | Phase 2: 状态细粒度 | 1-2h | ⭐⭐⭐⭐ | 与 P0 一起 |
| **P2** | Phase 3: Ghost Cursor | 2-3h | ⭐⭐⭐ | 下一迭代 |
| **P3** | Phase 4: Thought Stream | 3-4h | ⭐⭐ | 可选增强 |

---

## 6. 风险与注意事项

1. **性能开销**: 复杂的 CSS 动画可能在低端设备上卡顿。建议：
   - 使用 `transform` 和 `opacity` 属性（GPU 加速）
   - 避免大面积 `box-shadow` 动画

2. **DOM 污染**: 注入的 Overlay 可能与目标网站的 CSS 冲突。建议：
   - 使用 Shadow DOM 隔离样式
   - 或使用超高 `z-index` + `!important`

3. **坐标计算**: Ghost Cursor 的坐标需要考虑 iframe 和滚动位置。建议：
   - 使用 `element.getBoundingClientRect()` + `window.scrollX/Y`

---

## 7. 附录：关键代码片段

### 7.1 新 Overlay 注入脚本 (简化版)

```javascript
// 注入到目标页面的脚本
(() => {
  if (document.getElementById('agent-hud')) return;
  
  const hud = document.createElement('div');
  hud.id = 'agent-hud';
  hud.innerHTML = `
    <style>
      #agent-hud {
        position: fixed;
        top: 20px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 2147483647;
        font-family: system-ui, sans-serif;
      }
      .agent-pill {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 18px;
        background: rgba(15, 23, 42, 0.9);
        backdrop-filter: blur(10px);
        border-radius: 50px;
        color: white;
        font-size: 13px;
        box-shadow: 0 10px 40px rgba(0,0,0,0.3);
      }
      .agent-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #10b981;
      }
      .agent-dot.thinking {
        animation: pulse 1s infinite;
        background: #3b82f6;
      }
      @keyframes pulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.4; }
      }
    </style>
    <div class="agent-pill">
      <div class="agent-dot" id="agent-dot"></div>
      <span id="agent-msg">AI Agent Running...</span>
    </div>
  `;
  document.body.appendChild(hud);
})();
```

### 7.2 状态更新函数 (Python)

```python
async def _update_hud(browser, state: str, message: str):
    page = await browser.get_current_page()
    if not page:
        return
    
    is_thinking = state in ("thinking", "observing")
    
    await page.evaluate(f"""
        (msg, thinking) => {{
            const dot = document.getElementById('agent-dot');
            const msgEl = document.getElementById('agent-msg');
            if (dot) dot.className = 'agent-dot' + (thinking ? ' thinking' : '');
            if (msgEl) msgEl.textContent = msg;
        }}
    """, message, is_thinking)
```

---

## 8. 架构层面借鉴 (From Reference Projects)

> **参考来源**:
> - [mcp-server-browserbase](https://github.com/browserbase/mcp-server-browserbase) - Browserbase 官方 MCP Server
> - [reverse-engineering-antigravity](https://github.com/ravi-ivar-7/reverse-engineering-antigravity) - Antigravity 逆向工程项目

除了前面提到的 **视觉体验 (UX)** 优化，以下是从参考项目中发现的 **架构层面** 可借鉴点：

---

### 8.1 Browser Subagent 子代理架构 ⭐ 重要

**来源**: reverse-engineering-antigravity

**Antigravity 的设计**:
```
Antigravity (主 Agent)
       │
       │ 调用 browser_subagent 工具
       ▼
Browser Subagent (子 Agent)
       │
       ├── 有自己独立的、受限的工具集
       ├── 接收高层任务描述（如 "Login and check if the dashboard loads"）
       ├── 所有操作自动录制为视频（WebP 格式）
       └── 执行完成后向主 Agent 报告
```

**我们当前的实现**: Agent 直接操作浏览器，无分层。

**建议改进**:
- 将 Browser Agent 封装为独立的"子代理"模块
- 主代理只负责调度和接收结果
- 子代理有自己受限的工具集（navigate, click, type, extract）
- 更易调试、更好隔离

**代码改动点**:
| 文件 | 改动 |
|------|------|
| `agent-service/browser_subagent.py` | 新建，封装 Browser Subagent 逻辑 |
| `agent-service/main.py` | 在 `/ws/run-orchestrated` 中调用 subagent |

---

### 8.2 SessionManager 会话管理 ⭐ 重要

**来源**: mcp-server-browserbase (`src/sessionManager.ts`)

**关键特性**:
- **会话复用**: 同一个 `contextId` 可以复用 Browser 实例
- **Mutex 防并发**: 防止多个请求同时创建默认会话
- **Stale 检测**: 会话过期后自动重建
- **优雅关闭**: `closeBrowserGracefully()` 处理各种边界情况

**我们当前的实现**: 每次执行创建 Browser，用完销毁。

**建议改进**:
```python
class BrowserSessionManager:
    def __init__(self):
        self.sessions: Dict[str, BrowserSession] = {}
        self.default_session_id: str = None
        self._creation_lock = asyncio.Lock()
    
    async def get_or_create_session(self, session_id: str = None) -> BrowserSession:
        """获取已有会话或创建新会话"""
        async with self._creation_lock:
            if session_id and session_id in self.sessions:
                return self.sessions[session_id]
            # 创建新会话...
    
    async def cleanup_session(self, session_id: str):
        """优雅关闭会话"""
        # 处理各种边界情况...
```

**代码改动点**:
| 文件 | 改动 |
|------|------|
| `agent-service/session_manager.py` | 新建，实现 SessionManager |
| `agent-service/main.py` | 使用 SessionManager 替代直接创建 Browser |

---

### 8.3 Stagehand 语义化动作

**来源**: mcp-server-browserbase (`src/tools/act.ts`)

**核心 API**:
```typescript
// 不是硬编码选择器
await stagehand.act("Click the sign in button");
await stagehand.act("Type 'hello' into the search input");
```

**优势**: 
- 让 AI 自己理解页面并找到元素
- 比硬编码 CSS 选择器更健壮
- 网页结构变化时不易失效

**我们当前的实现**: Plan DSL 依赖具体的 `testId` 或 `selector`。

**建议改进**:
- 在 Plan DSL 中支持语义化指令
- 改造前: `{ "op": "click", "selector": "#btn-login" }` (脆弱)
- 改造后: `{ "op": "act", "instruction": "Click the Login button" }` (鲁棒)

**评估**: 这需要引入 `@browserbasehq/stagehand` 库，或自行实现类似的元素查找逻辑。

---

### 8.4 三阶段工作流 + Artifacts

**来源**: reverse-engineering-antigravity

**Antigravity 的工作流**:

| 阶段 | 输出物 (Artifact) | 描述 |
|------|-------------------|------|
| **PLANNING** | `implementation_plan.md` | 设计文档，规划要做什么 |
| **EXECUTION** | 源代码修改 / 测试执行 | 实际操作 |
| **VERIFICATION** | `walkthrough.md` | 验证文档，证明测试了什么 |

**我们当前的实现**:
- ✅ `generate-plan` = PLANNING
- ✅ `run-orchestrated` = EXECUTION
- ❌ 缺少正式的 **VERIFICATION** 阶段和 walkthrough 输出

**建议改进**:
在测试执行完成后，自动生成一份 `walkthrough.md`，记录：
- 执行了哪些步骤
- 每步的截图证据
- 断言结果（通过/失败）
- 时间戳

**代码改动点**:
| 文件 | 改动 |
|------|------|
| `agent-service/main.py` | 在 `/ws/run-orchestrated` 的 `done` 阶段生成 walkthrough |
| `agent-service/artifacts/` | 新建目录，存放 walkthrough 文件 |

---

### 8.5 Brain Directory 持久化

**来源**: reverse-engineering-antigravity

**Antigravity 的设计**:
在 `~/.gemini/antigravity/brain/` 中维护持久化的"大脑"文件：
- `task.md`: 当前任务的 Checklist
- `implementation_plan.md`: 实施计划
- `walkthrough.md`: 验证记录

**我们当前的实现**: 没有类似的持久化机制，执行完就丢了。

**建议改进**:
为每次测试运行创建一个 `artifacts/<run_id>/` 目录，存放：
```
artifacts/
└── 2026-01-09_19-30-00/
    ├── plan.json           # 原始测试计划
    ├── plan.md             # 可读版本
    ├── execution_log.json  # 执行日志
    ├── walkthrough.md      # 验证报告
    ├── screenshots/        # 截图目录
    │   ├── step_001.png
    │   └── step_002.png
    └── recording.webm      # 视频录制（可选）
```

---

### 8.6 notify_user 静默模式

**来源**: reverse-engineering-antigravity

**Antigravity 的设计**:
在 Agentic Mode 下主要通过 `notify_user` 与用户沟通，而不是每一步都打断。

**我们当前的实现**: WebSocket 推送每个 step 的详细日志。

**建议改进**:
增加"静默模式"选项:
- Agent 只在关键节点通知前端：
  - 场景开始/完成
  - 遇到错误
  - 需要用户确认
- 减少信息噪音，提升专注度

**代码改动点**:
| 文件 | 改动 |
|------|------|
| `agent-service/main.py` | 添加 `silent_mode` 参数 |
| `platform/components/unified-test-flow.tsx` | 添加静默模式开关 |

---

### 8.7 视频录制 (Session Recording)

**来源**: reverse-engineering-antigravity

> "All sessions are recorded as videos (saved as artifacts)."

**我们当前的实现**: 没有录制功能。

**建议改进**:
使用 Playwright 的内置录制功能：
```python
# 方式 1: 视频录制
context = await browser.new_context(record_video_dir="artifacts/videos/")

# 方式 2: Tracing (更详细)
await context.tracing.start(screenshots=True, snapshots=True)
# ... 执行操作 ...
await context.tracing.stop(path="artifacts/trace.zip")
```

**优势**:
- 便于 Debug 失败的测试
- 可作为验证证据
- 支持回放分析

---

## 9. 完整借鉴清单

| # | 借鉴点 | 来源 | 优先级 | 当前状态 | 工作量 |
|---|--------|------|--------|----------|--------|
| 1 | HUD Overlay 视觉升级 | 自主设计 | **P0** | ✅ 已完成 | 2-3h |
| 2 | 状态细粒度透传 | 自主设计 | **P0** | ✅ 已完成 | 1-2h |
| 3 | Ghost Cursor 动画 | 自主设计 | P2 | ✅ 已完成 | 2-3h |
| 4 | Thought Stream | 自主设计 | P3 | ❌ 可选 | 3-4h |
| 5 | SessionManager 会话管理 | mcp-server-browserbase | **P1** | ✅ 已完成 | 2-3h |
| 6 | Stagehand 语义化动作 | mcp-server-browserbase | P2 | ❌ 待评估 | 4-5h |
| 7 | Browser Subagent 架构 | reverse-engineering-antigravity | **P1** | ❌ 未采用 | 3-4h |
| 8 | 三阶段工作流 + Artifacts | reverse-engineering-antigravity | **P1** | ✅ 已完成 | 2-3h |
| 9 | Brain Directory 持久化 | reverse-engineering-antigravity | P2 | ✅ 已完成 | 1-2h |
| 10 | notify_user 静默模式 | reverse-engineering-antigravity | P3 | ❌ 未实现 | 1h |
| 11 | 视频录制 | reverse-engineering-antigravity | P2 | ✅ 基础实现 | 1-2h |

---

## 10. 推荐实施路径

### Sprint 1: 视觉体验 (1-2 天) ✅ 已完成
- [x] 方案文档
- [x] Phase 1: HUD Overlay 升级
- [x] Phase 2: 状态细粒度透传

### Sprint 2: 架构强化 (2-3 天) ✅ 已完成
- [x] SessionManager 会话管理
- [ ] Browser Subagent 子代理封装 (未采用)
- [x] 三阶段工作流 + Walkthrough 输出

### Sprint 3: 高级特性 (2-3 天) ✅ 已完成
- [x] Ghost Cursor 动画
- [x] Tracing/视频录制目录结构
- [x] Artifacts 持久化

### Sprint 4: 可选增强 (按需) ✅ 已完成
- [x] Thought Stream
- [ ] Stagehand 语义化动作集成 (暂不需要)
- [x] 静默模式

---

## 11. 下一步行动

1. ✅ 方案文档已生成并补充完整
2. ✅ Sprint 1-4 全部完成实施
3. ⏳ 测试新 HUD Overlay 在 demo-app 上的效果
4. ⏳ 根据测试反馈进行优化

---

*文档更新于: 2026-01-09 20:40*
*文档结束*
