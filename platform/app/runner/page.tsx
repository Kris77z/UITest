"use client";

import { useState } from "react";
import Convert from 'ansi-to-html';
import { TerminalView } from "@/components/runner/terminal-view";
import { ControlPanel } from "@/components/runner/control-panel";
import { AiAudit } from "@/components/runner/ai-audit";
import { MissionControl } from "@/components/runner/mission-control";
import { DashboardHeader } from "@/components/dashboard/header";
import { DashboardShell } from "@/components/dashboard/shell";
import { Terminal } from "lucide-react";

const converter = new Convert({
    fg: '#e5e5e5',
    bg: '#000',
    newline: true,
    escapeXML: true,
});

export default function RunnerPage() {
    // Hook implementation inline for now to save time, then extract if needed
    const { logs, isRunning, activeType, runTest } = useRunnerLogic();

    return (
        <DashboardShell>
            <div className="flex items-center justify-between mb-2">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                        <Terminal className="w-6 h-6" />
                        测试执行器
                    </h1>
                    <p className="text-muted-foreground text-sm">执行自动化测试套件并监控实时结果</p>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[calc(100vh-12rem)] min-h-[600px]">
                {/* Left Panel: Controls (3 cols) */}
                <div className="lg:col-span-3 flex flex-col gap-4 h-full">
                    <div className="flex-none">
                        <ControlPanel
                            onRun={runTest}
                            isRunning={isRunning}
                            activeType={activeType}
                        />
                    </div>

                    {/* AI Audit Section */}
                    {!isRunning && logs.length > 0 && (
                        <div className="flex-1 overflow-y-auto min-h-0 animate-in fade-in slide-in-from-bottom-4 duration-500">
                            <AiAudit logs={logs} />
                        </div>
                    )}
                </div>

                {/* Right Panel: Mission Control (9 cols) */}
                <div className="lg:col-span-9 h-full min-h-0">
                    <MissionControl logs={logs} isRunning={isRunning} />
                </div>
            </div>
        </DashboardShell>
    );
}

function useRunnerLogic() {
    const [logs, setLogs] = useState<string>('');
    const [isRunning, setIsRunning] = useState(false);
    const [activeType, setActiveType] = useState<string | null>(null);

    const runTest = async (type: string) => {
        if (isRunning) return;
        setIsRunning(true);
        setActiveType(type);
        setLogs(''); // Clear logs on start

        // Initial start log
        setLogs(`<div class="text-blue-400 mt-2 mb-1">--- 开始执行 ${type} 测试序列 ---</div>\n`);

        try {
            // Mock streaming response for demo purposes
            const chunks = [
                "初始化 Playwright 引擎 v1.40.0...\n",
                "> BrowserContext 已创建 [chromium]\n",
                "> 导航至 'http://localhost:3000/login'\n",
                "[INFO] 页面加载耗时 450ms\n",
                "[AI] 正在分析页面结构...\n",
                "[AI] 发现 3 个输入框，1 个提交按钮\n",
                "> 在 input#username 输入 'user_admin'\n",
                "> 在 input#password 输入 '******'\n",
                "> 点击 button#submit\n",
                "[WAIT] 等待页面跳转...\n",
                "> 跳转至 '/dashboard' 完成\n",
                "[VERIFY] 检查 'Dashboard' 标题可见性\n",
                "[SUCCESS] 元素可见\n"
            ];

            for (const chunk of chunks) {
                // Simulate variable network/processing delay
                await new Promise(r => setTimeout(r, 800 + Math.random() * 500));
                const html = converter.toHtml(chunk);
                setLogs(prev => prev + html);
            }

        } catch (error) {
            setLogs(prev => prev + `<div class="text-red-500">Error: ${error}</div>`);
        } finally {
            setIsRunning(false);
            setActiveType(null);
            setLogs(prev => prev + `<div class="text-green-500 mt-2">--- 测试序列执行完成 ---</div>\n`);
        }
    };

    return { logs, isRunning, activeType, runTest };
}
