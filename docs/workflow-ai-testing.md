# AI 辅助前端测试：最佳实践工作流

本文档定义了“开发-测试”协同的最佳实践，旨在利用 AI 的代码理解能力，实现“白盒级”的精准测试自动化。

## 1. 核心理念

**"代码即规格 (Code as Spec)"**

传统的自动化测试往往是“黑盒”的（只能猜 DOM 结构）。而在 AI 结对编程模式下，我们将前端源码（组件代码）直接作为输入提供给 AI。AI 能够解析组件的逻辑分支、交互状态和 DOM 结构，从而生成精准、健壮的测试代码。

## 2. 开发者契约 (The Developer Contract)

为了让 AI 生成的测试代码长期稳定，前端开发在编写组件时需遵循以下“举手之劳”：

### ✅ 必须做：添加 `data-testid`
不要依赖样式（Class）或文案（Text）来定位元素。请为交互元素添加唯一标识。

**反例 (脆弱)：**
```jsx
// AI 只能生成类似 span.text-gray-500 的选择器，UI 一改就挂
<button className="submit-btn primary">保存</button>
```

**正例 (健壮)：**
```jsx
// AI 能直接锁定 [data-testid="save-profile-btn"]
<button data-testid="save-profile-btn">保存</button>
```
*注：对于列表项，可以使用动态 ID，如 `data-testid={`user-row-${id}`}`。*

### ℹ️ 建议做：显式状态
如果某个 UI 状态是测试重点（如 Loading 态），确保它在 DOM 上有体现（如 `aria-busy="true"` 或 `data-loading`），方便断言。

## 3. 工作流循环 (The Workflow)

### Step 1: 业务开发 (Dev)
开发者完成组件开发（如 `UserProfile.tsx`）。确保已添加关键的 `data-testid`。

### Step 2: AI 结对生成 (Pairing)
开发者直接在 IDE 对话框中向 AI 发送指令。

**指令模板：**
> @[MyComponent.tsx]
> 这是刚开发完的组件。请基于此代码：
> 1. 分析关键交互点（输入、点击）和校验逻辑。
> 2. 为我生成一个 Screenplay **Task**（封装交互动作，存入 `src/tasks/`）。
> 3. 生成一个 Playwright **Spec**（测试用例，存入 `tests/`），覆盖“成功提交”和“校验失败”场景。

### Step 3: 评审与运行 (Review & Run)
1.  **AI 产出**：AI 会自动生成类似 `src/tasks/UpdateProfile.ts` 和 `tests/profile.spec.ts` 的文件。
2.  **人工评审**：确认断言逻辑是否符合业务预期。
3.  **执行验证**：运行 `npm run test:smoke` 确保通过。

## 4. LLM 文档规范 (Markdown)

为保证“生成 → 展示 → 复用”一致，页面级文档统一放在 `llm-docs/pages/`，组件级放在 `llm-docs/components/`，流程文档放在 `llm-docs/flows/`。

**页面文档模板：**
```md
---
title: "页面名称"
route: "/path"
type: "page"
source: "demo-app/src/app/page.tsx"
primary_flow: "form_submission"
---

# 页面名称

## 目的
一句话说明页面职责与目标。

## 关键元素
- `data-testid="xxx"`: 元素说明

## 表单/交互规则
- 规则 1
- 规则 2

## 预期 UI 状态
- **空闲**：...
- **加载中**：...
- **错误**：...
- **成功**：...

## 建议测试覆盖
- 场景 1
- 场景 2
```

**组件文档模板：**
```md
---
title: "组件名称"
type: "component"
source: "demo-app/src/components/Component.tsx"
---

# 组件名称

## 目的
一句话说明组件职责与用途。

## 关键元素
- `data-testid="xxx"`: 元素说明

## 交互/状态
- 状态 1：触发条件与表现
- 状态 2：触发条件与表现

## 依赖
- 上游数据/属性
- 事件回调
```

**流程文档模板：**
```md
---
title: "流程名称"
type: "flow"
route: "/a -> /b -> /c"
primary_flow: "login_to_dashboard"
---

# 流程名称

## 目标
一句话说明流程目标。

## 步骤
1. 打开 `/a`
2. 填写并提交表单
3. 跳转 `/b`

## 关键断言
- 断言 1
- 断言 2
```

**命名约定：**
- 文件名：`kebab-case`，如 `login.md`、`reset-password.md`。
- 标题：面向用户展示（中文优先）。

## 5. 前端展示约定 (最低实现成本)

前端按目录读取 `llm-docs/` 并渲染 Markdown，默认展示中文内容。

**建议读取路径：**
- 索引：`llm-docs/index.md`
- 页面：`llm-docs/pages/*.md`
- 组件：`llm-docs/components/*.md`
- 流程：`llm-docs/flows/*.md`

**展示建议：**
- 首屏展示 `title` + `route` + `primary_flow`。
- “关键元素 / 规则 / 状态 / 覆盖”分区渲染，便于检索与对照测试。
- 支持点击 `source` 跳转源码（可选）。

**Next.js 读取伪代码（App Router）：**
```ts
import fs from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';

const DOCS_ROOT = path.join(process.cwd(), 'llm-docs');

export async function listLlmDocs() {
  const indexPath = path.join(DOCS_ROOT, 'index.md');
  const indexRaw = await fs.readFile(indexPath, 'utf8');
  const index = matter(indexRaw);
  return { index };
}

export async function readLlmDoc(slug: string) {
  const filePath = path.join(DOCS_ROOT, slug);
  const raw = await fs.readFile(filePath, 'utf8');
  const { data, content } = matter(raw);
  return { data, content };
}
```

## 6. 目录结构映射

这种模式下，Code 与 Test 将形成清晰的映射关系：

| 类型 | 你的代码 (Source) | AI 生成的测试代码 (Target) | 作用 |
| :--- | :--- | :--- | :--- |
| **组件** | `src/components/LoginForm.tsx` | `ui-tests/src/tasks/Login.ts` | **Task**: 封装“去哪里、点什么”的动作细节 |
| **页面/逻辑** | `src/pages/LoginPage.tsx` | `ui-tests/tests/login.spec.ts` | **Spec**: 定义“给什么数据、预期什么结果”的验证逻辑 |

## 7. 常见 Q&A

**Q: 只有 `data-testid` 才能测吗？**
A: 不是。AI 也很擅长用 Accessibility Role（如 `getByRole('button', { name: '提交' })`）来定位，这符合无障碍标准，推荐优先使用。只有在 Role 无法区分时，强制使用 `data-testid`。

**Q: 组件逻辑改了怎么办？**
A: 再次 @修改后的组件，告诉 AI：“组件逻辑变了，请帮我更新对应的 Task 和 Spec。” AI 会自动做 diff 并修复测试。
