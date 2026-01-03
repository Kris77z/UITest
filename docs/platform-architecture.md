# Antigravity Automation Platform: The AI-Native Testing OS

## 1. 核心愿景 (Vision)
构建一个 **AI Native** 的自动化测试平台，彻底改变传统的“手写脚本、人工维护”模式。通过 **Screenplay Design Pattern** 与 **LLM** 的深度结合，实现：
- **资产化**: 将页面交互封装为可复用的“能力积木” (Tasks)。
- **自然化**: 用自然语言描述需求，AI 自动组装积木生成测试。
- **智能化**: 测试失败自动诊断，自愈修复。

---

## 2. 架构设计 (Architecture)

### 2.1 核心层级
平台由四个核心模块闭环流转，对应测试生命周期的四个阶段：

| 模块 | 功能定义 | 对应角色 | 关键技术 |
| :--- | :--- | :--- | :--- |
| **Catalog** | **资产管理** (Assets) | 积木设计师 | AST 解析, TypeScript 静态分析 |
| **Builder** | **智能规划** (Plan & Gen) | 架构师/编排者 | GPT-5.1, Prompt Engineering, RAG |
| **Runner** | **执行监控** (Execute) | 测试执行官 | Playwright, Stream API, ANSI-HTML |
| **Audit** | **诊断修复** (Heal) | 专家医生 | Log Analysis, Root Cause Analysis |

### 2.2 数据流转
1.  **扫描 (Scan)**: `Catalog` 模块扫描 `src/tasks`，建立能力索引库。
2.  **编排 (Plan)**: 用户在 `Builder` 输入需求 -> AI 检索索引库 -> 生成步骤计划 -> 生成 `.spec.ts` 代码。
3.  **执行 (Run)**: 用户点击 `Run` -> `Runner` 调用 Playwright 执行 -> 实时流式输出日志。
4.  **反馈 (Fix)**: 若失败 -> `Audit` 分析日志 -> 给出修复建议/代码 -> 闭环更新。

---

## 3. 详细工作流 (Workflow)

### Phase 1: 能力沉淀 (Task Definition)
开发者（或 AI）只需关注单一交互点的封装，遵循 **Screenplay Pattern**。
```typescript
// src/tasks/Login.ts
export class Login extends Task {
    performAs(actor) {
        return actor.attemptsTo(
            Fill.in(Login.USER, this.user),
            Click.on(Login.SUBMIT)
        );
    }
}
```
*平台自动将其转化为可视化的“登录能力卡片”。*

### Phase 2: 智能编排 (Smart Architecting)
非技术人员无需写代码，直接对话：
> User: "测一下空密码登录是不是会报错。"

**System Thinking:**
1.  **检索**: 发现库里有 `Login` 和 `CheckError` 两个 Task。
2.  **规划**: 
    1. Navigate to Login Page
    2. Perform `Login` (password: "")
    3. Perform `CheckError` (text: "Required")
3.  **生成**: 输出标准的 TypeScript 测试脚本。

### Phase 3: 可视化执行 (Visual Execution)
- **Dashboard**: 全局概览，拟真 System Doctor 动画展示系统健康度。
- **Real-time Console**: 就像黑客电影一样的实时终端流，支持颜色高亮。
- **Report Viewer**: 集成 Playwright HTML 报告，一键查看截图和录像。

### Phase 4: 智能诊断 (AI Audit)
当测试飘红时，不再看晦涩的堆栈信息。
- **Diagnosis**: "Timeout 30000ms" -> AI 翻译为 "登录按钮一直没出现"。
- **Suggestion**: "可能是网络慢，建议把超时从 30s 改为 60s；或者检查是否有弹窗遮挡。"

---

## 4. 技术栈 (Technology Stack)

- **Frontend**: Next.js 14, Tailwind CSS, Framer Motion (Premium UI), Shadcn/UI
- **Backend API**: Next.js App Router (Streaming Response)
- **Testing Engine**: Playwright, @testla/screenplay-playwright
- **AI Core**: OpenAI GPT-5.1 (via Proxy), Custom System Prompts
- **Utilities**: execa (Process Management), socket/stream (Real-time Logs)

---

## 5. 目录结构规范 (Directory Structure)

```
UITest/
├── platform/               # Next.js Web 平台
│   ├── app/                # 页面路由 (Builder, Runner, Catalog...)
│   ├── components/         # 模块化组件 (Terminal, Chat, TaskCard)
│   └── lib/                # 核心逻辑 Hooks
├── ui-tests/              # Playwright 测试工程
│   ├── src/
│   │   └── tasks/          # 能力积木 (Capsule of interactions)
│   ├── tests/              # 测试脚本 (Specs)
│   │   └── generated/      # AI 自动生成的脚本存放区
│   └── playwright.config.ts
└── docs/                   # 设计文档
```

---

## 6. 总结 (Conclusion)
Antigravity Platform 不是通过“录制回放”这种脆弱的方式来做测试，而是**教 AI 理解代码**。它让自动化测试从“脚本堆砌”进化为“能力编排”，真正实现了测试资产的高复用和低维护成本。
