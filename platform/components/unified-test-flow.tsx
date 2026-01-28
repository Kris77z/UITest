"use client";

import React, { useState, useEffect, useRef } from "react";
import { AiTrigger } from "@/components/ai-trigger";
import { toast } from "sonner";
import {
    motion,
    useMotionValue,
    useMotionTemplate,
    useAnimationFrame,
    AnimatePresence
} from "framer-motion";
import { GridPattern } from "./unified-test-flow/GridPattern";
import { StrategyCard } from "./unified-test-flow/StrategyCard";
import { ExecutionView } from "./unified-test-flow/ExecutionView";
import { PreparePanel } from "./unified-test-flow/PreparePanel";
import {
    GitChangeInfo,
    StreamingMessage,
    TestPlan,
    ViewMode,
} from "./unified-test-flow/types";

// --- MAIN CONTROLLER ---

export function UnifiedTestFlow() {
    const [viewMode, setViewMode] = useState<ViewMode>('hero');
    const [plan, setPlan] = useState<TestPlan | null>(null);
    const [isLoadingPlan, setIsLoadingPlan] = useState(false);
    const [isAdjusting, setIsAdjusting] = useState(false);
    const [execKey, setExecKey] = useState(0);
    const [targetUrl, setTargetUrl] = useState("http://localhost:3002");
    const [targetStatus, setTargetStatus] = useState<{ ok?: boolean; error?: string } | null>(null);
    const [isCheckingTarget, setIsCheckingTarget] = useState(false);

    // Agent Service URL state
    const [agentUrl, setAgentUrl] = useState("http://localhost:8000");
    const [agentStatus, setAgentStatus] = useState<{ ok?: boolean; error?: string } | null>(null);
    const [isCheckingAgentStatus, setIsCheckingAgentStatus] = useState(false);

    // Browser Agent Service state (port 8001)
    const [browserAgentUrl, setBrowserAgentUrl] = useState("http://localhost:8001");
    const [browserAgentStatus, setBrowserAgentStatus] = useState<{ ok?: boolean; error?: string } | null>(null);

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

    // Smoke Test 状态 (隐形守护者模式)
    const [smokeTestResult, setSmokeTestResult] = useState<{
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
    } | null>(null);
    const [isRunningSmokeTest, setIsRunningSmokeTest] = useState(false);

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
            const res = await fetch(`/api/service-status?agent_url=${encodeURIComponent(agentUrl)}&demo_url=${encodeURIComponent(targetUrl)}&browser_agent_url=${encodeURIComponent(browserAgentUrl)}`);
            if (res.ok) {
                const data = await res.json();
                // Sync initial state if needed, or just use it to validate
                if (data.agentService?.url && agentUrl === "http://localhost:8000") {
                    // Optional: enable this if we want to sync env to input
                    // setAgentUrl(data.agentService.url);
                }
                setAgentStatus({ ok: data.agentService?.ok, error: data.agentService?.error });
                setBrowserAgentStatus({ ok: data.browserAgent?.ok, error: data.browserAgent?.error });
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

    // Run Smoke Test (隐形守护者模式 - 自动质量检查)
    const runSmokeTest = async (url: string): Promise<boolean> => {
        setIsRunningSmokeTest(true);
        setSmokeTestResult(null);

        try {
            const res = await fetch('/api/browser-agent/smoke-test', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    url: url,
                    headless: true,
                }),
            });

            if (!res.ok) {
                toast.warning('冒烟测试服务不可用，跳过质量检查');
                return true; // 服务不可用时继续执行
            }

            const data = await res.json();
            setSmokeTestResult(data);

            if (data.passed) {
                toast.success(`质量检查通过 (${data.passed_count}/${data.total} Skills)`);
            } else {
                toast.warning(`发现 ${data.total_issues} 个问题，${data.total_warnings} 个警告`);
            }

            return data.passed;
        } catch (error) {
            console.error('Smoke test error:', error);
            toast.warning('冒烟测试执行失败，继续执行任务');
            return true; // 失败时继续执行
        } finally {
            setIsRunningSmokeTest(false);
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
            // Step 1: 先执行冒烟测试 (隐形守护者模式)
            if (targetUrl.trim()) {
                toast.info('🔍 正在执行质量检查...');
                await runSmokeTest(targetUrl.trim());
            }

            // Step 2: 执行 Browser Agent 任务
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
                    {viewMode === 'prepare' && (
                        <PreparePanel
                            testMode={testMode}
                            setTestMode={setTestMode}
                            agentUrl={agentUrl}
                            setAgentUrl={setAgentUrl}
                            agentStatus={agentStatus}
                            isCheckingAgentStatus={isCheckingAgentStatus}
                            checkAgent={checkAgent}
                            browserAgentStatus={browserAgentStatus}
                            browserAgentUrl={browserAgentUrl}
                            setBrowserAgentUrl={setBrowserAgentUrl}
                            targetUrl={targetUrl}
                            setTargetUrl={setTargetUrl}
                            targetStatus={targetStatus}
                            isCheckingTarget={isCheckingTarget}
                            checkTargetUrl={checkTargetUrl}
                            browserAgentTask={browserAgentTask}
                            setBrowserAgentTask={setBrowserAgentTask}
                            browserAgentResult={browserAgentResult}
                            isBrowserAgentRunning={isBrowserAgentRunning}
                            runBrowserAgentTask={runBrowserAgentTask}
                            smokeTestResult={smokeTestResult}
                            isRunningSmokeTest={isRunningSmokeTest}
                            projectPath={projectPath}
                            setProjectPath={setProjectPath}
                            compareBranch={compareBranch}
                            setCompareBranch={setCompareBranch}
                            detectGitChanges={detectGitChanges}
                            isLoadingGit={isLoadingGit}
                            gitInfo={gitInfo}
                            testIntent={testIntent}
                            setTestIntent={setTestIntent}
                            isLoadingPlan={isLoadingPlan}
                            handleStartAnalysis={handleStartAnalysis}
                            ensureServices={ensureServices}
                        />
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
