# Stagehand 语义化动作集成方案

> 状态：✅ 已完成
> 日期：2026-01-14

## 1. 什么是 Stagehand？

Stagehand 是一个 AI 浏览器自动化框架，允许使用自然语言描述操作，而不是硬编码选择器。

**核心 API：**
```python
# 传统 Playwright
await page.click('[data-testid="login-btn"]')

# Stagehand 语义化
await stagehand.act("click the login button")
await stagehand.extract("extract the user's name and email", schema)
await stagehand.observe("find all clickable buttons on the page")
```

## 2. 集成目标

| 目标 | 说明 |
|------|------|
| **增强选择器稳定性** | 用自然语言描述替代硬编码选择器 |
| **自愈能力** | UI 变化时自动适应 |
| **保持兼容** | 作为可选增强，不破坏现有 browser-use 集成 |

## 3. 集成架构

```
当前架构:
┌─────────────────────────────────────────────┐
│              agent-service/main.py          │
└──────────────────┬──────────────────────────┘
                   │
         ┌─────────▼─────────┐
         │    browser-use    │ ← Playwright 封装
         └─────────┬─────────┘
                   │
         ┌─────────▼─────────┐
         │    Playwright     │
         └───────────────────┘

集成后架构:
┌─────────────────────────────────────────────┐
│              agent-service/main.py          │
└──────────────────┬──────────────────────────┘
                   │
         ┌─────────▼─────────┐
         │    browser-use    │
         └─────────┬─────────┘
                   │
         ┌─────────▼─────────┐
         │    Playwright     │
         └─────────┬─────────┘
                   │
         ┌─────────▼─────────┐    ← 新增
         │ tools/stagehand_  │    
         │   actions.py      │
         │  (可选语义化包装)  │
         └───────────────────┘
```

## 4. 实现方案

### 方案 A: 作为检索工具集成

在 `retrieval_tools.py` 中添加新工具：

```python
@retrieval_tool("semantic_act")
async def semantic_act(args):
    """使用自然语言执行页面操作"""
    instruction = args.get("instruction")  # "click the login button"
    # 调用 Stagehand act()
    
@retrieval_tool("semantic_extract")
async def semantic_extract(args):
    """使用自然语言提取页面数据"""
    instruction = args.get("instruction")
    schema = args.get("schema")
    # 调用 Stagehand extract()
```

### 方案 B: 作为 browser-use 的补充

在 Agent 执行时，当选择器失败时自动降级到 Stagehand：

```python
try:
    await page.click('[data-testid="login-btn"]')
except:
    # 降级到语义化
    await stagehand.act("click the login button")
```

## 5. 依赖关系

```
stagehand (Python SDK)
└── Playwright (已有)
└── LLM API (OpenAI/Anthropic)
```

安装命令：
```bash
pip install stagehand
```

## 6. 配置要求

Stagehand 支持两种运行模式：

| 模式 | 说明 | 配置 |
|------|------|------|
| **Local** | 使用本地 Chrome/Chromium | `server="local"` |
| **Cloud** | 使用 Browserbase 云服务 | 需要 API Key |

本地模式配置：
```python
from stagehand import AsyncStagehand

client = AsyncStagehand()
session = await client.sessions.create(
    model_name="openai/gpt-4o",
    server="local"  # 使用本地浏览器
)
```

## 7. 待解决问题

1. **浏览器实例复用**: Stagehand 需要自己的浏览器实例，如何与 browser-use 共用？
2. **LLM 调用成本**: 每次语义化操作都需要 LLM 推理
3. **延迟**: 语义化操作比直接选择器慢

## 8. 推荐实施步骤

1. [ ] 安装 stagehand: `pip install stagehand`
2. [ ] 创建 `tools/stagehand_actions.py` 封装模块
3. [ ] 添加 `semantic_act` 和 `semantic_extract` 工具
4. [ ] 在本地模式测试
5. [ ] 集成到 main.py 作为可选增强

## 9. 验收标准

- [ ] `semantic_act("click the login button")` 能正确点击登录按钮
- [ ] `semantic_extract("extract user info")` 能提取结构化数据
- [ ] 与现有 browser-use 流程兼容
- [ ] 文档更新

---

## 参考资料

- [Stagehand Python SDK](https://pypi.org/project/stagehand/)
- [Stagehand 官方文档](https://docs.stagehand.dev/v3/sdk/python)
- [GitHub: stagehand-python](https://github.com/browserbase/stagehand-python)
