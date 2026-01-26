# UI Surface Mapping 落地组合方案

> **目标**：将“程序语义（git diff / AST 变化）”稳定、可解释地映射为“用户可感知的 UI 行为 / 页面影响（UI Surfaces）”，为 LLM 驱动的可视化测试 Agent 提供**聚焦、可控、可复盘**的测试输入。

---

## 1. 背景与问题定义

在 Web UI 测试场景中：

- `git diff` 只能告诉我们**代码改了什么**
- 但测试真正关心的是：

> **这次改动影响了哪些页面？哪些用户行为需要被验证？**

因此需要一个 **UI Surface Mapping 层**，完成以下转换：

```
程序级变更（diff / AST）
  → 组件 / 模块语义变化
    → 页面 / 路由级影响（UI Surface）
      → 测试关注点（Plan 聚焦）
```

---

## 2. 核心概念定义

### 2.1 UI Surface

UI Surface 是“用户可感知、可交互、可验证”的最小测试单元，包括：

- Route（URL 路径，如 `/login`）
- Page（Next.js `app/**/page.tsx`）
- Layout（`layout.tsx`，影响一个 segment）
- 页面内主要交互区域（表单、按钮组、弹窗）

> **UI Surface ≠ 组件**
>
> 组件是实现细节，Surface 是用户感知边界。

---

## 3. 总体落地组合方案（推荐）

```
┌──────────┐
│ git diff │
└────┬─────┘
     ↓
┌──────────────┐
│ AST Semantic │  ← Diffsitter / ts-morph
│ Diff         │
└────┬─────────┘
     ↓
┌──────────────────┐
│ Dependency Graph │  ← skott / dependency-cruiser
│ Impact Analysis  │
└────┬─────────────┘
     ↓
┌────────────────────┐
│ UI Surface Mapping │  ← Route Map / Page Surface Map
└────┬───────────────┘
     ↓
┌────────────────────┐
│ Test Focus Output  │  ← 给 LLM / Plan Generator
└────────────────────┘
```

---

## 4. Step-by-Step 落地方案

### Step 1：获取代码变更（git diff）

输入：
- `base`（如 `origin/main`）
- `head`（如 `HEAD`）

输出：
- changed files 列表
- 行级 diff（供 AST diff 使用）

> ⚠️ 不要直接把文本 diff 交给 LLM。

---

### Step 2：AST 级语义差异分析（程序语义层）

**目的**：从“文本变化”升级到“语义变化”。

推荐工具：
- `diffsitter`（基于 tree-sitter）
- 或 `ts-morph`（TypeScript 项目强烈推荐）

抽取的语义信息示例：

```json
{
  "file": "platform/components/LoginForm.tsx",
  "semanticChanges": [
    {
      "type": "conditional_logic_changed",
      "symbol": "onSubmit",
      "impact": "submit behavior"
    }
  ]
}
```

> 这一层的输出 **不涉及页面/路由**，只描述“代码意思变了什么”。

---

### Step 3：依赖图影响扩散（从模块到页面）

**目的**：回答：

> 改动的模块，最终会影响哪些页面 / 路由？

推荐工具：
- `skott`
- `dependency-cruiser`

做法：
1. 构建 platform 前端的依赖图（import graph）
2. 从 `changedFiles` 作为起点，**反向遍历依赖**
3. 找到所有最终引用它们的：
   - `app/**/page.tsx`
   - `app/**/layout.tsx`

输出示例：

```json
{
  "changedFile": "platform/components/LoginForm.tsx",
  "affectedEntries": [
    "platform/app/login/page.tsx"
  ]
}
```

> 这一步等价于 Nx 的 `affected` 计算，但对象从 project 变成 page/route。

---

### Step 4：UI Surface Mapping（路由级语义）

**目的**：把“受影响 entry file”映射为“用户可感知的 UI Surface”。

#### 4.1 Next.js App Router 映射规则

- `app/**/page.tsx` → 对应一个 route
- `app/**/layout.tsx` → 影响该 segment 下所有 route
- `app/**/route.ts` → 影响同 segment 的 page（API 行为）

示例：

```
platform/app/login/page.tsx
→ route: /login
```

```
platform/app/settings/layout.tsx
→ routes: /settings/*
```

#### 4.2 输出统一的 SurfaceImpactReport

```json
{
  "route": "/login",
  "entry": "platform/app/login/page.tsx",
  "reasons": ["imports LoginForm with behavior change"],
  "risk": "high"
}
```

风险评分建议：
- layout 命中 > page 命中 > component 间接命中
- 行为语义变化 > 样式变化

---

### Step 5：Surface → 测试关注点（给 LLM）

**关键原则**：

> 不让 LLM 直接写测试脚本，而是让它生成“测试关注点”。

示例输入（给 LLM）：

```json
{
  "surface": "/login",
  "changes": ["submit behavior changed"],
  "hints": ["LoginForm", "submit button"]
}
```

示例输出：

```json
{
  "testConcerns": [
    "登录按钮在表单无效时是否禁用",
    "错误提示是否仍然可见"
  ]
}
```

随后再由 Plan Generator 转为 DSL。

---

## 5. 与你现有 Agent 架构的结合点

- `agent-service/tools`：
  - `get_changed_files()`
  - `get_dependency_graph()`
  - `get_affected_surfaces()`（核心）

- `llm_index`：
  - Route Map
  - Page Surface Map
  - Selector Hints（testid / aria / role）

- Runner：
  - 只对 `affectedSurfaces` 执行 Plan
  - headful + overlay + snapshot

---

## 6. 为什么这个方案可控、可解释、可进化

- **可控**：规则在你这，不在 LLM
- **可解释**：每个 surface 都有 reason chain（diff → import → page）
- **可进化**：
  - 可以逐步加入 a11y snapshot diff
  - 可以加入 Jest / unit 测试的 related 信号做交叉验证

---

## 7. 一句话总结

> **UI Surface Mapping 不是“AI 魔法”，而是一套工程化的变更归因系统。**
>
> LLM 的价值在最后一公里：
> 把“受影响的 UI Surface”翻译成“应该被验证的用户行为”。

这正是可视化测试 Agent 的核心壁垒。

---

## 8. 落地 Milestone & 关键节点

- **M0（现状基线）**：已有 git diff 路径推断 + 路由扫描 + UI 元素抽取（testid/aria/role），LLM 通过工具按需取数。
- **M1：语义 Diff MVP（ts-morph 或 diffsitter）**
  - 输出：`semanticChanges`（handler 变更、条件/分支、props/JSX 属性、文案/样式类）。
  - 接入：`utils/git_utils.get_change_hints` 返回语义标签，SSE 展示。
- **M2：依赖图 → 受影响 Entry/Route**
  - 在 platform 生成 `entryImpacts.json`（dependency-cruiser/skott），Python 包装读取。
  - Active Exploration 用依赖图替代路径猜测，得到精准 `affected_routes`。
- **M3：SurfaceImpactReport & 扫描聚焦**
  - 汇总 `{route, entry, reasons, risk}`（语义 diff + 依赖链路）。
  - 扫描/索引只覆盖受影响 surfaces，SSE 输出 reason chain。
- **M4：Plan/Runner 对齐**
  - Plan 生成按 risk/route 排序，只跑受影响 surface。
  - Runner 记录证据并在报告中透出 SurfaceImpactReport。
- **M5：质量与回归**
  - 针对 demo-app/platform 生成回归样例，固化测试。
  - 观察指标：召回率（命中真实受影响页面）、精度（无关页面减少）、生成 token 成本。

### 8.1 当前实现状态（2025-xx-xx）
- AST 语义 diff：已接入轻量版（handler/逻辑/props/文案/样式）；若配置 `DIFFSITTER_BIN`，优先用 diffsitter 输出 AST diff，保留轻量标签作为兜底。
- 依赖回溯：`ts_morph_impact.js`（需本地 node + ts-morph）解析 import 图，支持 tsconfig 路径别名，命中 `app/**/page|layout|route`；失败时回退到正则解析。
- SurfaceImpactReport：在 Plan 生成时汇总 `dependency_impacts + semantic`，输出 `{route, entry, reasons, risk}`，并提供 `execution_order`（高 → 低风险）。
- LLM/Runner：`initial_context` 暴露 `surface_impacts`、`execution_order`，Plan 生成与执行可按风险聚焦。
- 环境配置：在 `agent-service/.env` 设置 `DIFFSITTER_BIN=/绝对路径/diffsitter`，并 `npm install ts-morph` 一次。
- 计划与执行对齐：Plan 流水响应附带 `surface_impacts` / `execution_order`，Runner 按风险/顺序重排场景执行。

### 8.2 近期问题 / 规避指南
- **小模型上下文爆掉**：即便只命中 1 个路由，`initial_context` 仍可能达到 ~45k chars（约 11k+ tokens），触发 8k 模型的 `context_length_exceeded`。
  - 主因：`ui_surface_map` 中的 testids/aria/roles/components 列表过长；`change_summary`（hints/semantic）直接序列化；若存在 diffsitter 输出也会膨胀。
  - 已做：截断 UI 列表（testids/aria/roles 50、components 80），裁剪 `change_summary`（hints 20、files 40、semantic 10、去掉 diffsitter），并打印 `initial_context size` 以观测体积。
  - 建议进一步减重（任选其一）：  
    1) 更狠的截断：testids/aria/roles 20，components 30，semantic 5，每条 changes 10。  
    2) 只保留计数，不传具体值（如 `{testid_count: n}`）。  
    3) 对小模型暂时关闭/瘦身 `UI_CONTEXT_INDEX`，只传受影响路由 + 精简变更摘要；或切换大上下文模型。
- **噪声分支对比**：若 `compare_branch` 用 main 而分支落后，会带入他人改动放大路由数。优先选 `develop`/接近当前分支的基准，避免无关 diff。
