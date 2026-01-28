---
name: webapp-testing
description: Toolkit for interacting with and testing local web applications using Playwright and browser-agent. Supports automated quality checks (console errors, broken links), verifying frontend functionality, debugging UI behavior, and capturing browser screenshots.
license: Complete terms in LICENSE.txt
---

# Web Application Testing

To test local web applications, combine **automated quality checks** with **custom Playwright scripts**.

## Light Mode Prompt (agent-service)
> 供 agent-service 轻量模式生成测试计划时使用的提示词摘要。
- 仅基于 `target_url` 与 `test_intent`，无源码/无 Git 依赖。
- 定位优先级：role/name/aria-label > 文本 > placeholder > 简单 class（避免深层级 CSS）。
- 生成 2~5 个场景，包含 Happy Path 与至少一个错误/边界场景，中文描述且可执行。

---

## 🚀 Recommended Workflow: Smoke Test First

**Before writing custom tests, always run automated quality checks:**

```
User task "测试这个网站"
       ↓
Step 1: 调用 browser-agent smoke-test API (自动质量检查)
       ↓
       ├─ 通过 → Step 2: 执行用户指定的业务测试
       └─ 失败 → 报告问题，询问是否继续
```

### Step 1: Automated Quality Checks (browser-agent)

调用 `browser-agent` 服务执行标准化检查：

```bash
# 冒烟测试 - 执行所有确定性 Skills
curl -X POST http://localhost:8001/api/skills/smoke-test \
  -H "Content-Type: application/json" \
  -d '{"url": "http://localhost:3000", "headless": true}'
```

**响应示例**:
```json
{
  "passed": true,
  "total": 1,
  "passed_count": 1,
  "failed_count": 0,
  "skills": [
    {
      "skill_name": "console_check",
      "passed": true,
      "issues": [],
      "warnings": [],
      "details": {"error_count": 0, "warning_count": 0}
    }
  ]
}
```

**可用的 Skills**:
| Skill | 描述 | 类型 |
|-------|------|------|
| `console_check` | 检测 Console 错误和警告 | 确定性 |
| `broken_link` | 检测 404 死链 (计划中) | 确定性 |
| `performance` | 性能指标 (计划中) | 确定性 |

### Step 2: Custom Business Tests (Playwright)

冒烟测试通过后，执行用户指定的业务逻辑测试。

---

## browser-agent API Reference

**服务地址**: `http://localhost:8001` (需先启动)

| 端点 | 方法 | 描述 |
|------|------|------|
| `/health` | GET | 健康检查 |
| `/api/skills` | GET | 列出所有可用 Skills |
| `/api/skills/run` | POST | 执行单个 Skill |
| `/api/skills/smoke-test` | POST | 执行所有确定性 Skills |
| `/api/run-task` | POST | 执行自然语言任务 (需 LLM) |

**启动服务**:
```bash
cd UITest/browser-agent
source .venv/bin/activate
python main.py
```

---

## Helper Scripts Available

- `scripts/with_server.py` - Manages server lifecycle (supports multiple servers)

**Always run scripts with `--help` first** to see usage. DO NOT read the source until you try running the script first and find that a customized solution is absolutely necessary.

## Decision Tree: Choosing Your Approach

```
User task → Run smoke-test first?
    ├─ Yes (recommended) → curl smoke-test API
    │        ├─ Passed → Continue with custom tests
    │        └─ Failed → Report issues, ask user
    │
    └─ Skip smoke-test → Is it static HTML?
        ├─ Yes → Read HTML file directly to identify selectors
        │         ├─ Success → Write Playwright script using selectors
        │         └─ Fails/Incomplete → Treat as dynamic (below)
        │
        └─ No (dynamic webapp) → Is the server already running?
            ├─ No → Run: python scripts/with_server.py --help
            │        Then use the helper + write simplified Playwright script
            │
            └─ Yes → Reconnaissance-then-action:
                1. Navigate and wait for networkidle
                2. Take screenshot or inspect DOM
                3. Identify selectors from rendered state
                4. Execute actions with discovered selectors
```

## Example: Using with_server.py

To start a server, run `--help` first, then use the helper:

**Single server:**
```bash
python scripts/with_server.py --server "npm run dev" --port 5173 -- python your_automation.py
```

**Multiple servers (e.g., backend + frontend):**
```bash
python scripts/with_server.py \
  --server "cd backend && python server.py" --port 3000 \
  --server "cd frontend && npm run dev" --port 5173 \
  -- python your_automation.py
```

To create an automation script, include only Playwright logic (servers are managed automatically):
```python
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True) # Always launch chromium in headless mode
    page = browser.new_page()
    page.goto('http://localhost:5173') # Server already running and ready
    page.wait_for_load_state('networkidle') # CRITICAL: Wait for JS to execute
    # ... your automation logic
    browser.close()
```

## Reconnaissance-Then-Action Pattern

1. **Inspect rendered DOM**:
   ```python
   page.screenshot(path='/tmp/inspect.png', full_page=True)
   content = page.content()
   page.locator('button').all()
   ```

2. **Identify selectors** from inspection results

3. **Execute actions** using discovered selectors

## Common Pitfall

❌ **Don't** inspect the DOM before waiting for `networkidle` on dynamic apps
✅ **Do** wait for `page.wait_for_load_state('networkidle')` before inspection

## Best Practices

- **Run smoke-test first** - Always call `/api/skills/smoke-test` before custom tests to catch obvious issues
- **Use bundled scripts as black boxes** - To accomplish a task, consider whether one of the scripts available in `scripts/` can help.
- Use `sync_playwright()` for synchronous scripts
- Always close the browser when done
- Use descriptive selectors: `text=`, `role=`, CSS selectors, or IDs
- Add appropriate waits: `page.wait_for_selector()` or `page.wait_for_timeout()`

## Reference Files

- **examples/** - Examples showing common patterns:
  - `element_discovery.py` - Discovering buttons, links, and inputs on a page
  - `static_html_automation.py` - Using file:// URLs for local HTML
  - `console_logging.py` - Capturing console logs during automation

---

## Integration with browser-agent

**架构关系**:
```
webapp-testing SKILL (AI 工作流指南)
       │
       ├─ 调用 browser-agent API (自动化检查)
       │       └─ /api/skills/smoke-test
       │       └─ /api/skills/run
       │
       └─ 调用 Playwright 脚本 (自定义测试)
               └─ scripts/with_server.py
               └─ 自定义 .py 脚本
```

**browser-agent 源码位置**: `UITest/browser-agent/`
**Skills 定义**: `UITest/browser-agent/skills/`

