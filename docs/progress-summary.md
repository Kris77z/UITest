# 项目进展总结

更新时间：2026-01-13

## 一、已完成

### 1) Agent 执行链路跑通
- platform 通过 WebSocket 调用 agent-service。
- agent-service 使用 `browser-use` 驱动浏览器，回传步骤与截图。
- 前端可展示实时步骤流、截图回看与日志输出。

### 2) LLM 驱动已稳定
- 解决 `items` 报错：从 LangChain `ChatOpenAI` 切换到 `browser-use` 原生 `ChatOpenAI`。
- 任务示例验证通过：未登录直达 `/dashboard` 会被重定向到登录页，且无仪表盘内容。

### 3) LLM 文档体系
- 建立 `llm-docs/` 目录结构（页面/组件/流程）。
- 中文 Markdown 文档可被前端展示：索引页与详情页已完成。

### 4) 测试资产与可视化
- 新增登录表单 Task 与 Spec：
  - `ui-tests/src/tasks/LoginForm.ts`
  - `ui-tests/tests/generated/login.spec.ts`
- Playwright 配置支持 `HEADLESS=false` 以可视化执行。

### 5) 启动/停止脚本
- 增加统一脚本 `manage-services.command`，支持菜单式启动/停止/状态/日志。
- 兼容脚本 `start-all.command` / `stop-all.command` 保留。

### 6) 参考库管理
- `reference_code/*` 已切换为 submodule，并记录在 `.gitmodules`。

### 7) Plan 执行器最小闭环
- 新增 Plan DSL 类型与执行器：`ui-tests/src/plan/types.ts`、`ui-tests/src/plan/runner.ts`。
- 新增 Plan Runner 入口与示例：`ui-tests/tests/plan-runner.spec.ts`、`ui-tests/docs/plan-samples/login.json`。

### 8) 可视化 Overlay（MVP）
- Runner 注入虚拟指针 + 目标高亮 + Step 文案（可开关），支持分步延迟预览。

### 9) Plan UI + Patch（MVP）
- 新增 Plan 编辑页与 Patch Builder：`platform/app/plan/page.tsx`、`platform/components/plan/plan-editor.tsx`。
- 支持 Plan 读取/保存 API：`platform/app/api/plan/route.ts`。

### 10) 索引化上下文（MVP）
- agent-service 从 `llm-docs/pages` 生成 LLM index 并优先注入到计划生成上下文：`agent-service/llm_index.py`、`agent-service/main.py`。

### 11) 失败分类（MVP）
- Plan runner 输出基础错误类型（Timeout/ElementNotFound/ElementCovered/AssertionFailed）：`ui-tests/src/plan/runner.ts`、`ui-tests/src/plan/types.ts`。

### 12) Quick 任务补全（Plan Samples）
- 新增登录成功/失败两条 Plan 示例：`ui-tests/docs/plan-samples/login.json`、`ui-tests/docs/plan-samples/login-invalid.json`。

### 13) 失败补救（MVP）
- Plan runner 输出基础补救建议，随错误类型回传：`ui-tests/src/plan/runner.ts`、`ui-tests/src/plan/types.ts`。

### 14) 失败补救增强（Patch）
- Plan runner 在失败时生成可应用的 Patch 建议（insert_before 等）：`ui-tests/src/plan/runner.ts`、`ui-tests/src/plan/types.ts`。

### 15) Patch 建议可视化应用
- Plan 编辑页支持加载最近运行结果并一键应用补救 Patch：`platform/components/plan/plan-editor.tsx`、`platform/app/api/plan/results/route.ts`。

### 16) Agent 运行视觉提示（MVP）
- Plan runner 注入闪烁边框与状态提示条，运行中可视化提示 AI 执行：`ui-tests/src/plan/runner.ts`。

### 17) Agent Mode 视觉提示（browser-use）
- agent-service 自动注入闪烁边框与状态提示条：`agent-service/main.py`。

### 18) LLM → Plan DSL 生成 + 直接运行（MVP）
- agent-service 新增 Plan DSL 生成接口：`agent-service/main.py`。
- platform 支持生成 Plan 并直接运行：`platform/app/api/plan/generate/route.ts`、`platform/app/api/plan/run/route.ts`、`platform/components/plan/plan-editor.tsx`。

### 19) 运行日志流式展示（MVP）
- Plan 执行支持 SSE 流式日志，并在页面展示：`platform/app/api/plan/run/route.ts`、`platform/components/plan/plan-editor.tsx`。

### 20) Lab 复杂交互 Plan 样例
- 新增 dropdown/modal/drawer/table/a11y 的 plan 样例：`ui-tests/docs/plan-samples/lab-*.json`。

### 21) Plan 样例加载
- Plan 编辑页支持加载样例 Plan：`platform/app/api/plan/samples/route.ts`、`platform/app/api/plan/sample/route.ts`、`platform/components/plan/plan-editor.tsx`。

### 22) 证据统一（PlanRunResult）
- 每步结果补充 selector hints（target/toTarget 分组）：`ui-tests/src/plan/types.ts`、`ui-tests/src/plan/runner.ts`。
- Plan 运行结果前端展示 URL/Title/Screenshot/Remediation/SelectorHints：`platform/components/plan/plan-editor.tsx`。

### 23) 截图预览通道
- 新增 Plan 结果截图读取 API，并在前端直接预览：`platform/app/api/plan/screenshot/route.ts`、`platform/components/plan/plan-editor.tsx`。

### 24) 失败分类增强
- 扩展错误类型（SelectorAmbiguous/ElementNotVisible/ElementNotEnabled/ElementDetached/ElementNotStable/NavigationTimeout/BrowserClosed）：`ui-tests/src/plan/runner.ts`。

### 25) 补救 Patch 增强
- 针对新增错误类型提供更精细的 remediation/patch；导航超时补充 URL 断言补救：`ui-tests/src/plan/runner.ts`。

### 26) 自动补救 Patch 生成（LLM）
- agent-service 新增基于 `PlanRunResult` 的 Patch 生成接口：`agent-service/main.py`。

### 27) Patch 生成前端链路
- platform 新增 Patch 生成 API，并在 Plan 编辑器中一键生成补救 Patch：`platform/app/api/plan/patch/route.ts`、`platform/components/plan/plan-editor.tsx`。

### 28) 一键应用补救 Patch + 重跑
- Plan 编辑器支持应用全部补救 Patch 并自动重跑：`platform/components/plan/plan-editor.tsx`。

### 29) 视觉 Diff（基线 + 差异）
- Plan 支持视觉 diff 配置并在 runner 输出 diff 证据：`ui-tests/src/plan/types.ts`、`ui-tests/src/plan/runner.ts`。
- 新增视觉基线管理与查看：`platform/app/api/plan/baseline/route.ts`、`platform/app/api/plan/screenshot/route.ts`。

### 30) 回放报告增强（视觉证据）
- Plan 结果卡片展示 baseline/diff 预览，并支持一键设为基线：`platform/components/plan/plan-editor.tsx`。

### 31) 多用户串行 DSL + Runner
- Plan DSL 支持 `use_session` 切换会话，runner 可创建独立上下文并串行执行：`ui-tests/src/plan/types.ts`、`ui-tests/src/plan/runner.ts`。
- 运行结果展示 session 信息：`platform/components/plan/plan-editor.tsx`。

### 32) 服务健康检查（前置校验）
- 首页按钮触发前检测 agent-service/demo-app 状态与 env 配置提示：`platform/app/api/service-status/route.ts`、`platform/components/unified-test-flow.tsx`。

### 33) 改动驱动的测试目标选择
- 新增改动摘要 API（git 变更文件 → 路由推断）：`platform/app/api/change-summary/route.ts`。
- 首页规划阶段展示改动目标并可选择后生成计划：`platform/components/unified-test-flow.tsx`。
- 生成计划时注入变更摘要作为上下文：`platform/app/api/generate-plan/route.ts`。

### 34) 改动确认与中文输出
- 改动目标需用户确认后再触发 LLM；支持手动补充目标：`platform/components/unified-test-flow.tsx`。
- LLM 分析与测试用例默认中文输出：`agent-service/main.py`。

### 35) 改动文档驱动的规划流程
- 新增改动文档读取 API（轮询目录中的 .md 文件）：`platform/app/api/change-docs/route.ts`。
- 规划流程拆分为准备页（健康检查 + 文档选择）与分析页：`platform/components/unified-test-flow.tsx`。
- 生成计划时注入改动文档内容：`platform/app/api/generate-plan/route.ts`。

### 36) 执行视图修复
- 步骤流 key 修复并隐藏未使用的 WebPreview，目标 URL 默认平台主页：`platform/components/unified-test-flow.tsx`。
- Agent 步骤补充截图回传（缺省时主动截图）：`agent-service/main.py`。

### 37) 目标 URL 可配置
- 准备页新增目标 URL 输入与健康检查，执行与生成计划使用该 URL：`platform/app/api/health-check/route.ts`、`platform/components/unified-test-flow.tsx`。

### 38) 准备页自动重试/轮询
- 准备页自动轮询服务状态、目标 URL 健康检查与改动文档刷新：`platform/components/unified-test-flow.tsx`。

### 39) 执行中断与重连处理
- 执行页支持手动停止与 WS 断连重试：`platform/components/unified-test-flow.tsx`。

### 40) 结论回写与归档（初版）
- 自动归档最终结论到运行目录，并可写回到改动文档同目录：`platform/app/api/archive-result/route.ts`、`platform/components/unified-test-flow.tsx`。

### 41) 运行历史与对比（初版）
- 新增运行历史与读取接口，支持在准备页选择并对比结果：`platform/app/api/archive-result/history/route.ts`、`platform/app/api/archive-result/read/route.ts`、`platform/components/unified-test-flow.tsx`。

### 42) 改动文档上传入口（初版）
- 支持上传改动摘要 .md 到指定目录：`platform/app/api/change-docs/upload/route.ts`、`platform/components/unified-test-flow.tsx`。

### 43) 目标服务索引扩展（components/flows）
- LLM index 扩展到 `llm-docs/components` 与 `llm-docs/flows`：`agent-service/llm_index.py`。

### 44) UI 组件地图
- 新增 UI Map 页面，展示页面 → 组件映射与卡片样式定义：`platform/app/ui-map/page.tsx`。

### 45) 编排执行架构（多场景循环执行）
- 解决 Agent "只执行第一个场景就停止"的问题。
- 后端新增 `/ws/run-orchestrated` 端点：`agent-service/main.py`。
- 前端 ExecutionView 适配编排模式，展示场景进度卡片：`platform/components/unified-test-flow.tsx`。
- 核心特性：Browser 实例复用（保持登录态）、Agent 短生命周期（场景隔离）、失败不阻塞后续场景。
- 向后兼容：根据是否有 scenarios 数组自动选择执行模式。

### 46) 大项目支持 - UI 截断与 Git 聚焦扫描
- UI 日志截断：`_format_route_list()` 函数限制显示路由数量，防止 UI 破版。
- Git 变更聚焦：自动检测 Git 变更文件，推断受影响路由，仅扫描相关页面。
- Token 优化：focused 模式下 UI_SURFACE_MAP 只包含受影响页面。
- 详见：`docs/large_project_support_issues.md`

### 47) Tool-Based Retrieval 上下文优化 (2026-01-13) ⭐ NEW
- **核心改进**：从全量注入改为按需检索，Token 节省 90%+
- 新增 `agent-service/tools/retrieval_tools.py`：
  - `@retrieval_tool` 装饰器（参考 `claude-agent-sdk-python`）
  - `UIContextStore` 存储完整上下文，按需服务
  - 工具：`get_page_ui_details()`, `get_file_content()`, `list_page_files()`
- `main.py` 集成：
  - 初始只发送轻量 `route_index`（~500 tokens vs 原 ~8000 tokens）
  - LLM 通过工具调用获取详情（最多 5 轮）
- 详见：`docs/large_project_support_issues.md` Section 7

### 48) 页面加载超时配置 (2026-01-13) ⭐ NEW
- 新增环境变量支持慢速渲染目标服务：
  - `AGENT_PAGE_SETTLE_SECONDS`：页面加载后等待稳定时间
  - `AGENT_WAIT_BETWEEN_ACTIONS`：操作间隔
  - `AGENT_MIN_WAIT_PAGE_LOAD`：最小页面加载等待
  - `AGENT_NETWORK_IDLE_TIMEOUT`：网络空闲等待
- 更新 `.env.example` 完整文档

## 二、关键配置与路径

### 服务端口
- demo-app: http://127.0.0.1:3002
- platform: http://127.0.0.1:3003
- agent-service: http://127.0.0.1:8000

### 入口脚本
- 统一管理：`./manage-services.command`
- 一键启动：`./start-all.command all`
- 一键停止：`./stop-all.command all`

## 三、当前风险与注意事项

- `browser-use` 版本兼容：`demo_mode`/`interaction_highlight_duration` 等参数在部分版本不支持，已在代码中移除。
- 可视化动作"看不到"的情况：浏览器为独立自动化窗口，若动作过快可能需要后续加入慢速动作/固定窗口位置。

## 四、下一步计划

### 阶段 1: 验证 Tool-Based Retrieval (P0) ✅ 已完成
- [x] 创建 `retrieval_tools.py` 工具模块
- [x] 验证 Token 节省效果 (~58% 初始节省)
- [x] 确认工具循环正常工作

### 阶段 2: 融合 Accessibility Tree + Ref Protocol (P1) ✅ 已完成
- [x] 创建 `tools/snapshot.py` - ARIA 树处理模块
- [x] 添加 `get_page_snapshot()` 工具
- [x] 添加 `get_ref_locator()` 工具
- [x] 实现 RefMap：Ref ID → 语义化 Locator
- [x] 与 `agent-browser` 项目的 Snapshot 机制对齐

### 阶段 3: 浏览器测试与演示 (P1) ✅ 已完成
- [x] 在实际浏览器会话中测试 `get_page_snapshot()` ✅ (2026-01-14)
- [x] 验证 RefMap 选择器的准确性 ✅
- [x] 集成到 main.py 执行流程 ✅
  - `/ws/run` 端点: 第 1827-1833 行
  - `/ws/run-orchestrated` 端点: 第 2043-2051 行
- [ ] 优化 HUD Overlay 显示 (可选)
- [ ] 录制演示视频 (可选)

**测试结果 (example.com):**
```
ARIA 树长度: 254 字符
交互元素: 1 个
RefMap: e1 → getByRole('link', { name: "Learn more", exact: true })
工具调用: ✅ 成功
```

**测试脚本:** `agent-service/test_snapshot.py`

### 阶段 4: Stagehand 语义化动作 ✅ 已完成 (2026-01-14)
- [x] 安装 stagehand Python SDK
- [x] 创建 `tools/stagehand_actions.py` 封装模块
- [x] 添加 `semantic_act`, `semantic_extract`, `semantic_observe` 工具
- [x] 集成到 retrieval_tools.py

**新增工具:**
```
semantic_act("click the login button")      # 语义化动作
semantic_extract("extract user info", {})   # 语义化提取
semantic_observe("find all form inputs")    # 语义化观察
```

### 待评估（后续迭代）
- Browser Subagent 子代理架构 (方案 B 备选)

## 五、闭环状态（产品视角）

### 已具备（MVP）
- 需求输入 → LLM 生成 Plan → Plan 编辑/保存。
- headful 可视化执行 + overlay。
- 每步证据落地（截图/URL/Title/错误类型/补救建议）并前端展示。
- 手动应用补救 Patch。

### 仍缺（产品闭环）
- 自动补救闭环：Patch 生成与一键重跑已具备，仍需进一步验证稳定性与提示细化。
- 多用户流程基础能力已具备，仍需：登录流程模板与会话配置（账号管理/存储注入）。
- 稳定索引与 selector hints 扩展（components/flows）。
- 通过 Plan 的资产沉淀与回归入口。

### 已完成（功能闭环）
- 健康检查 → 目标 URL → 改动文档 → LLM 分析 → 执行 → 最终结论（模板化 + 可复制）。

### 仍欠缺（产品级闭环）
- 稳定性与一致性：连接/超时/断连处理仍需打磨（包含 Agent WS 可靠性）。
- 结论回写与归档：结论/建议自动回写到改动文档并形成版本记录。
- 运行历史与对比：结果可追踪、可对比的回归趋势与报告归档。

### 交互流程（产品闭环要求）
- 本地启动测试服务与目标服务。
- 用户在目标服务 IDE 里用 LLM 生成改动摘要文档（适配 Agent 理解），并放入指定目录（可选：上传入口）。
- Agent 读取改动文档，结合目标服务组件代码生成完整测试方案/用例。
- 方案支持自然语言调整，并输出清晰易懂的版本供确认。
- 确认后执行测试，需在浏览器中可视化展示（自动打开 Chrome 执行，类似 Antigravity）。
- 输出最终结论（Markdown），便于回到目标服务 IDE 由 LLM 理解与调整。

### 产品闭环判定
 - 当前：功能闭环已完成；产品闭环已具备可用版本，仍需验证稳定性与一致性。
 - 待验证：
   - WS 连接稳定性（断连重试/异常关闭/手动关闭场景）。
   - LLM 输出一致性（中文模板、结论状态识别）。
   - 执行可靠性（Agent 可视化执行是否持续稳定）。
   - 目标服务变更文档质量对 Plan 生成效果的影响。

## 六、核心定位（2026-01-13 明确）

> **我们是一次性执行的测试 Agent**，与 `agent-browser` 高度契合。
> 
> - ✅ 执行测试，给出结论
> - ✅ 问题由用户去目标服务解决
> - ❌ 暂不需要 Postmortem 知识库
> - ⏳ Stagehand 语义化、Browser Subagent 待评估

