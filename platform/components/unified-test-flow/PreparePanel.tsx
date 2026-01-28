import React from "react";
import { motion } from "framer-motion";
import { Bot, Check, GitBranch, MessageSquare, RefreshCw, XCircle, Sparkles } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { Loader } from "@/components/ui/loader";
import { GitChangesCard } from "./GitChangesCard";
import { GitChangeInfo } from "./types";
import { toast } from "sonner";

interface PreparePanelProps {
    testMode: 'light' | 'codebase' | 'browser-agent';
    setTestMode: (mode: 'light' | 'codebase' | 'browser-agent') => void;
    agentUrl: string;
    setAgentUrl: (v: string) => void;
    agentStatus: { ok?: boolean; error?: string } | null;
    isCheckingAgentStatus: boolean;
    checkAgent: () => Promise<boolean>;
    browserAgentStatus?: { ok?: boolean; error?: string } | null;
    browserAgentUrl: string;
    setBrowserAgentUrl: (v: string) => void;
    targetUrl: string;
    setTargetUrl: (v: string) => void;
    targetStatus: { ok?: boolean; error?: string } | null;
    isCheckingTarget: boolean;
    checkTargetUrl: () => Promise<boolean>;
    browserAgentTask: string;
    setBrowserAgentTask: (v: string) => void;
    browserAgentResult: { success: boolean; output?: string; error?: string } | null;
    isBrowserAgentRunning: boolean;
    runBrowserAgentTask: () => Promise<void>;
    smokeTestResult: {
        passed: boolean;
        total: number;
        passed_count: number;
        failed_count: number;
        total_issues: number;
        total_warnings: number;
        skills: Array<{
            skill_name: string;
            passed: boolean;
            issues: string[];
            warnings: string[];
            details: Record<string, unknown>;
        }>;
    } | null;
    isRunningSmokeTest: boolean;
    projectPath: string;
    setProjectPath: (v: string) => void;
    compareBranch: string;
    setCompareBranch: (v: string) => void;
    detectGitChanges: (options?: { silent?: boolean }) => Promise<GitChangeInfo | null>;
    isLoadingGit: boolean;
    gitInfo: GitChangeInfo | null;
    testIntent: string;
    setTestIntent: (v: string) => void;
    isLoadingPlan: boolean;
    handleStartAnalysis: () => Promise<void>;
    ensureServices: (options?: { silent?: boolean }) => Promise<boolean>;
}

export function PreparePanel(props: PreparePanelProps) {
    const {
        testMode,
        setTestMode,
        agentUrl,
        setAgentUrl,
        agentStatus,
        isCheckingAgentStatus,
        checkAgent,
        browserAgentStatus,
        browserAgentUrl,
        setBrowserAgentUrl,
        targetUrl,
        setTargetUrl,
        targetStatus,
        isCheckingTarget,
        checkTargetUrl,
        browserAgentTask,
        setBrowserAgentTask,
        browserAgentResult,
        isBrowserAgentRunning,
        runBrowserAgentTask,
        smokeTestResult,
        isRunningSmokeTest,
        projectPath,
        setProjectPath,
        compareBranch,
        setCompareBranch,
        detectGitChanges,
        isLoadingGit,
        gitInfo,
        testIntent,
        setTestIntent,
        isLoadingPlan,
        handleStartAnalysis,
        ensureServices,
    } = props;

    return (
        <motion.div
            key="prepare"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.05 }}
            transition={{ duration: 0.3 }}
            className="w-full flex flex-col items-center justify-center gap-4"
        >
            {/* Mode Tabs - Outside card, left-aligned */}
            <div className="w-full max-w-2xl">
                <Tabs value={testMode} onValueChange={(v) => setTestMode(v as 'light' | 'codebase' | 'browser-agent')} className="w-full">
                    <TabsList className="grid w-[400px] grid-cols-3 h-8">
                        <TabsTrigger value="light" className="text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                            ✨ Intent
                        </TabsTrigger>
                        <TabsTrigger value="codebase" className="text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                            📁 Codebase
                        </TabsTrigger>
                        <TabsTrigger value="browser-agent" className="text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                            Browser Agent
                        </TabsTrigger>
                    </TabsList>
                </Tabs>
            </div>

            <div className="w-full max-w-2xl border rounded-lg bg-zinc-50 dark:bg-zinc-900/50 p-4 text-xs space-y-4">

                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="text-muted-foreground text-[11px] uppercase tracking-wider font-semibold">
                                {testMode === 'browser-agent' ? 'Browser Agent 服务' : 'Agent 服务'}
                            </div>
                            {/* Inline Status Indicator */}
                            {isCheckingAgentStatus && (
                                <div className="flex items-center gap-1.5 text-[10px] text-zinc-500">
                                    <Loader variant="loading-dots" className="w-3 h-3" />
                                    检查中...
                                </div>
                            )}

                            {/* Status logic based on mode */}
                            {(() => {
                                const status = testMode === 'browser-agent' ? browserAgentStatus : agentStatus;
                                if (isCheckingAgentStatus) return null;

                                if (status?.ok) {
                                    return (
                                        <div className="flex items-center gap-1.5 text-[10px] text-green-600 animate-in fade-in zoom-in">
                                            <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
                                            已启动
                                        </div>
                                    );
                                }
                                if (status?.ok === false) {
                                    return (
                                        <div className="flex items-center gap-1.5 text-[10px] text-red-600 animate-in fade-in zoom-in">
                                            <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                            未启动
                                        </div>
                                    );
                                }
                                return null;
                            })()}
                        </div>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => checkAgent()}
                            disabled={isCheckingAgentStatus}
                            className="h-6 text-[10px] gap-1 px-2"
                        >
                            <Check className="w-3 h-3" />
                            {isCheckingAgentStatus ? "检查中..." : "检查"}
                        </Button>
                    </div>
                    {testMode === 'browser-agent' ? (
                        /* Editable Browser Agent URL */
                        <input
                            className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs"
                            value={browserAgentUrl}
                            onChange={(event) => setBrowserAgentUrl(event.target.value)}
                            placeholder="http://localhost:8001"
                        />
                    ) : (
                        /* Editable Agent Service URL */
                        <input
                            className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs"
                            value={agentUrl}
                            onChange={(event) => setAgentUrl(event.target.value)}
                            placeholder="http://localhost:8000"
                        />
                    )}
                    {(() => {
                        const status = testMode === 'browser-agent' ? browserAgentStatus : agentStatus;
                        return status?.error ? (
                            <div className="text-red-500 text-[11px] pl-1">{status.error}</div>
                        ) : null;
                    })()}
                </div>

                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="text-muted-foreground text-[11px] uppercase tracking-wider font-semibold">目标地址</div>
                            {/* Inline Status Indicator */}
                            {isCheckingTarget && (
                                <div className="flex items-center gap-1.5 text-[10px] text-zinc-500">
                                    <Loader variant="circular" size="sm" className="w-3 h-3" />
                                </div>
                            )}
                            {!isCheckingTarget && targetStatus?.ok && (
                                <div className="flex items-center gap-1.5 text-[10px] text-green-600 animate-in fade-in zoom-in">
                                    <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
                                    可用
                                </div>
                            )}
                            {!isCheckingTarget && targetStatus?.ok === false && (
                                <div className="flex items-center gap-1.5 text-[10px] text-red-600 animate-in fade-in zoom-in">
                                    <XCircle className="w-3.5 h-3.5" />
                                    不可用
                                </div>
                            )}
                        </div>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => checkTargetUrl()}
                            disabled={isCheckingTarget}
                            className="h-6 text-[10px] gap-1 px-2"
                        >
                            <Check className="w-3 h-3" />
                            {isCheckingTarget ? "检查中..." : "检查"}
                        </Button>
                    </div>
                    <input
                        className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs"
                        value={targetUrl}
                        onChange={(event) => setTargetUrl(event.target.value)}
                        placeholder="http://localhost:3002"
                    />
                    {targetStatus?.error && (
                        <div className="text-red-500 text-[11px] pl-1">{targetStatus.error}</div>
                    )}
                </div>

                {/* Conditional Content based on Mode */}
                {testMode === 'browser-agent' ? (
                    /* Browser Agent Mode: Direct task execution */
                    <div className="space-y-3">
                        <div className="space-y-2">
                            <div className="text-muted-foreground text-[11px] uppercase tracking-wider font-semibold flex items-center gap-1.5">
                                <Bot className="w-3 h-3" />
                                任务描述 (Task)
                            </div>
                            <Textarea
                                className="min-h-[120px] text-sm resize-none"
                                value={browserAgentTask}
                                onChange={(e) => setBrowserAgentTask(e.target.value)}
                                placeholder="用自然语言描述你希望 AI 在浏览器中执行的任务...&#10;&#10;示例：&#10;• 访问页面并检查所有链接是否可点击&#10;• 填写登录表单，用户名 test，密码 123456&#10;• 在购物车添加商品并验证价格计算&#10;&#10;💡 留空则自动探索目标 URL"
                            />
                        </div>

                        {browserAgentResult && (
                            <div className={cn(
                                "p-3 rounded-md text-xs",
                                browserAgentResult.success
                                    ? "bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800"
                                    : "bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800"
                            )}>
                                <div className="font-medium mb-1">
                                    {browserAgentResult.success ? "✅ 执行成功" : "❌ 执行失败"}
                                </div>
                                <div className="text-muted-foreground whitespace-pre-wrap max-h-[200px] overflow-auto">
                                    {browserAgentResult.success
                                        ? browserAgentResult.output
                                        : browserAgentResult.error}
                                </div>
                            </div>
                        )}

                        {/* Quality Report Card (隐形守护者模式) */}
                        {smokeTestResult && (
                            <div className={cn(
                                "p-3 rounded-md text-xs border",
                                smokeTestResult.passed
                                    ? "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800"
                                    : "bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800"
                            )}>
                                <div className="font-medium mb-2 flex items-center gap-2">
                                    {smokeTestResult.passed ? (
                                        <>
                                            <span className="text-emerald-600">🛡️</span>
                                            质量检查通过 ({smokeTestResult.passed_count}/{smokeTestResult.total})
                                        </>
                                    ) : (
                                        <>
                                            <span className="text-amber-600">⚠️</span>
                                            发现 {smokeTestResult.total_issues} 个问题
                                        </>
                                    )}
                                </div>
                                <div className="space-y-2">
                                    {smokeTestResult.skills.map((skill) => (
                                        <div key={skill.skill_name} className="text-[11px]">
                                            <div className="flex items-center gap-1.5">
                                                {skill.passed ? (
                                                    <Check className="w-3 h-3 text-green-500" />
                                                ) : (
                                                    <XCircle className="w-3 h-3 text-red-500" />
                                                )}
                                                <span className="font-medium">{skill.skill_name}</span>
                                            </div>
                                            {skill.issues.length > 0 && (
                                                <div className="ml-4 mt-1 text-red-600 dark:text-red-400">
                                                    {skill.issues.slice(0, 3).map((issue, i) => (
                                                        <div key={i} className="truncate">• {issue}</div>
                                                    ))}
                                                    {skill.issues.length > 3 && (
                                                        <div className="text-muted-foreground">... 和其他 {skill.issues.length - 3} 个问题</div>
                                                    )}
                                                </div>
                                            )}
                                            {skill.warnings.length > 0 && (
                                                <div className="ml-4 mt-1 text-amber-600 dark:text-amber-400">
                                                    {skill.warnings.slice(0, 2).map((warn, i) => (
                                                        <div key={i} className="truncate">• {warn}</div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                ) : testMode === 'light' ? (
                    /* Light Mode: Test Intent Input with optional Git Integration */
                    <div className="space-y-3">
                        {/* Optional Git Source */}
                        <div className="space-y-2 p-3 rounded-md border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/50 dark:bg-zinc-900/30">
                            <div className="flex items-center justify-between">
                                <div className="text-muted-foreground text-[10px] uppercase tracking-wider font-medium flex items-center gap-1.5">
                                    <GitBranch className="w-3 h-3" />
                                    从 Git 变更生成（可选）
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <input
                                    className="flex-1 h-7 rounded-md border border-input bg-background px-2 text-xs"
                                    value={projectPath}
                                    onChange={(e) => setProjectPath(e.target.value)}
                                    placeholder="项目路径（可选，用于读取 Git 变更）"
                                />
                                <select
                                    className="w-24 h-7 rounded-md border border-input bg-background px-1 text-xs"
                                    value={compareBranch}
                                    onChange={(e) => setCompareBranch(e.target.value)}
                                >
                                    <option value="">自动</option>
                                    <option value="main">main</option>
                                    <option value="develop">develop</option>
                                    <option value="master">master</option>
                                </select>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-[10px] px-2 gap-1"
                                    disabled={!projectPath || isLoadingGit}
                                    onClick={async () => {
                                        const result = await detectGitChanges();
                                        // Auto-fill intent after detection using returned data
                                        if (result?.success) {
                                            const lines: string[] = [];
                                            if (result.summary) {
                                                lines.push(`## 变更概要\n${result.summary}`);
                                            }
                                            if (result.affected_routes?.length) {
                                                lines.push(`\n## 影响路由\n${result.affected_routes.map(r => `• ${r}`).join('\n')}`);
                                            }
                                            if (result.changes) {
                                                const fileList = [
                                                    ...result.changes.modified.map(f => `M ${f}`),
                                                    ...result.changes.added.map(f => `A ${f}`),
                                                ].slice(0, 10);
                                                if (fileList.length) {
                                                    lines.push(`\n## 变更文件\n${fileList.join('\n')}`);
                                                }
                                            }
                                            if (lines.length) {
                                                setTestIntent(lines.join('\n'));
                                                toast.success("已从 Git 变更生成测试意图");
                                            } else {
                                                toast.info("未检测到有意义的变更内容");
                                            }
                                        }
                                    }}
                                >
                                    <RefreshCw className={cn("w-3 h-3", isLoadingGit && "animate-spin")} />
                                    {isLoadingGit ? "检测中" : "生成意图"}
                                </Button>
                            </div>
                            {gitInfo?.success && (
                                <div className="text-[10px] text-green-600 dark:text-green-400 flex items-center gap-1">
                                    <Check className="w-3 h-3" />
                                    已检测到 {(gitInfo.changes?.modified?.length || 0) + (gitInfo.changes?.added?.length || 0)} 个变更文件
                                </div>
                            )}
                        </div>

                        {/* Main Intent Input */}
                        <div className="space-y-2">
                            <div className="text-muted-foreground text-[11px] uppercase tracking-wider font-semibold flex items-center gap-1.5">
                                <MessageSquare className="w-3 h-3" />
                                测试意图 (Intent)
                            </div>
                            <Textarea
                                className="min-h-[140px] text-sm resize-none"
                                value={testIntent}
                                onChange={(e) => setTestIntent(e.target.value)}
                                placeholder="描述你想测试的功能或变更...&#10;&#10;示例：&#10;• 测试登录流程，包括正确和错误密码场景&#10;• Header 颜色从蓝色改为红色，验证视觉效果&#10;• 购物车添加商品后总价计算是否正确&#10;&#10;💡 提示：可点击上方「生成意图」从 Git 自动填充"
                            />
                        </div>
                    </div>
                ) : (
                    /* Codebase Mode: Git Changes Section */
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <div className="text-muted-foreground text-[11px] uppercase tracking-wider font-semibold flex items-center gap-1.5">
                                <GitBranch className="w-3 h-3" />
                                Git 变更检测
                            </div>
                            <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => detectGitChanges()}
                                disabled={isLoadingGit}
                                className="h-6 w-6 p-0"
                            >
                                <RefreshCw className="w-3 h-3" />
                            </Button>
                        </div>
                        {/* Project Path Input */}
                        <input
                            className="w-full h-8 rounded-md border border-input bg-background px-3 text-xs"
                            value={projectPath}
                            onChange={(event) => setProjectPath(event.target.value)}
                            placeholder="请输入项目绝对路径"
                        />
                        <div className="flex items-center gap-2">
                            <select
                                className="flex-1 h-8 rounded-md border border-input bg-background px-3 text-xs"
                                value={compareBranch}
                                onChange={(event) => setCompareBranch(event.target.value)}
                            >
                                <option value="">自动选择 (main/develop/master)</option>
                                <option value="main">main</option>
                                <option value="develop">develop</option>
                            </select>
                            <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                                对比分支
                            </span>
                        </div>
                        {/* Git Changes Display */}
                        <div className="rounded-md border p-3 bg-background">
                            <GitChangesCard gitInfo={gitInfo} isLoading={isLoadingGit} />
                        </div>
                    </div>
                )}

                <div className="flex items-center justify-end gap-3 pt-2">
                    {testMode === 'browser-agent' ? (
                        /* Browser Agent Mode: Run button */
                        <Button
                            size="sm"
                            onClick={runBrowserAgentTask}
                            disabled={isBrowserAgentRunning || !targetUrl.trim()}
                            className="h-8 text-xs px-4 bg-primary text-primary-foreground shadow-sm"
                        >
                            {isBrowserAgentRunning ? (
                                <>
                                    <Loader variant="loading-dots" className="w-3.5 h-3.5 mr-2" />
                                    执行中...
                                </>
                            ) : (
                                <>
                                    <Bot className="w-3.5 h-3.5 mr-2" />
                                    运行 Agent
                                </>
                            )}
                        </Button>
                    ) : (
                        <>
                            {testMode === 'codebase' && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-8 text-xs px-4"
                                    onClick={() => {
                                        ensureServices();
                                        detectGitChanges();
                                    }}
                                    disabled={isLoadingGit}
                                >
                                    <RefreshCw className={cn("w-3.5 h-3.5 mr-2", isLoadingGit && "animate-spin")} />
                                    {isLoadingGit ? "刷新中..." : "刷新"}
                                </Button>
                            )}
                            <Button
                                size="sm"
                                onClick={handleStartAnalysis}
                                disabled={
                                    !agentStatus?.ok ||
                                    !targetStatus?.ok ||
                                    isLoadingPlan ||
                                    (testMode === 'codebase' && (!projectPath || !gitInfo?.success))
                                }
                                className="h-8 text-xs px-4 bg-primary text-primary-foreground shadow-sm"
                                title={
                                    !agentStatus?.ok ? "Agent 服务不可用" :
                                        !targetStatus?.ok ? "目标服务不可用" :
                                            testMode === 'codebase' && !projectPath ? "请输入项目路径" :
                                                testMode === 'codebase' && !gitInfo?.success ? "请先检测 Git 变更" :
                                                    testMode === 'light' && !testIntent.trim() ? "将使用自动探索模式" :
                                                        ""
                                }
                            >
                                <Sparkles className="w-3.5 h-3.5 mr-2 fill-current" />
                                {isLoadingPlan ? "分析中..." : "开始分析"}
                            </Button>
                        </>
                    )}
                </div>
            </div>
        </motion.div>
    );
}
