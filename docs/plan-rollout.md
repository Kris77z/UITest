# AI Native Web 测试落地计划（执行版）
基于 `docs/plan.md` 与 `docs/plan-extended.md`，提供可执行的阶段计划与交付物。

## 1. 目标与范围
- 目标：以自然语言 → Screenplay → Playwright 的方式产出稳定、可复用、可集成的自动化回归。
- 范围：Web UI/UX 测试（交互优先），覆盖登录基础 + 关键交互流（表单、模态/抽屉、下拉/搜索、通知/Toast、列表筛选等），并启用可访问性检查（axe）与视觉对比。baseURL 在执行中手动填入（留 env 占位）。

## 2. 里程碑与时间线（示例：按周推进）
- M0 准备（0.5d）：锁定代码库、Node 版本、包管理器；确认浏览器/测试环境可用。
- M1 骨架与配置（1–2d）：初始化 Playwright + Testla，落地目录结构，写 `playwright.config.ts`（含 trace/截图/重试/视觉基线设置，axe 依赖占位）。
- M2 种子与 Prompt（1–2d）：完成 Login 基础 + 2–3 个交互场景 Task/Spec（表单校验、模态/抽屉、下拉/搜索、Toast）；补充 `.cursorrules` 与 few-shot；建 `docs/tasks-catalog.md`。
- M3 CI 与基线（1–2d）：配置 GH Actions（安装、缓存、shard、报告、trace、视觉基线 artifact）；添加 smoke 标签并跑通。
- M4 扩展与稳定（1w）：补充交互与断言库（可访问性、键盘操作、主备 selector）；为关键流加等待/重试；收集失败上下文。
- M5 增强（可选，1w+）：自愈入口、数据工厂/契约测试、深度视觉与 axe 覆盖。

## 3. 阶段任务与交付物
### M0 准备
- 任务：确认 baseURL、账户/数据、浏览器依赖；拉取代码、安装依赖。
- 交付：环境检查记录。

### M1 骨架与配置
- 任务：
  - `npm init playwright@latest && npm i @testla/screenplay-playwright`
  - 建立目录 `src/{abilities,tasks,questions}`、`tests/`、`scripts/`
  - 编写 `playwright.config.ts`：baseURL（env 占位，手动填写）、timeout、retries、reporter、trace/screenshot/video、视觉基线目录；预留 axe 集成（依赖 `@axe-core/playwright`）
- 交付：可本地运行的 `npx playwright test --list`；配置文件提交。

### M2 种子与 Prompt
- 任务：
  - 手写并审校 `Login` Task（基础即可）+ 2–3 个交互流 Task/Spec（表单校验、模态/抽屉开关、下拉/搜索 + 无结果态、Toast/通知出现与消失），含等待与断言
  - 创建 `docs/tasks-catalog.md`，列出已存在的 Task/Question/选择器摘要
  - 编写 `.cursorrules`：复用优先、选择器/等待/交互/可访问性/视觉规范、键盘可达性要求、few-shot 示例、自检清单
- 交付：至少 3 个通过的测试（含 smoke 标签）；Prompt 文件与 catalog。

### M3 CI 与基线
- 任务：
  - GitHub Actions（或等效）工作流：安装依赖、`npx playwright install --with-deps`、分 shard、上传报告/trace/视觉基线
  - npm scripts：`lint`、`test:smoke`、`test:full`、`test:axe`（可访问性）、`test:visual`（基线比对）
  - 打开 trace/screenshot，失败时收集 DOM 片段/URL；视觉差异输出 diff
- 交付：CI 绿灯；产出可访问的 HTML report/trace/视觉 diff artifact。

### M4 扩展与稳定
- 任务：
  - 扩充交互 Task/Question：表单提交/错误态、筛选/排序、模态/抽屉、上传、拖拽/排序、快捷键、可见性/文本/计数断言
  - 统一选择器策略（data-testid/ARIA 优先），为关键步骤加主备 selector；键盘可达性与焦点顺序检查
  - 为关键流增加 smoke 标签与重试/等待封装；记录 flaky 并治理；完善 axe 覆盖与视觉基线更新流程
- 交付：更新后的 catalog；新增场景通过；flaky 列表与处理记录；可访问性与视觉覆盖度报告。

### M5 增强（可选）
- 任务：自愈接口（失败上下文 JSON 化给 LLM）、视觉基线治理策略（自动审阅/人工确认流程）、可访问性覆盖率指标、数据工厂/契约测试。
- 交付：增强能力的示例用例与文档。

## 4. 执行角色与分工（可按团队调整）
- QA/TE：选择器规范、Task/Question 设计、用例审校、flaky 治理。
- Dev：业务选择器/接口支持、数据种子/API 登录、CI 配置。
- 平台/Infra：CI 资源、密钥管理、artifact 存储策略。

## 5. 度量与验收标准
- 覆盖：登录基础 + ≥2 个核心交互流（表单/模态/下拉/Toast 等）可重复执行；catalog 持续更新。
- 稳定：smoke 集在 CI 上 3 次连续绿；单用例失败率 < 2%（近 30 次）。
- 质量：所有 Task/Question 通过 lint；选择器符合规范；trace/screenshot 在失败时可用；axe 检查通过率/无高危；视觉 diff 需人工或基线更新确认。
- 速度：smoke < 5 分钟，full < 20–30 分钟（视规模，可分 shard）。

## 6. 风险与缓解（摘要）
- 选择器不稳 → 采用 data-testid/ARIA、主备 selector、等待封装；codegen 校验。
- 数据/环境波动 → 固定种子或 API 登录；多环境 config；重试与 trace。
- AI 生成质量参差 → Prompt 自检清单、few-shot、人工校验关键 Task。
- CI 资源/时长 → shard、按标签拆 smoke/full；缓存浏览器与 node_modules。

## 7. 今日即可行动的最小步骤（T0 清单）
1) 安装依赖并生成 Playwright + Testla 骨架。  
2) 写 `playwright.config.ts`：baseURL 用 env 占位、开启 trace/screenshot/retries、配置视觉基线目录。  
3) 安装并预留 `@axe-core/playwright`，添加 `test:axe`/`test:visual` 脚本。  
4) 完成 Login 基础 + 2 个交互 Task/Spec（表单校验、模态/抽屉或下拉/Toast），标记 smoke。  
5) 建 `.cursorrules` 与 `docs/tasks-catalog.md`，登记已有 Task/Question/选择器规范。  
6) 本地跑通 `npm run test:smoke` + `npm run test:axe`（可用占位页），随后接入 CI。  

## 8. 进度更新（当前状态）
- 已完成：在 `ui-tests/` 内初始化 Playwright+Testla，安装 axe/TS 工具；生成 `tsconfig`、`playwright.config.ts`（env 占位 baseURL、trace/截图/重试、视觉/axe 项目）；添加 `.cursorrules`；建立 `docs/tasks-catalog.md`；补充交互示例 Tasks（表单校验、模态开关、下拉搜索、Toast）及示例 specs（@smoke/@visual/@axe）。
- 待完成：替换实际 baseURL（填入 `.env`/环境变量）、补全真实 data-testid/路径与文案、生成视觉基线截图、编写 CI workflow（GH Actions）上传 report/trace/视觉 diff、根据真实页面调整等待与选择器策略。 

---
本落地计划与原方案兼容，可直接作为执行手册；若时间或人员有限，可聚焦 M1–M3 完成本地与 CI 的最小闭环，再逐步展开 M4/M5。***

