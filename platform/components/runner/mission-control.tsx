"use client";

import { useEffect, useState, useRef } from "react";
import { motion } from "framer-motion";
import { VisualStream, Step } from "./visual-stream";
import { TerminalView } from "./terminal-view";
import { Activity, Clock, Cpu, Zap, Maximize2, Minimize2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface MissionControlProps {
    logs: string;
    isRunning: boolean;
}

export function MissionControl({ logs, isRunning }: MissionControlProps) {
    const [steps, setSteps] = useState<Step[]>([]);
    const [showTerminal, setShowTerminal] = useState(true);
    const [startTime, setStartTime] = useState<number | null>(null);
    const [elapsed, setElapsed] = useState("00:00");
    const [cpuUsage, setCpuUsage] = useState(12);

    // Mock Log Parsing Effect
    // In a real app, this would parse structured events from the server
    useEffect(() => {
        if (!logs) {
            setSteps([]);
            setStartTime(null);
            return;
        }

        if (isRunning && !startTime) {
            setStartTime(Date.now());
        }

        // Mock simulation of steps based on log content length or specific keywords
        // This is just to demonstrate the UI capabilities
        const newSteps: Step[] = [];

        // Always add initialization step
        newSteps.push({
            id: 'init',
            name: '初始化环境',
            description: '启动 Playwright 引擎...',
            status: logs.length > 50 ? 'success' : 'running',
            duration: '1.2s'
        });

        if (logs.length > 100) {
            newSteps.push({
                id: 'nav',
                name: '导航至目标',
                description: '打开 Chromium 浏览器访问 localhost:3000',
                status: logs.length > 300 ? 'success' : 'running',
                duration: '0.8s',
                type: 'action'
            });
        }

        if (logs.length > 300) {
            newSteps.push({
                id: 'ai-scan',
                name: 'AI 页面分析',
                description: '扫描 DOM 结构与语义化元素...',
                status: logs.length > 600 ? 'success' : 'running',
                type: 'ai'
            });
        }

        if (logs.length > 600) {
            newSteps.push({
                id: 'interact',
                name: '执行交互',
                description: '点击 [提交按钮] (force=true)',
                status: logs.length > 900 ? 'success' : 'running',
                type: 'action'
            });
        }

        // Error simulation
        if (logs.includes("Error")) {
            newSteps.push({
                id: 'err',
                name: '验证结果',
                description: '检查成功消息...',
                status: 'failure',
                error: '超时错误: 3000ms 内未找到元素',
                type: 'verification'
            });
        } else if (logs.length > 900) {
            newSteps.push({
                id: 'verify',
                name: '验证结果',
                description: '校验后置状态...',
                status: isRunning ? 'running' : 'success',
                type: 'verification'
            });
        }

        setSteps(newSteps);

    }, [logs, isRunning]);

    // Timer Effect
    useEffect(() => {
        if (!isRunning) return;
        const interval = setInterval(() => {
            if (startTime) {
                const diff = Math.floor((Date.now() - startTime) / 1000);
                const mins = Math.floor(diff / 60).toString().padStart(2, '0');
                const secs = (diff % 60).toString().padStart(2, '0');
                setElapsed(`${mins}:${secs}`);

                // Randomize CPU for effect
                setCpuUsage(Math.floor(Math.random() * 30) + 10);
            }
        }, 1000);
        return () => clearInterval(interval);
    }, [isRunning, startTime]);

    return (
        <div className="flex flex-col h-full gap-4">
            {/* HUD Header */}
            <div className="flex items-center justify-between bg-black/40 backdrop-blur-md p-3 rounded-xl border border-white/10 shadow-lg">
                <div className="flex items-center gap-6">
                    <div className="flex items-center gap-2">
                        <div className={cn("w-2 h-2 rounded-full", isRunning ? "bg-green-500 animate-pulse" : "bg-zinc-500")} />
                        <span className="text-sm font-mono font-bold text-white/90">
                            {isRunning ? "系统在线" : "系统待机"}
                        </span>
                    </div>

                    <div className="h-4 w-px bg-white/10" />

                    <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
                        <Clock className="w-3 h-3" />
                        <span className={cn(isRunning && "text-blue-400")}>{elapsed}</span>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
                        <Cpu className="w-3 h-3" />
                        <span>{isRunning ? cpuUsage : 0}% 负载</span>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <Badge variant="outline" className="bg-blue-500/10 text-blue-400 border-blue-500/30 text-[10px] gap-1">
                        <Zap className="w-3 h-3 fill-current" />
                        AI ENGINE V2.0
                    </Badge>
                    <Badge variant="outline" className="bg-zinc-500/10 text-zinc-400 border-zinc-500/30 text-[10px]">
                        PLAYWRIGHT
                    </Badge>
                </div>
            </div>

            {/* Split View Content */}
            <div className="flex-1 min-h-0 flex gap-4">
                {/* Visual Stream (Left) */}
                <motion.div
                    layout
                    className={cn(
                        "flex-1 min-w-0 transition-all duration-300",
                        showTerminal ? "flex-[1.2]" : "flex-1"
                    )}
                >
                    <VisualStream steps={steps} />
                </motion.div>

                {/* Terminal (Right) */}
                <motion.div
                    layout
                    animate={{
                        width: showTerminal ? "45%" : "40px",
                        opacity: 1
                    }}
                    className="relative flex flex-col transition-all duration-300"
                >
                    <div className="absolute -left-3 top-1/2 -translate-y-1/2 z-20">
                        <button
                            onClick={() => setShowTerminal(!showTerminal)}
                            className="bg-zinc-800 border border-zinc-700 rounded-full p-1 text-zinc-400 hover:text-white hover:bg-zinc-700 transition"
                        >
                            {showTerminal ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                        </button>
                    </div>

                    {showTerminal ? (
                        <div className="h-full">
                            <TerminalView logs={logs} isRunning={isRunning} />
                        </div>
                    ) : (
                        <div className="h-full bg-zinc-950/50 rounded-xl border border-white/5 flex flex-col items-center py-4 gap-4">
                            <span className="text-[10px] text-zinc-600 font-mono rotate-90 whitespace-nowrap">终端已隐藏</span>
                        </div>
                    )}
                </motion.div>
            </div>
        </div>
    );
}
