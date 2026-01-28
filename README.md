# AI Native Web 自动化测试框架

基于 Playwright + LLM Agent 的智能自动化测试解决方案，支持自然语言驱动的测试生成与执行。

## 🚀 快速开始

### 0. 一键启动本地服务

推荐使用交互式管理脚本：
```bash
./manage-services.command
```

或一键启动所有服务：
```bash
./start-all.command all
```

按需启动单个服务：
```bash
./start-all.command demo-app        # 目标测试应用
./start-all.command platform        # 测试平台 UI
./start-all.command agent-service   # LLM Agent 服务
./start-all.command browser-agent   # Browser Agent 服务
```

### 默认端口

| 服务 | 端口 | 说明 |
|------|------|------|
| demo-app | http://localhost:3002 | 演示目标应用 |
| platform | http://localhost:3003 | 测试平台前端 |
| agent-service | http://localhost:8000 | LLM Agent API |
| browser-agent | http://localhost:8001 | Browser Agent API |

一键停止：
```bash
./stop-all.command all
```

### 1. 安装依赖

**Platform (Next.js)**
```bash
cd platform
npm install
```

**Agent Service (Python)**
```bash
cd agent-service
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

**Browser Agent (Python)**
```bash
cd browser-agent
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
playwright install chromium
```

### 2. 配置环境变量

复制各服务的 `.env.example` 为 `.env` 并填入配置：

```bash
cp agent-service/.env.example agent-service/.env
cp browser-agent/.env.example browser-agent/.env
```

主要配置项：
- `OPENAI_API_KEY`: LLM API 密钥
- `OPENAI_BASE_URL`: LLM API 地址
- `OPENAI_MODEL`: 使用的模型名称

### 3. 启动服务

```bash
# 终端 1: 启动 demo-app
cd demo-app && npm run dev

# 终端 2: 启动 platform
cd platform && npm run dev

# 终端 3: 启动 browser-agent
cd browser-agent && source .venv/bin/activate && python main.py
```

访问 http://localhost:3003 开始使用！

## 📦 项目结构

```
UITest/
├── platform/              # 测试平台前端 (Next.js)
│   ├── app/               # Next.js App Router
│   ├── components/        # React 组件
│   └── ...
├── agent-service/         # LLM Agent 服务 (FastAPI)
│   ├── routes/            # API 路由
│   ├── tools/             # Agent 工具
│   └── ...
├── browser-agent/         # Browser Agent 服务 (FastAPI + Playwright)
│   ├── executor/          # 技能执行器
│   ├── skills/            # 确定性技能模块
│   │   ├── console_check.py        # 控制台错误检测
│   │   ├── broken_link_check.py    # 死链检测
│   │   ├── accessibility_check.py  # 无障碍检测 (axe-core)
│   │   ├── performance_check.py    # 性能指标采集
│   │   └── screenshot_capture.py   # 截图与视觉对比
│   └── main.py
├── demo-app/              # 演示目标应用 (Next.js)
├── docs/                  # 项目文档
└── .agent/                # Agent 技能定义
    └── skills/            # SKILL.md 文件
```

## 🎯 核心功能

### 测试模式

| 模式 | 说明 |
|------|------|
| **Intent Mode** | 用自然语言描述测试意图，AI 自动生成测试计划 |
| **Codebase Mode** | 基于 Git 变更自动聚焦测试范围 |
| **Browser Agent Mode** | 运行确定性技能进行自动化质量检查 |

### Browser Agent Skills

| 技能 | 说明 |
|------|------|
| `console_check` | 检测 console.error/warning |
| `broken_link_check` | 扫描页面所有链接，检测 404/5xx |
| `accessibility_check` | 使用 axe-core 进行 WCAG 无障碍检测 |
| `performance_check` | 采集 Core Web Vitals (LCP/FCP/CLS) |
| `screenshot_capture` | 全页截图 + 像素级视觉对比 |

### Smoke Test API

```bash
# 运行所有技能进行质量检查
curl -X POST http://localhost:8001/api/smoke-test \
  -H "Content-Type: application/json" \
  -d '{"url": "http://localhost:3002", "headless": true}'
```

## 💡 特性亮点

- **AI 驱动**：用自然语言描述测试意图，LLM 自动生成测试计划
- **Git 感知**：自动检测代码变更，智能推荐测试范围
- **确定性技能**：5 个开箱即用的质量检查技能
- **视觉对比**：基于 Pillow 的像素级截图对比
- **无障碍检测**：集成 axe-core 进行 WCAG 2.1 合规检查
- **性能监控**：自动采集 Core Web Vitals 指标

## 📚 文档

- [演进计划](./docs/Visual_Browser_Agent_Evolution.md) - Browser Agent 技术演进路线
- [工作流指南](./docs/workflow-guide.md) - 如何编写和运行测试
- [实施方案](./docs/plan.md) - 架构设计和技术选型

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

## 📄 许可证

ISC
