"use client";

import React, { useState } from "react";
// Add imports
import { CheckCircle2, Copy, FileCode2, Loader2, RefreshCw, Terminal, Wand2, Play, MessageSquare, Sparkles, XCircle, Upload, Check, AlertTriangle, Activity } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Loader } from "@/components/ui/loader";
import { Separator } from "@/components/ui/separator";
import { MarkdownView } from "@/components/ui/markdown-view";

// 1. Preparation View Replica
function PreviewPreparationView({
  serviceOk,
  targetUrl,
  targetStatus,
  selectedDoc
}: {
  serviceOk: boolean,
  targetUrl: string,
  targetStatus: { ok: boolean, error?: string },
  selectedDoc?: string
}) {
  return (
    <div className="w-full max-w-2xl border rounded-lg bg-zinc-50 dark:bg-zinc-900/50 p-4 text-xs space-y-5">
      {/* Header / Global Actions */}
      <div className="flex items-center justify-between text-muted-foreground pb-2 border-b">
        <span className="font-medium text-foreground">环境与改动文档</span>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-7 text-xs">刷新</Button>
          <Button size="sm" className="h-7 text-xs bg-primary text-primary-foreground">开始分析</Button>
        </div>
      </div>

      {/* Service Status */}
      <div className="space-y-2">
        <div className="text-muted-foreground mb-1 text-[11px] uppercase tracking-wider font-semibold">Service Status</div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-md border p-3 bg-background flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Agent Service</span>
              <div className={serviceOk ? "text-green-600 flex items-center gap-1" : "text-red-500 flex items-center gap-1"}>
                <div className={`w-1.5 h-1.5 rounded-full ${serviceOk ? "bg-green-500" : "bg-red-500"}`} />
                {serviceOk ? "已启动" : "未启动"}
              </div>
            </div>
            <div className="text-muted-foreground truncate opacity-70">{serviceOk ? "http://localhost:8000" : "N/A"}</div>
          </div>
          <div className="rounded-md border p-3 bg-background flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Target Service</span>
              <div className={targetStatus.ok ? "text-green-600 flex items-center gap-1" : "text-red-500 flex items-center gap-1"}>
                <div className={`w-1.5 h-1.5 rounded-full ${targetStatus.ok ? "bg-green-500" : "bg-red-500"}`} />
                {targetStatus.ok ? "可用" : "不可用"}
              </div>
            </div>
            <div className="text-muted-foreground truncate opacity-70">{targetUrl}</div>
          </div>
        </div>
      </div>

      {/* Target URL */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="text-muted-foreground text-[11px] uppercase tracking-wider font-semibold">Target URL</div>
          <Button size="sm" variant="outline" className="h-6 text-[10px] gap-1 px-2">
            <Check className="w-3 h-3" /> Check
          </Button>
        </div>
        <Input
          className="h-9 text-xs font-mono bg-background"
          value={targetUrl}
          readOnly
          placeholder="http://localhost:3002"
        />
        {targetStatus.error && (
          <div className="text-red-500 text-[11px]">{targetStatus.error}</div>
        )}
      </div>

      {/* Change Docs */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="text-muted-foreground text-[11px] uppercase tracking-wider font-semibold">Change Documents</div>
          <Button size="sm" variant="outline" className="h-6 text-[10px] gap-1 px-2">
            <Upload className="w-3 h-3" /> Upload .md
          </Button>
        </div>

        <div className="text-muted-foreground text-[11px] opacity-80">Dir: /Users/mock/project/docs/changes</div>

        {selectedDoc && (
          <div className="flex items-center justify-between p-2 rounded bg-primary/5 border border-primary/10 text-primary text-[11px]">
            <span className="font-medium flex items-center gap-1">
              <FileCode2 className="w-3 h-3" /> {selectedDoc}
            </span>
            <Button size="sm" variant="ghost" className="h-5 w-5 p-0 hover:bg-primary/20"><XCircle className="w-3.5 h-3.5" /></Button>
          </div>
        )}

        {!selectedDoc && (
          <div className="flex flex-wrap gap-2">
            {["feature-login.md", "fix-auth-bug.md"].map((file) => (
              <label key={file} className="cursor-pointer group flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs bg-background hover:bg-muted/50 transition-colors">
                <input
                  className="accent-primary"
                  type="radio"
                  name="change-doc"
                  checked={selectedDoc === file}
                  readOnly
                />
                <span className="group-hover:text-foreground transition-colors">{file}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      {/* History */}
      <div className="space-y-2">
        <div className="flex items-center justify-between mb-1">
          <div className="text-muted-foreground text-[11px] uppercase tracking-wider font-semibold">Run History</div>
          <Button variant="ghost" size="sm" className="h-6 w-6 p-0"><RefreshCw className="w-3 h-3" /></Button>
        </div>
        <select className="w-full h-9 rounded-md border border-input bg-background px-2 text-xs">
          <option>Latest Run</option>
          {/* Mock options */}
          <option>2026-01-08 10:00 · PASS</option>
          <option>2026-01-07 15:30 · FAIL</option>
        </select>
      </div>
    </div>
  )
}

// New Component: AI Analysis Dashboard
function AIAnalysisDashboard({ analysis }: { analysis: any }) {
  if (!analysis) return null;

  const getComplexityColor = (level: string) => {
    switch (level?.toLowerCase()) {
      case "high": return "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 border-red-200 dark:border-red-800";
      case "medium": return "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-amber-200 dark:border-amber-800";
      case "low": return "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 border-green-200 dark:border-green-800";
      default: return "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400";
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-500">
      {/* Header: Summary & Complexity */}
      <div className="flex items-start justify-between gap-4">
        <div className="text-sm text-foreground/90 leading-relaxed font-medium">
          {analysis.summary}
        </div>
        <Badge variant="outline" className={`shrink-0 font-mono text-[10px] uppercase border px-2 py-0.5 h-6 capitalize ${getComplexityColor(analysis.complexity)}`}>
          <Activity className="w-3 h-3 mr-1" />
          {analysis.complexity} Complexity
        </Badge>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Key Findings */}
        <div className="space-y-2">
          <div className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground flex items-center gap-1.5">
            <Sparkles className="w-3 h-3" /> Key Findings
          </div>
          <div className="bg-white dark:bg-zinc-900/30 border rounded-md p-3 space-y-2">
            {analysis.key_findings?.map((finding: string, i: number) => (
              <div key={i} className="flex items-start gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-green-500 mt-0.5 shrink-0" />
                <span>{finding}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Risks */}
        <div className="space-y-2">
          <div className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground flex items-center gap-1.5">
            <AlertTriangle className="w-3 h-3" /> Potential Risks
          </div>
          <div className="bg-red-50/50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/30 rounded-md p-3 space-y-2">
            {analysis.risks?.map((risk: string, i: number) => (
              <div key={i} className="flex items-start gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                <AlertTriangle className="w-3.5 h-3.5 text-red-500/80 mt-0.5 shrink-0" />
                <span>{risk}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// 2. Strategy Card Replica
function PreviewStrategyCard({
  plan,
  isLoading,
  isAdjusting,
}: {
  plan: any;
  isLoading: boolean;
  isAdjusting: boolean;
}) {
  return (
    <div className="w-full max-w-2xl space-y-4">
      {/* Previous Plan (Collapsed) */}
      {isAdjusting && plan && (
        <details className="border rounded-lg bg-zinc-50 dark:bg-zinc-900/50 p-3 text-xs">
          <summary className="cursor-pointer text-muted-foreground">上次方案（点击展开）</summary>
          <div className="mt-3 font-mono text-xs text-foreground/80 whitespace-pre-wrap max-h-[240px] overflow-y-auto">
            {plan.raw_plan}
          </div>
        </details>
      )}

      {/* Reasoning Panel */}
      <div className="my-2 border rounded-lg overflow-hidden bg-zinc-50 dark:bg-zinc-900/50 transition-all duration-300">
        <div className="w-full h-9 flex items-center justify-between px-3 text-xs font-medium text-zinc-500 bg-zinc-100/50 dark:bg-zinc-800/50 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            {isLoading ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                <Loader variant="loading-dots" text={isAdjusting ? "AI 正在重新分析" : "AI 正在分析"} size="sm" className="text-zinc-500" />
              </>
            ) : (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                <span className="text-foreground">AI 分析完成</span>
              </>
            )}
          </div>
        </div>
        <div className="px-3 py-3 min-h-[100px]">
          {isLoading ? (
            <div className="text-xs text-zinc-600 dark:text-zinc-400 font-mono leading-relaxed space-y-2 animate-in fade-in duration-300">
              <div className="flex items-center gap-3"><CheckCircle2 className="w-3.5 h-3.5 text-green-500" /><span>扫描项目结构...</span></div>
              <div className="flex items-center gap-3"><CheckCircle2 className="w-3.5 h-3.5 text-green-500" /><span>识别页面组件...</span></div>
              <div className="flex items-center gap-3 text-zinc-800 dark:text-zinc-200 font-medium">
                <div className="w-3.5 h-3.5 flex items-center justify-center"><Loader variant="circular" size="sm" className="w-3 h-3 border-zinc-500 border-t-transparent" /></div>
                <span>分析交互逻辑...</span>
              </div>
            </div>
          ) : (
            <>
              {plan?.analysis ? (
                <AIAnalysisDashboard analysis={plan.analysis} />
              ) : (
                <div className="text-xs text-zinc-600 dark:text-zinc-400 font-mono leading-relaxed whitespace-pre-wrap animate-in fade-in duration-500">
                  {plan?.reasoning}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Test Plan Details */}
      {!isLoading && plan && !isAdjusting && (
        <div className="animate-in fade-in slide-in-from-bottom-2 duration-700 space-y-4">
          <div className="border rounded-lg overflow-hidden bg-zinc-50 dark:bg-zinc-900/50">
            <div className="h-9 flex items-center gap-2 px-3 text-xs font-medium text-zinc-500 bg-zinc-100/50 dark:bg-zinc-800/50 border-b border-zinc-200 dark:border-zinc-800 select-none">
              <FileCode2 className="w-3.5 h-3.5" />
              <span>test-plan.md</span>
            </div>
            <div className="p-4 max-h-[400px] overflow-y-auto">
              <MarkdownView source={plan.raw_plan} />
            </div>
          </div>

          <div className="flex gap-3">
            <Button className="shadow-sm bg-primary text-primary-foreground gap-2 px-4 h-8 text-xs">
              <Play className="w-3.5 h-3.5 fill-current" /> 执行测试
            </Button>
            <Button variant="outline" className="gap-2 h-8 text-xs">
              <RefreshCw className="w-3.5 h-3.5" /> 调整方案
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

// 3. Execution View Replica
function PreviewExecutionView({
  lines,
  isDone,
  testStatus,
  finalResult
}: {
  lines: string[];
  isDone: boolean;
  testStatus: 'running' | 'passed' | 'failed';
  finalResult?: string;
}) {
  return (
    <div className="w-full max-w-5xl flex flex-col gap-4">
      {finalResult && (
        <div className="border rounded-lg overflow-hidden bg-zinc-50 dark:bg-zinc-900/50">
          {/* Consistent Header Height: h-9 */}
          <div className="h-9 flex items-center justify-between px-3 text-xs font-medium text-zinc-500 bg-zinc-100/50 dark:bg-zinc-800/50 border-b border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center gap-2">
              <FileCode2 className="w-3.5 h-3.5" /><span>final-result.md</span>
            </div>
            {/* Ghost button without card wrapper */}
            <Button size="icon" variant="ghost" className="h-6 w-6 text-zinc-500 hover:text-foreground">
              <Copy className="w-3.5 h-3.5" />
            </Button>
          </div>
          <div className="p-4">
            <div className="max-h-[400px] overflow-y-auto">
              <MarkdownView source={finalResult} />
            </div>
            <div className="mt-3 text-[11px] text-muted-foreground">结论已归档</div>
          </div>
        </div>
      )}

      <div className="border rounded-lg overflow-hidden bg-zinc-50 dark:bg-zinc-900/50 transition-all duration-300">
        {/* Consistent Header Height: h-9 */}
        <div className="w-full h-9 flex items-center justify-between px-3 text-xs font-medium text-zinc-500 bg-zinc-100/50 dark:bg-zinc-800/50 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            {isDone ? (
              <>
                <span className={`w-1.5 h-1.5 rounded-full ${testStatus === 'passed' ? "bg-green-500" : "bg-red-500"}`} />
                <span className="text-foreground">{testStatus === 'passed' ? "执行完成" : "执行失败"}</span>
              </>
            ) : (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                <Loader variant="loading-dots" text="Agent 正在执行" size="sm" className="text-zinc-500" />
              </>
            )}
          </div>
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Agent Output</div>
        </div>
        <div className="min-h-[220px] max-h-[320px] overflow-y-auto px-3 py-3 text-xs font-mono text-zinc-600 dark:text-zinc-400 leading-relaxed whitespace-pre-wrap">
          {lines.join("\n")}
        </div>
      </div>

      {/* Actions aligned to justify-start to match StrategyCard */}

      <div className={`flex ${!isDone ? 'justify-end' : 'justify-start'} gap-3`}>
        {!isDone && (
          <Button variant="outline" size="sm" className="h-8 text-xs text-destructive hover:bg-destructive/10">停止执行</Button>
        )}
        {isDone && (
          <Button variant="outline" className="gap-2 h-8 text-xs">
            <RefreshCw className="w-3.5 h-3.5" /> 返回调整方案
          </Button>
        )}
      </div>
    </div>
  )
}

export default function FlowStylePreviewPage() {
  // --- MOCK DATA ---
  const mockPlan = {
    analysis: {
      summary: "识别到标准的登录页面结构。检测到两个核心输入框（邮箱/密码）和一个提交按钮。页面包含表单验证逻辑，但似乎缺少 CSRF 防护措施。",
      complexity: "Medium",
      key_findings: [
        "发现标准的邮箱/密码输入组合",
        "检测到客户端表单验证逻辑 (Zod)",
        "Submit 按钮在加载状态下会禁用"
      ],
      risks: [
        "未发现明显的 CSRF Token",
        "网络超时处理逻辑可能缺失",
        "错误提示信息可能不够语义化 (a11y)"
      ]
    },
    reasoning: "识别到登录页面，包含邮箱和密码输入框。\n已设计正常登录和异常边界测试用例。",
    raw_plan: `# 🧪 登录功能回归测试方案

## 测试概要

| 项目 | 值 |
|------|----|
| **目标页面** | \`/login\` |
| **测试范围** | 表单验证、登录流程、错误处理 |
| **预计耗时** | ~30 秒 |

---

## 测试场景

### 场景 1: 正常登录

| 步骤 | 动作 | 目标 / 输入 |
|------|------|-------------|
| 1 | 🌐 访问 | \`http://localhost:3002/\` |
| 2 | ⌨️ 输入 | **邮箱**: \`test@example.com\` |
| 3 | ⌨️ 输入 | **密码**: \`password123\` |
| 4 | 🖱️ 点击 | **登录按钮** |
| 5 | 👁️ 验证 | 跳转至 \`/dashboard\` |

---

### 场景 2: 空表单提交

| 步骤 | 动作 | 预期结果 |
|------|------|----------|
| 1 | 🌐 访问 | \`/login\` |
| 2 | 🖱️ 点击 | **登录按钮** (不填任何内容) |
| 3 | 👁️ 验证 | 显示 \`[data-testid="error-message"]\` |

---

### 场景 3: 无效邮箱格式

| 步骤 | 动作 | 输入 / 预期 |
|------|------|-------------|
| 1 | ⌨️ 输入 | **邮箱**: \`not-an-email\` |
| 2 | 🖱️ 点击 | **登录按钮** |
| 3 | 👁️ 验证 | 显示格式错误提示 |

---

> **注意**: 以上测试用例基于代码静态分析自动生成，可能需要根据实际业务逻辑调整。
`
  };

  const mockLogsRunning = [
    "$ Initializing AI Agent...",
    "> Navigating to target URL",
    "> Step 1: Input email address",
    "> Step 2: Input password",
    "> Thinking..."
  ];

  const mockLogsPassed = [
    ...mockLogsRunning,
    "> Step 3: Click login button",
    "> Step 4: Validate dashboard element",
    "",
    "✅ Agent completed task successfully."
  ];

  const mockLogsFailed = [
    ...mockLogsRunning,
    "> Step 3: Click login button",
    "Error: Timeout exceeded waiting for element '#dashboard'",
    "",
    "❌ Agent failed to complete task."
  ];

  const longFinalResultPassed = `# 测试完成报告

## 执行摘要

| 项目 | 结果 |
|------|------|
| **测试状态** | ✅ 通过 (PASSED) |
| **执行时长** | 23.5 秒 |
| **覆盖用例** | 4 / 4 (100%) |
| **目标 URL** | http://localhost:3002 |

---

## 详细步骤

### Step 1: 访问登录页
- 导航至 \`http://localhost:3002/login\`
- 页面加载成功，检测到登录表单

### Step 2: 输入用户凭据
- 在 \`input#email\` 输入: \`test@example.com\`
- 在 \`input#password\` 输入: \`********\`

### Step 3: 提交登录
- 点击 \`button[type="submit"]\`
- 等待网络请求完成

### Step 4: 验证跳转
- 成功跳转至 \`/dashboard\`
- 检测到元素 \`h1.welcome-title\` 包含文本 "欢迎回来"

---

## AI 分析

> **核心发现**: 登录流程运行正常，表单验证、网络请求、页面跳转均符合预期。

**建议:**
1. 考虑增加"密码错误"的异常场景测试
2. 测试"Remember Me"复选框功能
3. 添加网络延迟/超时情况的容错测试

---
*报告生成时间: 2026-01-09 09:15:32*
`;

  const longFinalResultFailed = `# 测试失败报告

## 执行摘要

| 项目 | 结果 |
|------|------|
| **测试状态** | ❌ 失败 (FAILED) |
| **执行时长** | 45.2 秒 (超时) |
| **失败步骤** | Step 4: 验证跳转 |
| **目标 URL** | http://localhost:3002 |

---

## 错误详情

\`\`\`
TimeoutError: Waiting for selector '#dashboard h1.welcome-title' failed.
Timeout: 30000ms exceeded.
\`\`\`

### 失败上下文
- **最后成功步骤**: Step 3 - 点击登录按钮
- **当前 URL**: \`http://localhost:3002/login\` (未跳转)
- **可能原因**: 登录请求返回了错误状态，或服务端未正常响应

---

## 网络请求日志

| 时间 | 方法 | URL | 状态 |
|------|------|-----|------|
| 09:10:01 | GET | /login | 200 |
| 09:10:05 | POST | /api/auth/login | 401 |

---

## AI 分析

> **核心问题**: 登录 API 返回 401 状态码，表示用户凭据无效或授权失败。

**排查建议:**
1. 检查测试账户的用户名/密码是否正确
2. 确认数据库中存在该测试用户
3. 检查 \`/api/auth/login\` 接口是否正常运行

---
*报告生成时间: 2026-01-09 09:16:45*
`;

  return (
    <DashboardShell>
      <div className="space-y-12 pb-20">
        <header className="space-y-2 border-b pb-6">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Unified Test Flow Storyboard (High-Fidelity)</h1>
          <p className="text-muted-foreground">
            Pixel-perfect replica of the actual components (`PrepareView`, `StrategyCard`, `ExecutionView`) to verify exact visual states.
          </p>
        </header>

        {/* STEP 1: PREPARATION */}
        <section className="space-y-6">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="h-6 w-6 rounded-full flex items-center justify-center p-0">1</Badge>
            <h2 className="text-xl font-semibold">Preparation Phase (Replica)</h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* State 1: Error */}
            <div className="space-y-2">
              <span className="text-xs font-mono text-muted-foreground uppercase">State: Services Disconnected</span>
              <PreviewPreparationView
                serviceOk={false}
                targetUrl=""
                targetStatus={{ ok: false, error: "Connection refused" }}
              />
            </div>
            {/* State 2: Ready */}
            <div className="space-y-2">
              <span className="text-xs font-mono text-muted-foreground uppercase">State: Ready To Analyze</span>
              <PreviewPreparationView
                serviceOk={true}
                targetUrl="http://localhost:3002"
                targetStatus={{ ok: true }}
                selectedDoc="feature-login.md"
              />
            </div>
          </div>
        </section>

        <Separator />

        {/* STEP 2: PLANNING */}
        <section className="space-y-6">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="h-6 w-6 rounded-full flex items-center justify-center p-0">2</Badge>
            <h2 className="text-xl font-semibold">Planning Phase (Replica)</h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-2">
              <span className="text-xs font-mono text-muted-foreground uppercase">State: Analying (Loading)</span>
              <PreviewStrategyCard isLoading={true} isAdjusting={false} plan={null} />
            </div>
            <div className="space-y-2">
              <span className="text-xs font-mono text-muted-foreground uppercase">State: Plan Generated</span>
              <PreviewStrategyCard isLoading={false} isAdjusting={false} plan={mockPlan} />
            </div>
          </div>
        </section>

        <Separator />

        {/* STEP 3: EXECUTION */}
        <section className="space-y-6">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="h-6 w-6 rounded-full flex items-center justify-center p-0">3</Badge>
            <h2 className="text-xl font-semibold">Execution Phase (Replica)</h2>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
            <div className="space-y-2">
              <span className="text-xs font-mono text-muted-foreground uppercase">State: Running</span>
              <PreviewExecutionView
                isDone={false}
                testStatus="running"
                lines={mockLogsRunning}
              />
            </div>

            <div className="space-y-2">
              <span className="text-xs font-mono text-muted-foreground uppercase">State: Passed</span>
              <PreviewExecutionView
                isDone={true}
                testStatus="passed"
                lines={mockLogsPassed}
                finalResult={longFinalResultPassed}
              />
            </div>

            <div className="space-y-2">
              <span className="text-xs font-mono text-muted-foreground uppercase">State: Failed</span>
              <PreviewExecutionView
                isDone={true}
                testStatus="failed"
                lines={mockLogsFailed}
                finalResult={longFinalResultFailed}
              />
            </div>
          </div>
        </section>

        <Separator />

        {/* STEP 4: SSE LIVE DEMO */}
        <section className="space-y-6">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="h-6 w-6 rounded-full flex items-center justify-center p-0">4</Badge>
            <h2 className="text-xl font-semibold">SSE Streaming Demo (Live)</h2>
          </div>

          <p className="text-sm text-muted-foreground">
            点击下方按钮，实时体验 "Active Exploration → LLM 生成" 的流式反馈效果。
            <br />
            <span className="text-amber-600 dark:text-amber-400">⚠️ 需要先启动 agent-service (localhost:8000)</span>
          </p>

          <StreamingDemo />
        </section>

      </div>
    </DashboardShell>
  );
}

// SSE Streaming Demo Component
function StreamingDemo() {
  const [isStreaming, setIsStreaming] = React.useState(false);
  const [logs, setLogs] = React.useState<{ timestamp: string, message: string }[]>([]);
  const [result, setResult] = React.useState<any>(null);
  const [error, setError] = React.useState<string | null>(null);
  const logsEndRef = React.useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  React.useEffect(() => {
    scrollToBottom();
  }, [logs]);

  const handleStart = async () => {
    setIsStreaming(true);
    setLogs([]);
    setResult(null);
    setError(null);

    try {
      const response = await fetch("http://localhost:8000/api/generate-plan-stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target_url: "http://localhost:3002" }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No response body");

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const event = JSON.parse(line.slice(6));
              if (event.type === "status") {
                setLogs((prev) => [...prev, { timestamp: event.timestamp, message: event.message }]);
              } else if (event.type === "result") {
                setResult(event.data);
              } else if (event.type === "error") {
                setError(event.message);
              }
            } catch (e) {
              console.warn("Parse error:", line);
            }
          }
        }
      }
    } catch (err: any) {
      setError(err.message || "Connection failed");
    } finally {
      setIsStreaming(false);
    }
  };

  return (
    <div className="space-y-4 max-w-3xl">
      <div className="flex gap-3">
        <Button
          onClick={handleStart}
          disabled={isStreaming}
          className="gap-2 h-8 text-xs"
        >
          {isStreaming ? (
            <><Loader variant="circular" size="sm" className="w-3 h-3" /> 处理中...</>
          ) : (
            <><Sparkles className="w-3.5 h-3.5" /> 开始 SSE 流式生成</>
          )}
        </Button>
        {logs.length > 0 && !isStreaming && (
          <Button variant="outline" className="h-8 text-xs" onClick={() => { setLogs([]); setResult(null); setError(null); }}>
            清空日志
          </Button>
        )}
      </div>

      {/* Log Viewer - Consistent Card Style */}
      <div className="border rounded-lg overflow-hidden bg-zinc-50 dark:bg-zinc-900/50">
        <div className="h-9 flex items-center justify-between px-3 text-xs font-medium text-zinc-500 bg-zinc-100/50 dark:bg-zinc-800/50 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            {isStreaming ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                <Loader variant="loading-dots" text="处理中" size="sm" className="text-zinc-500" />
              </>
            ) : logs.length > 0 ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                <span className="text-foreground">处理完成</span>
              </>
            ) : (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                <span>等待开始</span>
              </>
            )}
          </div>
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">Agent Output</span>
        </div>
        <div className="p-3 min-h-[150px] max-h-[250px] overflow-y-auto text-xs text-zinc-600 dark:text-zinc-400 font-mono leading-relaxed">
          {logs.length === 0 && !error && (
            <span className="text-muted-foreground">点击上方按钮开始...</span>
          )}
          {logs.map((log, i) => (
            <div key={i} className="flex gap-2">
              <span className="text-muted-foreground shrink-0">[{log.timestamp}]</span>
              <span className="text-foreground">{log.message}</span>
            </div>
          ))}
          {error && (
            <div className="text-red-500 mt-2">❌ Error: {error}</div>
          )}
          {result && (
            <div className="text-green-600 dark:text-green-400 mt-2">✅ 结果已接收 (查看下方)</div>
          )}
          <div ref={logsEndRef} />
        </div>
      </div>

      {/* Result Preview */}
      {result && (
        <div className="border rounded-lg overflow-hidden bg-zinc-50 dark:bg-zinc-900/50 animate-in fade-in duration-500">
          <div className="h-9 flex items-center gap-2 px-3 text-xs font-medium text-zinc-500 bg-zinc-100/50 dark:bg-zinc-800/50 border-b">
            <FileCode2 className="w-3.5 h-3.5" />
            <span>生成的测试方案 (analysis.summary)</span>
          </div>
          <div className="p-4">
            <AIAnalysisDashboard analysis={result.analysis} />
          </div>
        </div>
      )}
    </div>
  );
}
