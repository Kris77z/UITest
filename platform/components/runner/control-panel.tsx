"use client";

import { Play, Activity, Eye, Bug, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { motion } from "framer-motion";

interface ControlPanelProps {
    onRun: (type: string) => void;
    isRunning: boolean;
    activeType: string | null;
}

export function ControlPanel({ onRun, isRunning, activeType }: ControlPanelProps) {
    const tests = [
        {
            id: 'smoke',
            title: '冒烟测试',
            description: '快速验证核心流程',
            icon: Play,
            color: 'text-green-500',
            bg: 'bg-green-500/10',
            hover: 'hover:border-green-500/50'
        },
        {
            id: 'full',
            title: '全量回归',
            description: '完整的系统回归测试',
            icon: Activity,
            color: 'text-blue-500',
            bg: 'bg-blue-500/10',
            hover: 'hover:border-blue-500/50'
        },
        {
            id: 'visual',
            title: '视觉回归',
            description: '像素级 UI 对比',
            icon: Eye,
            color: 'text-purple-500',
            bg: 'bg-purple-500/10',
            hover: 'hover:border-purple-500/50'
        },
        {
            id: 'axe',
            title: '无障碍测试',
            description: 'WCAG 标准扫描',
            icon: Bug,
            color: 'text-orange-500',
            bg: 'bg-orange-500/10',
            hover: 'hover:border-orange-500/50'
        }
    ];

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-4">
            {tests.map((test) => (
                <motion.div
                    key={test.id}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                >
                    <button
                        onClick={() => onRun(test.id)}
                        disabled={isRunning}
                        className={`w-full text-left group relative disabled:opacity-50 disabled:cursor-not-allowed`}
                    >
                        <Card className={`p-4 border-l-4 transition-all duration-300 ${test.hover} ${activeType === test.id ? 'border-primary shadow-md bg-secondary/50' : 'border-l-transparent'}`}>
                            <div className="flex items-start gap-4">
                                <div className={`p-2.5 rounded-lg ${test.bg} ${test.color} group-hover:bg-opacity-20 transition-colors`}>
                                    {isRunning && activeType === test.id ? (
                                        <Loader2 className="w-5 h-5 animate-spin" />
                                    ) : (
                                        <test.icon className="w-5 h-5" />
                                    )}
                                </div>
                                <div className="flex-1">
                                    <h3 className="font-semibold text-sm group-hover:text-primary transition-colors">
                                        {test.title}
                                    </h3>
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                        {test.description}
                                    </p>
                                </div>
                                {isRunning && activeType === test.id && (
                                    <div className="absolute right-4 top-1/2 -translate-y-1/2">
                                        <span className="relative flex h-3 w-3">
                                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                                            <span className="relative inline-flex rounded-full h-3 w-3 bg-primary"></span>
                                        </span>
                                    </div>
                                )}
                            </div>
                        </Card>
                    </button>
                </motion.div>
            ))}
        </div>
    );
}
