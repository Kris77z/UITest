"use client";

import React, { useState, useEffect, useRef } from "react";
import { CheckCircle2, Play, FileCode2, Terminal, XCircle, Send, Sparkles, Brain, RefreshCw, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { ChainOfThought } from "@/components/ai-elements";
import { Loader } from "@/components/ui/loader";
import { AiTrigger } from "@/components/ai-trigger";
import {
    motion,
    useMotionValue,
    useMotionTemplate,
    useAnimationFrame,
    AnimatePresence
} from "framer-motion";

// Import WebPreview components
import {
    WebPreview,
    WebPreviewBody,
    WebPreviewConsole,
    WebPreviewNavigation,
    WebPreviewNavigationButton,
    WebPreviewUrl,
} from "@/components/ai-elements/web-preview";
import {
    ArrowLeft,
    ArrowRight,
    RotateCw,
    ExternalLink,
    MousePointer2,
} from "lucide-react";

// --- TYPES ---
interface TestPlan {
    reasoning: string;
    scenarios: { name: string; steps: string[]; expected: string }[];
    raw_plan: string;
}

// --- COMPONENTS ---

// 1. Strategy Card (AI 生成的测试方案 + 调整输入框)
function StrategyCard({
    plan,
    isLoading,
    onExecute,
    onAdjust
}: {
    plan: TestPlan | null;
    isLoading: boolean;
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

    return (
        <div className="w-full max-w-2xl animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-4">

            {/* 1. Reasoning / Analysis Panel (Seamless Transition) */}
            <div className="my-2 border rounded-lg overflow-hidden bg-zinc-50 dark:bg-zinc-900/50 transition-all duration-300">
                {/* Header */}
                <div className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-zinc-500 bg-zinc-100/50 dark:bg-zinc-800/50 border-b border-zinc-200 dark:border-zinc-800">
                    <div className="flex items-center gap-2">
                        {isLoading ? (
                            <>
                                <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                                <Loader variant="loading-dots" text="AI 正在分析" size="sm" className="text-zinc-500" />
                            </>
                        ) : (
                            <>
                                <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                                <span className="text-foreground">AI 分析完成</span>
                            </>
                        )}
                    </div>
                </div>

                {/* Content */}
                <div className="px-3 py-3 min-h-[100px]">
                    {isLoading ? (
                        <div className="text-xs text-zinc-600 dark:text-zinc-400 font-mono leading-relaxed space-y-2 animate-in fade-in duration-300">
                            <div className="flex items-center gap-3">
                                <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />
                                <span>扫描项目结构...</span>
                            </div>
                            <div className="flex items-center gap-3">
                                <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />
                                <span>识别页面组件...</span>
                            </div>
                            <div className="flex items-center gap-3 text-zinc-800 dark:text-zinc-200 font-medium">
                                <div className="w-3.5 h-3.5 flex items-center justify-center">
                                    <Loader variant="circular" size="sm" className="w-3 h-3 border-zinc-500 border-t-transparent" />
                                </div>
                                <span>分析交互逻辑...</span>
                            </div>
                            <div className="flex items-center gap-3 text-muted-foreground/40">
                                <div className="w-3.5 h-3.5 flex items-center justify-center">
                                    <div className="w-1.5 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800" />
                                </div>
                                <span>生成测试方案...</span>
                            </div>
                        </div>
                    ) : (
                        <div className="text-xs text-zinc-600 dark:text-zinc-400 font-mono leading-relaxed whitespace-pre-wrap animate-in fade-in duration-500">
                            {plan?.reasoning || "分析完成，未生成具体原因。"}
                        </div>
                    )}
                </div>
            </div>

            {/* 2. Test Plan Details (Only visible when ready) */}
            {!isLoading && plan && (
                <div className="animate-in fade-in slide-in-from-bottom-2 duration-700 space-y-4">
                    <div className="border rounded-lg overflow-hidden bg-zinc-50 dark:bg-zinc-900/50 p-4">
                        <div className="flex items-center gap-2 text-xs font-medium text-zinc-500 mb-3 select-none">
                            <FileCode2 className="w-3.5 h-3.5" />
                            <span>tests/generated.spec.ts</span>
                        </div>
                        <div className="font-mono text-xs text-foreground/80 leading-relaxed whitespace-pre-wrap max-h-[300px] overflow-y-auto">
                            {plan.raw_plan}
                        </div>
                    </div>

                    {/* Feedback Input */}
                    {showFeedbackInput ? (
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
                                        className="gap-2"
                                    >
                                        <Sparkles className="w-4 h-4" /> AI 调整方案
                                    </Button>
                                    <Button
                                        variant="outline"
                                        onClick={() => setShowFeedbackInput(false)}
                                    >
                                        取消
                                    </Button>
                                </div>
                            </div>
                        </div>
                    ) : null}

                    {/* Actions */}
                    <div className="flex gap-3">
                        <Button
                            onClick={onExecute}
                            className="shadow-sm bg-primary text-primary-foreground gap-2 px-4 h-9 text-sm"
                        >
                            <Play className="w-3.5 h-3.5 fill-current" /> 执行测试
                        </Button>
                        {!showFeedbackInput && (
                            <Button
                                variant="outline"
                                onClick={() => setShowFeedbackInput(true)}
                                className="gap-2 h-9 text-sm"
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

// 2. Execution View (执行视图 - Agent Mode)
function ExecutionView({
    plan,
    onComplete
}: {
    plan: TestPlan | null;
    onComplete: () => void;
}) {
    const [lines, setLines] = useState<string[]>([]);
    const [isDone, setIsDone] = useState(false);
    const [testStatus, setTestStatus] = useState<'running' | 'passed' | 'failed'>('running');
    const [previewUrl, setPreviewUrl] = useState("http://localhost:3002");
    const [consoleLogs, setConsoleLogs] = useState<{ level: 'log' | 'warn' | 'error', message: string, timestamp: Date }[]>([]);
    const [currentSnapshot, setCurrentSnapshot] = useState<string | undefined>(undefined);
    const [steps, setSteps] = useState<{
        step: number;
        action: string;
        url?: string;
        thought?: string;
        screenshot?: string;
    }[]>([]);
    const logContainerRef = useRef<HTMLDivElement>(null);
    const wsRef = useRef<WebSocket | null>(null);

    useEffect(() => {
        // Connect to Python Agent Service WebSocket
        const ws = new WebSocket('ws://localhost:8000/ws/run');
        wsRef.current = ws;

        setLines(['$ Initializing AI Agent...', '']);
        setConsoleLogs([{ level: 'log', message: 'Connecting to Agent Service...', timestamp: new Date() }]);

        ws.onopen = () => {
            setConsoleLogs(prev => [...prev, { level: 'log', message: 'Connected to Agent. Sending task...', timestamp: new Date() }]);

            // Construct task from the plan
            const taskDescription = plan
                ? `Test the web app at http://localhost:3002. Follow this test plan:\n${plan.raw_plan}\nReport any bugs found or confirm success.`
                : `Test the web app at http://localhost:3002. Perform a sanity check.`;

            // Send configuration
            ws.send(JSON.stringify({
                task: taskDescription,
                max_steps: 30
            }));
        };

        ws.onmessage = (event) => {
            try {
                const msg = JSON.parse(event.data);

                if (msg.type === 'log') {
                    setLines(prev => [...prev, `> ${msg.message}`]);
                    setConsoleLogs(prev => [...prev, { level: 'log', message: msg.message, timestamp: new Date() }]);
                }
                else if (msg.type === 'step') {
                    // Agent performed a step
                    const { step, url, title, action, thought, screenshot } = msg.data;

                    if (url) setPreviewUrl(url);
                    const snapshot = screenshot ? `data:image/png;base64,${screenshot}` : undefined;
                    if (snapshot) setCurrentSnapshot(snapshot);

                    const stepLog = `Step ${step}: ${action || 'Thinking...'}`;
                    setLines(prev => [...prev, stepLog]);
                    setSteps(prev => [...prev, { step, action: action || 'Thinking...', url, thought, screenshot: snapshot }]);

                    if (thought) {
                        setConsoleLogs(prev => [...prev, { level: 'log', message: `🤖 Thought: ${thought}`, timestamp: new Date() }]);
                    }
                }
                else if (msg.type === 'done') {
                    setIsDone(true);
                    const success = msg.data.success;
                    setTestStatus(success ? 'passed' : 'failed');

                    const finalMsg = success
                        ? '✅ Agent completed task successfully.'
                        : '❌ Agent failed to complete task.';

                    setLines(prev => [...prev, '', finalMsg]);
                    setConsoleLogs(prev => [...prev, {
                        level: success ? 'log' : 'error',
                        message: finalMsg,
                        timestamp: new Date()
                    }]);
                    ws.close();
                }
                else if (msg.type === 'error') {
                    setLines(prev => [...prev, `Error: ${msg.message}`]);
                    setConsoleLogs(prev => [...prev, { level: 'error', message: msg.message, timestamp: new Date() }]);
                }
            } catch (e) {
                console.error('Failed to parse WebSocket message:', e);
            }
        };

        ws.onerror = (e) => {
            console.error("WebSocket error", e);
            setConsoleLogs(prev => [...prev, { level: 'error', message: 'Connection error. Is python main.py running?', timestamp: new Date() }]);
            setLines(prev => [...prev, 'Error: Could not connect to Agent Service (ws://localhost:8000).']);
        };

        return () => {
            if (ws.readyState === WebSocket.OPEN) {
                ws.close();
            }
        };
    }, []); // Run once on mount

    useEffect(() => {
        if (logContainerRef.current) {
            logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
        }
    }, [lines]);

    return (
        <div className="w-full h-full max-w-5xl flex flex-col gap-4 animate-in fade-in slide-in-from-bottom-4 duration-500">

            {/* Top: Web Preview */}
            <div className="flex-1 min-h-[400px]">
                <WebPreview
                    defaultUrl={previewUrl}
                    className="h-full shadow-xl border-zinc-200 dark:border-zinc-800"
                >
                    <WebPreviewNavigation>
                        <WebPreviewNavigationButton tooltip="Go back">
                            <ArrowLeft className="size-4" />
                        </WebPreviewNavigationButton>
                        <WebPreviewNavigationButton tooltip="Go forward">
                            <ArrowRight className="size-4" />
                        </WebPreviewNavigationButton>
                        <WebPreviewNavigationButton tooltip="Reload">
                            <RotateCw className="size-4" />
                        </WebPreviewNavigationButton>
                        <WebPreviewUrl />
                        <WebPreviewNavigationButton tooltip="Select Element">
                            <MousePointer2 className="size-4" />
                        </WebPreviewNavigationButton>
                        <WebPreviewNavigationButton tooltip="Open in new tab">
                            <ExternalLink className="size-4" />
                        </WebPreviewNavigationButton>
                    </WebPreviewNavigation>

                    <WebPreviewBody snapshot={currentSnapshot} />
                    <WebPreviewConsole logs={consoleLogs} />
                </WebPreview>
            </div>

            {/* Bottom: Terminal Logs */}
            <div className="rounded-lg border bg-card/70 text-foreground shadow-sm">
                <div className="flex items-center justify-between px-4 py-2 border-b text-xs text-muted-foreground uppercase tracking-wide">
                    <span>步骤流</span>
                    <span>{steps.length} steps</span>
                </div>
                <div className="max-h-[240px] overflow-y-auto px-4 py-3 space-y-2 text-sm">
                    {steps.length === 0 ? (
                        <div className="text-muted-foreground">等待 AI 执行动作...</div>
                    ) : (
                        steps.map((item) => (
                            <button
                                type="button"
                                key={item.step}
                                onClick={() => item.screenshot && setCurrentSnapshot(item.screenshot)}
                                className="w-full text-left flex flex-col gap-1 rounded-lg border border-transparent hover:border-border hover:bg-muted/40 transition"
                            >
                                <div className="flex items-center gap-2 px-2 pt-2">
                                    <span className="text-xs rounded-full bg-muted px-2 py-0.5 text-foreground">
                                        Step {item.step}
                                    </span>
                                    <span className="font-medium">{item.action}</span>
                                </div>
                                {item.url && (
                                    <div className="px-2 text-xs text-muted-foreground break-all">
                                        {item.url}
                                    </div>
                                )}
                                {item.thought && (
                                    <div className="px-2 pb-2 text-xs text-muted-foreground">
                                        {item.thought}
                                    </div>
                                )}
                                {!item.screenshot && (
                                    <div className="px-2 pb-2 text-xs text-muted-foreground">
                                        无截图
                                    </div>
                                )}
                            </button>
                        ))
                    )}
                </div>
            </div>

            <div className="h-[200px] shrink-0 border rounded-lg overflow-hidden bg-[#1e1e1e] text-zinc-300 shadow-md font-mono text-xs flex flex-col">
                <div className="flex items-center gap-2 px-3 py-1.5 bg-[#252526] border-b border-[#333] select-none text-[10px] uppercase font-semibold text-zinc-500">
                    <Terminal className="w-3 h-3" />
                    <span>Agent Output</span>
                    {isDone ? (
                        testStatus === 'passed' ? (
                            <span className="ml-auto flex items-center gap-1 text-green-400">
                                <CheckCircle2 className="w-3 h-3" /> Completed
                            </span>
                        ) : (
                            <span className="ml-auto flex items-center gap-1 text-red-400">
                                <XCircle className="w-3 h-3" /> Failed
                            </span>
                        )
                    ) : (
                        <span className="ml-auto flex items-center gap-1 text-blue-400">
                            <div className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" /> Agent Working...
                        </span>
                    )}
                </div>
                <div ref={logContainerRef} className="p-3 flex-1 overflow-y-auto leading-relaxed">
                    {lines.map((line, idx) => (
                        <div key={idx} className={cn(
                            "min-h-[1.5em] whitespace-pre-wrap break-all",
                            line.includes("passed") || line.includes("completed") || line.includes("Completed") ? "text-green-400 font-bold" : "",
                            line.includes("failed") ? "text-red-400 font-bold" : "",
                            line.startsWith("$") ? "text-blue-400" : "",
                            line.includes("✓") ? "text-green-400" : "",
                            line.includes("✘") ? "text-red-400" : "",
                            line.includes("Step") ? "text-purple-400 font-medium" : ""
                        )}>
                            {line}
                        </div>
                    ))}
                    {!isDone && <span className="inline-block w-1.5 h-3 bg-zinc-500 animate-pulse align-middle ml-1" />}
                </div>
            </div>

            {/* Complete Button */}
            {isDone && (
                <div className="flex justify-center">
                    <Button
                        variant="outline"
                        onClick={onComplete}
                        className="gap-2"
                    >
                        <RefreshCw className="w-4 h-4" /> 返回调整方案
                    </Button>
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

type ViewMode = 'hero' | 'planning' | 'executing';

export function UnifiedTestFlow() {
    const [viewMode, setViewMode] = useState<ViewMode>('hero');
    const [plan, setPlan] = useState<TestPlan | null>(null);
    const [isLoadingPlan, setIsLoadingPlan] = useState(false);

    // Generate initial plan
    const generatePlan = async (feedback?: string) => {
        setIsLoadingPlan(true);
        try {
            const response = await fetch('/api/generate-plan', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    target_url: 'http://localhost:3002',
                    previous_plan: plan?.raw_plan,
                    user_feedback: feedback,
                }),
            });

            if (response.ok) {
                const newPlan = await response.json();
                setPlan(newPlan);
            } else {
                // Fallback to mock plan if agent service is not running
                setPlan({
                    reasoning: "扫描项目结构...\n分析 'demo-app/src/app/page.tsx'...\n识别到交互点: [data-testid=\"email-input\"], [data-testid=\"password-input\"], [data-testid=\"submit-button\"]\n检测到表单验证逻辑\n发现登录成功后跳转到 Dashboard",
                    scenarios: [],
                    raw_plan: `# 登录页测试 (4 个场景)
1. 正常流程：登录成功
   - 填写邮箱: test@example.com
   - 填写密码: password123
   - 点击提交 → 验证跳转到 /dashboard

2. 边界情况：邮箱为空
   - 留空邮箱字段 → 验证显示错误提示

3. 边界情况：密码为空
   - 留空密码字段 → 验证显示错误提示

4. 边界情况：凭证错误
   - 输入错误的用户名密码 → 验证显示错误提示`
                });
            }
        } catch (error) {
            console.error('Failed to generate plan:', error);
            // Fallback to mock plan
            setPlan({
                reasoning: "扫描项目结构...\n分析 'demo-app/src/app/page.tsx'...\n识别到交互点",
                scenarios: [],
                raw_plan: `# 登录页测试 (Mock)\n1. 正常流程：登录成功\n2. 边界情况：字段为空`
            });
        } finally {
            setIsLoadingPlan(false);
        }
    };

    const handleTrigger = () => {
        if (viewMode === 'hero') {
            setViewMode('planning');
            generatePlan(); // First time: auto-generate
        }
    };

    const handleExecute = () => {
        setViewMode('executing');
    };

    const handleComplete = () => {
        setViewMode('planning');
    };

    const handleAdjust = (feedback: string) => {
        generatePlan(feedback); // Iteration: adjust based on feedback
    };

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
            <div className="relative z-10 flex-1 flex flex-col items-center justify-center p-4">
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

                    {/* PHASE 1: PLANNING */}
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
                                onExecute={handleExecute}
                                onAdjust={handleAdjust}
                            />
                        </motion.div>
                    )}

                    {/* PHASE 2: EXECUTING */}
                    {viewMode === 'executing' && (
                        <motion.div
                            key="executing"
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ duration: 0.4 }}
                            className="w-full h-[85vh] flex justify-center"
                        >
                            <ExecutionView plan={plan} onComplete={handleComplete} />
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
