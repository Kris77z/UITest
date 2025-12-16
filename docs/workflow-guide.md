# AI Native 自动化测试新手指南

这份指南将带你从零开始，使用我们的 AI 辅助测试框架（Playwright + Testla Screenplay）来编写和运行自动化测试。

你不需要是代码专家，只要会描述业务流程，AI 就能帮你完成大部分工作。

---

## 1. 准备工作

### 1.1 环境配置
确保你的电脑上安装了 Node.js (推荐 v18+)。在项目根目录运行：

```bash
cd ui-tests
npm install
npx playwright install
```

### 1.2 配置目标网站
测试需要知道去哪里测。
1.  复制 `.env.example` (如果没有就新建一个 `.env` 文件)。
2.  填入测试网站的地址：
    ```env
    BASE_URL=https://你的测试环境地址.com
    ```

---

## 2. 怎么写测试？（AI 辅助流程）

核心逻辑是：**你用自然语言描述 → AI 生成代码 → 你运行确认。**

### 第一步：检查已有能力
在开始前，先看看 `docs/tasks-catalog.md`。这里列出了我们已经造好的“积木”（Tasks），比如登录、填表单、检查弹窗等。如果能复用，就不用让 AI 重新写。

### 第二步：告诉 AI 你要测什么
打开你的 AI 助手（Cursor Chat），输入类似的指令：

> **Prompt 示例：**
> "我要测一个新场景：用户在首页点击‘联系我们’按钮，弹出一个模态框，用户填写姓名和邮箱后点击提交，然后验证出现了‘提交成功’的提示。
> 请参考 `docs/tasks-catalog.md`，复用已有的 Task，没有的就新建。请使用 Screenplay 模式。"

### 第三步：AI 生成代码
AI 会帮你生成两类文件：
1.  **Tasks (`src/tasks/`)**: 具体的动作细节（比如怎么找输入框、怎么点按钮）。
2.  **Spec (`tests/`)**: 测试流程剧本（比如先登录，再填表，最后断言）。

### 第四步：人工微调 (关键！)
AI 猜的选择器（Selectors）可能不准。你需要做的是：
1.  打开目标网页，右键点击你要操作的元素 -> "检查" (Inspect)。
2.  找有没有 `data-testid` 属性。
3.  如果没有，找唯一的 `id` 或 `class`。
4.  把 AI 生成代码里的 `TODO` 或占位选择器替换成真的。

    *Before:*
    ```typescript
    private static SUBMIT_BTN = '[data-testid="submit-placeholder"]'; // TODO
    ```
    *After:*
    ```typescript
    private static SUBMIT_BTN = '#real-submit-button';
    ```

---

## 3. 怎么运行测试？

我们在 `package.json` 里封装好了常用命令：

### 3.1 跑冒烟测试 (最常用)
只跑核心功能（打了 `@smoke` 标签的用例），速度快，适合改完代码自测。
```bash
npm run test:smoke
```

### 3.2 跑全量测试
下班前或者发版前跑，覆盖所有场景。
```bash
npm run test:full
```

### 3.3 跑可访问性检查 (Axe)
检查网页有没有明显的无障碍问题（比如颜色对比度不够、缺少标签）。
```bash
npm run test:axe
```

### 3.4 跑视觉对比测试
检查页面长相有没有意外变动（像素级对比）。
*注意：第一次跑会失败并生成基线截图，确认无误后再次运行即可比对。*
```bash
npm run test:visual
```

---

## 4. 测试挂了怎么办？

如果控制台飘红了，别慌，我们有调试神器。

1.  **看报告**：运行完会自动生成 HTML 报告。
    ```bash
    npx playwright show-report
    ```
    在报告里，你可以看到报错的步骤、截图，甚至还有当时的页面快照（Trace）。

2.  **看 Trace (录像)**
    报告里的 Trace 就像行车记录仪，能回放测试执行时的每一步 DOM 变化和网络请求。这是找 Bug 最快的方法。

3.  **调试模式**
    如果你想一步步跟着跑，可以用 UI 模式启动：
    ```bash
    npx playwright test --ui
    ```

---

## 5. 最佳实践口诀

*   **多复用，少造轮子**：先看 Catalog 有没有现成的 Task。
*   **ID 优先**：选元素优先用 `data-testid`，其次是文本内容，尽量别用复杂的 CSS 路径。
*   **显式等待**：不要写死 `sleep(5000)`，要用 `Wait.forSelector(...)` 等待元素出现。
*   **原子化**：一个 Task 只做一件事（比如“登录”是一个 Task，“加购物车”是另一个），方便拼接。

