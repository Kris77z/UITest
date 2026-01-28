# Visual Browser Agent 演进方案 (The Evolution to a Pure Browser Agent)

## 1. 背景与愿景 (Background & Vision)

经过早期的探索与 `Light Mode` 的验证，我们发现"基于本地代码静态扫描"的测试生成路径虽然理论完美，但在实际落地中存在显著痛点：
*   **噪音大 (Noise)**：全量代码扫描产生大量无关信息，干扰 LLM 判断。
*   **环境脆弱 (Fragility)**：高度依赖本地开发环境（端口、依赖、编译状态），导致测试稳定性差。
*   **门槛高 (Friction)**：需要配置 Git、本地服务等，阻碍了快速上手。

**新的愿景**：
我们将产品定位从 "IDE 辅助工具" 升级为 **"AI 驱动的浏览器测试智能体 (AI-Powered Browser QA Agent)"**。
它不依赖源码，不依赖本地环境，像一个真实的人类测试员一样，通过 **视觉 (Vision)** 和 **交互 (Interaction)** 来验收 Web 应用。

---

## 2. 核心策略：分层测试架构 (Layered Testing Strategy)

为了解决"自动生成不够精准"的问题，我们采用 **"标准化 + 人工补充"** 的分层策略：

### Layer 1: 标准化通用测试 (Standardized Skill Packs)
*由 Agent 自动执行，无需用户输入 Intent，覆盖 80% 的基线质量需求。*

*   **UI/UX 验收 (Design Audit)**:
    *   自动检测响应式布局断裂 (Layout Thrashing/Overflow)。
    *   检测 404 死链、图片加载失败。
    *   检测 Console 报错与未捕获异常。
    *   多语言环境下的文本溢出检测 (i18n Overflow)。
*   **通用交互 (Common Interactions)**:
    *   表单冒烟：自动识别 Input/Button，验证输入是否可写、按钮是否可点。
    *   导航检查：遍历 Header/Footer 链接，确保路由跳转正常。

### Layer 2: 意图驱动的业务测试 (Intent-Driven Business Logic)
*由用户通过自然语言补充，覆盖 20% 的特定业务逻辑。*

*   **场景举例**:
    *   *"验证购买流程：在这个商品页点击 'Buy Now'，购物车数量应该 +1，且价格总计应为 $99。"*
    *   *"测试权限控制：用普通用户登录，应该看不到 'Admin Settings' 菜单。"*
*   **优势**: 把 LLM 从猜测业务逻辑的泥潭中解放出来，让它专注于执行用户明确指定的逻辑。

---

## 3. 产品形态 (Product Form Factor)

我们将演进为类似 `browser-use` 或 `HyperAgent` 的形态：

*   **Browser-First**: 入口不再是 Git Repo 路径，而是 **Target URL**。
*   **Environment Agnostic**:
    *   **Production**: 线上巡检，竞品分析。
    *   **Staging/Preview**: CI/CD 流程中的预览环境验收。
    *   **Localhost**: 也可以测，但不再是唯一依赖。
*   **执行引擎**:
    *   集成成熟的 **Browser Agent 框架** (如 `browser-use`)，利用其内置的 DOM 感知、视觉识别和操作鲁棒性。
    *   Agent 角色从"代码分析师"转变为"浏览器操作员"。

---

## 4. 架构演进 (Architecture Evolution)

### 决策：Clean Slate (另起炉灶)
鉴于新旧模式在依赖和底层逻辑上的巨大差异，我们决定不修改现有的 `agent-service`，而是新建独立的 **`browser-agent`** 服务。

*   **Rationale**: 避免在旧有代码（AST/Git 扫描逻辑）上增加复杂性，实现依赖隔离。
*   **Separation of Concerns**:
    *   `agent-service`: 专注于 **代码理解 (Code Understanding)**，提供 Git Summary 等辅助信息。
    *   `browser-agent`: 专注于 **视觉执行 (Visual Execution)**，集成 `browser-use` 引擎。

### Current (Transition Phase)
*   **Input**: Test Intent (Text) + Optional Git Summary
*   **Planner**: LLM (Generate Scenarios)
*   **Executor**: Custom Playwright implementation (in `agent-service`)

### Future (Target Microservices)
```mermaid
                   Frontend (UnifiedTestFlow)
                          |
            -----------------------------
            |                           |
    [Mode: Codebase/Light]      [Mode: Browser Agent]
            |                           |
            v                           v
    [agent-service]             [browser-agent] (New Service)
    (Legacy Python App)         (New Python App)
      |-- AST Tools               |-- browser-use Engine
      |-- Git Tools               |-- Action Caching
      |-- Legacy Executor         |-- Standard Skill Packs
```

*   **Orchestrator**: 
    *   自动加载 **Standard Packs**。
    *   解析用户 Intent。
*   **Core Engine (Hybrid Execution)**:
    *   **Level 1: AI-Driven Exploration (browser-use style)**
        *   利用 VLM (Vision Language Model) 实时理解界面。
        *   适用于新功能测试或 UI 发生重大变动的场景。
    *   **Level 2: Deterministic Replay (HyperAgent style)**
        *   **Action Caching**: 将 AI 探索成功的路径录制为 Action Cache (Selectors/XPaths)。
        *   **Regression Testing**: 回归测试时，直接回放 Cache，脱离 LLM，实现**零成本、高速度、高稳定性**的复测。
*   **Output**:
    *   可视化测试报告 (视频回放 + 关键帧截图)。
    *   自然语言总结 (e.g. "购买流程验证通过，但发现 Header 在各级页面有抖动")。

---

## 5. 技术借鉴与融合 (Technical Reference Integration)

我们不重复造轮子，而是集众家之长构建企业级 QA 平台：

| 参考项目 | 借鉴核心能力 | 我们的应用场景 |
| :--- | :--- | :--- |
| **`browser-use`** | **Vision/DOM Hybrid Perception** | 作为底层的**执行引擎 (Executor)**，赋予 Agent "看"和"操作"网页的基础能力，替代手写 Playwright。 |
| **`HyperAgent`** | **Action Caching & Script Export** | **回归测试 (Regression)** 的核心机制。实现 "Run Once (by AI), Replay Forever (by Code)"，解决纯 AI 测试成本高、不稳定的问题。 |
| **`BrowserOS`** | **Privacy & Local Execution** | 未来扩展方向，支持本地模型 (Local LLM) 驱动测试，保障数据隐私。 |

---

## 6. 路线图 (Roadmap)

1.  **Phase 1: Standardization (当前重点)**
    *   构建 `Standard Skill Packs`（UI 检查、死链检查等），固化为无需 Prompt 的标准动作。
2.  **Phase 2: Intent Refining**
    *   优化 Light Mode 的 Prompt，使其能更好地解析复杂的业务逻辑 Intent。
3.  **Phase 3: Engine Migration & Hybrid Architecture**
    *   集成 `browser-use` 替换底层 Playwright 操作。
    *   引入 `HyperAgent` 的 **Action Caching** 机制，构建"录制-回放"的回归测试闭环。

---

## 7. 实施进展 (Implementation Progress)

### ✅ Milestone 1: browser-agent 服务初始化 (2026-01-28)

**已完成**:
1.  **服务目录创建**: `UITest/browser-agent/`
2.  **Python 环境**: Python 3.11 + `browser-use` 0.11.5 依赖安装成功
3.  **Hello World 验证**: Agent 成功执行 "访问百度 -> 搜索 -> 返回标题" 任务

**目录结构**:
```
browser-agent/
├── .env.example       # LLM 配置模板 (复用 agent-service)
├── .venv/             # Python 3.11 虚拟环境
├── main.py            # FastAPI 服务入口 (待启动)
├── pyproject.toml     # 依赖声明
├── README.md          # 使用文档
└── scripts/
    └── hello_world.py # ✅ 已验证通过
```

**Hello World 执行日志**:
```
🎯 Task: 访问 https://www.baidu.com，搜索 'browser-use'，并告诉我搜索结果页面的标题
📍 Step 1: Navigate to https://www.baidu.com ✅
📍 Step 2: Type "browser-use" and click search ✅
📍 Step 3: Wait for results and get title ✅
📄 Final Result: browser-use_百度搜索
✅ Task completed successfully
```

### 🔜 Next Steps
1.  ~~启动 FastAPI 服务~~ ✅
2.  ~~对接前端 UnifiedTestFlow~~ ✅ 已添加 Browser Agent Tab
3.  实现第一个 Standard Skill Pack (Console Error Check)

### ✅ Milestone 2: 前端集成 (2026-01-28)

**已完成**:
1.  **API 代理路由**: 创建 `/api/browser-agent/run` 代理到 browser-agent 服务
2.  **新增模式 Tab**: 在 `UnifiedTestFlow` 添加「🤖 Browser Agent」选项
3.  **任务输入 UI**: Browser Agent 模式专用任务描述输入框
4.  **执行按钮**: 紫色渐变的「运行 Agent」按钮，调用 `runBrowserAgentTask`
5.  **结果展示**: 成功/失败状态和输出内容展示


