# Browser Agent

Visual Browser Agent Service - 基于 browser-use 的 AI 驱动浏览器测试智能体。

## 快速开始

### 1. 环境准备

```bash
# 确保 Python >= 3.11
python --version

# 创建虚拟环境
python -m venv .venv
source .venv/bin/activate  # Linux/Mac
# .venv\Scripts\activate   # Windows

# 安装依赖
pip install -e .
```

### 2. 配置环境变量

```bash
cp .env.example .env
# 编辑 .env，填入你的 LLM API Key
```

### 3. 运行服务

```bash
# 开发模式
python -m uvicorn main:app --reload --port 8001

# 或者使用启动脚本
python main.py
```

### 4. 测试 Hello World

```bash
python scripts/hello_world.py
```

## 架构

```
browser-agent/
├── main.py           # FastAPI 服务入口
├── routes/           # API 路由
├── core/             # 核心业务逻辑
├── skills/           # Standard Skill Packs
└── scripts/          # 测试脚本
```

## 技术栈

- **执行引擎**: browser-use (Vision/DOM Hybrid)
- **API 框架**: FastAPI
- **LLM 支持**: OpenAI, Anthropic, Gemini
