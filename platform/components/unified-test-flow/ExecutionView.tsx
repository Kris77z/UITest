import React, { useEffect, useRef, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, ChevronDown, FileCode2, Play, RefreshCw, XCircle, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Loader } from "@/components/ui/loader";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { MarkdownView } from "@/components/ui/markdown-view";
import { TestPlan, ScenarioStatus } from "./types";

interface ExecutionViewProps {
    plan: TestPlan | null;
    targetUrl: string;
    onRetry: () => void;
    onBack: () => void;
    onComplete: () => void;
}

// 执行视图（含编排模式）
export function ExecutionView({
    plan,
    targetUrl,
    onRetry,
    onBack,
    onComplete
}: ExecutionViewProps) {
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
