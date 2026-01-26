# 大型项目支持问题分析报告

## 1. 背景
在将自动化测试 Agent 从简单的 `demo-app` 扩展到真实的大型项目（如 `bbx/website`）时，遇到了由于项目规模（页面数量、代码量）激增导致的一系列兼容性问题。

## 2. 问题一：前端 UI 破版 (UI Breakage)

### 2.1 现象描述
- 当 Active Exploration 扫描完成后，前端弹出的状态日志窗口被大量内容撑爆，甚至超出了屏幕可视区域。
- 具体的日志内容为扫描到的所有页面路由列表。

### 2.2 原因分析
- **日志信息过载**：目标项目包含了 127 个页面路由。后端在 `agent-service` 中将这 127 个路由拼接成了一条单一的字符串消息发送给前端：
  ```python
  yield emit("status", f"✅ 发现 {len(pages)} 个页面: {route_list}")
  ```
- **前端未截断**：前端组件直接渲染了这条超长消息，没有做长度限制或折叠处理，导致 UI 布局崩溃。

## 3. 问题二：Token 上下文溢出 (Context Length Exceeded)

### 3.1 现象描述
在生成测试计划阶段，LLM 调用失败，返回 400 错误：
```
Error code: 400 - {'error': {'message': "This model's maximum context length is 8192 tokens. However, your messages resulted in 8299 tokens. Please reduce the length of the messages.", 'type': 'invalid_request_error', 'param': 'messages', 'code': 'context_length_exceeded'}}
```

### 3.2 原因分析
- **上下文过大**：Active Exploration 扫描了所有 127 个页面的详细 UI 元素（data-testid、组件名等），并将这些信息组装成一个巨大的 `UI_SURFACE_MAP` JSON。
- **全量发送**：系统当前的设计是将扫描到的**全量项目上下文**直接注入到 LLM 的 Prompt 中：
  ```python
  request.code_context = f"UI_SURFACE_MAP (Auto-Generated)\n```json\n{json_lib.dumps(context)}\n```"
  ```
- **模型限制**：生成的 Prompt 总长度（8299 tokens）超过了当前所选模型（如 Gemini Flash/Pro 或 GPT-4 8k版）的上下文窗口限制（8192 tokens）。

## 4. 初步解决思路探讨

### 4.1 针对 UI 破版
- **后端截断**：在发送日志前，限制显示的路由数量（例如只显示前 5-10 个），剩余的用 "... 等 N 个页面" 代替。

### 4.2 针对 Token 溢出 (上下文优化)
需要实现**智能上下文剪裁 (Smart Context Pruning)**，不能简单地全量发送。

**策略 A：基于 Git 变更聚焦**
- 利用现有的 Git 检测功能。
- **只包含**受 Git 变更影响的页面路由及其 UI 元素信息。
- 其他未变更页面仅保留路由路径（不包含 UI 详情），或者直接忽略。

**策略 B：基于目标 URL 聚焦**
- 根据用户输入的 `target_url`（例如 `/dashboard`），优先保留该路径及其子路径的相关上下文。
- 剔除距离较远的无关路径。

**策略 C：分层摘要**
- 对于 Token 敏感的模型，仅发送路由列表（Route List），不发送具体的 UI 元素详情，除非 Agent 在后续步骤中明确请求某些页面的详情（按需加载）。

---

## 5. 已实施的解决方案

> 📅 更新时间: 2026-01-13

### 5.1 UI 破版问题 - ✅ 已修复

**实现方案**: 后端截断 (`_format_route_list`)

在 `agent-service/main.py` 中新增了工具函数：

```python
def _format_route_list(routes: List[str], max_count: int = 10) -> str:
    if not routes:
        return ""
    if len(routes) <= max_count:
        return ", ".join(routes)
    shown = routes[:max_count]
    return ", ".join(shown) + f" ... 等 {len(routes) - max_count} 个"
```

**效果**: 当页面路由超过 10 个时，日志中只显示前 10 个路由，剩余数量以 "... 等 N 个" 形式展示，防止 UI 撑爆。

**使用位置**: 第 652-654 行（流式接口）

```python
route_list = _format_route_list([r["route"] for r in pages_to_scan])
if route_list:
    yield emit("status", f"🧭 扫描列表: {route_list}")
```

### 5.2 Token 溢出问题 - ✅ 已修复 (策略 A + 策略 B)

**实现方案**: 基于 Git 变更的智能聚焦扫描 (Focused Scan Mode)

#### 5.2.1 核心逻辑

1. **Git 变更检测** (`tools/git_tools.py`):
   - `get_local_changes_impl()`: 检测本地未提交变更
   - `get_diff_against_branch_impl()`: 对比 main/master 分支的差异
   - `_infer_routes_from_paths()`: 从变更文件路径推断受影响的路由

2. **Focused 模式触发** (`main.py` 第 396-406 行):
   ```python
   change_details = await _get_git_change_details(target_project)
   affected_routes = change_details.get("affected_routes", [])
   pages_to_scan = pages
   scan_mode = "full"
   if affected_routes:
       filtered = [p for p in pages if p["route"] in affected_routes]
       if filtered:
           pages_to_scan = filtered
           scan_mode = "focused"
   ```

3. **上下文剪裁** (第 430-438 行):
   - 在 `focused` 模式下，`routes_context` 只包含受影响的页面
   - `ui_surface_map` 只包含需要扫描的页面的 UI 元素
   - `change_summary` 提供代码变更的关键 hints

4. **LLM Prompt 优化** (第 508 行 / 第 757 行):
   ```python
   - If scan_mode is "focused", ONLY generate scenarios for affected_routes 
     (do NOT suggest testing all routes).
   - If change_summary is provided, focus scenarios on those changed elements.
   ```

#### 5.2.2 路由推断规则

支持 Next.js App Router 和 Pages Router：

| 文件路径 | 推断路由 |
|---------|---------|
| `src/app/projects/page.tsx` | `/projects` |
| `src/app/dashboard/page.tsx` | `/dashboard` |
| `src/app/page.tsx` | `/` |
| `src/pages/projects/index.tsx` | `/projects` |
| `src/pages/[slug].tsx` | `/:slug` |

---

## 6. 当前状态

| 问题 | 状态 | 解决方案 |
|-----|------|---------|
| UI 破版 (日志撑爆) | ✅ 已修复 | `_format_route_list()` 截断显示 |
| Token 溢出 (8192 限制) | ✅ 已修复 | Git 变更聚焦扫描 (Focused Mode) |
| 全量扫描耗时长 | ⚡ 已优化 | 仅扫描受影响页面 |

### 6.1 验证建议

1. **测试 UI 截断**: 扫描一个超过 10 个页面的项目，确认日志只显示前 10 个路由
2. **测试 Focused 模式**: 修改项目中的某个页面文件，验证系统是否只扫描该页面
3. **Token 使用监控**: 若仍遇到溢出，考虑进一步实施 **策略 C (分层摘要)** 或切换到更大上下文窗口的模型

### 6.2 后续优化方向

- [x] 实施 **策略 C (按需加载)**: 初始只发送路由列表，Agent 按需请求详情 ✅ 见 Section 7
- [ ] 添加 Token 计数器，在发送前预估 Prompt 长度
- [ ] 支持手动指定扫描范围（如只扫描 `/dashboard` 及其子路由）
- [ ] 集成 Postmortem 知识库，检索历史 Bug 报告

---

## 7. Tool-Based Retrieval 实现 (策略 C)

> 📅 实施时间: 2026-01-13
> 📂 代码位置: `agent-service/tools/retrieval_tools.py`

### 7.1 架构概述

```
┌─────────────────────────────────────────────────────────────────┐
│                    Agentic RAG 架构                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│   Phase 1: 轻量索引 (Initial Context)                           │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │  {                                                      │   │
│   │    "route_index": {                                     │   │
│   │      "/dashboard": {"testid_count": 15, "has_forms": T},│   │
│   │      "/projects": {"testid_count": 8, "has_auth": F}    │   │
│   │    },                                                   │   │
│   │    "available_tools": ["get_page_ui_details", ...]      │   │
│   │  }                                                      │   │
│   └─────────────────────────────────────────────────────────┘   │
│                              ↓                                  │
│   Phase 2: LLM 按需调用工具                                      │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │  AI: "我需要 /dashboard 的 UI 详情来生成测试"              │   │
│   │  → Tool Call: get_page_ui_details(route="/dashboard")   │   │
│   └─────────────────────────────────────────────────────────┘   │
│                              ↓                                  │
│   Phase 3: 返回精确上下文                                        │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │  {"testids": ["dashboard-title", "stats-card", ...]}    │   │
│   └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 7.2 核心组件

#### 7.2.1 `@retrieval_tool` 装饰器

灵感来源于 `claude-agent-sdk-python` 的 `@tool` 装饰器：

```python
@retrieval_tool(
    "get_page_ui_details",
    "Get UI elements for a specific page route",
    {"route": {"type": "string", "description": "Page route like /dashboard"}}
)
async def get_page_ui_details(args: Dict[str, Any]) -> Dict[str, Any]:
    route = args.get("route")
    return context_store.ui_surface_map.get(route, {})
```

#### 7.2.2 `UIContextStore` 上下文存储

- 存储完整的 `ui_surface_map`
- 提供 `get_route_index()` 生成轻量索引
- 按需服务详细内容

#### 7.2.3 可用工具列表

| 工具名 | 描述 | 参数 |
|-------|------|-----|
| `get_page_ui_details` | 获取页面的完整 UI 元素 | `route: string` |
| `get_file_content` | 读取源码文件 | `path: string` |
| `list_page_files` | 列出页面关联的文件 | `route: string` |

### 7.3 Token 节省估算

| 场景 | 全量注入 | Tool-Based | 节省 |
|------|---------|------------|------|
| 127 页面项目 | ~8000+ tokens | ~500 tokens (索引) | **93%+** |
| 单页面查询 | ~8000+ tokens | ~800 tokens (索引+1次调用) | **90%** |

### 7.4 集成指南

在 `main.py` 中替换全量注入：

```python
# Before (全量注入)
context = {"ui_surface_map": ui_surface_map, ...}
code_context = f"UI_SURFACE_MAP\n{json.dumps(context)}"

# After (按需检索)
from tools.retrieval_tools import initialize_context_store, get_tools_schema

initial_context = initialize_context_store(
    ui_surface_map=ui_surface_map,
    routes=routes,
    tech_stack=tech_stack,
    project_path=target_project
)
code_context = f"UI_CONTEXT_INDEX\n{json.dumps(initial_context)}"

# 在 LLM 调用时传入工具定义
tools = get_tools_schema()
response = await llm.invoke(messages, tools=tools)
```

### 7.5 参考资料

- 实现参考: `reference_code/claude-agent-sdk-python/examples/mcp_calculator.py`
- 装饰器模式: `reference_code/claude-agent-sdk-python/src/claude_agent_sdk/__init__.py`

### 7.6 集成状态

> ✅ **已集成到 main.py** (2026-01-13)

**修改位置:**
- `main.py` 第 18-26 行: 添加 retrieval_tools 导入
- `main.py` 第 688-703 行: 使用 `initialize_context_store()` 替代全量 dump
- `main.py` 第 740-754 行: 系统提示词添加工具使用说明
- `main.py` 第 791-857 行: 实现 Tool-Based Retrieval 循环

**工作流程:**
1. 探索阶段生成轻量级 `route_index` (只含统计信息)
2. LLM 收到索引，自主决定需要哪些页面的详情
3. LLM 调用 `get_page_ui_details()` 等工具获取详情
4. 系统返回精确内容，LLM 继续推理
5. 重复直到 LLM 输出最终测试方案（最多 5 轮）

**验证方法:**
```bash
cd agent-service
python3 -c "from tools.retrieval_tools import RETRIEVAL_TOOLS; print([t.name for t in RETRIEVAL_TOOLS])"
# 输出: ['get_page_ui_details', 'get_file_content', 'list_page_files', 'get_page_snapshot', 'get_ref_locator']
```

---

## 8. Accessibility Tree + Ref Protocol (2026-01-13)

> ✅ **已实现** - 基于 `agent-browser` 项目的 Snapshot 机制

### 8.1 核心概念

参考 `reference_code/agent-browser/src/snapshot.ts`，实现了基于 ARIA Accessibility Tree 的语义快照系统。

**优势：**
- 不使用原始 DOM，天然过滤不可见元素
- 只对交互元素分配 Ref ID，大幅减少 Token
- 生成的选择器基于语义（role + name），更稳定

### 8.2 输出示例

```
输入: page.aria_snapshot()
处理后:
- heading "Login" [ref=e1] [level=1]
- textbox "Email" [ref=e2]
- textbox "Password" [ref=e3]
- checkbox "Remember me" [ref=e4]
- button "Sign In" [ref=e5]
- link "Go to register" [ref=e6]

RefMap:
  e2: getByRole('textbox', { name: "Email", exact: true })
  e5: getByRole('button', { name: "Sign In", exact: true })
```

### 8.3 新增文件

| 文件 | 说明 |
|------|------|
| `tools/snapshot.py` | 核心模块：ARIA 树处理、Ref 分配、RefMap 生成 |
| `tools/retrieval_tools.py` | 新增工具：`get_page_snapshot`, `get_ref_locator` |

### 8.4 新增工具

| 工具 | 功能 | 使用场景 |
|------|------|---------|
| `get_page_snapshot(interactive_only, compact)` | 获取页面语义快照 | 运行时理解页面结构 |
| `get_ref_locator(ref)` | 获取 Ref ID 对应的 Playwright 选择器 | 操作元素 |

### 8.5 角色分类

```python
# 交互元素（分配 Ref ID）
INTERACTIVE_ROLES = {'button', 'link', 'textbox', 'checkbox', 'radio', ...}

# 内容元素（有名字时分配 Ref）
CONTENT_ROLES = {'heading', 'cell', 'listitem', 'navigation', ...}

# 结构元素（compact 模式过滤）
STRUCTURAL_ROLES = {'generic', 'group', 'list', 'table', ...}
```

### 8.6 使用方式

在浏览器会话激活时：

```python
from tools.retrieval_tools import set_active_page, execute_tool

# 设置活跃页面
page = await browser.get_current_page()
set_active_page(page)

# LLM 调用工具
result = await execute_tool('get_page_snapshot', {'interactive_only': True})
# 返回:
# {
#   "tree": "- button \"Login\" [ref=e1]\n...",
#   "refs": {"e1": {"selector": "...", "role": "button", "name": "Login"}},
#   "stats": {"refs": 8, "interactive": 8, "tokens": 56}
# }
```

### 8.7 验证方法

```bash
cd agent-service
python3 -c "
from tools.snapshot import process_aria_tree, SnapshotOptions, _ref_counter

mock = '''- heading \"Test\" [level=1]
- button \"Click\"
- textbox \"Input\"'''

_ref_counter.reset()
refs = {}
result = process_aria_tree(mock, refs, SnapshotOptions(interactive=True))
print(result)
print(f'Refs: {len(refs)}')
"
# 输出:
# - button "Click" [ref=e1]
# - textbox "Input" [ref=e2]
# Refs: 2
```

---

## 9. 下一步计划

### 阶段 3: 浏览器测试与演示 (P1) ✅ 已完成

- [x] 在实际浏览器会话中测试 `get_page_snapshot()` (2026-01-14)
- [x] 验证 RefMap 选择器的准确性
- [x] 集成到 main.py 执行流程
  - `/ws/run` 端点: 第 1827-1833 行
  - `/ws/run-orchestrated` 端点: 第 2043-2051 行
- [ ] 录制演示视频 (可选)

**测试脚本:** `agent-service/test_snapshot.py`

### 待评估

| 功能 | 优先级 | 备注 |
|------|--------|------|
| Stagehand 语义化动作 | P2 | 需引入依赖 |
| Browser Subagent 架构 | P2 | 方案 B 备选 |
