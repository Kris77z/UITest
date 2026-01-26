# LLM 驱动的可视化 Web UI/UX 测试 Agent 方案

> 目标：构建一个 **类似 Google Antigravity IDE 的可视化 Agent**，用于 **本地 Web UI/UX 测试**。系统具备：
>
> * 代码库感知（code-aware）
> * 人在回路（Human-in-the-loop）的测试方案编辑
> * 浏览器内可视化执行（看到鼠标、滚动、点击）
> * 基于结果的自动补测与完善

---

## 1. 总体愿景

该系统不是“自动写 Playwright 脚本”，而是：

> **把 Web 应用变成一个 LLM 可理解、可操作、可解释的交互环境**。

用户只需：

* 用自然语言描述测试目标
* 观察 Agent 在浏览器中的真实操作
* 通过自然语言或 UI 微调测试方案

Agent 将：

* 理解代码结构
* 生成结构化测试计划（Plan）
* 在可视浏览器中执行
* 收集证据并评估 UI/UX 质量

---

## 2. 核心流程（最小闭环）

1. 用户在前端点击按钮或输入：**测试目标**
2. Agent 扫描前端代码库（本地）并生成结构化索引
3. LLM 基于索引 + 用户目标生成 **测试方案 Plan**
4. 前端展示 Plan，用户用自然语言或 UI 编辑调整
5. Runner 启动 **headful 浏览器**，展示 Agent 操作过程
6. 每一步记录证据并做断言
7. 失败时：

   * LLM 基于证据与上下文生成补救 Plan（Patch）
   * 或结束并输出报告

---

## 3. 系统架构（逻辑分层）

```
┌──────────────┐
│   Frontend   │  ← Plan 编辑 / 控制 / 可视反馈
└──────┬───────┘
       │
┌──────▼───────┐
│  Agent Core  │  ← 状态机 / Plan 管理 / Patch
└──────┬───────┘
       │
┌──────▼──────────────┐
│ Browser Runner       │  ← Playwright (headful)
│ - mouse / keyboard   │
│ - overlay cursor     │
│ - recorder           │
└──────┬──────────────┘
       │
┌──────▼───────┐
│  Chromium    │
│  + Overlay   │  ← 虚拟指针 / 高亮 / Step 文案
└──────────────┘
```

---

## 4. 可视化执行（像 Antigravity 一样）

### 4.1 Headful 浏览器

* Playwright：`headless: false`
* 启用慢动作 / 分步鼠标移动

```ts
await page.mouse.move(x, y, { steps: 20 })
await page.mouse.down()
await page.mouse.up()
```

### 4.2 Overlay 虚拟指针（强烈推荐）

目的：

* 用户能“看懂 AI 在做什么”
* 调试失败步骤
* 对齐 Agent 意图

实现：

* 页面注入 `fixed` 层（div / canvas）
* 同步显示：

  * 当前 Step 描述
  * 高亮目标元素
  * 虚拟鼠标位置

---

## 5. 代码库感知（Code-aware 的关键）

⚠️ **不要把整个代码库直接喂给 LLM**。

### 5.1 需要生成的结构化索引

#### 1) Route Map

* 路由 → 页面文件
* 参数 / 鉴权 / 布局信息（可选）

#### 2) Component Catalog

* 组件名
* props
* 关键交互点（按钮 / 输入）

#### 3) Selector Hints

* `data-testid`
* `aria-label`
* role / 文本

#### 4) Page Surface Map

* 页面包含的主要组件（粗粒度）
* 可推断的用户路径

> LLM 使用的是 **地图（Index）**，不是 **源码（Source）**。

### 5.2 Git 变更感知（智能聚焦）

> **已实现能力**: 利用 `git diff` 实时感知目标服务的代码变更。

1. **自动检测**: Agent 启动时通过 `git diff` 获取目标项目（Target Service）的未提交/新提交变更。
2. **范围聚焦**: 在前端直观展示变更文件列表（如 `src/components/LoginForm.tsx`）。
3. **敏捷反馈**: 辅助 Agent 将测试计划聚焦于受影响的页面和组件，避免全量回归，极大提升测试效率。

---

## 6. 测试方案（Plan DSL）设计

Plan 是系统的“中间语言”，必须：

* 强约束
* 可 diff / patch
* 可解释

### 6.1 示例 Plan

```json
{
  "suite": "Login UX smoke",
  "baseUrl": "http://localhost:5173",
  "steps": [
    { "op": "goto", "url": "/login" },

    { "op": "expect", "type": "visible",
      "target": { "role": "heading", "name": "Login" } },

    { "op": "type", "target": { "testId": "email" }, "text": "user@example.com" },
    { "op": "type", "target": { "testId": "password" }, "text": "wrong-pass" },

    { "op": "click",
      "target": { "role": "button", "name": "Sign in" } },

    { "op": "expect", "type": "visible",
      "target": { "text": "Invalid password" } },

    { "op": "ux_check", "type": "a11y_basic", "scope": "page" }
  ]
}
```

### 6.2 定位优先级（稳定性关键）

1. `data-testid`
2. `aria-label` / role + name
3. 文本匹配
4. CSS / XPath（最后手段）

---

## 7. Runner（执行器）设计原则

### 7.1 每一步都要：

* 前置等待（可见 / 可点击）
* 执行动作（人类化）
* 立即取证

### 7.2 证据类型

* Screenshot（带高亮）
* Video / Trace
* Console logs
* Network errors
* 当前 URL

### 7.3 失败分类（供 LLM 使用）

* ElementNotFound
* ElementCovered
* ClickNoEffect
* AssertionFailed
* Timeout

---

## 8. Plan 的自然语言修改（Patch 模型）

用户不直接改 JSON，而是：

> “在点击登录按钮前，检查它是否 disabled”

LLM 输出 **Patch**：

```json
{
  "patch": [
    {
      "op": "insert_before",
      "stepIndex": 4,
      "step": {
        "op": "expect",
        "type": "disabled",
        "target": { "testId": "login-submit" }
      }
    }
  ]
}
```

前端可：

* 高亮差异
* 支持撤销 / 重做

---

## 9. UI/UX 测试能力（区别于普通 E2E）

### 9.1 自动化友好的 UX 检查

* a11y 基础（role / label / tab 顺序）
* 错误提示是否明确
* 空状态 / loading 状态
* 文案一致性
* 禁用态 / hover 态

### 9.2 半自动（LLM 辅助）

* LLM 读取证据（截图 + 文本）
* 输出 heuristic UX 问题 + 解释

---

## 10. 代码库反向改进（加分项）

当 Runner 因 selector 不稳定失败：

* Agent 定位到对应组件源码
* 建议添加 `data-testid` / `aria-label`
* 生成 diff / patch（本地展示即可）

这是：**测试 + 可维护性改进 Agent** 的核心亮点。

---

## 11. MVP 实现顺序（强烈建议）

1. Playwright headful + overlay 指针
2. 固定 Plan 手写执行
3. Plan UI 展示 + 编辑
4. LLM 生成 Plan（基于索引）
5. LLM Patch（自然语言改计划）
6. 失败补救 / UX checks

---

## 12. 两个决定成败的工程约定

1. **组件中普及 `data-testid`**
2. **页面语义化（aria / role）**

否则 Agent 会陷入 selector 地狱。

---

## 13. 一句话总结

> **这不是“自动化测试工具”，而是一个：
> 能理解代码、能操作 UI、能被人类理解的交互式测试 Agent。**

它的价值不在“跑得多快”，而在：

* 可视
* 可控
* 可解释
* 可进化

 四、下一步建议
1) 失败补救增强：基于错误类型生成更精准的补救 Plan 或 selector 改进 patch。
2) 主线明确：以 **LLM Plan闭环** 为主，以 `browser-use` Agent 为演示/探索模式。LLM Plan闭环链路为：需求输入 → LLM 生成 Plan DSL → Plan 编辑/保存 → headful 可视化执行（overlay + 虚拟指针）→ 失败分类/补救建议/patch → 一键应用 patch → 重新执行。
3) Phase 2（证据 & 可解释）：统一 `PlanRunResult` 作为闭环“事实来源”，保证每一步都落证据（screenshotPath/URL/title/错误类型/补救建议/patch 建议）。扩充错误分类（覆盖更多 Playwright 常见报错）与 remediation/patch 的质量，让失败可复盘、可被 LLM 二次利用。
4) Phase 3（自动补救闭环）：基于 runner 失败结果（errorType + failingStep + screenshots + selector hints + 当前 URL/title），调用 LLM 输出结构化 `PlanPatch`（insert_before/insert_after/replace/delete）。在 Plan Editor 中展示 diff，支持“一键应用 + 重新执行”，直到通过或输出最终报告（含失败原因与建议改造点）。
5) 索引质量提升：扩展 `llm_index` 从 `llm-docs/pages` 扩到 `llm-docs/components`、`llm-docs/flows`，抽取更丰富的 selector hints（data-testid/role/label/文案/页面关键区域），提升 LLM 生成 Plan 的稳定性，减少 selector 地狱。
6) 资产沉淀：把“通过的 Plan”沉淀为样例库（按业务域/场景标签），形成可复用的回归集合；可选：自动生成对应的 `ui-tests/tests/generated/*.spec.ts` 作为 CI 回归入口（Plan 仍作为可编辑源）。
---

## 14. 下一步建议（2026-01-13 更新）

> **核心定位明确**
> 
> 我们是**一次性执行的测试 Agent**，与 `agent-browser` 高度契合：
> - ✅ 执行测试，给出结论
> - ✅ 问题由用户去目标服务解决
> - ❌ 暂不需要 Postmortem 知识库
> - ⏳ Stagehand 语义化、Browser Subagent 待评估

### 阶段 1: 验证 Tool-Based Retrieval (P0) ⭐ 当前

已完成 `agent-service/tools/retrieval_tools.py` 实现，含以下工具：
- `get_page_ui_details(route)`: 获取页面 testids/aria-labels/roles
- `get_file_content(path)`: 读取源码文件
- `list_page_files(route)`: 列出页面关联文件

待验证：
- [ ] LLM 是否主动调用工具
- [ ] Token 节省效果（预期 90%+）
- [ ] 工具循环正常工作

### 阶段 2: 融合 Accessibility Tree + Ref Protocol (P1)

参考 `agent-browser` 项目的 Snapshot 机制：
- [ ] 添加 `get_page_snapshot()` 工具
- [ ] 使用 Playwright `ariaSnapshot` 生成语义树
- [ ] 实现 RefMap（Ref ID → 语义化 Locator）

### 阶段 3: 浏览器测试与演示 (P1)

- [ ] 实际运行测试，验证完整流程
- [ ] 优化 HUD Overlay 显示
- [ ] 验证 Ghost Cursor 动画效果

### 待评估（后续迭代）

| 功能 | 来源 | 优先级 | 备注 |
|------|------|--------|------|
| Stagehand 语义化动作 | mcp-server-browserbase | P2 | 需引入依赖 |
| Browser Subagent 架构 | reverse-engineering-antigravity | P2 | 增加复杂度 |
| Postmortem 知识库 | - | ❌ | 当前不需要 |

---

**参考文档**:
- `docs/agent_browser_analysis_and_integration.md` - agent-browser 集成分析
- `docs/browser_agent_ux_upgrade_plan.md` - Browser Agent UX 升级方案
- `docs/large_project_support_issues.md` - 大项目支持与 Token 优化
