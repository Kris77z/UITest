---
title: "Login Form"
route: "/"
type: "page"
source: "demo-app/src/app/page.tsx"
primary_flow: "form_submission"
---

# 登录表单

## 目的
收集用户账号与密码并发起登录。凭证正确会跳转 `/dashboard`；凭证错误或缺失会显示错误信息。

## 关键元素
- `data-testid="login-form"`: 登录表单容器
- `data-testid="email-input"`: 邮箱输入框
- `data-testid="password-input"`: 密码输入框
- `data-testid="submit-button"`: 提交按钮（加载中禁用）
- `data-testid="error-message"`: 错误提示（仅错误时出现）
- `data-testid="login-title"`: 页面标题

## 表单规则
- 邮箱必填；为空时提示 `"Email is required"`。
- 密码必填；为空时提示 `"Password is required"`。
- 凭证错误提示 `"Invalid email or password"`。
- 正确凭证：
  - 邮箱：`test@example.com`
  - 密码：`password123`
  - 成功后写入 `localStorage.isLoggedIn = "true"` 与 `localStorage.userEmail = email`，并跳转 `/dashboard`。

## 预期 UI 状态
- **空闲**：提交按钮可用，无错误提示。
- **加载中**：提交按钮禁用，按钮文案显示 `Signing in...`。
- **错误**：显示错误提示文案。
- **成功**：跳转 `/dashboard` 并显示仪表盘标题。

## 建议测试覆盖
- 邮箱为空 + 任意密码 -> `"Email is required"`。
- 密码为空 + 任意邮箱 -> `"Password is required"`。
- 错误凭证 -> `"Invalid email or password"`。
- 正确凭证 -> 跳转 `/dashboard` 并出现 `data-testid="dashboard-title"`。
