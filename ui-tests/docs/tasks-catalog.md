# Tasks & Questions Catalog (UI/UX)
用于登记已存在的能力，便于复用。新增或修改 Task/Question 后请更新本表。

## Tasks
| Name | Purpose | Selectors (summary) | Tags/Notes |
| ---- | ------- | ------------------- | ---------- |
| Login (TBD) | 登录基础流程 | data-testid placeholders | @smoke |
| FormValidation | 表单填写 + 错误提示校验 | email/password/submit/error/success testid | @smoke |
| ModalToggle | 模态/抽屉开关与遮罩关闭 | open/close/overlay/panel testid | @smoke |
| DropdownSearch | 下拉/搜索选择 + 无结果态 | trigger/search input/option/empty/selection testid |  |
| ToastCheck | 操作后通知/Toast 出现与消失 | trigger/toast testid |  |

## Questions
| Name | Purpose | Notes |
| ---- | ------- | ----- |
| TextEquals/TextContains | 文本断言 |  |
| CountEquals | 计数断言 |  |
| IsVisible/IsEnabled | 可见/可用断言 |  |
| HasClass | 样式态断言 |  |
| AxeViolations | 可访问性检查 |  |

## Selector 约定
- data-testid > role/name > 文案 > 稳定 CSS。避免 nth-child/xpath。
- 交互前等待：可见/可点击/文本匹配/消失；避免 sleep。
- 视觉/无障碍：在稳定状态截图，axe 运行前确保关键元素已加载。

