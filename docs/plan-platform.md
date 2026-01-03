# AI Native 自动化测试平台建设方案

## 1. 项目愿景

将现有的代码级自动化测试框架（Playwright + Testla Screenplay）封装为可视化的**测试中台产品**。
降低使用门槛，让不具备编程能力的业务测试人员也能通过自然语言（AI）和图形界面（GUI）完成高质量的自动化测试。

## 2. 技术架构选择：Web UI + 本地代理

基于轻量化、易开发、易集成的原则，采用 **Next.js (Fullstack)** 方案。

### 架构图示
```mermaid
graph TD
    User[业务测试人员] -->|浏览器访问| UI[Web 前端 (Next.js)]
    UI -->|API 调用| Server[Next.js Server Actions / API Routes]
    Server -->|读写| FileSystem[本地文件系统 (.env, /tasks, /tests)]
    Server -->|执行| Shell[本地 Shell (npm run test, playwright)]
    Shell -->|日志流| WebSocket[实时日志反馈]
    Shell -->|生成| Report[Playwright HTML/JSON 报告]
    Report -->|嵌入| UI
```

### 核心技术栈
- **框架**: [Next.js](https://nextjs.org/) (App Router) - 同时处理前端 UI 和后端逻辑。
- **UI 组件库**: [shadcn/ui](https://ui.shadcn.com/) + Tailwind CSS - 快速构建现代化、专业的管理后台界面。
- **图标库**: Lucide React。
- **终端交互**: `node-pty` 或 `execa` - 用于执行测试命令并捕获实时输出。
- **数据管理**: 直接通过 Node.js `fs` 模块操作文件，无需额外数据库（以文件系统为单一信源）。

## 3. 核心功能模块

### 3.1 🚀 任务控制台 (Mission Control)
*   **一键运行**: 提供“冒烟测试”、“全量测试”、“视觉回归”等大按钮，替代命令行输入。
*   **实时终端**: 在网页内嵌入类似终端的日志窗口，实时展示测试执行过程（绿色成功/红色失败高亮）。
*   **状态反馈**: 明确展示当前是“运行中”、“通过”还是“失败”。

### 3.2 🧩 能力积木市场 (Task Catalog)
*   **可视化展示**: 解析 `docs/tasks-catalog.md` 和 `src/tasks/*.ts`，将枯燥的代码转换为可视化的“能力卡片”（如：登录卡片、表单验证卡片）。
*   **智能检索**: 支持通过关键词搜索现有的测试能力，避免重复造轮子。

### 3.3 ⚙️ 环境配置中心 (Config Center)
*   **表单化配置**: 读取 `.env` 文件，解析为友好的表单。
*   **校验机制**: 对 URL 格式、账号密码非空等进行预校验，防止因配置错误导致的测试失败。

### 3.4 🤖 AI 智能助手 (AI Copilot)
*   **报错翻译官**: 当测试失败时，AI 自动分析错误日志（如 `TimeoutError`），用自然语言向非技术人员解释原因（例：“未找到登录按钮，可能是因为页面加载太慢或网络卡顿”）。
*   **知识问答**: 支持通过对话查询项目状态（例：“目前覆盖了哪些支付场景？”、“最近一次全量测试的通过率是多少？”）。
*   **辅助建议**: 提供优化建议而非直接改代码（例：“建议将等待时间调整为 5000ms”），引导用户去 IDE 修改。

### 3.5 📊 洞察仪表盘 (Insights)
*   **报告集成**: 自动解析 Playwright 生成的 `test-results.json`。
*   **趋势分析**: 展示最近 10 次构建的成功率趋势。
*   **Trace 回放**: 在网页内直接嵌入 Playwright Trace Viewer，点击失败用例即可“回放录像”。

### 3.6 🏥 环境医生 (System Doctor)
*   **一键体检**: 启动时自动检查 Node版本、Playwright 浏览器驱动完整性、依赖包安装情况。
*   **环境修复**: 针对常见环境问题提供“一键修复”按钮（如自动执行 `npx playwright install`）。

## 4. 极致上手体验 (User Journey)

为了照顾非技术人员，我们将把启动流程简化到极致：

1.  **交付物**: 项目根目录包含 `启动平台.bat` (Windows) 和 `启动平台.command` (Mac)。
2.  **启动**: 用户双击脚本。
3.  **自动执行**: 脚本自动检测环境 -> 启动 Next.js 服务 -> 自动打开默认浏览器访问 `http://localhost:3000`。
4.  **使用**: 用户在精美的 Web 界面中完成所有工作。

## 5. 目录结构规划

建议在根目录下新建 `platform` 目录存放此 Web 项目，保持与 `ui-tests` (测试脚本本身) 分离，互不干扰。

```text
UITest/
├── ui-tests/           # 现有的测试脚本项目 (Playwright)
│   ├── src/
│   ├── tests/
│   ├── docs/
│   └── package.json
│
├── platform/           # [新建] 测试平台 Web 项目 (Next.js)
│   ├── app/            # 前端页面
│   ├── components/     # UI 组件
│   ├── lib/            # 后端逻辑 (Shell执行, 文件读写)
│   └── package.json
│
├── 启动平台.command     # [新建] Mac 启动脚本
└── 启动平台.bat         # [新建] Windows 启动脚本
```

## 6. 实施路线图 (Roadmap)

### 第一阶段：Runner (MVP)
*   [ ] 初始化 Next.js 项目结构。
*   [ ] 实现 `.env` 配置的读取与修改页面。
*   [ ] 实现调用 `ui-tests` 下 `npm run test:smoke` 命令的功能。
*   [ ] 实现简单的日志实时输出显示。

### 第二阶段：Editor & Viewer
*   [ ] 集成 Playwright HTML 报告查看器。
*   [ ] 实现 `src/tasks` 的扫描与卡片式展示。
*   [ ] 优化日志展示体验（ANSI 颜色解析）。

### 第三阶段：AI Copilot & Intelligence
*   [ ] 接入 LLM API。
*   [ ] 实现“报错日志智能分析”功能，转换技术报错为业务语言。
*   [ ] 实现基于自然语言的项目能力检索（RAG）。
*   [ ] (可选) 简单的测试数据生成辅助。

