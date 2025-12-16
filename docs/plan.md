这是一个为你定制的 **AI Native Web 测试实施方案（MVP 版）**。

这套方案的核心逻辑是：**“以自然语言为输入，以结构化代码（Screenplay）为中间层，以 Playwright 为执行层”。**

这套方案不绑定 Cursor，适用于任何支持上下文理解和 Chat 功能的 AI IDE（如 VS Code + Copilot/Cline, Windsurf, JetBrains AI 等）。

---

### 1. 核心架构图

```mermaid
graph TD
    A[👨‍💻 开发者/测试人员] -->|自然语言指令| B(🧠 AI IDE / LLM)
    B -->|读取规则 & 现有组件| C{上下文 Context}
    C -->|分析意图| D[📝 生成 Screenplay 代码]
    D -->|调用| E[📚 Testla/Action 库]
    E -->|执行| F[🎭 Playwright]
    F -->|操作| G[🌐 浏览器 Web 应用]
    
    subgraph "AI 知识库 (RAG/Context)"
    R1[.cursorrules / System Prompt]
    R2[现有的 Task & Page definitions]
    end
    
    C -.-> R1
    C -.-> R2
```

### 2. 技术栈选型 (MVP)

*   **语言**: TypeScript (类型系统对 AI 补全极其友好，能大幅减少错误)。
*   **执行引擎**: Playwright (目前最快、最稳定的 Web 自动化工具)。
*   **架构模式**: Testla Screenplay (或者你自己封装的类 Screenplay 结构)。
*   **AI 交互**: 任意 AI IDE (Cursor, Windsurf, VS Code + Cline 插件)。

---

### 3. 实施步骤详解

#### 第一步：基础设施搭建 (The Skeleton)
不要让 AI 从零开始瞎写，我们要提供一个“模具”。

1.  初始化项目：
    ```bash
    npm init playwright@latest
    npm install @testla/screenplay-playwright
    ```
2.  **关键：建立目录结构**。AI 需要清晰的结构来模仿。
    ```text
    tests/
      └── login.spec.ts       # 测试用例
    src/
      ├── abilities/          # 能力 (BrowseTheWeb)
      ├── tasks/              # 组合任务 (Login, NavigateToCart)
      ├── actions/            # 原子动作 (Click, Fill - Testla自带，可扩展)
      └── questions/          # 断言/查询 (ElementStatus, Text)
    ```

#### 第二步：上下文工程 (The Brain's Manual)
这是 AI Native 的灵魂。你需要告诉 AI 怎么写代码。

在项目根目录创建一个 Prompt 文件（例如 `.cursorrules`，或者在其他 IDE 里作为 System Prompt 粘贴）：

> **System Prompt (规则设定):**
>
> 你是一个 Playwright 自动化测试专家。
> 1.  **架构模式**：必须使用 **Screenplay Pattern** (`@testla/screenplay-playwright`)。严禁使用原生的 `page.click()` 或 `page.fill()`。
> 2.  **代码风格**：
>     - 使用 `Actor` 来执行动作。
>     - 所有的交互动作必须封装在 `src/tasks` 下的 Task 类中。
>     - 所有的页面选择器（Selectors）必须在 Task 内部定义，不要暴露在测试文件（spec）中。
> 3.  **流程**：
>     - 当我描述一个测试场景时，先检查 `src/tasks` 里有没有现成的 Task。
>     - 如果有，直接复用。
>     - 如果没有，先生成 Task 代码，再生成 Test Spec 代码。
> 4.  **示例**：
>     (这里粘贴一段标准的 Testla 登录代码作为 Few-Shot Example)

#### 第三步：预埋基础组件 (The Seeds)
为了让 AI 跑起来，你至少需要手动（或让 AI 辅助）写好 **1 个** 完整的流程，比如“登录”。

*   `src/tasks/Login.ts`:
    ```typescript
    import { Task, Actor } from '@testla/screenplay';
    import { Click, Fill } from '@testla/screenplay-playwright/web';

    export class Login extends Task {
        // 定义选择器，AI 会学习这种把 Locator 放在类里的做法
        private static USERNAME_FIELD = '#user-name';
        private static PASSWORD_FIELD = '#password';
        private static LOGIN_BUTTON = '#login-button';

        private constructor(private user: string, private pass: string) { super(); }

        public static with(user: string, pass: string) {
            return new Login(user, pass);
        }

        public async performAs(actor: Actor): Promise<void> {
            return actor.attemptsTo(
                Fill.in(Login.USERNAME_FIELD, this.user),
                Fill.in(Login.PASSWORD_FIELD, this.pass),
                Click.on(Login.LOGIN_BUTTON)
            );
        }
    }
    ```

---

### 4. 实际工作流演示 (Workflow)

现在环境搭好了，我们看看在 IDE 里怎么操作：

**场景：我想测试“把商品加入购物车”。**

1.  **开发者在 Chat 面板输入**：
    > “我要测试一个流程：用户登录后，点击第一个商品（Sauce Labs Backpack），进入详情页，点击‘Add to cart’，然后验证购物车图标上的数字变成了 1。”

2.  **AI 的思考过程 (Internal Monologue)**：
    *   *读取规则*：必须用 Screenplay。
    *   *检索上下文*：发现 `Login` Task 已经有了。
    *   *缺少的组件*：缺少 `SelectProduct`, `AddToCart`, `VerifyCartCount` 这些 Task。
    *   *规划*：先创建缺失的 Task，再写 Spec。

3.  **AI 生成代码 (Output)**：

    *   *文件 1: `src/tasks/SelectProduct.ts` (AI 自动生成)*
    *   *文件 2: `src/tasks/AddToCart.ts` (AI 自动生成)*
    *   *文件 3: `tests/shopping.spec.ts` (AI 自动生成)*:
        ```typescript
        test('Add product to cart', async ({ page }) => {
            const user = Actor.named('Standard User').can(BrowseTheWeb.using(page));
            
            await user.attemptsTo(
                Navigate.to('https://www.saucedemo.com/'),
                Login.with('standard_user', 'secret_sauce'), // 复用了现有的
                SelectProduct.named('Sauce Labs Backpack'),  // 新生成的
                AddToCart.click(),                           // 新生成的
            );
            
            // 验证
            await user.asks(
                Element.toBeVisible('.shopping_cart_badge'),
                Text.of('.shopping_cart_badge').equals('1')
            );
        });
        ```

4.  **人工微调**：
    你只需要检查 AI 生成的选择器（Selector）对不对。如果不对，让 AI 利用 Playwright 的 `Codegen` 或者截图识别来修正。

---

### 5. 进阶：如何更 AI Native？ (Future Steps)

当 MVP 跑通后，你可以引入更高级的 AI 能力：

1.  **自愈能力 (Self-Healing)**:
    在 `catch` 块中捕获 Playwright 的错误，将报错信息 + 页面 HTML 片段自动发回给 AI IDE 的 API，让它返回修复建议。

2.  **视觉辅助 (Vision)**:
    如果是 Cursor/GPT-4o，你可以直接把设计稿或者页面截图拖进 Chat，说：“帮我写一个 Task 来验证这个页面是否符合设计图。” AI 会生成基于布局和样式的断言代码。

### 总结

这套方案的精髓在于：**用 Screenplay 模式约束 AI 的发散性，用 Playwright 保证执行的稳定性，用 AI IDE 消除编写样板代码的痛苦。**

你不需要是一个自动化测试专家，你只需要是一个“指挥官”，告诉 AI 意图，它负责填补战术细节。