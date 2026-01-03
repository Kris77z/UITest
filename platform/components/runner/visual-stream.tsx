"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Check, Loader2, X, Circle, Clock, CheckCircle2 } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

export interface Step {
    id: string;
    name: string;
    description?: string;
    status: 'pending' | 'running' | 'success' | 'failure';
    duration?: string;
    error?: string;
    type?: 'action' | 'verification' | 'ai';
}

interface VisualStreamProps {
    steps: Step[];
    currentStepId?: string;
}

export function VisualStream({ steps, currentStepId }: VisualStreamProps) {
    return (
        <div className="flex flex-col h-full bg-black/40 backdrop-blur-xl rounded-xl border border-white/10 overflow-hidden relative">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/5 bg-white/5">
                <div className="flex items-center gap-2">
                    <div className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
                    </div>
                    <span className="text-xs font-semibold text-blue-100/80 tracking-wide uppercase">Live Execution Stream</span>
                </div>
                <div className="text-[10px] text-zinc-500 font-mono">
                    {steps.filter(s => s.status === 'success').length} / {steps.length} TASKS
                </div>
            </div>

            {/* Timeline Stream */}
            <ScrollArea className="flex-1 p-0">
                <div className="p-4 space-y-0.5 relative">
                    {/* Vertical Line */}
                    <div className="absolute left-6 top-6 bottom-6 w-px bg-white/5 z-0" />

                    <AnimatePresence mode="popLayout">
                        {steps.map((step, index) => (
                            <StepItem key={step.id} step={step} isLast={index === steps.length - 1} />
                        ))}
                    </AnimatePresence>

                    {steps.length === 0 && (
                        <div className="text-center py-20 text-muted-foreground/50 text-sm">
                            Waiting for test sequence initiation...
                        </div>
                    )}
                </div>
            </ScrollArea>
        </div>
    );
}

function StepItem({ step, isLast }: { step: Step; isLast: boolean }) {
    const isRunning = step.status === 'running';
    const isSuccess = step.status === 'success';
    const isFailure = step.status === 'failure';
    const isPending = step.status === 'pending';

    return (
        <motion.div
            layout
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, height: 0 }}
            className={cn(
                "relative z-10 flex gap-4 p-3 rounded-lg border transition-all duration-300 group",
                isRunning && "bg-blue-500/10 border-blue-500/30 shadow-[0_0_15px_rgba(59,130,246,0.1)]",
                isSuccess && "bg-green-500/5 border-transparent hover:bg-green-500/10",
                isFailure && "bg-red-500/10 border-red-500/30",
                isPending && "border-transparent opacity-60"
            )}
        >
            {/* Icon Status Indicator */}
            <div className="relative mt-0.5 flex-none w-5 h-5 flex items-center justify-center">
                <div className={cn(
                    "absolute inset-0 rounded-full blur-[2px] transition-all duration-500",
                    isRunning && "bg-blue-500/50 scale-150 animate-pulse",
                    isSuccess && "bg-green-500/30",
                    isFailure && "bg-red-500/30"
                )} />

                <div className={cn(
                    "relative flex items-center justify-center w-5 h-5 rounded-full border text-[10px]",
                    isRunning && "bg-blue-950 border-blue-400 text-blue-400",
                    isSuccess && "bg-green-950 border-green-500 text-green-500",
                    isFailure && "bg-red-950 border-red-500 text-red-500",
                    isPending && "bg-zinc-900 border-zinc-700 text-zinc-600"
                )}>
                    {isRunning && <Loader2 className="w-3 h-3 animate-spin" />}
                    {isSuccess && <Check className="w-3 h-3" />}
                    {isFailure && <X className="w-3 h-3" />}
                    {isPending && <Circle className="w-2 h-2 fill-current" />}
                </div>
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-0.5">
                    <h3 className={cn(
                        "text-sm font-medium truncate pr-2 font-mono",
                        isRunning && "text-blue-100",
                        isSuccess && "text-green-100/80",
                        isFailure && "text-red-100",
                        isPending && "text-zinc-500"
                    )}>
                        {step.name}
                    </h3>
                    <span className="text-[10px] font-mono text-zinc-500 whitespace-nowrap flex items-center gap-1">
                        {step.duration && <><Clock className="w-3 h-3" /> {step.duration}</>}
                    </span>
                </div>

                {step.description && (
                    <p className={cn(
                        "text-xs leading-relaxed line-clamp-2",
                        isRunning ? "text-blue-200/60" : "text-zinc-500"
                    )}>
                        {step.description}
                    </p>
                )}

                {/* AI Thinking Animation */}
                {isRunning && step.type === 'ai' && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="mt-2 flex items-center gap-2 text-[10px] text-purple-400/80 font-mono"
                    >
                        <span className="flex h-1.5 w-1.5 rounded-full bg-purple-500 animate-bounce [animation-delay:-0.3s]"></span>
                        <span className="flex h-1.5 w-1.5 rounded-full bg-purple-500 animate-bounce [animation-delay:-0.15s]"></span>
                        <span className="flex h-1.5 w-1.5 rounded-full bg-purple-500 animate-bounce"></span>
                        AI Agent analyzing DOM...
                    </motion.div>
                )}

                {/* Error Details */}
                {isFailure && step.error && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        className="mt-2 p-2 rounded bg-red-950/30 border border-red-500/20 text-[10px] font-mono text-red-300 break-all"
                    >
                        {step.error}
                    </motion.div>
                )}
            </div>
        </motion.div>
    );
}
