import React, { useState } from "react";
import { FileCode2, MessageSquare, RefreshCw, Sparkles, Play, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { Loader } from "@/components/ui/loader";
import { MarkdownView } from "@/components/ui/markdown-view";
import { TestPlan, StreamingMessage } from "./types";

// 1. Strategy Card (AI 生成的测试方案 + 调整输入框)
export function StrategyCard({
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
