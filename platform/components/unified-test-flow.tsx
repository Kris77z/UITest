"use client";

import React, { useState, useEffect, useRef } from "react";
import { CheckCircle2, Play, FileCode2, Terminal, XCircle, Sparkles, RefreshCw, MessageSquare, Copy, Check, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { ChainOfThought } from "@/components/ai-elements";
import { Loader } from "@/components/ui/loader";
import { AiTrigger } from "@/components/ai-trigger";
import { MarkdownView } from "@/components/ui/markdown-view";
import { toast } from "sonner";
import {
    motion,
    useMotionValue,
    useMotionTemplate,
    useAnimationFrame,
    AnimatePresence
} from "framer-motion";

// Import WebPreview components
// WebPreview is intentionally hidden for now; keep imports removed.

// --- TYPES ---
interface TestPlan {
    reasoning: string;
    scenarios: { name: string; steps: string[]; expected: string }[];
    raw_plan: string;
}

interface ServiceStatus {
    agentService?: { ok?: boolean; url?: string; configured?: boolean };
    demoApp?: { ok?: boolean; url?: string; configured?: boolean };
}

interface ChangeDoc {
    dir: string;
    files: string[];
    name?: string;
    content?: string;
    error?: string;
}

interface RunHistoryItem {
    runId: string;
    createdAt?: string;
    changeDocName?: string;
    targetUrl?: string;
    status: "PASS" | "FAIL" | "UNKNOWN";
    preview?: string;
}

interface RunDetail {
    meta: { changeDocName?: string; targetUrl?: string; createdAt?: string };
    result: string;
}

// --- COMPONENTS ---

// 1. Strategy Card (AI 生成的测试方案 + 调整输入框)
function StrategyCard({
    plan,
    isLoading,
    isAdjusting,
    onExecute,
    onAdjust
}: {
    plan: TestPlan | null;
    isLoading: boolean;
    isAdjusting: boolean;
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

            {/* 0. Previous Plan (Collapsed during adjust) */}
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

            {/* 1. Reasoning / Analysis Panel (Seamless Transition) */}
            <div className="my-2 border rounded-lg overflow-hidden bg-zinc-50 dark:bg-zinc-900/50 transition-all duration-300">
                {/* Header */}
                <div className="w-full h-9 flex items-center justify-between px-3 text-xs font-medium text-zinc-500 bg-zinc-100/50 dark:bg-zinc-800/50 border-b border-zinc-200 dark:border-zinc-800">
                    <div className="flex items-center gap-2">
                        {isLoading ? (
                            <>
                                <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                                <Loader
                                    variant="loading-dots"
                                    text={isAdjusting ? "AI 正在重新分析" : "AI 正在分析"}
                                    size="sm"
                                    className="text-zinc-500"
                                />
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
            {!isLoading && plan && !isAdjusting && (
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

// 2. Execution View (执行视图 - Agent Mode)
function ExecutionView({
    plan,
    targetUrl,
    changeDocName,
    onRetry,
    onBack,
    onComplete
}: {
    plan: TestPlan | null;
    targetUrl: string;
    changeDocName?: string;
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
    const [archiveStatus, setArchiveStatus] = useState<"idle" | "saving" | "saved" | "failed">("idle");
    const logContainerRef = useRef<HTMLDivElement>(null);
    const wsRef = useRef<WebSocket | null>(null);
    const startedRef = useRef(false);
    const retryRef = useRef({ count: 0, timer: null as ReturnType<typeof setTimeout> | null });
    const isDoneRef = useRef(false);
    const archivedRef = useRef(false);
    // WebPreview hidden; console logs still used below.

    const connectWebSocket = () => {
        setWsError(null);
        setWsCloseInfo(null);
        // Connect to Python Agent Service WebSocket
        const ws = new WebSocket('ws://localhost:8000/ws/run');
        wsRef.current = ws;

        setLines(['$ Initializing AI Agent...', '']);

        ws.onopen = () => {
            retryRef.current.count = 0;
            setWsError(null);
            // Construct task from the plan
            const taskDescription = plan
                ? `Test the web app at ${targetUrl}. Follow this test plan:\n${plan.raw_plan}\nReport any bugs found or confirm success.`
                : `Test the web app at ${targetUrl}. Perform a sanity check.`;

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
                }
                else if (msg.type === 'step') {
                    // Agent performed a step
                    const { step, url, title, action, thought, screenshot } = msg.data;

                    const stepLog = `Step ${step}: ${action || 'Thinking...'}`;
                    setLines(prev => [...prev, stepLog]);
                }
                else if (msg.type === 'done') {
                    setIsDone(true);
                    isDoneRef.current = true;
                    const rawResult = String(msg.data.final_result || "");
                    setFinalResult(rawResult);
                    const normalized = rawResult.toLowerCase();
                    const hasPass =
                        normalized.includes("结论状态: pass") || normalized.includes("结论状态：pass") ||
                        normalized.includes("结论状态: ✅ pass") || normalized.includes("结论状态：✅ pass") ||
                        normalized.includes("pass");
                    const hasFail =
                        normalized.includes("结论状态: fail") || normalized.includes("结论状态：fail") ||
                        normalized.includes("结论状态: ❌ fail") || normalized.includes("结论状态：❌ fail") ||
                        normalized.includes("fail");
                    const fallbackSuccess = Boolean(msg.data.success);
                    const success = hasPass ? true : hasFail ? false : fallbackSuccess;
                    setTestStatus(success ? 'passed' : 'failed');

                    const finalMsg = success
                        ? '✅ Agent completed task successfully.'
                        : '❌ Agent failed to complete task.';

                    setLines(prev => [...prev, '', finalMsg]);
                    ws.close();
                }
                else if (msg.type === 'error') {
                    setLines(prev => [...prev, `Error: ${msg.message}`]);
                }
            } catch (e) {
                console.error('Failed to parse WebSocket message:', e);
            }
        };

        ws.onerror = (e) => {
            console.error("WebSocket error", e);
            if (isDoneRef.current) return;
            setWsError("无法连接 Agent Service（ws://localhost:8000）");
            setLines(prev => [...prev, 'Error: Could not connect to Agent Service (ws://localhost:8000).']);
        };

        ws.onclose = (event) => {
            setWsCloseInfo(`WebSocket closed: code=${event.code} reason=${event.reason || "none"}`);
            if (isDoneRef.current) return;
            if (event.code === 1005) return;
            if (stoppedByUser) return;
            if (retryRef.current.count >= 2) return;
            retryRef.current.count += 1;
            const delay = retryRef.current.count === 1 ? 2000 : 5000;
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
            } catch {
                // ignore
            }
            if (retryRef.current.timer) {
                clearTimeout(retryRef.current.timer);
                retryRef.current.timer = null;
            }
        };
    }, []); // Run once on mount

    useEffect(() => {
        if (!isDone || !finalResult || archivedRef.current) return;
        archivedRef.current = true;
        setArchiveStatus("saving");
        fetch("/api/archive-result", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                finalResult,
                changeDocName,
                targetUrl,
            }),
        })
            .then((res) => res.ok ? res.json() : Promise.reject(new Error("archive failed")))
            .then(() => setArchiveStatus("saved"))
            .catch(() => setArchiveStatus("failed"));
    }, [isDone, finalResult, changeDocName, targetUrl]);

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

    useEffect(() => {
        if (logContainerRef.current) {
            logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
        }
    }, [lines]);

    return (
        <div className="w-full h-full max-w-5xl flex flex-col gap-4 animate-in fade-in slide-in-from-bottom-4 duration-500">



            <div className="border rounded-lg overflow-hidden bg-zinc-50 dark:bg-zinc-900/50 transition-all duration-300">
                <div className="w-full h-9 flex items-center justify-between px-3 text-xs font-medium text-zinc-500 bg-zinc-100/50 dark:bg-zinc-800/50 border-b border-zinc-200 dark:border-zinc-800">
                    <div className="flex items-center gap-2">
                        {isDone ? (
                            <>
                                <span className={`w-1.5 h-1.5 rounded-full ${testStatus === 'passed' ? "bg-green-500" : "bg-red-500"}`} />
                                <span className="text-foreground">
                                    {testStatus === 'passed' ? "执行完成" : "执行失败"}
                                </span>
                            </>
                        ) : (
                            <>
                                <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                                <Loader variant="loading-dots" text="Agent 正在执行" size="sm" className="text-zinc-500" />
                            </>
                        )}
                    </div>
                    <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        Agent Output
                    </div>
                </div>
                <div ref={logContainerRef} className="min-h-[220px] max-h-[320px] overflow-y-auto px-3 py-3 text-xs font-mono text-zinc-600 dark:text-zinc-400 leading-relaxed whitespace-pre-wrap">
                    {lines.length === 0 ? "等待 Agent 输出..." : lines.join("\n")}
                </div>
            </div>

            {finalResult && (
                <div className="border rounded-lg overflow-hidden bg-zinc-50 dark:bg-zinc-900/50 animate-in fade-in slide-in-from-top-2 duration-500">
                    <div className="h-9 flex items-center justify-between px-3 text-xs font-medium text-zinc-500 bg-zinc-100/50 dark:bg-zinc-800/50 border-b border-zinc-200 dark:border-zinc-800">
                        <div className="flex items-center gap-2">
                            <FileCode2 className="w-3.5 h-3.5" />
                            <span>final-result.md</span>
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
                    <div className="p-4">
                        <div className="max-h-[400px] overflow-y-auto">
                            <MarkdownView source={finalResult} />
                        </div>
                        <div className="mt-3 text-[11px] text-muted-foreground">
                            {archiveStatus === "saving" && "结论归档中..."}
                            {archiveStatus === "saved" && "结论已归档"}
                            {archiveStatus === "failed" && "结论归档失败"}
                        </div>
                    </div>
                </div>
            )}

            <div className={`flex ${!isDone ? 'justify-end' : 'justify-start'} gap-3`}>
                {!isDone && (
                    <Button variant="outline" size="sm" className="h-8 text-xs text-destructive hover:bg-destructive/10" onClick={handleStopExecution}>
                        停止执行
                    </Button>
                )}
                {isDone && (
                    <Button
                        variant="outline"
                        onClick={onComplete}
                        className="gap-2 h-8 text-xs"
                    >
                        <RefreshCw className="w-3.5 h-3.5" /> 返回调整方案
                    </Button>
                )}
            </div>

            {wsError && (
                <div className="border rounded-lg bg-zinc-50 dark:bg-zinc-900/50 p-4 text-xs space-y-3">
                    <div className="text-red-500">{wsError}</div>
                    {wsCloseInfo && (
                        <div className="text-muted-foreground">{wsCloseInfo}</div>
                    )}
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

            {!wsError && wsCloseInfo && (
                <div className="border rounded-lg bg-zinc-50 dark:bg-zinc-900/50 p-4 text-xs">
                    <div className="text-muted-foreground">{wsCloseInfo}</div>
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
    const [changeDocs, setChangeDocs] = useState<ChangeDoc | null>(null);
    const [selectedDoc, setSelectedDoc] = useState<string>("");
    const [docContent, setDocContent] = useState<string>("");
    const [isLoadingDocs, setIsLoadingDocs] = useState(false);
    const [isLoadingDocContent, setIsLoadingDocContent] = useState(false);
    const [execKey, setExecKey] = useState(0);
    const [targetUrl, setTargetUrl] = useState("http://localhost:3002");
    const [targetStatus, setTargetStatus] = useState<{ ok?: boolean; error?: string } | null>(null);
    const [isCheckingTarget, setIsCheckingTarget] = useState(false);
    const [runHistory, setRunHistory] = useState<RunHistoryItem[]>([]);
    const [isLoadingHistory, setIsLoadingHistory] = useState(false);
    const [selectedRun, setSelectedRun] = useState<RunDetail | null>(null);
    const [compareRun, setCompareRun] = useState<RunDetail | null>(null);
    const [uploadFile, setUploadFile] = useState<File | null>(null);
    const [isUploading, setIsUploading] = useState(false);

    const ensureServices = async (options?: { silent?: boolean }) => {
        try {
            const res = await fetch("/api/service-status");
            if (!res.ok) {
                if (!options?.silent) {
                    toast.error("无法检测服务状态，请检查平台服务");
                }
                return false;
            }
            const data = await res.json();
            setServiceStatus(data);
            if (!data.agentService?.ok) {
                const hint = data.agentService?.configured
                    ? `Agent Service 未启动：${data.agentService?.url}`
                    : "Agent Service 未配置：请设置 AGENT_SERVICE_URL";
                if (!options?.silent) {
                    toast.error(hint);
                }
                return false;
            }
            return true;
        } catch (error) {
            if (!options?.silent) {
                toast.error("服务状态检查失败");
            }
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
        } catch (error) {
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

    const loadChangeDocs = async (options?: { silent?: boolean }): Promise<ChangeDoc | null> => {
        if (!options?.silent) {
            setIsLoadingDocs(true);
        }
        try {
            const res = await fetch("/api/change-docs");
            if (!res.ok) {
                if (!options?.silent) {
                    toast.error("无法获取改动文档");
                }
                return null;
            }
            const data = (await res.json()) as ChangeDoc;
            setChangeDocs(data);
            return data;
        } catch (error) {
            if (!options?.silent) {
                toast.error("改动文档加载失败");
            }
            return null;
        } finally {
            if (!options?.silent) {
                setIsLoadingDocs(false);
            }
        }
    };

    const loadChangeDocContent = async (name: string) => {
        if (!name) return;
        setIsLoadingDocContent(true);
        try {
            const res = await fetch(`/api/change-docs?name=${encodeURIComponent(name)}`);
            if (!res.ok) {
                toast.error("无法读取改动文档");
                return;
            }
            const data = (await res.json()) as ChangeDoc;
            setDocContent(data.content ?? "");
        } catch (error) {
            toast.error("改动文档读取失败");
        } finally {
            setIsLoadingDocContent(false);
        }
    };

    const uploadChangeDoc = async () => {
        if (!uploadFile) {
            toast.error("请选择要上传的文件");
            return;
        }
        setIsUploading(true);
        try {
            const formData = new FormData();
            formData.append("file", uploadFile);
            const res = await fetch("/api/change-docs/upload", {
                method: "POST",
                body: formData,
            });
            if (!res.ok) throw new Error("Upload failed");
            const data = await res.json();
            toast.success("文档已上传");
            setUploadFile(null);
            await loadChangeDocs();
            if (data?.name) {
                setSelectedDoc(data.name);
                loadChangeDocContent(data.name);
            }
        } catch (error) {
            toast.error("上传失败");
        } finally {
            setIsUploading(false);
        }
    };

    const loadRunHistory = async (options?: { silent?: boolean }) => {
        if (!options?.silent) {
            setIsLoadingHistory(true);
        }
        try {
            const res = await fetch("/api/archive-result/history");
            if (!res.ok) {
                if (!options?.silent) {
                    toast.error("无法加载运行历史");
                }
                return;
            }
            const data = await res.json();
            setRunHistory(Array.isArray(data.runs) ? data.runs : []);
        } catch (error) {
            if (!options?.silent) {
                toast.error("运行历史加载失败");
            }
        } finally {
            if (!options?.silent) {
                setIsLoadingHistory(false);
            }
        }
    };

    const loadRunDetail = async (runId: string, mode: "primary" | "compare") => {
        if (!runId) return;
        try {
            const res = await fetch(`/api/archive-result/read?run=${encodeURIComponent(runId)}`);
            if (!res.ok) throw new Error("Failed to read run");
            const data = (await res.json()) as RunDetail;
            if (mode === "primary") {
                setSelectedRun(data);
            } else {
                setCompareRun(data);
            }
        } catch {
            toast.error("运行结果读取失败");
        }
    };

    // Generate initial plan
    const generatePlan = async (feedback?: string) => {
        setIsLoadingPlan(true);
        try {
            const changeDocPayload =
                selectedDoc || docContent.trim()
                    ? { name: selectedDoc || "manual", content: docContent }
                    : undefined;
            const response = await fetch('/api/generate-plan', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    target_url: targetUrl,
                    previous_plan: plan?.raw_plan,
                    user_feedback: feedback,
                    change_doc: changeDocPayload,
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
                    raw_plan: `# 登录页测试（4 个场景）
1. 正常流程：登录成功
   - 填写邮箱：test@example.com
   - 填写密码：password123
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
                raw_plan: `# 登录页测试（Mock）\n1. 正常流程：登录成功\n2. 边界情况：字段为空`
            });
        } finally {
            setIsLoadingPlan(false);
            setIsAdjusting(false);
        }
    };

    const handleTrigger = async () => {
        if (viewMode === 'hero') {
            const ok = await ensureServices();
            if (!ok) return;
            setViewMode('prepare');
            await loadChangeDocs();
            await loadRunHistory();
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
        generatePlan(feedback); // Iteration: adjust based on feedback
    };

    const handleAnalyzeFromDoc = async () => {
        const ok = await ensureServices();
        if (!ok) return;
        if (!docContent.trim()) {
            toast.error("改动文档为空");
            return;
        }
        const targetOk = await checkTargetUrl();
        if (!targetOk) return;
        setViewMode('planning');
        generatePlan();
    };

    const copyPrompt = async () => {
        const prompt = `你是代码审查与测试工程师。请基于本次改动输出一份“改动摘要.md”，要求尽量具体，包含：
1) 变更文件列表（完整路径 + 简述改动点）
2) 涉及页面/路由/组件清单（每项给出定位路径）
3) 关键交互与状态（包含按钮/输入/弹窗/表格/列表等）
4) 重要 selector 提示（data-testid/aria-label/role/name/关键文案）
5) 业务流程（正常流 + 失败/边界流）
6) 可能风险与建议测试点（分优先级）
7) 若有权限/多角色，注明角色差异与入口
输出中文，结构化标题+列表即可（LLM 会自动转成 Markdown）。`;
        try {
            await navigator.clipboard.writeText(prompt);
            toast.success("提示词已复制");
        } catch (error) {
            toast.error("复制失败");
        }
    };

    useEffect(() => {
        if (viewMode !== 'prepare') return;
        const interval = setInterval(() => {
            loadChangeDocs({ silent: true });
            ensureServices({ silent: true });
            if (targetUrl) {
                checkTargetUrl({ silent: true });
            }
            loadRunHistory({ silent: true });
        }, 4000);
        return () => clearInterval(interval);
    }, [viewMode]);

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

                    {/* PHASE 1: PREPARE */}
                    {viewMode === 'prepare' && (
                        <motion.div
                            key="prepare"
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 1.05 }}
                            transition={{ duration: 0.3 }}
                            className="w-full flex flex-col items-center justify-center gap-4"
                        >
                            <div className="w-full max-w-2xl border rounded-lg bg-zinc-50 dark:bg-zinc-900/50 p-4 text-xs space-y-4">
                                <div className="flex items-center justify-between text-muted-foreground mb-1">
                                    <span>环境与改动文档</span>
                                    <div className="flex items-center gap-2">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-7 text-xs"
                                            onClick={() => {
                                                ensureServices();
                                                loadChangeDocs();
                                            }}
                                            disabled={isLoadingDocs}
                                        >
                                            {isLoadingDocs ? "刷新中..." : "刷新"}
                                        </Button>
                                        <Button
                                            size="sm"
                                            onClick={handleAnalyzeFromDoc}
                                            disabled={isLoadingPlan || !docContent.trim()}
                                            className="h-7 text-xs"
                                        >
                                            开始分析
                                        </Button>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <div className="text-muted-foreground mb-1 text-[11px] uppercase tracking-wider font-semibold">服务状态</div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        <div className="rounded-md border p-3 bg-background flex flex-col gap-1">
                                            <div className="flex items-center justify-between">
                                                <span className="text-muted-foreground">Agent 服务</span>
                                                <div className={serviceStatus?.agentService?.ok ? "text-green-600 flex items-center gap-1" : "text-red-500 flex items-center gap-1"}>
                                                    <div className={`w-1.5 h-1.5 rounded-full ${serviceStatus?.agentService?.ok ? "bg-green-500" : "bg-red-500"}`} />
                                                    {serviceStatus?.agentService?.ok ? "已启动" : "未启动"}
                                                </div>
                                            </div>
                                            <div className="text-muted-foreground truncate opacity-70">{serviceStatus?.agentService?.url}</div>
                                        </div>
                                        <div className="rounded-md border p-3 bg-background flex flex-col gap-1">
                                            <div className="flex items-center justify-between">
                                                <span className="text-muted-foreground">目标服务</span>
                                                <div className={targetStatus?.ok ? "text-green-600 flex items-center gap-1" : "text-red-500 flex items-center gap-1"}>
                                                    <div className={`w-1.5 h-1.5 rounded-full ${targetStatus?.ok ? "bg-green-500" : "bg-red-500"}`} />
                                                    {targetStatus?.ok ? "可用" : "未检查/不可用"}
                                                </div>
                                            </div>
                                            <div className="text-muted-foreground truncate opacity-70">{targetUrl}</div>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <div className="text-muted-foreground text-[11px] uppercase tracking-wider font-semibold">目标地址</div>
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
                                        <div className="text-red-500 text-[11px]">{targetStatus.error}</div>
                                    )}
                                </div>

                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <div className="text-muted-foreground text-[11px] uppercase tracking-wider font-semibold">改动文档</div>
                                        <div className="flex items-center gap-2">
                                            <div className="relative">
                                                <input
                                                    className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                                                    type="file"
                                                    accept=".md"
                                                    onChange={(event) => {
                                                        const file = event.target.files?.[0] ?? null;
                                                        setUploadFile(file);
                                                        // Auto upload on select for now, or just set file
                                                        if (file) uploadChangeDoc(); // Need to adapt uploadChangeDoc to use the file directly or use logic
                                                    }}
                                                />
                                                <Button size="sm" variant="outline" className="h-6 text-[10px] gap-1 px-2" disabled={isUploading}>
                                                    <Upload className="w-3 h-3" />
                                                    {isUploading ? "上传中..." : "上传文档"}
                                                </Button>
                                            </div>
                                        </div>
                                    </div>

                                    {!changeDocs ? (
                                        <div className="text-muted-foreground text-[11px]">暂无改动文档</div>
                                    ) : (
                                        <>
                                            <div className="text-muted-foreground text-[11px] opacity-80">
                                                目录: {changeDocs.dir}
                                            </div>

                                            <div className="flex flex-col gap-2">
                                                {changeDocs.files.length === 0 ? (
                                                    <div className="text-muted-foreground text-[11px]">未发现 .md 文件</div>
                                                ) : (
                                                    changeDocs.files.map((file) => {
                                                        const isSelected = selectedDoc === file;
                                                        return (
                                                            <div
                                                                key={file}
                                                                onClick={() => {
                                                                    if (isSelected) {
                                                                        setSelectedDoc("");
                                                                        setDocContent("");
                                                                    } else {
                                                                        setSelectedDoc(file);
                                                                        loadChangeDocContent(file);
                                                                    }
                                                                }}
                                                                className={cn(
                                                                    "group cursor-pointer flex items-center justify-between rounded-md border px-3 py-2 text-xs transition-all duration-200",
                                                                    isSelected
                                                                        ? "bg-zinc-100 dark:bg-zinc-800/50 border-zinc-200 dark:border-zinc-700 text-foreground"
                                                                        : "bg-background border-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800 text-muted-foreground hover:text-foreground"
                                                                )}
                                                            >
                                                                <div className="flex items-center gap-2">
                                                                    {isSelected ? (
                                                                        <FileCode2 className="w-3.5 h-3.5 text-foreground" />
                                                                    ) : (
                                                                        <div className="w-3.5 h-3.5 rounded-full border border-zinc-300 dark:border-zinc-600" />
                                                                    )}
                                                                    <span className={cn(isSelected && "font-medium")}>{file}</span>
                                                                </div>

                                                                {isSelected ? (
                                                                    <div
                                                                        role="button"
                                                                        tabIndex={0}
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            setSelectedDoc("");
                                                                            setDocContent("");
                                                                        }}
                                                                        className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
                                                                    >
                                                                        <XCircle className="w-4 h-4" />
                                                                    </div>
                                                                ) : (
                                                                    <div className="w-4 h-4" />
                                                                )}
                                                            </div>
                                                        );
                                                    })
                                                )}
                                            </div>
                                            {/* Removed old file input UI */}

                                        </>
                                    )}
                                </div>

                                <div className="space-y-2">
                                    <div className="flex items-center justify-between mb-1">
                                        <div className="text-muted-foreground text-[11px] uppercase tracking-wider font-semibold">Run History</div>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-6 w-6 p-0"
                                            onClick={() => loadRunHistory()}
                                            disabled={isLoadingHistory}
                                        >
                                            <RefreshCw className="w-3 h-3" />
                                        </Button>
                                    </div>
                                    {runHistory.length === 0 ? (
                                        <div className="text-muted-foreground">暂无运行历史</div>
                                    ) : (
                                        <div className="space-y-3">
                                            <div className="flex flex-col gap-2">
                                                <select
                                                    className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                                                    onChange={(event) => loadRunDetail(event.target.value, "primary")}
                                                >
                                                    <option value="">选择主运行</option>
                                                    {runHistory.map((item) => (
                                                        <option key={item.runId} value={item.runId}>
                                                            {item.createdAt || item.runId} · {item.status}
                                                        </option>
                                                    ))}
                                                </select>
                                                <select
                                                    className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                                                    onChange={(event) => loadRunDetail(event.target.value, "compare")}
                                                >
                                                    <option value="">选择对比运行</option>
                                                    {runHistory.map((item) => (
                                                        <option key={item.runId} value={item.runId}>
                                                            {item.createdAt || item.runId} · {item.status}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            {(selectedRun || compareRun) && (
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                                    {selectedRun && (
                                                        <div className="rounded-md border bg-background p-2">
                                                            <div className="text-muted-foreground text-[11px] mb-2">
                                                                主运行 · {selectedRun.meta.createdAt || ""}
                                                            </div>
                                                            <div className="font-mono text-[11px] whitespace-pre-wrap max-h-[160px] overflow-y-auto">
                                                                {selectedRun.result}
                                                            </div>
                                                        </div>
                                                    )}
                                                    {compareRun && (
                                                        <div className="rounded-md border bg-background p-2">
                                                            <div className="text-muted-foreground text-[11px] mb-2">
                                                                对比运行 · {compareRun.meta.createdAt || ""}
                                                            </div>
                                                            <div className="font-mono text-[11px] whitespace-pre-wrap max-h-[160px] overflow-y-auto">
                                                                {compareRun.result}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                                <div className="space-y-2">
                                    <div className="flex items-center justify-between text-muted-foreground mb-1">
                                        <span>给 IDE 里的 LLM 的提示词</span>
                                        <Button size="sm" variant="outline" onClick={copyPrompt}>
                                            <Copy className="w-3 h-3 mr-2" />
                                            复制
                                        </Button>
                                    </div>
                                    <div className="rounded-md border bg-background p-3 text-[11px] font-mono whitespace-pre-wrap">
                                        你是代码审查与测试工程师。请基于本次改动输出一份“改动摘要.md”，包含：
                                        1) 变更文件列表（含路径）
                                        2) 涉及的页面/路由/组件
                                        3) 关键交互与边界条件
                                        4) 潜在风险点与建议测试点
                                        用中文输出，尽量结构化（标题+列表）。
                                    </div>
                                    <div className="text-muted-foreground text-[11px]">
                                        将生成的 md 放到目录：{changeDocs?.dir ?? "llm-docs/changes"}
                                    </div>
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
                            <ExecutionView
                                key={execKey}
                                plan={plan}
                                targetUrl={targetUrl}
                                changeDocName={selectedDoc || undefined}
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
