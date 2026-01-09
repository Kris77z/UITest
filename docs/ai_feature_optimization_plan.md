# AI 驱动体验与架构优化方案

本文档旨在总结关于 IDE LLM 提示词优化、AI 分析结果呈现、测试方案可视化以及流式反馈机制的讨论与改进方案。

## 1. 动态上下文发现 (Dynamic Context Discovery) - 修正版

### 核心理念：零配置的主动探索 (Zero-Config Active Exploration)
摒弃不仅通过“用户手写文档”来辅助 AI 的思路，转而采用 **Agent 主动探索** 策略。Agent 应像新入职的工程师一样，通过工具自主扫描、理解代码库特征。

### 具体实现方案
参考 `repomix` 的上下文打包技术（智能过滤、Token 优化、树状结构），在后端实现一个轻量级的 **Codebase Indexer**。

#### 1) 地图绘制 (Terrain Mapping)
- **目标**：不读取具体内容，先建立全局视野。
- **动作**：扫描项目目录，结合 `.gitignore` 和默认过滤规则（类似 `repomix`），生成清晰的 ASCII 文件树。
- **识别**：自动探测技术栈（如 "Next.js App Router + Tailwind"），定位核心目录（`app/`, `components/`）。

#### 2) UI 资产提取 (UI Asset Extraction)
- **目标**：为 LLM 提供针对 UI/UX 测试的专用上下文，而非通用代码上下文。
- **动作**：针对 `.tsx` 等页面文件，使用正则/AST 快速提取关键交互元素的特征。
- **提取内容**：`data-testid`, `aria-label`, `role`, `<Button>`, `<Input>` 等。
- **产出**：**UI Surface Map** (UI 表面地图)。LLM 不需要知道 `useEffect` 里的逻辑，只需要知道页面上有哪些按钮、输入框以及它们的语义和 ID。

#### 3) 动态上下文构建 (Dynamic Context Construction)
- **Prompt 策略**：不直接塞入整份代码。
- **User Task** -> **Retrieval**：基于任务描述，检索相关的 UI Surface Map 片段。
- **Context Injection**：构造一份精简的 JSON 上下文（例如：`{"route": "/login", "elements": [...]}`），喂给 LLM。

### 价值对照
| 维度 | 旧方案 (Read All / Manual Doc) | 新方案 (Active Exploration) |
| :--- | :--- | :--- |
| **用户操作** | 需要手写 `AI_INSTRUCTIONS.md` | **零操作 (Zero Config)** |
| **实时性** | 文档易过时 | **永远实时 (Live Scan)** |
| **Token 效率** | 低 (由大量逻辑代码填充) | **极高 (仅包含 UI 语义)** |
| **LLM 专注度** | 易分心 | **专注 (只看交互层)** |

### ✅ 实现完成 (2026-01-09)

#### 新增文件
| 文件路径 | 功能描述 |
| :--- | :--- |
| `agent-service/tools/__init__.py` | Codebase Indexer 工具包入口 |
| `agent-service/tools/codebase_indexer.py` | 核心工具实现：路由扫描、UI 元素提取、技术栈检测 |
| `agent-service/poc_active_exploration.py` | PoC 脚本：演示完整的"探索 → 生成"流程 |

#### 核心工具 API
```python
# 项目概览（技术栈识别）
await get_project_overview_impl(project_path: str) -> Dict

# 路由扫描（支持 Next.js App Router / Pages Router）
await scan_project_routes_impl(project_path: str) -> Dict

# UI 元素提取（data-testid, aria-label, role, 组件类型）
await scan_page_ui_elements_impl(file_path: str) -> Dict

# 文件片段读取（按需加载）
await read_file_snippet_impl(file_path: str, lines: int) -> Dict
```

#### 集成点
- **`/api/generate-plan` 接口**：已集成 Active Exploration。首次调用时自动扫描目标项目，生成 `UI_SURFACE_MAP` 上下文，替代原有的硬编码文件列表。
- **降级策略**：若 Active Exploration 失败，自动降级为 `llm-docs` 索引。

#### 测试验证 (demo-app)
```
🔍 Active Exploration:
   Framework: Next.js + Tailwind CSS + TypeScript
   Found 3 pages: /, /lab, /dashboard
   /: 6 testids (login-title, email-input, password-input, submit-button...)
   /lab: 21 testids
   /dashboard: 7 testids
   
✅ LLM 成功基于 UI Surface Map 生成了结构化测试方案
```

---

### 1.1 变更感知探索 (Change-Aware Exploration) - 新增

#### 背景与动机
Active Exploration 解决了"自动发现 UI 结构"的问题，但仍存在一个关键问题：
> **Agent 只知道代码库"长什么样"，不知道"变了什么"。**

用户仍需在 Prompt 中手动告知"我改了项目管理模块"，Agent 才能聚焦。这与"零配置"的理念相悖。

#### 解决方案：本地 Git Diff
引入 **Git 变更检测**，让 Agent 自动感知本次改动。

**关键特性**：
1. **纯本地操作**：只使用 `git status`, `git diff`，**不需要网络连接**。
2. **路由推断**：从变更文件路径自动推断受影响的路由（如 `src/app/projects/page.tsx` → `/projects`）。
3. **聚焦扫描**：仅扫描受影响路由的 UI 元素，降低 Token 消耗。

#### 新增工具 API
```python
# 获取本地变更（无需网络）
await get_local_changes_impl(project_path: str) -> Dict
# 返回: {modified: [...], added: [...], untracked: [...], affected_routes: [...]}

# 对比本地分支（可选）
await get_diff_against_branch_impl(project_path: str, branch: str) -> Dict
```

#### 新工作流：三阶段探索
```
Phase 0: Change Detection (Git)
   └─ 检测本地变更文件
   └─ 推断受影响路由: ["/projects", "/dashboard"]

Phase 1: Active Exploration (Focused)
   └─ 仅扫描 /projects, /dashboard 的 UI 元素
   └─ 跳过未变更的 /login, /lab

Phase 2: LLM Generation
   └─ Prompt 自动附带: "检测到变更: projects/page.tsx (新增)"
   └─ LLM 自动聚焦生成相关测试
```

#### 价值提升
| 维度 | 旧方案 (Pure Scan) | 新方案 (Change-Aware) |
| :--- | :--- | :--- |
| **用户操作** | 需口述"改了什么" | **自动检测** |
| **扫描范围** | 全量扫描所有页面 | **仅扫描变更页面** |
| **LLM 聚焦** | 可能生成无关测试 | **精准覆盖变更** |
| **网络依赖** | 无 | **无 (纯本地 Git)** |

#### 测试验证 (demo-app)
```
🔄 Phase 0: Change Detection (Local Git)
============================================================

📊 Detected 5 changed files: 1 modified, 4 new (untracked)

   📝 Modified files:
      - src/app/dashboard/page.tsx

   ✨ New files (untracked):
      - src/app/projects/page.tsx

   🎯 Affected routes: ['/dashboard', '/projects']

🔍 Phase 1: Active Exploration
============================================================
   🎯 Focus mode: Scanning 2 affected pages
   /dashboard: 8 testids
   /projects: 10 testids

🤖 Phase 2: LLM Plan Generation
   ✅ LLM 自动针对 Projects 模块生成了 CRUD 测试流程
```


## 2. 结构化 AI 分析 (Structured AI Analysis)

### 现状与问题
某些 AI 接口（如首次分析）返回的是非结构化的一大段自然语言文本。
- **展示受限**：前端难以对纯文本进行美观的高级渲染。
- **信息抽取难**：难以程序化地提取“风险点”、“关键发现”等特定元数据。

### 优化方案
强制要求 LLM 输出 **结构化思维链 (Structured CoT)** JSON 数据。

**后端 Prompt 调整示例**：
```json
{
  "analysis": {
    "summary": "简短总结",
    "complexity": "High/Medium/Low",
    "key_findings": ["发现登录逻辑使用了 Zod 验证", "未发现 CSRF 防护"],
    "risks": ["可能存在边界条件未覆盖"]
  },
  "raw_text": "完整的自然语言解释..."
}
```

**前端呈现**：
- **仪表盘组件**：利用 `complexity` 字段显示复杂度评分。
- **卡片式列表**：`key_findings` 渲染为带图标的清单。
- **警示区域**：`risks` 渲染为高亮的警告模块。

### ✅ 实现完成 (2026-01-09)

#### 后端改造 (`agent-service`)
- **Pydantic Model**: 新增 `AnalysisResult` 模型，包含 `summary`, `complexity`, `key_findings`, `risks`。
- **TestPlan Update**: `TestPlan` 模型新增 `analysis` 字段，保留 `reasoning` 用于向后兼容。
- **Prompt Engineering**: 更新 System Prompt，强制要求输出符合 Schema 的结构化 JSON。

#### 前端改造 (`platform`)
- **组件开发**: 新增 `AIAnalysisDashboard` 组件，支持：
    - 复杂度徽章 (Complexity Badge with color coding)
    - 关键发现列表 (Key Findings with CheckCircle icons)
    - 风险预警模块 (Risks with AlertTriangle icons)
- **模拟预览**: 已在 `/flow-style-preview` 页面集成并验证 Mock 数据展示效果。

## 6. UI 流程简化 (2026-01-09)

### 移除的功能
基于 Change-Aware Exploration 的实现，以下功能已从 UI 中移除：

1. **改动文档选择** - 不再需要用户手动选择或上传 `.md` 改动文档
2. **IDE 提示词复制** - 不再需要辅助用户生成改动摘要
3. **复杂 Run History** - 简化为轻量级执行日志

### 新增的功能
1. **Git 变更检测卡片** - 在准备页面显示自动检测到的变更文件和受影响路由
2. **`/api/git-changes` 端点** - 后端新增接口支持 Git 变更检测

### 简化后的用户流程
```
Hero → 点击触发 → 自动检测 Git 变更 → 显示变更摘要 → 点击"开始分析" → AI 生成方案 → 执行测试
```

用户只需关注"测什么"，不再需要操心"告诉 Agent 项目长什么样"。

---

## 7. 流式方案生成 (Streaming Plan Generation) - 2026-01-09

### 背景
在 AI 分析过程中，用户等待时只能看到静态的 Loading 动画，无法了解 Agent 的实时进度。这降低了用户体验和信任感。

### 解决方案
利用后端已有的 `/api/generate-plan-stream` SSE (Server-Sent Events) 端点，实现实时进度流式展示。

### 技术实现

#### 1. 后端 SSE 端点 (已存在)
```python
@app.post("/api/generate-plan-stream")
async def generate_plan_stream(request: PlanRequest):
    # Returns SSE events:
    # data: {"type": "status", "timestamp": "...", "message": "🔍 启动 Active Exploration..."}
    # data: {"type": "status", "timestamp": "...", "message": "✅ 检测到框架: Next.js + TypeScript"}
    # data: {"type": "result", "data": {...}}
```

#### 2. 前端 SSE 代理 (新增)
```
platform/app/api/generate-plan-stream/route.ts
```
代理浏览器请求到 Python Agent Service，避免 CORS 问题。

#### 3. 前端 Hook (可选)
```
platform/hooks/use-streaming-plan.ts
```
封装 SSE 消费逻辑，可在多处复用。

#### 4. StrategyCard 组件更新
- 新增 `streamingMessages` 属性
- Loading 状态时展示实时消息流
- 每条消息带时间戳，最后一条显示 Loader

### 用户体验提升

**Before**:
```
[Loading Spinner]
生成测试方案...
```

**After**:
```
✅ 🔍 启动 Active Exploration...                    10:25:03
✅ ✅ 检测到框架: Next.js + TypeScript              10:25:04
✅ ✅ 发现 4 个页面: /, /projects, /lab, /dashboard  10:25:04
✅ ✅ /: 6 个 data-testid                            10:25:05
✅ ✅ /projects: 10 个 data-testid                   10:25:05
[🔄] 🤖 调用 LLM 生成测试方案...                      10:25:06
```

用户可以实时看到 Agent 的每一步进度，增强透明度和信任感。

用户可以实时看到 Agent 的每一步进度，增强透明度和信任感。

---

## 8. 执行视图与结果展示优化 (2026-01-09)

### 问题
1. **布局问题**：执行过程中 Agent Output 位于顶部，导致视线不集中。
2. **结果展示**：结论（Final Result）与过程日志混在一起，不够突出。
3. **失败引导**：测试失败后用户不知道下一步该做什么。

### 优化方案

#### 1. 执行视图重构 (`ExecutionView`)
- **执行中**：内容垂直居中，聚焦用户视线。
- **执行后**：
  - **Agent Output**（过程日志）：自动折叠并缩小，变为辅助信息。
  - **测试报告**（结论）：自动浮现并占据主要位置。
- **动效**：使用 Framer Motion 实现平滑的布局切换和折叠/展开动画。

#### 2. 测试报告美化
- 使用 `prose` 样式类优化 Markdown 渲染效果。
- 调整 `MarkdownView` 组件，移除默认背景和边框，使其更好地融入 UI 设计。

#### 3. 失败处理引导
- 当测试状态为 **FAIL** 时，显示醒目的警告提示：
  > ⚠️ 测试发现问题，请检查目标应用或调整测试方案
- 提供明确的操作按钮：
  - **重新执行**：用于偶发失败重试。
  - **返回调整方案**：用于修复 Agent 逻辑或更新测试计划。

---

## 3. 测试步骤的可视化呈现 (Visual Step Presentation)

### 现状与问题
测试方案目前主要以 Markdown 格式呈现。
- **视觉疲劳**：纯文本堆砌，难以快速识别具体动作（点击、输入、断言）。
- **不够直观**：非技术人员阅读脚本代码比较吃力。

### 优化方案
放弃复杂的“拖拽/看板”编辑功能，保持界面的轻量化。重点在于**清晰展示**，修改通过自然语言交互完成。

1.  **场景卡片化**：每个 `TestScenario` 作为一个独立的卡片展示。
2.  **步骤图标化**：解析步骤文本，自动匹配语义图标：
    - `Click`/`点击` -> 🖱️
    - `Type`/`Input`/`输入` -> ⌨️
    - `Navigate`/`Go to`/`访问` -> 🌐
    - `Assert`/`Expect`/`验证` -> 👁️
3.  **交互逻辑**：
    - **Read-Only**：界面仅用于展示和核对。
    - **NL Modification**：用户通过此处对话框（Chat）输入反馈（例如：“把邮箱改为 admin”），让 AI 重新生成。

---

## 4. 全链路流式反馈 (Streamed "Thinking Process")

### 现状与问题
部分长耗时操作（如生成计划）处于“黑盒等待”状态，前端仅显示 Loading 动画。
- **用户焦虑**：不知道后台是否卡死，或者进展如何。
- **体验断层**：缺乏现代 AI 应用（如 ChatGPT, Cursor）标配的“思考过程”展示。

### 优化方案
改造后端接口，支持 **流式传输 (Streaming / SSE)**，实时透传 AI 的思考与操作状态。

**协议设计**：
使用分块事件流，区分不同类型的消息：
```json
{"type": "status", "message": "正在扫描 pages 目录..."}
{"type": "status", "message": "读取到 login/page.tsx，正在分析..."}
{"type": "thinking", "delta": "这里需要注意验证码逻辑..."} // 用于打字机效果
{"type": "result", "data": { ... }} // 最终结果
```

**前端体验**：
- **过程可视化**：新增“终端风格”或“步骤条风格”的状态栏，实时滚动显示后台动态。
- **即时感**：即便是耗时操作，用户也能看到字节跳动，显著提升“智能感”。

---

## 5. 实施优先级建议

1.  **P0 - 流式反馈改造**：这是提升用户体感最直接、ROI 最高的改进。
2.  **P1 - 结构化分析输出**：配合前端打造“Premium”感的基础。
3.  **P1 - 交互式方案 UI**：提升工具的实用性和专业度。
4.  **P2 - 动态上下文发现**：作为底层架构升级，持续迭代以提升准确率和降低成本。

### ✅ 实现完成 (2026-01-09)

#### 后端改造 (`agent-service`)
- **新增端点**: `POST /api/generate-plan-stream`
- **技术**: Server-Sent Events (SSE) via `StreamingResponse`
- **事件类型**: `status` (进度消息), `result` (最终结果), `error` (错误)

#### 前端改造 (`platform`)
- **新增 Hook**: `hooks/use-streaming-plan.ts` - 可复用的 SSE 消费 Hook
- **Live Demo**: `/flow-style-preview` 页面底部新增 SSE 流式演示区域

#### 流式消息示例
```
[14:30:01] 🔍 启动 Active Exploration...
[14:30:02] ✅ 检测到框架: Next.js + TypeScript
[14:30:02] 🗺️  扫描路由中...
[14:30:03] ✅ 发现 3 个页面: /, /lab, /dashboard
[14:30:04] 🤖 调用 LLM 生成测试方案...
[14:30:08] ✅ LLM 响应完成
```
