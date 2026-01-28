"use client";

import React, { useState, useEffect, useRef } from "react";
import { CheckCircle2, Play, FileCode2, Terminal, XCircle, Sparkles, RefreshCw, MessageSquare, Copy, Check, Upload, AlertTriangle, Activity, GitBranch, ChevronDown, Bot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { ChainOfThought } from "@/components/ai-elements";
import { Loader } from "@/components/ui/loader";
import { AiTrigger } from "@/components/ai-trigger";
import { MarkdownView } from "@/components/ui/markdown-view";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
    motion,
    useMotionValue,
    useMotionTemplate,
    useAnimationFrame,
    AnimatePresence
} from "framer-motion";

// --- TYPES ---
interface AnalysisResult {
    summary: string;
    complexity: string;
    key_findings: string[];
    risks: string[];
}

interface TestPlan {
    analysis?: AnalysisResult;
    reasoning: string;
    scenarios: { name: string; steps: string[]; expected: string }[];
    raw_plan: string;
}

interface ServiceStatus {
    agentService?: { ok?: boolean; url?: string; configured?: boolean };
    demoApp?: { ok?: boolean; url?: string; configured?: boolean };
}

interface GitChangeInfo {
    success: boolean;
    summary?: string;
    affected_routes?: string[];
    changes?: {
        modified: string[];
        added: string[];
        untracked: string[];
    };
    error?: string;
    base_branch?: string;    // 对比的基准分支
    project_path?: string;   // 检测的项目路径
}

// --- COMPONENTS ---

// AI Analysis Dashboard Component
function AIAnalysisDashboard({ analysis }: { analysis: AnalysisResult }) {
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
            <div className="text-sm text-foreground/90 leading-relaxed font-medium">
                {analysis.summary}
            </div>

            <div className="space-y-4">
                <div className="space-y-2">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground flex items-center gap-1.5">
                        <Sparkles className="w-3 h-3" /> 关键发现
                    </div>
                    <div className="bg-white dark:bg-zinc-900/30 border rounded-md p-3 space-y-2">
                        {analysis.key_findings?.map((finding, i) => (
                            <div key={i} className="flex items-start gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                                <CheckCircle2 className="w-3.5 h-3.5 text-green-500 mt-0.5 shrink-0" />
                                <span>{finding}</span>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="space-y-2">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground flex items-center gap-1.5">
                        <AlertTriangle className="w-3 h-3" /> 潜在风险
                    </div>
                    <div className="bg-red-50/50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/30 rounded-md p-3 space-y-2">
                        {analysis.risks?.map((risk, i) => (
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

// Git Changes Display Component
function GitChangesCard({ gitInfo, isLoading }: { gitInfo: GitChangeInfo | null; isLoading: boolean }) {
    if (isLoading) {
        return (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader variant="circular" size="sm" className="w-3 h-3" />
                <span>检测 Git 变更中...</span>
            </div>
        );
    }

    if (!gitInfo?.success) {
        return (
            <div className="text-xs text-muted-foreground">
                {gitInfo?.error || "Agent 将基于 Git 变更自动聚焦测试范围"}
            </div>
        );
    }

    const totalChanges = (gitInfo.changes?.modified?.length || 0) +
        (gitInfo.changes?.added?.length || 0) +
        (gitInfo.changes?.untracked?.length || 0);

    if (totalChanges === 0) {
        return (
            <div className="text-xs text-muted-foreground">
                ✅ 无本地变更
            </div>
        );
    }

    return (
        <div className="space-y-2">
            <div className="text-xs text-foreground font-medium">
                📊 {gitInfo.summary}
            </div>
            {gitInfo.base_branch && (
                <div className="text-[11px] text-muted-foreground">
                    对比分支: <span className="font-mono text-foreground/80">{gitInfo.base_branch}</span>
                </div>
            )}
            {gitInfo.affected_routes && gitInfo.affected_routes.length > 0 && (
                <div className="flex items-center gap-2 text-xs">
                    <span className="text-muted-foreground">🎯 受影响路由:</span>
                    <div className="flex gap-1.5 flex-wrap">
                        {gitInfo.affected_routes.map((route) => (
                            <span key={route} className="px-1.5 py-0.5 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 rounded text-[10px] font-mono">
                                {route}
                            </span>
                        ))}
                    </div>
                </div>
            )}
            <div className="flex gap-3 text-[11px] text-muted-foreground">
                {(gitInfo.changes?.modified?.length || 0) > 0 && (
                    <span>📝 {gitInfo.changes!.modified.length} modified</span>
                )}
                {(gitInfo.changes?.untracked?.length || 0) > 0 && (
                    <span>✨ {gitInfo.changes!.untracked.length} new</span>
                )}
            </div>
        </div>
    );
}

// Streaming Message Type
interface StreamingMessage {
    type: "status" | "result" | "error";
    timestamp?: string;
    message?: string;
    data?: any;
}

// 1. Strategy Card (AI 生成的测试方案 + 调整输入框)
function StrategyCard({
    plan,
    isLoading,
    isAdjusting,
    streamingMessages,
    onExecute,
    onAdjust
}: {
    plan: TestPlan | null;
    isLoading: boolean;
    isAdjusting: boolean;
    streamingMessages: StreamingMessage[];
    onExecute: () => void;
    onAdjust: (feedback: string) => void;
}) {
    const [feedback, setFeedback] = useState("");
    const [showFeedbackInput, setShowFeedbackInput] = useState(false);

    const handleAdjust = () => {
        if (feedback.trim()) {
            onAdjust(feedback);
            setFeedback("");
            setShowFeedbackInput(false);
        }
    };

    // Get status messages for display
    const statusMessages = streamingMessages.filter(m => m.type === "status");

    return (
        <div className="w-full max-w-2xl animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-4">
            {/* Previous Plan (Collapsed during adjust) */}
            {isAdjusting && plan && (
                <details className="border rounded-lg bg-zinc-50 dark:bg-zinc-900/50 p-3 text-xs">
                    <summary className="cursor-pointer text-muted-foreground">
                        上次方案（点击展开）
                    </summary>
                    <div className="mt-3 font-mono text-xs text-foreground/80 whitespace-pre-wrap max-h-[240px] overflow-y-auto">
                        {plan.raw_plan}
                    </div>
                </details>
            )}

            {/* Loading Status Panel - Only show when loading */}
            {isLoading && (
                <div className="my-2 border rounded-lg overflow-hidden bg-zinc-50 dark:bg-zinc-900/50 transition-all duration-300">
                    <div className="w-full h-9 flex items-center justify-between px-3 text-xs font-medium text-zinc-500 bg-zinc-100/50 dark:bg-zinc-800/50 border-b border-zinc-200 dark:border-zinc-800">
                        <div className="flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                            <Loader
                                variant="loading-dots"
                                text={isAdjusting ? "AI 正在重新分析" : "AI 正在分析"}
                                size="sm"
                                className="text-zinc-500"
                            />
                        </div>
                    </div>

                    <div className="px-3 py-3 min-h-[100px]">
                        <div className="text-xs text-zinc-600 dark:text-zinc-400 font-mono leading-relaxed space-y-2 animate-in fade-in duration-300">
                            {statusMessages.length > 0 ? (
                                // Show real streaming messages
                                statusMessages.map((msg, idx) => {
                                    const isLast = idx === statusMessages.length - 1;
                                    return (
                                        <div key={idx} className={`flex items-center gap-3 ${isLast ? 'text-zinc-800 dark:text-zinc-200 font-medium' : ''}`}>
                                            {isLast ? (
                                                <div className="w-3.5 h-3.5 flex items-center justify-center">
                                                    <Loader variant="circular" size="sm" className="w-3 h-3 border-zinc-500 border-t-transparent" />
                                                </div>
                                            ) : (
                                                <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />
                                            )}
                                            <span>{msg.message}</span>
                                            {msg.timestamp && (
                                                <span className="text-[10px] text-muted-foreground/50 ml-auto">{msg.timestamp}</span>
                                            )}
                                        </div>
                                    );
                                })
                            ) : (
                                // Fallback static loading
                                <div className="flex items-center gap-3 text-zinc-800 dark:text-zinc-200 font-medium">
                                    <div className="w-3.5 h-3.5 flex items-center justify-center">
                                        <Loader variant="circular" size="sm" className="w-3 h-3 border-zinc-500 border-t-transparent" />
                                    </div>
                                    <span>正在连接 AI 服务...</span>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}


            {/* Test Plan Details */}
            {!isLoading && plan && !isAdjusting && (
                <div className="animate-in fade-in slide-in-from-bottom-2 duration-700 space-y-4">
                    <div className="border rounded-lg overflow-hidden bg-zinc-50 dark:bg-zinc-900/50">
                        <div className="h-9 flex items-center gap-2 px-3 text-xs font-medium text-zinc-500 bg-zinc-100/50 dark:bg-zinc-800/50 border-b border-zinc-200 dark:border-zinc-800 select-none">
                            <FileCode2 className="w-3.5 h-3.5" />
                            <span>test-plan.md</span>
                        </div>
                        <div className={cn(
                            "p-4 overflow-y-auto transition-all duration-300",
                            showFeedbackInput ? "min-h-[200px] max-h-[40vh]" : "min-h-[500px] max-h-[70vh]"
                        )}>
                            <MarkdownView source={plan.raw_plan} />
                        </div>
                    </div>

                    {/* Feedback Input */}
                    {showFeedbackInput && (
                        <div className="border rounded-lg overflow-hidden bg-zinc-50 dark:bg-zinc-900/50 animate-in fade-in">
                            <div className="flex items-center gap-2 px-3 py-1.5 bg-muted/40 border-b text-xs font-medium text-muted-foreground select-none">
                                <MessageSquare className="w-3 h-3" />
                                <span>描述您想要的调整</span>
                            </div>
                            <div className="p-4 space-y-3">
                                <Textarea
                                    value={feedback}
                                    onChange={(e) => setFeedback(e.target.value)}
                                    placeholder="例如：增加对空密码的测试..."
                                    className="min-h-[100px] text-sm font-mono bg-background"
                                />
                                <div className="flex gap-2">
                                    <Button
                                        onClick={handleAdjust}
                                        disabled={!feedback.trim()}
                                        className="gap-2 h-8 text-xs"
                                    >
                                        <Sparkles className="w-3.5 h-3.5" /> 调整方案
                                    </Button>
                                    <Button
                                        variant="outline"
                                        onClick={() => setShowFeedbackInput(false)}
                                        className="h-8 text-xs"
                                    >
                                        取消
                                    </Button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Actions */}
                    <div className="flex gap-3">
                        <Button
                            onClick={onExecute}
                            className="shadow-sm bg-primary text-primary-foreground gap-2 px-4 h-8 text-xs"
                        >
                            <Play className="w-3.5 h-3.5 fill-current" /> 执行测试
                        </Button>
                        {!showFeedbackInput && (
                            <Button
                                variant="outline"
                                onClick={() => setShowFeedbackInput(true)}
                                className="gap-2 h-8 text-xs"
                            >
                                <RefreshCw className="w-3.5 h-3.5" /> 调整方案
                            </Button>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

// 2. Execution View (执行视图 - 支持编排执行模式)

interface ScenarioStatus {
    index: number;
    name: string;
    status: 'pending' | 'running' | 'passed' | 'failed';
    result?: string;
    stepsCount?: number;
}

function ExecutionView({
    plan,
    targetUrl,
    onRetry,
    onBack,
    onComplete
}: {
    plan: TestPlan | null;
    targetUrl: string;
    onRetry: () => void;
    onBack: () => void;
    onComplete: () => void;
}) {
    const [lines, setLines] = useState<string[]>([]);
    const [isDone, setIsDone] = useState(false);
    const [testStatus, setTestStatus] = useState<'running' | 'passed' | 'failed'>('running');
    const [finalResult, setFinalResult] = useState<string>("");
    const [wsError, setWsError] = useState<string | null>(null);
    const [wsCloseInfo, setWsCloseInfo] = useState<string | null>(null);
    const [stoppedByUser, setStoppedByUser] = useState(false);
    const [logSaved, setLogSaved] = useState(false);
    const logContainerRef = useRef<HTMLDivElement>(null);
    const wsRef = useRef<WebSocket | null>(null);
    const startedRef = useRef(false);
    const retryRef = useRef({ count: 0, timer: null as ReturnType<typeof setTimeout> | null });
    const isDoneRef = useRef(false);

    // Orchestration mode state
    const [scenarioStatuses, setScenarioStatuses] = useState<ScenarioStatus[]>([]);
    const [currentScenarioIndex, setCurrentScenarioIndex] = useState<number>(-1);
    const [orchestrationSummary, setOrchestrationSummary] = useState<{
        passed: number;
        failed: number;
        total: number;
        executed: number;
    } | null>(null);

    // Determine if we should use orchestration mode (when plan has scenarios)
    const useOrchestration = plan?.scenarios && plan.scenarios.length > 0;

    const connectWebSocket = () => {
        setWsError(null);
        setWsCloseInfo(null);

        // Choose endpoint based on mode
        const wsUrl = useOrchestration
            ? 'ws://localhost:8000/ws/run-orchestrated'
            : 'ws://localhost:8000/ws/run';

        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        // Show connecting state on first attempt, connecting message on retry
        if (retryRef.current.count === 0) {
            const modeText = useOrchestration ? '编排执行模式' : '单任务模式';
            setLines([`$ Initializing AI Agent (${modeText})...`, '']);

            // Initialize scenario statuses for orchestration mode
            if (useOrchestration && plan?.scenarios) {
                setScenarioStatuses(plan.scenarios.map((s, i) => ({
                    index: i,
                    name: s.name,
                    status: 'pending'
                })));
            }
        } else {
            setLines(prev => [...prev, `$ Reconnecting... (attempt ${retryRef.current.count + 1})`]);
        }

        ws.onopen = () => {
            retryRef.current.count = 0;
            setWsError(null);
            setLines(prev => [...prev, '$ Connected to Agent Service', '']);

            if (useOrchestration && plan?.scenarios) {
                // Orchestration mode: send scenarios array
                ws.send(JSON.stringify({
                    scenarios: plan.scenarios.map(s => ({
                        name: s.name,
                        steps: s.steps,
                        expected: s.expected
                    })),
                    base_url: targetUrl,
                    max_steps_per_scenario: 15,
                    keep_open: false
                }));
            } else {
                // Legacy mode: send single task
                const taskDescription = plan
                    ? `Test the web app at ${targetUrl}. Follow this test plan:\n${plan.raw_plan}\nReport any bugs found or confirm success.`
                    : `Test the web app at ${targetUrl}. Perform a sanity check.`;

                ws.send(JSON.stringify({
                    task: taskDescription,
                    max_steps: 30
                }));
            }
        };

        ws.onmessage = (event) => {
            try {
                const msg = JSON.parse(event.data);

                if (msg.type === 'log') {
                    setLines(prev => [...prev, `> ${msg.message}`]);
                }
                else if (msg.type === 'scenario_start') {
                    // Orchestration: scenario started
                    const { index, name, total } = msg.data;
                    setCurrentScenarioIndex(index);
                    setScenarioStatuses(prev => prev.map((s, i) =>
                        i === index ? { ...s, status: 'running' } : s
                    ));
                    setLines(prev => [...prev, '', `━━━ 场景 ${index + 1}/${total}: ${name} ━━━`]);
                }
                else if (msg.type === 'scenario_done') {
                    // Orchestration: scenario completed
                    const { index, name, success, result, steps_taken } = msg.data;
                    setScenarioStatuses(prev => prev.map((s, i) =>
                        i === index ? {
                            ...s,
                            status: success ? 'passed' : 'failed',
                            result: result,
                            stepsCount: steps_taken
                        } : s
                    ));
                }
                else if (msg.type === 'step') {
                    const { step, action, scenario_index } = msg.data;
                    const prefix = scenario_index !== undefined ? `[S${scenario_index + 1}] ` : '';
                    const stepLog = `${prefix}Step ${step}: ${action || 'Thinking...'}`;
                    setLines(prev => [...prev, stepLog]);
                }
                else if (msg.type === 'done') {
                    setIsDone(true);
                    isDoneRef.current = true;

                    if (useOrchestration) {
                        // Orchestration mode: use summary data
                        const { summary, passed, failed, total, executed, scenarios } = msg.data;
                        setOrchestrationSummary({ passed, failed, total, executed });
                        setFinalResult(summary || `通过: ${passed}, 失败: ${failed}, 总计: ${total}`);
                        setTestStatus(failed === 0 ? 'passed' : 'failed');

                        // Update final scenario statuses
                        if (scenarios) {
                            setScenarioStatuses(prev => prev.map((s, i) => {
                                const result = scenarios.find((r: any) => r.index === i);
                                if (result) {
                                    return {
                                        ...s,
                                        status: result.success ? 'passed' : 'failed',
                                        result: result.result,
                                        stepsCount: result.steps_taken
                                    };
                                }
                                return s;
                            }));
                        }

                        const finalMsg = failed === 0
                            ? `✅ 编排执行完成：全部 ${passed} 个场景通过`
                            : `❌ 编排执行完成：${passed} 通过, ${failed} 失败`;
                        setLines(prev => [...prev, '', finalMsg]);
                    } else {
                        // Legacy mode
                        const rawResult = String(msg.data.final_result || "");
                        setFinalResult(rawResult);
                        const normalized = rawResult.toLowerCase();
                        const hasPass = normalized.includes("pass");
                        const hasFail = normalized.includes("fail");
                        const fallbackSuccess = Boolean(msg.data.success);
                        const success = hasPass ? true : hasFail ? false : fallbackSuccess;
                        setTestStatus(success ? 'passed' : 'failed');

                        const finalMsg = success
                            ? '✅ Agent completed task successfully.'
                            : '❌ Agent failed to complete task.';
                        setLines(prev => [...prev, '', finalMsg]);
                    }
                    ws.close();
                }
                else if (msg.type === 'error') {
                    setLines(prev => [...prev, `Error: ${msg.message}`]);
                }
            } catch (e) {
                console.error('Failed to parse WebSocket message:', e);
            }
        };

        ws.onerror = () => {
            if (isDoneRef.current) return;
            // Don't show error immediately - let onclose handle retry
            // Only show error if we've exhausted all retries
            console.warn('WebSocket error, will retry...');
        };

        ws.onclose = (event) => {
            setWsCloseInfo(`WebSocket closed: code=${event.code}`);
            if (isDoneRef.current) return;
            if (event.code === 1005) return;
            if (stoppedByUser) return;

            // Max 3 retries (0, 1, 2)
            if (retryRef.current.count >= 3) {
                // Show error only after all retries failed
                setWsError("无法连接 Agent Service（ws://localhost:8000），请确保服务已启动");
                setLines(prev => [...prev, '', '❌ Failed to connect after multiple attempts.']);
                return;
            }

            retryRef.current.count += 1;
            const delay = retryRef.current.count === 1 ? 1000 : retryRef.current.count === 2 ? 2000 : 3000;
            retryRef.current.timer = setTimeout(() => {
                connectWebSocket();
            }, delay);
        };
    };

    useEffect(() => {
        if (startedRef.current) return;
        startedRef.current = true;
        connectWebSocket();

        return () => {
            try {
                const current = wsRef.current;
                if (current && (current.readyState === WebSocket.OPEN || current.readyState === WebSocket.CONNECTING)) {
                    current.close();
                }
            } catch { /* ignore */ }
            if (retryRef.current.timer) {
                clearTimeout(retryRef.current.timer);
            }
        };
    }, []);

    // Optional: Save execution log
    useEffect(() => {
        if (!isDone || logSaved) return;

        // Simple log save - just to console for now
        // Can be extended to call an API endpoint if needed
        console.log("[Execution Log]", {
            timestamp: new Date().toISOString(),
            targetUrl,
            status: testStatus,
            lines: lines.length,
            hasResult: !!finalResult
        });
        setLogSaved(true);
    }, [isDone, logSaved, targetUrl, testStatus, lines, finalResult]);

    useEffect(() => {
        if (logContainerRef.current) {
            logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
        }
    }, [lines]);

    const handleStopExecution = () => {
        setStoppedByUser(true);
        setIsDone(true);
        isDoneRef.current = true;
        setTestStatus('failed');
        setLines(prev => [...prev, '', '⏹ Execution stopped by user.']);
        const current = wsRef.current;
        if (current && (current.readyState === WebSocket.OPEN || current.readyState === WebSocket.CONNECTING)) {
            current.close();
        }
    };

    // Collapsible state for Agent Output after completion
    const [isOutputCollapsed, setIsOutputCollapsed] = useState(false);

    // Auto-collapse Agent Output when done
    useEffect(() => {
        if (isDone && finalResult) {
            // Small delay for animation
            const timer = setTimeout(() => setIsOutputCollapsed(true), 500);
            return () => clearTimeout(timer);
        }
    }, [isDone, finalResult]);

    return (
        <div className={cn(
            "w-full max-w-5xl flex flex-col gap-4 animate-in fade-in slide-in-from-bottom-4 duration-500 transition-all",
            // Center during execution, top-align after completion
            !isDone ? "h-full justify-center" : "h-auto"
        )}>
            {/* Scenario Progress - Only show in orchestration mode */}
            {useOrchestration && scenarioStatuses.length > 0 && (
                <motion.div
                    className="border rounded-lg overflow-hidden bg-zinc-50 dark:bg-zinc-900/50"
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                >
                    <div className="h-9 flex items-center justify-between px-3 text-xs font-medium bg-zinc-100/50 dark:bg-zinc-800/50 border-b border-zinc-200 dark:border-zinc-800">
                        <div className="flex items-center gap-2">
                            <Activity className="w-3.5 h-3.5" />
                            <span className="text-foreground">场景进度</span>
                            {orchestrationSummary && (
                                <span className="text-muted-foreground">
                                    ({orchestrationSummary.executed}/{orchestrationSummary.total})
                                </span>
                            )}
                        </div>
                        {orchestrationSummary && (
                            <div className="flex items-center gap-3 text-[10px]">
                                <span className="text-green-600 dark:text-green-400">
                                    ✓ {orchestrationSummary.passed}
                                </span>
                                <span className="text-red-600 dark:text-red-400">
                                    ✗ {orchestrationSummary.failed}
                                </span>
                            </div>
                        )}
                    </div>
                    <div className="p-3 space-y-2 max-h-[200px] overflow-y-auto">
                        {scenarioStatuses.map((scenario, idx) => (
                            <div
                                key={idx}
                                className={cn(
                                    "flex items-center gap-3 px-3 py-2 rounded-md text-xs transition-all",
                                    scenario.status === 'running' && "bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800",
                                    scenario.status === 'passed' && "bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800",
                                    scenario.status === 'failed' && "bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800",
                                    scenario.status === 'pending' && "bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700 opacity-60"
                                )}
                            >
                                {/* Status Icon */}
                                <div className="shrink-0">
                                    {scenario.status === 'pending' && (
                                        <span className="w-4 h-4 rounded-full border-2 border-zinc-300 dark:border-zinc-600 block" />
                                    )}
                                    {scenario.status === 'running' && (
                                        <Loader variant="circular" size="sm" className="w-4 h-4 text-blue-500" />
                                    )}
                                    {scenario.status === 'passed' && (
                                        <CheckCircle2 className="w-4 h-4 text-green-500" />
                                    )}
                                    {scenario.status === 'failed' && (
                                        <XCircle className="w-4 h-4 text-red-500" />
                                    )}
                                </div>

                                {/* Scenario Info */}
                                <div className="flex-1 min-w-0">
                                    <div className="font-medium text-foreground truncate">
                                        {idx + 1}. {scenario.name}
                                    </div>
                                    {scenario.stepsCount !== undefined && (
                                        <div className="text-[10px] text-muted-foreground mt-0.5">
                                            {scenario.stepsCount} 步
                                        </div>
                                    )}
                                </div>

                                {/* Status Badge */}
                                <div className="shrink-0">
                                    {scenario.status === 'running' && (
                                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                                            执行中
                                        </span>
                                    )}
                                    {scenario.status === 'passed' && (
                                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300">
                                            通过
                                        </span>
                                    )}
                                    {scenario.status === 'failed' && (
                                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">
                                            失败
                                        </span>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </motion.div>
            )}

            {/* Agent Output - only show during execution, hide after completion */}
            {!isDone && (
                <motion.div
                    className="border rounded-lg overflow-hidden bg-zinc-50 dark:bg-zinc-900/50"
                    layout
                    animate={{
                        opacity: 1,
                    }}
                    transition={{ duration: 0.3 }}
                >
                    <div
                        className={cn(
                            "w-full h-9 flex items-center justify-between px-3 text-xs font-medium text-zinc-500 bg-zinc-100/50 dark:bg-zinc-800/50 border-b border-zinc-200 dark:border-zinc-800",
                            isDone && "cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                        )}
                        onClick={() => isDone && setIsOutputCollapsed(!isOutputCollapsed)}
                    >
                        <div className="flex items-center gap-2">
                            {isDone ? (
                                <>
                                    <span className={`w-1.5 h-1.5 rounded-full ${testStatus === 'passed' ? "bg-green-500" : "bg-red-500"}`} />
                                    <span className="text-foreground">
                                        {testStatus === 'passed' ? "执行完成" : "执行失败"}
                                    </span>
                                    {orchestrationSummary && (
                                        <span className="text-muted-foreground text-[10px] ml-1">
                                            (编排模式)
                                        </span>
                                    )}
                                </>
                            ) : (
                                <>
                                    <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                                    <Loader variant="loading-dots" text={useOrchestration ? "编排执行中" : "Agent 正在执行"} size="sm" className="text-zinc-500" />
                                </>
                            )}
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                                Agent Output
                            </span>
                            {isDone && (
                                <motion.div
                                    animate={{ rotate: isOutputCollapsed ? 0 : 180 }}
                                    transition={{ duration: 0.2 }}
                                >
                                    <ChevronDown className="w-4 h-4" />
                                </motion.div>
                            )}
                        </div>
                    </div>
                    <AnimatePresence>
                        {!isOutputCollapsed && (
                            <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.3 }}
                            >
                                <div
                                    ref={logContainerRef}
                                    className={cn(
                                        "overflow-y-auto px-3 py-3 text-xs font-mono text-zinc-600 dark:text-zinc-400 leading-relaxed whitespace-pre-wrap",
                                        isDone ? "max-h-[160px]" : "min-h-[280px] max-h-[400px]"
                                    )}
                                >
                                    {lines.length === 0 ? "等待 Agent 输出..." : lines.join("\n")}
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </motion.div>
            )}

            {/* Final Result - primary focus after completion */}
            {finalResult && (
                <motion.div
                    className="border rounded-lg overflow-hidden bg-zinc-50 dark:bg-zinc-900/50"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.2 }}
                >
                    <div className="h-9 flex items-center justify-between px-3 text-xs font-medium bg-zinc-100/50 dark:bg-zinc-800/50 border-b border-zinc-200 dark:border-zinc-800">
                        <div className="flex items-center gap-2">
                            <FileCode2 className="w-3.5 h-3.5" />
                            <span className="text-foreground font-semibold">测试报告</span>
                            <span className={cn(
                                "px-1.5 py-0.5 rounded text-[10px] font-mono uppercase",
                                testStatus === 'passed'
                                    ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                                    : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                            )}>
                                {testStatus === 'passed' ? 'PASS' : 'FAIL'}
                            </span>
                        </div>
                        <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6 text-zinc-500 hover:text-foreground"
                            onClick={async () => {
                                try {
                                    await navigator.clipboard.writeText(finalResult);
                                    toast.success("已复制结论");
                                } catch {
                                    toast.error("复制失败");
                                }
                            }}
                        >
                            <Copy className="w-3.5 h-3.5" />
                        </Button>
                    </div>
                    <div className="p-4 pb-8 max-h-[60vh] overflow-y-auto">
                        <div className="prose prose-sm dark:prose-invert prose-headings:mt-3 prose-headings:mb-2 prose-p:my-1 prose-li:my-0.5">
                            <MarkdownView source={finalResult} />
                        </div>
                    </div>
                </motion.div>
            )}

            {/* Action Buttons */}
            <div className={`flex ${!isDone ? 'justify-end' : 'justify-between'} items-center gap-3`}>
                {isDone && testStatus === 'failed' && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <AlertTriangle className="w-4 h-4 text-amber-500" />
                        <span>测试发现问题，请检查目标应用或调整测试方案</span>
                    </div>
                )}
                <div className="flex gap-2">
                    {!isDone && (
                        <Button variant="outline" size="sm" className="h-8 text-xs text-destructive hover:bg-destructive/10" onClick={handleStopExecution}>
                            停止执行
                        </Button>
                    )}
                    {isDone && (
                        <>
                            {testStatus === 'failed' && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={onRetry}
                                    className="gap-2 h-8 text-xs"
                                >
                                    <Play className="w-3 h-3" /> 重新执行
                                </Button>
                            )}
                            <Button
                                variant={testStatus === 'failed' ? "default" : "outline"}
                                size="sm"
                                onClick={onComplete}
                                className="gap-2 h-8 text-xs"
                            >
                                <RefreshCw className="w-3.5 h-3.5" /> 返回调整方案
                            </Button>
                        </>
                    )}
                </div>
            </div>

            {wsError && (
                <div className="border rounded-lg bg-zinc-50 dark:bg-zinc-900/50 p-4 text-xs space-y-3">
                    <div className="text-red-500">{wsError}</div>
                    <div className="flex items-center gap-2">
                        <Button size="sm" onClick={onRetry}>
                            重试连接
                        </Button>
                        <Button size="sm" variant="outline" onClick={onBack}>
                            返回准备页
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}

// --- GRID PATTERN ---
const GridPattern = ({ offsetX, offsetY }: { offsetX: any, offsetY: any }) => {
    return (
        <svg className="w-full h-full">
            <defs>
                <motion.pattern
                    id="grid-pattern"
                    width="40"
                    height="40"
                    patternUnits="userSpaceOnUse"
                    x={offsetX}
                    y={offsetY}
                >
                    <path
                        d="M 40 0 L 0 0 0 40"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1"
                        className="text-muted-foreground"
                    />
                </motion.pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#grid-pattern)" />
        </svg>
    );
};

// --- MAIN CONTROLLER ---

type ViewMode = 'hero' | 'prepare' | 'planning' | 'executing';

export function UnifiedTestFlow() {
    const [viewMode, setViewMode] = useState<ViewMode>('hero');
    const [plan, setPlan] = useState<TestPlan | null>(null);
    const [isLoadingPlan, setIsLoadingPlan] = useState(false);
    const [isAdjusting, setIsAdjusting] = useState(false);
    const [serviceStatus, setServiceStatus] = useState<ServiceStatus | null>(null);
    const [execKey, setExecKey] = useState(0);
    const [targetUrl, setTargetUrl] = useState("http://localhost:3002");
    const [targetStatus, setTargetStatus] = useState<{ ok?: boolean; error?: string } | null>(null);
    const [isCheckingTarget, setIsCheckingTarget] = useState(false);

    // Agent Service URL state
    const [agentUrl, setAgentUrl] = useState("http://localhost:8000");
    const [agentStatus, setAgentStatus] = useState<{ ok?: boolean; error?: string } | null>(null);
    const [isCheckingAgentStatus, setIsCheckingAgentStatus] = useState(false);

    const [gitInfo, setGitInfo] = useState<GitChangeInfo | null>(null);
    const [isLoadingGit, setIsLoadingGit] = useState(false);
    const [projectPath, setProjectPath] = useState(""); // 目标项目路径（留空则使用默认 demo-app）
    const [compareBranch, setCompareBranch] = useState<string>(""); // Diff 基准分支 (空则自动选择)
    const [streamingMessages, setStreamingMessages] = useState<StreamingMessage[]>([]);
    const [testMode, setTestMode] = useState<'light' | 'codebase' | 'browser-agent'>('light'); // 测试模式切换
    const [testIntent, setTestIntent] = useState<string>(''); // Light Mode 测试意图
    const [browserAgentTask, setBrowserAgentTask] = useState<string>(''); // Browser Agent 任务描述
    const [isBrowserAgentRunning, setIsBrowserAgentRunning] = useState(false); // Browser Agent 执行状态
    const [browserAgentResult, setBrowserAgentResult] = useState<{ success: boolean; output?: string; error?: string } | null>(null);

    // Check Agent Service connectivity
    const checkAgent = async (options?: { silent?: boolean }) => {
        if (!options?.silent) setIsCheckingAgentStatus(true);
        try {
            // Use health-check endpoint to verify connectivity
            const res = await fetch(`/api/health-check?url=${encodeURIComponent(agentUrl)}`);
            const data = await res.json();
            // Also check if it's actually our agent service by hitting a known endpoint if possible,
            // but simple connectivity is a good start. 
            // Better: use the service-status API but ignore env vars if we want to check custom URL?
            // For now, simple reachability.
            setAgentStatus({ ok: data.ok, error: data.ok ? undefined : "无法连接" });
            return data.ok;
        } catch {
            setAgentStatus({ ok: false, error: "检查失败" });
            return false;
        } finally {
            if (!options?.silent) setIsCheckingAgentStatus(false);
        }
    };

    const ensureServices = async (options?: { silent?: boolean }) => {
        // Initial check using default env config
        try {
            const res = await fetch(`/api/service-status?agent_url=${encodeURIComponent(agentUrl)}&demo_url=${encodeURIComponent(targetUrl)}`);
            if (res.ok) {
                const data = await res.json();
                // Sync initial state if needed, or just use it to validate
                if (data.agentService?.url && agentUrl === "http://localhost:8000") {
                    // Optional: enable this if we want to sync env to input
                    // setAgentUrl(data.agentService.url);
                }
                setAgentStatus({ ok: data.agentService?.ok });
                return Boolean(data.agentService?.ok);
            }
            return false;
        } catch {
            return false;
        }
    };

    const checkTargetUrl = async (options?: { silent?: boolean }) => {
        if (!options?.silent) {
            setIsCheckingTarget(true);
        }
        try {
            const res = await fetch(`/api/health-check?url=${encodeURIComponent(targetUrl)}`);
            const data = await res.json();
            setTargetStatus(data);
            if (!data.ok) {
                if (!options?.silent) {
                    toast.error(data.error || "目标服务不可用");
                }
                return false;
            }
            return true;
        } catch {
            if (!options?.silent) {
                toast.error("目标服务检查失败");
            }
            return false;
        } finally {
            if (!options?.silent) {
                setIsCheckingTarget(false);
            }
        }
    };

    const detectGitChanges = async (options?: { silent?: boolean }): Promise<GitChangeInfo | null> => {
        // 如果没有提供 projectPath，不发送请求
        if (!projectPath) {
            const errorInfo = { success: false, error: "Agent 将基于 Git 变更自动聚焦测试范围" };
            if (!options?.silent) {
                setGitInfo(errorInfo);
            }
            return errorInfo;
        }

        if (!options?.silent) {
            setIsLoadingGit(true);
        }
        try {
            // Build URL with project_path
            const url = new URL("/api/git-changes", window.location.origin);
            url.searchParams.set("project_path", projectPath);
            if (compareBranch) {
                url.searchParams.set("compare_branch", compareBranch);
            }

            const res = await fetch(url.toString());
            if (!res.ok) {
                const errorInfo = { success: false, error: "无法检测 Git 变更" };
                setGitInfo(errorInfo);
                return errorInfo;
            }
            const data = await res.json();
            setGitInfo(data);
            return data;
        } catch {
            const errorInfo = { success: false, error: "Git 检测失败" };
            setGitInfo(errorInfo);
            return errorInfo;
        } finally {
            if (!options?.silent) {
                setIsLoadingGit(false);
            }
        }
    };

    // Run Browser Agent task via the new browser-agent service
    const runBrowserAgentTask = async () => {
        if (!browserAgentTask.trim() && !targetUrl.trim()) {
            toast.error("请输入任务描述或目标 URL");
            return;
        }

        setIsBrowserAgentRunning(true);
        setBrowserAgentResult(null);

        try {
            const task = browserAgentTask.trim() || `访问并探索 ${targetUrl}，检查页面基本功能是否正常`;

            const res = await fetch('/api/browser-agent/run', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    task: task,
                    url: targetUrl.trim() || undefined,
                    headless: false,
                }),
            });

            const data = await res.json();
            setBrowserAgentResult(data);

            if (data.success) {
                toast.success("Browser Agent 任务完成");
            } else {
                toast.error(`任务失败: ${data.error}`);
            }
        } catch (error) {
            const errorMsg = error instanceof Error ? error.message : "未知错误";
            setBrowserAgentResult({ success: false, error: errorMsg });
            toast.error(`执行出错: ${errorMsg}`);
        } finally {
            setIsBrowserAgentRunning(false);
        }
    };

    // Generate plan with SSE streaming for real-time status updates
    const generatePlan = async (feedback?: string) => {
        setIsLoadingPlan(true);
        setStreamingMessages([]);

        try {
            const response = await fetch('/api/generate-plan-stream', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    target_url: targetUrl,
                    project_path: testMode === 'codebase' ? projectPath : undefined,  // Light Mode 不传 project_path
                    previous_plan: plan?.raw_plan,
                    user_feedback: feedback,
                    light_mode: testMode === 'light',  // 传递 light_mode 参数
                    test_intent: testMode === 'light'
                        ? (testIntent.trim() || '对当前页面进行标准视觉冒烟测试，验证核心功能可用性、页面布局正常、无明显错误。')
                        : undefined, // Light Mode 传递测试意图（空则使用默认）
                }),
            });

            if (!response.ok) {
                throw new Error(`HTTP error: ${response.status}`);
            }

            if (!response.body) {
                throw new Error("No response body");
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";

            while (true) {
                const { done, value } = await reader.read();

                if (done) break;

                buffer += decoder.decode(value, { stream: true });

                // Parse SSE events (format: "data: {...}\n\n")
                const lines = buffer.split("\n\n");
                buffer = lines.pop() || "";

                for (const line of lines) {
                    if (!line.startsWith("data: ")) continue;

                    try {
                        const jsonStr = line.slice(6);
                        const msg: StreamingMessage = JSON.parse(jsonStr);

                        setStreamingMessages((prev) => [...prev, msg]);

                        if (msg.type === "result" && msg.data) {
                            // Plan received
                            const planData = msg.data;
                            if (!("reasoning" in planData) && "analysis" in planData) {
                                planData.reasoning = planData.analysis?.summary || "";
                            }
                            setPlan(planData);
                        } else if (msg.type === "error") {
                            toast.error(msg.message || "生成失败");
                        }
                    } catch (e) {
                        console.warn("Failed to parse SSE message:", line, e);
                    }
                }
            }
        } catch (error) {
            console.error('Failed to generate plan:', error);
            // Fallback to non-streaming
            try {
                const response = await fetch('/api/generate-plan', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        target_url: targetUrl,
                        previous_plan: plan?.raw_plan,
                        user_feedback: feedback,
                    }),
                });
                if (response.ok) {
                    const newPlan = await response.json();
                    setPlan(newPlan);
                }
            } catch {
                setPlan({
                    reasoning: "扫描项目结构...\n分析页面组件...",
                    scenarios: [],
                    raw_plan: `# 登录页测试（Mock）\n1. 正常流程：登录成功\n2. 边界情况：字段为空`
                });
            }
        } finally {
            setIsLoadingPlan(false);
            setIsAdjusting(false);
        }
    };

    const handleStartAnalysis = async () => {
        // Double check services before starting
        const agentOk = await checkAgent();
        if (!agentOk) {
            toast.error("Agent 服务不可用，请检查状态");
            return;
        }

        const targetOk = await checkTargetUrl();
        if (!targetOk) return;

        setViewMode('planning');
        generatePlan();
    };

    const handleTrigger = async () => {
        if (viewMode === 'hero') {
            const ok = await ensureServices();
            if (!ok) return;
            setViewMode('prepare');
            await detectGitChanges();
        }
    };



    const handleExecute = async () => {
        const ok = await ensureServices();
        if (!ok) return;
        const targetOk = await checkTargetUrl();
        if (!targetOk) return;
        setViewMode('executing');
    };

    const handleComplete = () => {
        setViewMode('planning');
    };

    const handleBackToPrepare = () => {
        setViewMode('prepare');
    };

    const handleRetryExecution = () => {
        setExecKey((prev) => prev + 1);
        setViewMode('executing');
    };

    const handleAdjust = async (feedback: string) => {
        const ok = await ensureServices();
        if (!ok) return;
        setIsAdjusting(true);
        generatePlan(feedback);
    };

    useEffect(() => {
        if (viewMode !== 'prepare') return;
        const interval = setInterval(() => {
            detectGitChanges({ silent: true });
            ensureServices({ silent: true });
            if (targetUrl) {
                checkTargetUrl({ silent: true });
            }
        }, 15000);
        return () => clearInterval(interval);
    }, [viewMode, targetUrl, projectPath, compareBranch]); // 添加 projectPath 依赖

    // --- Infinite Grid Logic ---
    const containerRef = useRef<HTMLDivElement>(null);
    const mouseX = useMotionValue(0);
    const mouseY = useMotionValue(0);
    const gridOffsetX = useMotionValue(0);
    const gridOffsetY = useMotionValue(0);

    const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
        const { left, top } = e.currentTarget.getBoundingClientRect();
        mouseX.set(e.clientX - left);
        mouseY.set(e.clientY - top);
    };

    useAnimationFrame(() => {
        gridOffsetX.set((gridOffsetX.get() + 0.5) % 40);
        gridOffsetY.set((gridOffsetY.get() + 0.5) % 40);
    });

    const maskImage = useMotionTemplate`radial-gradient(400px circle at ${mouseX}px ${mouseY}px, black, transparent)`;

    return (
        <div
            ref={containerRef}
            onMouseMove={handleMouseMove}
            className="relative w-full h-screen flex flex-col overflow-hidden bg-background"
        >
            {/* Background */}
            <div className="absolute inset-0 z-0 opacity-[0.05] pointer-events-none">
                <GridPattern offsetX={gridOffsetX} offsetY={gridOffsetY} />
            </div>
            <motion.div
                className="absolute inset-0 z-0 opacity-40 pointer-events-none"
                style={{ maskImage, WebkitMaskImage: maskImage }}
            >
                <GridPattern offsetX={gridOffsetX} offsetY={gridOffsetY} />
            </motion.div>

            {/* Ambient Lights */}
            <div className="absolute inset-0 pointer-events-none z-0">
                <div className="absolute right-[-20%] top-[-20%] w-[40%] h-[40%] rounded-full bg-purple-500/10 blur-[120px]" />
                <div className="absolute left-[-10%] bottom-[-20%] w-[40%] h-[40%] rounded-full bg-blue-500/10 blur-[120px]" />
            </div>

            {/* Main Stage */}
            <div className="relative z-10 flex-1 flex flex-col items-center justify-center p-4 overflow-y-auto">
                <AnimatePresence mode="wait">

                    {/* PHASE 0: HERO */}
                    {viewMode === 'hero' && (
                        <motion.div
                            key="hero"
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -20 }}
                            transition={{ duration: 0.4 }}
                            className="text-center space-y-6"
                        >
                            <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight text-foreground drop-shadow-sm">
                                AIC Test
                            </h1>
                            <p className="text-lg text-muted-foreground/80 font-light max-w-xl mx-auto">
                                The Agentic Testing OS. <br />
                                <span className="text-sm opacity-70">AI 驱动的迭代式测试平台</span>
                            </p>
                        </motion.div>
                    )}

                    {/* PHASE 1: PREPARE (Simplified - No change doc selection) */}
                    {viewMode === 'prepare' && (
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
                                            🤖 Browser Agent
                                        </TabsTrigger>
                                    </TabsList>
                                </Tabs>
                            </div>

                            <div className="w-full max-w-2xl border rounded-lg bg-zinc-50 dark:bg-zinc-900/50 p-4 text-xs space-y-4">

                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className="text-muted-foreground text-[11px] uppercase tracking-wider font-semibold">Agent 服务</div>
                                            {/* Inline Status Indicator */}
                                            {isCheckingAgentStatus && (
                                                <div className="flex items-center gap-1.5 text-[10px] text-zinc-500">
                                                    <Loader variant="loading-dots" className="w-3 h-3" />
                                                    检查中...
                                                </div>
                                            )}
                                            {!isCheckingAgentStatus && agentStatus?.ok && (
                                                <div className="flex items-center gap-1.5 text-[10px] text-green-600 animate-in fade-in zoom-in">
                                                    <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
                                                    已启动
                                                </div>
                                            )}
                                            {!isCheckingAgentStatus && agentStatus?.ok === false && (
                                                <div className="flex items-center gap-1.5 text-[10px] text-red-600 animate-in fade-in zoom-in">
                                                    <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                                    未启动
                                                </div>
                                            )}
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
                                    <input
                                        className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs"
                                        value={agentUrl}
                                        onChange={(event) => setAgentUrl(event.target.value)}
                                        placeholder="http://localhost:8000"
                                    />
                                    {agentStatus?.error && (
                                        <div className="text-red-500 text-[11px] pl-1">{agentStatus.error}</div>
                                    )}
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
                                                    <CheckCircle2 className="w-3 h-3" />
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
                                            className="h-8 text-xs px-4 bg-gradient-to-r from-purple-500 to-indigo-500 text-white shadow-sm hover:from-purple-600 hover:to-indigo-600"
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
                    )}

                    {/* PHASE 2: PLANNING */}
                    {viewMode === 'planning' && (
                        <motion.div
                            key="planning"
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 1.05 }}
                            transition={{ duration: 0.3 }}
                            className="w-full flex justify-center"
                        >
                            <StrategyCard
                                plan={plan}
                                isLoading={isLoadingPlan}
                                isAdjusting={isAdjusting}
                                streamingMessages={streamingMessages}
                                onExecute={handleExecute}
                                onAdjust={handleAdjust}
                            />
                        </motion.div>
                    )}

                    {/* PHASE 3: EXECUTING */}
                    {viewMode === 'executing' && (
                        <motion.div
                            key="executing"
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ duration: 0.4 }}
                            className="w-full min-h-[85vh] max-h-[90vh] overflow-y-auto flex justify-center py-4"
                        >
                            <ExecutionView
                                key={execKey}
                                plan={plan}
                                targetUrl={targetUrl}
                                onRetry={handleRetryExecution}
                                onBack={handleBackToPrepare}
                                onComplete={handleComplete}
                            />
                        </motion.div>
                    )}

                </AnimatePresence>
            </div>

            {/* Footer Trigger */}
            {viewMode === 'hero' && (
                <div className="absolute bottom-8 left-0 right-0 z-50 flex justify-center pointer-events-none animate-in fade-in duration-500">
                    <div className="pointer-events-auto transition-transform duration-300 hover:scale-105">
                        <AiTrigger onClick={handleTrigger} />
                    </div>
                </div>
            )}

        </div>
    );
}
