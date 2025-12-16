# AI Native Web 测试方案扩展稿（基于 plan.md 补充）

## 0. 适用范围
- 继承 `docs/plan.md` 的自然语言 → Screenplay → Playwright 架构，补充工程化与稳健性。
- 目标：让 AI 可复用、可维护、可持续集成；降低 flaky 与重复造轮子的成本。

## 1. 目录与骨架增强
- 继续沿用 `src/{abilities,tasks,questions}` + `tests/`，新增：
  - `docs/tasks-catalog.md`：索引已有 Task/Question/能力，给 AI 检索。
  - `playwright.config.ts`：统一 baseURL、timeout、retries、reporter、trace/screenshot 策略。
  - `scripts/`：常用命令封装（lint、format、test smoke、test full）。

## 2. 选择器与等待策略
- 选择器优先级：`data-testid` > role/name（ARIA）> 可读文本 > 稳定 CSS；禁止使用易变层级/纯 nth-child。
- 在 Task 内封装等待：可见/可点击/文本匹配；禁止在 spec 里散落 `page.waitFor*`。
- 允许主备选择器：Primary/Secondary locator，失败时切换并记录日志。

## 3. 基础能力库（建议先手写/审校，供 AI 复用）
- 通用 Task：Login、NavigateTo(url)、ClickByText、FillField(label/testid)、SelectDropdown(option)、UploadFile、HandleModal/Drawer。
- 通用 Question：TextEquals/Contains、CountEquals/AtLeast、AttributeEquals、IsVisible/Enabled、HasClass。
- 能力（Ability）：BrowseTheWeb(page)；可加 ApiClient/DbClient（若业务需要）。
- 建议提供 1–2 个完整业务流示例（含断言）作为 few-shot。

## 4. Prompt/Context 规范（示例追加）
- 规则补充：
  - 先搜索 `docs/tasks-catalog.md` 与 `src/tasks`，有则复用，无则新建。
  - 选择器策略按第 2 节执行；所有等待/断言封装在 Task/Question 内。
  - 生成代码后，附自检清单：复用？选择器符合规范？有等待？有断言？有错误处理？
- Few-shot 建议增加：一个“列表筛选+断言计数”的用例，一个“表单提交+错误提示校验”的用例。

## 5. 数据与环境
- 配置：`.env` + `dotenv` 在 `playwright.config.ts` 读取；支持多环境 `--project` 或独立 config。
- 登录态优化：优先 API 登录种子 cookie/storageState，减少 UI 登录开销。
- 测试数据：固定种子或 API/DB 准备；避免在 Task 内硬编码业务数据。

## 6. 运行与 CI
- `playwright.config.ts` 推荐：
  - `retries: 2`（flaky 护栏）、`timeout: 30_000`（视页面复杂度调整）。
  - `reporter: [['html', { open: 'never' }], ['line']]`（或 Allure）。
  - `use: { trace: 'on-first-retry', screenshot: 'only-on-failure', video: 'retain-on-failure' }`.
- GitHub Actions 模板：
  - 安装 deps + `npx playwright install --with-deps`。
  - 分 shard 并行；上传 `playwright-report`、`test-results`、trace.zip 作为 artifact。
  - 可选：在 PR 上用 summary/评论展示关键信息（通过/失败数、失败链接）。

## 7. 失败诊断与自愈入口
- 失败收集：错误、URL、screenshot、DOM 片段、trace 链接，结构化到日志/JSON。
- 自愈思路：对常见错误（Timeout/LocatorNotFound）尝试备选 selector；将失败上下文发给 LLM 生成修复建议（手动审校后采纳）。
- 视觉/可访问性（可选）：`@axe-core/playwright` 封装 Question；关键页面做视觉基线对比。

## 8. 最小落地清单（可作为执行顺序）
1) 初始化：`npm init playwright@latest && npm i @testla/screenplay-playwright`。  
2) 写 `playwright.config.ts`（第 6 节建议）；开启 trace/screenshot。  
3) 落地骨架：abilities/tasks/questions/tests 目录；手写 Login + 1 个业务流示例。  
4) 建 `docs/tasks-catalog.md`，列出现有 Task/Question，随新增实时更新。  
5) 写 `.cursorrules`：加入复用优先、选择器/等待/断言规范与 few-shot。  
6) 配置 CI（GH Actions）+ 常用 npm scripts（lint、test:smoke、test:full）。  
7) 为关键 Task/Flow 写 smoke 用例，跑 `npx playwright test --grep smoke` 作为回归底线。  
8) 引入失败收集（trace/screenshot/DOM 片段），预留自愈接口。

## 9. 后续演进（按需）
- 增强能力库（表格、图表、权限切换、WebSocket 监听）。
- 数据工厂/契约：为 API 响应或 fixture 建契约测试，减少上游变更带来的 UI flaky。
- 性能/稳定性：用 `expect.poll` 或重试封装处理 eventual consistency；慢环境分项目/标签。

---
该扩展稿与 `docs/plan.md` 兼容，可直接作为团队执行手册与 AI Prompt 补充。优先完成“最小落地清单”，再逐步启用自愈与视觉/无障碍能力。

