---
title: "Interaction Lab"
route: "/lab"
type: "page"
source: "demo-app/src/app/lab/page.tsx"
primary_flow: "complex_interactions"
---

# Interaction Lab

## 目的
提供复杂交互组件用于自动化测试：下拉搜索、弹窗/抽屉、分页表格、拖拽排序、基础可访问性检查。

## 关键元素
- `data-testid="dropdown-trigger"`: 下拉触发器
- `data-testid="dropdown-search-input"`: 下拉搜索输入
- `data-testid="dropdown-option-*"`: 下拉选项
- `data-testid="dropdown-empty"`: 空结果提示

- `data-testid="modal-open"`: 打开弹窗
- `data-testid="modal-overlay"`: 弹窗遮罩
- `data-testid="modal-panel"`: 弹窗容器
- `data-testid="modal-close"`: 关闭弹窗

- `data-testid="drawer-open"`: 打开抽屉
- `data-testid="drawer-overlay"`: 抽屉遮罩
- `data-testid="drawer-panel"`: 抽屉容器
- `data-testid="drawer-close"`: 关闭抽屉

- `data-testid="table-search-input"`: 表格搜索输入
- `data-testid="table-row-*"`: 表格行
- `data-testid="pagination-prev"`: 上一页
- `data-testid="pagination-next"`: 下一页
- `data-testid="pagination-indicator"`: 分页指示

- `data-testid="drag-list"`: 拖拽列表
- `data-testid="drag-item-*"`: 拖拽项

- `data-testid="a11y-form"`: 可访问性表单
- `data-testid="a11y-name"`: 名称输入
- `data-testid="a11y-email"`: 邮箱输入
- `data-testid="a11y-submit"`: 提交按钮
- `data-testid="a11y-status"`: 状态提示（role="status"）

## 建议测试覆盖
- 下拉搜索：过滤、空结果、选中后关闭。
- 弹窗/抽屉：遮罩关闭、ESC 关闭、焦点落点。
- 表格分页：搜索过滤、上一页/下一页禁用态。
- 拖拽排序：拖拽后顺序改变。
- a11y：label/aria-label、role=dialog/status、tab 可达。
