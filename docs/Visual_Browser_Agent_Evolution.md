# Visual Browser Agent 演进方案 (The Evolution to a Pure Browser Agent)

## 1. 背景与愿景 (Background & Vision)

经过早期的探索与 `Light Mode` 的验证，我们发现"基于本地代码静态扫描"的测试生成路径虽然理论完美，但在实际落地中存在显著痛点：
*   **噪音大 (Noise)**：全量代码扫描产生大量无关信息，干扰 LLM 判断。
*   **环境脆弱 (Fragility)**：高度依赖本地开发环境（端口、依赖、编译状态），导致测试稳定性差。
*   **门槛高 (Friction)**：需要配置 Git、本地服务等，阻碍了快速上手。

**新的愿景**：
我们将产品定位从 "IDE 辅助工具" 升级为 **"AI 驱动的浏览器测试智能体 (AI-Powered Browser QA Agent)"**。
它不依赖源码，不依赖本地环境，像一个真实的人类测试员一样，通过 **视觉 (Vision)** 和 **交互 (Interaction)** 来验收 Web 应用。

---

## 2. 核心策略：分层测试架构 (Layered Testing Strategy)

为了解决"自动生成不够精准"的问题，我们采用 **"标准化 + 人工补充"** 的分层策略：

### Layer 1: 标准化通用测试 (Standardized Skill Packs)
*由 Agent 自动执行，无需用户输入 Intent，覆盖 80% 的基线质量需求。*

*   **UI/UX 验收 (Design Audit)**:
    *   自动检测响应式布局断裂 (Layout Thrashing/Overflow)。
    *   检测 404 死链、图片加载失败。
    *   检测 Console 报错与未捕获异常。
    *   多语言环境下的文本溢出检测 (i18n Overflow)。
*   **通用交互 (Common Interactions)**:
    *   表单冒烟：自动识别 Input/Button，验证输入是否可写、按钮是否可点。
    *   导航检查：遍历 Header/Footer 链接，确保路由跳转正常。

### Layer 2: 意图驱动的业务测试 (Intent-Driven Business Logic)
*由用户通过自然语言补充，覆盖 20% 的特定业务逻辑。*

*   **场景举例**:
    *   *"验证购买流程：在这个商品页点击 'Buy Now'，购物车数量应该 +1，且价格总计应为 $99。"*
    *   *"测试权限控制：用普通用户登录，应该看不到 'Admin Settings' 菜单。"*
*   **优势**: 把 LLM 从猜测业务逻辑的泥潭中解放出来，让它专注于执行用户明确指定的逻辑。

---

## 3. 产品形态 (Product Form Factor)

我们将演进为类似 `browser-use` 或 `HyperAgent` 的形态：

*   **Browser-First**: 入口不再是 Git Repo 路径，而是 **Target URL**。
*   **Environment Agnostic**:
    *   **Production**: 线上巡检，竞品分析。
    *   **Staging/Preview**: CI/CD 流程中的预览环境验收。
    *   **Localhost**: 也可以测，但不再是唯一依赖。
*   **执行引擎**:
    *   集成成熟的 **Browser Agent 框架** (如 `browser-use`)，利用其内置的 DOM 感知、视觉识别和操作鲁棒性。
    *   Agent 角色从"代码分析师"转变为"浏览器操作员"。

---

## 4. 架构演进 (Architecture Evolution)

### 决策：Clean Slate (另起炉灶)
鉴于新旧模式在依赖和底层逻辑上的巨大差异，我们决定不修改现有的 `agent-service`，而是新建独立的 **`browser-agent`** 服务。

*   **Rationale**: 避免在旧有代码（AST/Git 扫描逻辑）上增加复杂性，实现依赖隔离。
*   **Separation of Concerns**:
    *   `agent-service`: 专注于 **代码理解 (Code Understanding)**，提供 Git Summary 等辅助信息。
    *   `browser-agent`: 专注于 **视觉执行 (Visual Execution)**，集成 `browser-use` 引擎。

### Current (Transition Phase)
*   **Input**: Test Intent (Text) + Optional Git Summary
*   **Planner**: LLM (Generate Scenarios)
*   **Executor**: Custom Playwright implementation (in `agent-service`)

### Future (Target Microservices)
```mermaid
                   Frontend (UnifiedTestFlow)
                          |
            -----------------------------
            |                           |
    [Mode: Codebase/Light]      [Mode: Browser Agent]
            |                           |
            v                           v
    [agent-service]             [browser-agent] (New Service)
    (Legacy Python App)         (New Python App)
      |-- AST Tools               |-- browser-use Engine
      |-- Git Tools               |-- Action Caching
      |-- Legacy Executor         |-- Standard Skill Packs
```

*   **Orchestrator**: 
    *   自动加载 **Standard Packs**。
    *   解析用户 Intent。
*   **Core Engine (Hybrid Execution)**:
    *   **Level 1: AI-Driven Exploration (browser-use style)**
        *   利用 VLM (Vision Language Model) 实时理解界面。
        *   适用于新功能测试或 UI 发生重大变动的场景。
    *   **Level 2: Deterministic Replay (HyperAgent style)**
        *   **Action Caching**: 将 AI 探索成功的路径录制为 Action Cache (Selectors/XPaths)。
        *   **Regression Testing**: 回归测试时，直接回放 Cache，脱离 LLM，实现**零成本、高速度、高稳定性**的复测。
*   **Output**:
    *   可视化测试报告 (视频回放 + 关键帧截图)。
    *   自然语言总结 (e.g. "购买流程验证通过，但发现 Header 在各级页面有抖动")。

---

## 5. 技术借鉴与融合 (Technical Reference Integration)

我们不重复造轮子，而是集众家之长构建企业级 QA 平台：

| 参考项目 | 借鉴核心能力 | 我们的应用场景 |
| :--- | :--- | :--- |
| **`browser-use`** | **Vision/DOM Hybrid Perception** | 作为底层的**执行引擎 (Executor)**，赋予 Agent "看"和"操作"网页的基础能力，替代手写 Playwright。 |
| **`HyperAgent`** | **Action Caching & Script Export** | **回归测试 (Regression)** 的核心机制。实现 "Run Once (by AI), Replay Forever (by Code)"，解决纯 AI 测试成本高、不稳定的问题。 |
| **`BrowserOS`** | **Privacy & Local Execution** | 未来扩展方向，支持本地模型 (Local LLM) 驱动测试，保障数据隐私。 |

---

## 6. 路线图 (Roadmap)

1.  **Phase 1: Standardization (当前重点)**
    *   构建 `Standard Skill Packs`（UI 检查、死链检查等），固化为无需 Prompt 的标准动作。
2.  **Phase 2: Intent Refining**
    *   优化 Light Mode 的 Prompt，使其能更好地解析复杂的业务逻辑 Intent。
3.  **Phase 3: Engine Migration & Hybrid Architecture**
    *   集成 `browser-use` 替换底层 Playwright 操作。
    *   引入 `HyperAgent` 的 **Action Caching** 机制，构建"录制-回放"的回归测试闭环。

---

## 7. 实施进展 (Implementation Progress)

### ✅ Milestone 1: browser-agent 服务初始化 (2026-01-28)

**已完成**:
1.  **服务目录创建**: `UITest/browser-agent/`
2.  **Python 环境**: Python 3.11 + `browser-use` 0.11.5 依赖安装成功
3.  **Hello World 验证**: Agent 成功执行 "访问百度 -> 搜索 -> 返回标题" 任务

**目录结构**:
```
browser-agent/
├── .env.example       # LLM 配置模板 (复用 agent-service)
├── .venv/             # Python 3.11 虚拟环境
├── main.py            # FastAPI 服务入口 (待启动)
├── pyproject.toml     # 依赖声明
├── README.md          # 使用文档
└── scripts/
    └── hello_world.py # ✅ 已验证通过
```

**Hello World 执行日志**:
```
🎯 Task: 访问 https://www.baidu.com，搜索 'browser-use'，并告诉我搜索结果页面的标题
📍 Step 1: Navigate to https://www.baidu.com ✅
📍 Step 2: Type "browser-use" and click search ✅
📍 Step 3: Wait for results and get title ✅
📄 Final Result: browser-use_百度搜索
✅ Task completed successfully
```

### 🔜 Next Steps
1.  ~~启动 FastAPI 服务~~ ✅
2.  ~~对接前端 UnifiedTestFlow~~ ✅ 已添加 Browser Agent Tab
3.  实现第一个 Standard Skill Pack (Console Error Check)

### ✅ Milestone 2: 前端集成 (2026-01-28)

**已完成**:
1.  **API 代理路由**: 创建 `/api/browser-agent/run` 代理到 browser-agent 服务
2.  **新增模式 Tab**: 在 `UnifiedTestFlow` 添加「🤖 Browser Agent」选项
3.  **任务输入 UI**: Browser Agent 模式专用任务描述输入框
4.  **执行按钮**: 紫色渐变的「运行 Agent」按钮，调用 `runBrowserAgentTask`
5.  **结果展示**: 成功/失败状态和输出内容展示
6.  **组件拆分**: 将 `unified-test-flow.tsx` 拆分为多个子组件 (`PreparePanel`, `ExecutionView`, `StrategyCard` 等)

---

## 8. Standard Skill Pack 设计方案 (Design Specification)

### 8.1 设计原则

**核心理念**: "隐形守护者"模式
- **默认开启**: Agent 运行时自动执行基础检查 (Console + 网络错误)
- **异常才报**: 检查通过则静默处理；发现问题则弹出提示卡片

**执行策略**: 混合模式 (Hybrid Execution)
| 类型 | 实现方式 | 适用场景 |
|------|---------|---------|
| **确定性 (Deterministic)** | 纯 Playwright/CDP 代码 | Console Error, Broken Link, Performance Metrics |
| **AI 驱动 (Agent-based)** | browser-use + VLM | 响应式布局判断, 复杂交互验证 |

### 8.2 技术架构

```
browser-agent/
├── main.py                    # FastAPI 入口
├── skills/                    # Skill Pack 目录 (自动扫描)
│   ├── __init__.py            # 自动注册逻辑
│   ├── base.py                # Skill 基类 + @skill 装饰器
│   ├── console_check.py       # Console Error/Warning Check
│   ├── broken_link.py         # Broken Link Check  
│   └── performance.py         # Performance Metrics
├── executor/
│   └── skill_executor.py      # 统一执行器
└── controller/
    └── custom_controller.py   # 扩展 browser-use Controller
```

### 8.3 Skill 注册机制

采用 **自动扫描 + 装饰器注册** 模式：

```python
# skills/base.py
_registry = {}

def skill(name: str, description: str, category: str = "quality", deterministic: bool = True):
    """Skill 装饰器，自动注册到全局 Registry"""
    def decorator(func):
        _registry[name] = {
            "name": name,
            "description": description,
            "category": category,
            "deterministic": deterministic,
            "function": func
        }
        return func
    return decorator

# skills/__init__.py
def discover_skills():
    """自动扫描 skills/ 目录下所有 @skill 装饰的函数"""
    import pkgutil, importlib
    for module_info in pkgutil.iter_modules([str(Path(__file__).parent)]):
        if module_info.name not in ('base', '__init__'):
            importlib.import_module(f'.{module_info.name}', package='skills')
```

### 8.4 初期 Skill Pack 清单

| Skill Pack | 类型 | 技术实现 | 优先级 |
|------------|------|---------|--------|
| **Console Error Check** | 确定性 | `page.on('console')` + `page.on('pageerror')` | P0 |
| **Broken Link Check** | 确定性 | 扫描 `<a>` 标签, HEAD 请求检测 4xx/5xx | P1 |
| **Performance Metrics** | 确定性 | `performance.getEntriesByType('navigation')` | P1 |
| **Console Warning Check** | 确定性 | 过滤 console.warn 日志 | P2 |
| **Responsive Layout Check** | Agent | 截图 + VLM 判断溢出/重叠 | P2 |

### 8.5 结果数据模型

```python
@dataclass
class SkillResult:
    skill_name: str           # e.g. "console_check"
    passed: bool              # 是否通过
    issues: List[str]         # 发现的问题列表
    warnings: List[str]       # 警告列表 (非阻塞)
    details: Dict[str, Any]   # 额外详情
    execution_time_ms: int    # 执行耗时
```

### 8.6 前端集成方式

与现有 Intent 模式融合：
1. 用户点击「运行 Agent」
2. 后台 **先自动执行** 所有 deterministic Skills
3. 如发现问题，在 UI 弹出 **"⚠️ 发现潜在问题"** 提示卡片
4. 然后继续执行用户的 Intent 任务

---

## 9. 参考代码索引 (Reference Code Index)

以下是本项目参考的核心开源项目，已同步到 `UITest/reference_code/` 目录：

### 9.1 browser-use (核心执行引擎)

**路径**: `UITest/reference_code/browser-use/`

**核心文件**:
| 文件 | 用途 |
|------|------|
| `examples/simple.py` | Agent 基础用法示例 |
| `browser_use/llm/__init__.py` | LLM 懒加载机制 (ChatOpenAI 导入方式) |
| `browser_use/llm/openai/chat.py` | ChatOpenAI 实现 (注意是 browser-use 自己的类，非 LangChain) |
| `pyproject.toml` | 依赖声明 (Python >= 3.11) |

**关键学习点**:
- `Agent(task=..., llm=ChatOpenAI(...)).run()` 基础模式
- `browser_use.llm.ChatOpenAI` 而非 `langchain_openai.ChatOpenAI`

### 9.2 web-ui (browser-use 官方 Web UI)

**路径**: `UITest/reference_code/web-ui/`

**核心文件**:
| 文件 | 用途 |
|------|------|
| `src/controller/custom_controller.py` | **⭐ 扩展 Controller 的范例**，演示如何用 `@registry.action()` 注册自定义 Action |
| `src/browser/custom_browser.py` | 自定义 Browser 配置 (窗口大小、调试端口等) |
| `src/agent/browser_use/browser_use_agent.py` | 继承 Agent 类的自定义实现 |
| `src/webui/webui_manager.py` | 状态管理模式 (Browser/Agent 生命周期) |

**关键学习点**:
```python
# 自定义 Action 注册模式 (可用于 Skill Pack)
@self.registry.action("Description of the action")
async def my_custom_action(query: str, browser: BrowserContext):
    # 执行逻辑
    return ActionResult(extracted_content="结果...")
```

### 9.3 HyperAgent (Action Caching)

**路径**: `UITest/reference_code/HyperAgent/`

**核心概念**:
- **Action Caching**: 将 AI 探索路径录制为确定性脚本
- **createScriptFromActionCache**: 导出为独立 TypeScript 脚本

**应用场景**:
- 回归测试: "Run Once (by AI), Replay Forever (by Code)"

### 9.4 BrowserOS (未来参考)

**路径**: `UITest/reference_code/BrowserOS/`

**核心能力**:
- 本地 LLM 执行 (隐私保护)
- MCP Server 集成

---

## ✅ Milestone 3: Console Check Skill 实现 (2026-01-28)

**已完成**:
1.  **Skills 框架**: 创建 `browser-agent/skills/` 目录，实现 `@skill` 装饰器自动注册机制
2.  **Console Check Skill**: 首个确定性 Skill，检测页面 Console 错误和警告
3.  **Skills API**: 
    - `GET /api/skills` - 列出所有可用 Skills
    - `POST /api/skills/run` - 执行单个 Skill
    - `POST /api/skills/smoke-test` - 执行所有确定性 Skills (冒烟测试)
4.  **前端代理路由**:
    - `/api/browser-agent/skills` - Skills 列表
    - `/api/browser-agent/smoke-test` - 冒烟测试

**验证结果**:
```bash
# Skills 列表
curl http://localhost:8001/api/skills
# {"skills": [{"name": "console_check", "description": "...", "deterministic": true}]}

# 执行 Console Check
curl -X POST http://localhost:8001/api/skills/run \
  -d '{"skill": "console_check", "url": "https://example.com"}'
# {"skill_name": "console_check", "passed": true, "issues": [], ...}
```

---

## ✅ Milestone 3.1: Broken Link Check Skill (2026-01-28)

新增第二个确定性 Skill：
- `broken_link_check.py` - 扫描页面所有 `<a>` 标签，检测 404/5xx 死链
- 并发检测 (5 个同时)，超时 5 秒
- 自动跳过外部大站 (Google, GitHub 等)

**验证结果**:
```json
{
  "passed": true,
  "total": 2,
  "skills": [
    {"skill_name": "broken_link_check", "passed": true, "details": {"checked_links": 1}},
    {"skill_name": "console_check", "passed": true}
  ]
}
```

---

## ✅ Milestone 3.2: 前端 Smoke Test 集成 (2026-01-28)

**已完成**:
1.  **状态管理**: 添加 `smokeTestResult`, `isRunningSmokeTest` 状态
2.  **自动执行**: `runBrowserAgentTask` 在执行前自动调用 `runSmokeTest`
3.  **Quality Report 卡片**: Browser Agent 模式下展示质量检查结果
    - 🛡️ 通过时显示绿色卡片
    - ⚠️ 发现问题时显示黄色卡片，列出具体 issues

**工作流**:
```
用户点击 "运行 Agent"
    ↓
🔍 正在执行质量检查... (toast)
    ↓
调用 /api/browser-agent/smoke-test
    ↓
显示 Quality Report 卡片
    ↓
继续执行 Browser Agent 任务
```

---

## ✅ Milestone 3.3: Performance Check + SKILL.md 规范化 (2026-01-28)

**Performance Check Skill**:
- 收集 Core Web Vitals: LCP, FCP, CLS
- 收集其他指标: TTFB, DOM Content Loaded, Resource Count, JS Heap Size
- 自动评估指标合格状态，超标报警

**SKILL.md 迁移**:
```
docs/*.SKILL.md  →  .agent/skills/*.SKILL.md
```
- `Code-First Interface_SKILL.md`
- `release-testing_SKILL.md`
- `web-design-reviewer-SKILL.md`
- `webapp-testing-SKILL.md`

**验证结果 (Google.com)**:
```json
{
  "lcp_ms": 1772,      // ✅ Good (≤2500ms)
  "fcp_ms": 1772,      // ✅ Good (≤1800ms)
  "cls": 0,            // ✅ Good (≤0.1)
  "ttfb_ms": 1378,
  "resource_count": 32
}
```

---

## 📋 当前 Skills 清单 (5 个)

| Skill | 行业标准术语 | 推荐复用库 (GitHub) | 描述 |
|-------|------------|-------------------|------|
| `console_check` | **Log Analysis** | Playwright Native | 检测 Console 错误和警告 |
| `broken_link_check` | **Link Checker** | [muffet](https://github.com/raviqqe/muffet) / [broken-link-checker](https://github.com/steqv/broken-link-checker) | 检测页面死链 404/5xx |
| `performance_check` | **Web Vitals** | [web-vitals](https://github.com/GoogleChrome/web-vitals) / [Lighthouse](https://github.com/GoogleChrome/lighthouse) | 收集 Core Web Vitals (LCP, FCP, CLS) |
| `accessibility_check` | **A11y Testing** | **[axe-core](https://github.com/dequelabs/axe-core)** (Python: `axe-playwright-python`) | 检测无障碍问题 (alt, label, 标题层级等) |
| `screenshot_capture` | **Visual Regression** | [BackstopJS](https://github.com/garris/BackstopJS) / [reg-cli](https://github.com/reg-viz/reg-cli) | 截取页面截图，支持 full_page 模式 |

---

## ✅ Milestone 3.4: Accessibility + Screenshot Skills (2026-01-28)

**新增 Skills**:
- `accessibility_check` - 10 项无障碍检查 (图片 alt、表单 label、标题层级等)
- `screenshot_capture` - 页面截图保存，为后续视觉对比提供基准

**验证结果 (example.com)**:
```json
{
  "passed": true,
  "total": 5,
  "passed_count": 5
}
```

---

## ✅ Milestone 3.5: axe-core 专业升级 (2026-01-28)

**升级内容**:
- 将 `accessibility_check` 从手写 JS 升级为 **axe-core 4.10.0**
- 完整覆盖 **WCAG 2.0/2.1 Level A + AA** 规则
- 自动提供 **修复建议链接** (Deque University)
- 影响等级分类: critical/serious/moderate/minor

**对比**:
| 项目 | 升级前 | 升级后 (axe-core) |
|------|--------|-------------------|
| 规则数量 | ~10 条 | **90+ 条** |
| WCAG 覆盖 | 部分 | **完整 2.0/2.1** |
| 修复建议 | 无 | ✅ helpUrl |
| 企业级 | ❌ | ✅ DequeLabs 认证 |

**验证结果 (example.com)**:
```
violations_count: 2 (moderate)
passes_count: 13
inapplicable_count: 75
```

---

## ✅ Milestone 3.6: Screenshot Visual Diff (2026-01-28)

**实现内容**:
- 使用 **Pillow** 进行像素级图像对比
- 支持保存基准图 (`as_baseline: true`)
- 自动与基准图对比，生成差异高亮图
- 差异阈值可配置 (默认 1%)

**API 用法**:
```bash
# Step 1: 保存基准图
curl -X POST .../api/skills/run -d '{
  "skill": "screenshot_capture",
  "url": "...",
  "options": {"as_baseline": true}
}'

# Step 2: 对比当前截图与基准图
curl -X POST .../api/skills/run -d '{
  "skill": "screenshot_capture",
  "url": "..."
}'
```

**对比结果**:
```json
{
  "mode": "compare",
  "matched": true,
  "comparison": {
    "diff_pixels": 0,
    "total_pixels": 921600,
    "diff_percent": 0.0
  }
}
```

**目录结构**:
```
browser-agent/screenshots/
├── baseline/           # 基准图
│   └── example_com_index.png
├── diff/               # 差异高亮图 (红色表示差异)
└── example_com_*.png   # 当前截图
```

---

## 🔜 Next Steps

1.  ✅ ~~实现更多 Skills~~: 已完成 5 个
2.  ✅ ~~前端集成冒烟测试~~: 已完成
3.  ✅ ~~UI 展示~~: Quality Report 卡片已完成
4.  ✅ ~~Performance Metrics Skill~~: 已完成
5.  ✅ ~~SKILL.md 规范化~~: 已迁移到 `.agent/skills/`
6.  ✅ ~~Accessibility + Screenshot Skills~~: 已完成
7.  ✅ ~~axe-core 专业升级~~: 已完成
8.  ✅ ~~Screenshot Visual Diff~~: Pillow 像素对比已完成
9.  **端到端测试**: 启动前端验证完整工作流
10. **CI/CD 集成**: 将 Smoke Test 集成到持续集成流水线
