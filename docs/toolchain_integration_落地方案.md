# 工具链集成落地方案：Storybook + Axe-core（BrowserWing 暂不纳入）

> **背景**：基于《Llm 驱动的可视化测试 Agent 方案》与《UI Surface Mapping 方案》，当前执行层统一使用 **Playwright**；BrowserWing 集成暂缓，待有跨端 MCP/Skill 录制需求时再启用。Storybook 与 Axe-core 继续推进以提升覆盖与可访问性。

---

## 1. 总体集成架构

我们将工具整合进原有的三层架构中（Plan -> Agent -> Runner），执行层默认 **Playwright**；BrowserWing 暂不接入。

```mermaid
graph TD
    User[用户/Git Diff] -->|1. 触发| AgentCore
    
    subgraph "Knowledge Layer (Code-aware)"
        Idx[LLM Index]
        SB[Storybook Adapter] -->|提取 Stories| Idx
        Diff[Git Diff Analysis] -->|映射受影响组件| SB
    end
    
    subgraph "Execution Layer (Runner)"
        AgentCore -->|2. 发送 Plan/指令| BW[Executor (参考 BrowserWing)]
        BW -->|MCP/HTTP| PW[Playwright Instance]
        
        PW -->|3. 原子化测试| Story[Storybook Page]
        PW -->|3. 端到端测试| App[App Page]
    end
    
    subgraph "Inspection Layer (Quality)"
        PW -->|4. 注入检测| Axe[Axe-core Engine]
        Axe -->|5. 结构化报告| AgentCore
    end
```

### 核心价值矩阵

| 工具项目 | 集成位置 | 解决核心问题 | 落地关键词 |
| :--- | :--- | :--- | :--- |
| **BrowserWing** | **Runner 层（暂不启用）** | 当前不接入；未来若需要 MCP/远程执行/Skill 录制导出再启用。 | - |
| **Storybook** | **Knowledge 层** | 解决“组件独立测试难”的问题。提供干净、无干扰的**原子测试环境**。 | Component-to-Story 映射, 独立回归 |
| **Axe-core** | **Inspection 层** | 提供**确定性**的 UX/A11y 质量标准，不依赖 LLM“由着性子”判断。 | 自动化审计, 无障碍标准 |

---

## 2. 模块一：Runner（保持 Playwright）

当前执行层保持 Playwright，不引入 BrowserWing。后续如有跨端/MCP/Skill 需求，再单独评估 BrowserWing 适配。

---

## 3. 模块二：原子化测试 (Storybook 集成)

**目标**：当 Git Diff 仅修改了底层 UI 组件（如 `Button.tsx`）时，**不要跑全量 E2E**，而是直接测对应的 Story。

### 落地逻辑

1.  **建立映射 (Map)**
    *   解析 `.storybook/main.js` 或扫描 `*.stories.tsx` 文件。
    *   构建映射表：`Component File Path` -> `Story ID / URL`。
    *   *示例*：`src/components/Button.tsx` -> `http://localhost:6006/?path=/story/example-button--primary`

2.  **流程集成 (Workflow)**
    *   **Input**: `git diff` 显示 `Button.tsx` 变更。
    *   **Surface Mapping**: 发现该组件关联了 Story。
    *   **Agent Decision**: 优先生成针对该 Story URL 的测试 Plan，而不是去 App 首页。
    *   **Benefit**: 页面无干扰，加载快，无需鉴权，直接测组件交互。

3.  **落地动作**
    *   在 `retrieval_tools.py` 中增加 `get_story_url(component_path)` 工具。
    *   LLM Prompt 增加策略：*"If target is a component and has stories, test stories first."*

### 3.1 分支策略：若目标服务缺失 Storybook

**现状**：很多存量项目或中小型项目没有维护 Storybook。此时无法进行隔离的组件级测试。

**降级方案 (Fallback)**：**基于依赖图的反向页面追踪 (Page-Level Testing via Dependency Graph)**。

1.  **依赖反查 (Reverse Lookup)**
    *   **原理**：利用 `skott` 或 `dependency-cruiser` (在 *UI Surface Mapping* 方案中提及) 生成项目依赖图。
    *   **流程**：
        1.  `Git Diff` 发现 `PrimaryButton.tsx` 变更。
        2.  **Query Graph**: 谁引用了它？ -> 发现 `LoginForm.tsx`, `ConfirmModal.tsx`。
        3.  **Trace up**: 继续向上追溯，直到找到 **Page Entry** (如 `app/login/page.tsx` -> `/login`)。
    
2.  **智能选页 (Smart Selection)**
    *   如果一个组件被 50 个页面引用，全测一遍成本太高。
    *   **优先级策略**：
        *   **路径最短原则**：优先选 URL 深度浅的（如 `/login` 优于 `/dashboard/settings/profile`）。
        *   **无鉴权优先**：优先选 Public 页面（减少登录态不稳定的干扰）。
        *   **核心链路优先**：根据业务标记（如果有）选择 P0 页面。

3.  **上下文注入**
    *   Agent 此时生成的 Plan 必须更加聚焦：“虽然我在访问 `/login` 页面，但我的测试重点是**那个蓝色的登录按钮**（因为它是 `PrimaryButton` 的实例），而不是登录功能本身。”

### 3.2 数据产物与索引持久化

*   `Component -> Story` 映射落盘为 `llm_index/story_map.json`（或类似路径），供 Surface Mapping 和 LLM 检索复用。
*   对 Storybook 缺失的组件，记录空映射，避免每次重新扫描；定期（CI）重建映射。
*   Storybook 启动方式规范：CI 场景优先 `build-storybook` + `npx http-server` 静态服务，避免动态数据依赖；本地可用 `storybook dev`。
*   当前状态：目标项目无 `.storybook`/`*.stories.*`，`llm_index/story_map.json` 已标记 `storybook_missing` 并提示依赖图降级策略。

---

## 4. 模块三：自动化 UX 守门 (Axe-core 集成)

**目标**：将 UX 检查从“玄学”变为“科学”，自动化发现 50%+ 的可访问性问题。

### 落地逻辑

1.  **工具封装**
    *   不要让 LLM 去看截图判断对比度（不仅费 Token 还不准）。
    *   封装 `check_accessibility` 工具，底层调用 `axe-core`。

2.  **运行时注入**
    *   在 Playwright 中：
        ```python
        # 伪代码
        async def check_a11y(page):
            await page.add_script_tag(path="axe.min.js")
            results = await page.evaluate("axe.run()")
            return filter_critical_violations(results)
        ```
    
3.  **结果处理**
    *   **Critical/Serious**: 直接标记测试失败，反馈给开发者。
    *   **Minor**: 作为“建议”附在测试报告中。

4.  **落地动作**
    *   下载 `axe-core` 脚本放入 `agent-service/resources/`。
    *   在 Runner 的 `ux_check` 指令中集成该逻辑。

### 4.1 检测策略与治理

*   **Severity 门槛**：Critical/Serious 阻断；Moderate/Minor 仅告警。
*   **Allowlist**：支持按规则 ID/selector/URL 段落白名单，降低噪音。
*   **去重与频次**：同一 Surface 仅执行一次 axe；若页面内多 iframe，选择主内容或可配置列表。
*   **结果落盘格式**：与 `PlanRunResult` 对齐（route、screenshotPath、violations[ruleId, selector, impact, description]），便于报告聚合。
*   当前状态：`axe.min.js` 已从依赖复制到 `agent-service/resources/axe.min.js`，可直接注入 Runner；`ui-tests/tests/axe.spec.ts` 可作冒烟。

---

## 5. 综合落地路线图 (Roadmap)

### Phase 0: 启动检查 (今天)
1.  **Playwright 环境确认**: 确保本地 Chromium/Chrome 可 `headful` 启动。
2.  **Storybook 检测**: 在目标项目跑一次 Story 扫描（存在/缺失两种情况均记录）。
3.  **Axe-core 脚本下载**: 确保 `agent-service/resources/axe.min.js` 存在且可读。

### Phase 1: 核心能力补全 ✅ 已完成 (2026-01-23)

1.  ✅ **Axe-core 激活**
    *   `retrieval_tools.py` → `run_axe_check()` 工具封装完成
    *   `axe.min.js` 位于 `agent-service/resources/`，本地注入无 CDN 依赖
    *   `verify_axe_tool.py` 冒烟测试成功，检测到 2 violations
    *   `prompts.py` 已更新，明确禁止 Agent 自行 CDN 注入

2.  ✅ **Dependency Mapping (降级策略 & 增强)**
    *   `git_tools.py` 新增:
        *   `build_dependency_graph()` - 扫描 import 语句，构建依赖图
        *   `get_affected_pages_from_components()` - 组件变更 → 受影响页面
        *   `_resolve_import_path()` - 支持 `@/` 别名和相对路径解析
    *   `routes/git.py` 已集成: `/api/git-changes` 自动返回:
        *   `affected_routes` - 合并路径推断 + 组件依赖分析
        *   `component_page_map` - 组件 → 页面映射详情
    *   端到端验证: 修改 `Button.tsx` → 自动关联 `/` 和 `/dashboard`

3.  ✅ **Storybook Integration (组件级测试)**
    *   `storybook_tools.py`: 实现 `generate_story_map` 扫描器，支持 Component → Story URL 映射。
    *   `retrieval_tools.py`:
        *   集成 `initialize_context_store` 自动预热 Story map。
        *   新增 `get_story_url` 工具供 Agent 查询。
    *   `verify_storybook_tool.py`: 验证脚本通过，成功从 `Button.stories.tsx` 生成链接。

### Phase 2: 体验优化 ✅ (2026-01-23)
1.  **Overlay 动效**: 优化 Agent 思考/执行时的页面 HUD 效果（让用户知道 Agent 没卡死）。(部分完成)
2.  ✅ **报告结构化**: 
    *   **Side-effect 采集**: 实现 `Observer` 模式，`retrieval_tools.py` 自动将 Axe 结果注入 `BrowserContext`。
    *   **Artifacts 扩展**: `ExecutionRecord` 新增 `accessibility` 字段存储结构化违规数据。
    *   **渲染引擎**: `walkthrough.md` 自动生成 **"♿️ 无障碍审计报告"** 章节，含统计表格与详情。

### Phase 3: 深度集成 (长期)
1.  **Component Regression**: 实现基于 `Component -> Page` 映射的自动回归测试（改组件测页面）。
2.  **Visual Diff**: 引入视觉回归测试（Visual Regression），对比 Storybook 截图变化。

---

## 6. 预期效果示例

**场景**：开发者修改了 `PrimaryButton` 的背景色。

1.  **Agent 启动**：检测到 `PrimaryButton.tsx` 变更。
2.  **策略选择**：发现存在 `PrimaryButton.stories.tsx`。
3.  **原子执行**：Runner 直接访问 `http://localhost:6006/.../primary`。
4.  **Axe 检查**：调用 `axe.run()`，发现新背景色与白色文字对比度不足 (Ratio < 4.5)。
5.  **报告生成**：
    *   ✅ 功能点击正常。
    *   ❌ **UX 缺陷**：对比度违规（WCAG AA 标准）。
    *   💡 **建议**：将背景色加深至 `#0056b3`。

这意味着 Agent 不仅能测“通没通”，还能测“好不好”，且速度极快。
