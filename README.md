# AI Native Web 自动化测试框架

基于 Playwright + Testla Screenplay 模式的 AI 辅助自动化测试解决方案。

## 🚀 快速开始

### 0. 一键启动本地服务

推荐使用交互式管理脚本：
```bash
./manage-services.command
```

```bash
./start-all.command all
```

按需启动单个服务：
```bash
./start-all.command demo-app
./start-all.command platform
./start-all.command agent-service
```

默认端口：
- demo-app: http://127.0.0.1:3002
- platform: http://127.0.0.1:3003
- agent-service: http://127.0.0.1:8000

一键停止：
```bash
./stop-all.command all
```

按需停止单个服务：
```bash
./stop-all.command demo-app
./stop-all.command platform
./stop-all.command agent-service
```

### 1. 安装依赖

```bash
cd ui-tests
npm install
npx playwright install
```

### 2. 配置环境变量

复制 `.env.example` 为 `.env` 并填入你的测试环境地址：

```bash
cp .env.example .env
# 编辑 .env 文件，填入 BASE_URL
```

### 3. 运行测试

```bash
# 冒烟测试（快速验证核心功能）
npm run test:smoke

# 全量测试
npm run test:full

# 可访问性检查
npm run test:axe

# 视觉对比测试
npm run test:visual
```

## 📚 文档

- [新手指南](./docs/workflow-guide.md) - 如何编写和运行测试
- [实施方案](./docs/plan.md) - 架构设计和技术选型
- [扩展方案](./docs/plan-extended.md) - 优化措施和最佳实践
- [落地计划](./docs/plan-rollout.md) - 分阶段执行计划

## 🏗️ 项目结构

```
TestUI/
├── ui-tests/              # 测试项目主目录
│   ├── src/
│   │   ├── tasks/         # Screenplay Tasks（业务动作）
│   │   ├── questions/     # Screenplay Questions（断言）
│   │   └── abilities/     # Screenplay Abilities（能力）
│   ├── tests/             # 测试用例（Specs）
│   ├── docs/              # 项目文档
│   └── playwright.config.ts
├── docs/                  # 方案文档
└── reference_code/        # 参考代码（Testla 源码）
```

## 💡 核心特性

- **AI 辅助生成**：用自然语言描述测试场景，AI 自动生成 Screenplay 代码
- **Screenplay 模式**：清晰的业务语义，高可复用性
- **可访问性检查**：集成 Axe，自动检测无障碍问题
- **视觉对比**：像素级视觉回归测试
- **完善的调试工具**：Trace 录像、HTML 报告、截图

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

## 📄 许可证

ISC
