"use client";

import { useRef, useEffect } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import Convert from 'ansi-to-html';
import { motion } from "framer-motion";
import { Maximize2, Minimize2, Terminal as TerminalIcon } from "lucide-react";

const converter = new Convert({
    fg: '#e5e5e5',
    bg: '#000',
    newline: true,
    escapeXML: true,
    stream: true,
});

interface TerminalViewProps {
    logs: string;
    isRunning: boolean;
}

export function TerminalView({ logs, isRunning }: TerminalViewProps) {
    const scrollRef = useRef<HTMLDivElement>(null);

    // Auto-scroll to bottom
    useEffect(() => {
        if (scrollRef.current) {
            const scrollElement = scrollRef.current.querySelector('[data-radix-scroll-area-viewport]');
            if (scrollElement) {
                scrollElement.scrollTop = scrollElement.scrollHeight;
            }
        }
    }, [logs]);

    return (
        <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex-1 bg-black/90 backdrop-blur-md rounded-xl border border-white/10 overflow-hidden shadow-2xl relative flex flex-col h-[600px] ring-1 ring-white/5"
        >
            {/* Terminal Header */}
            <div className="flex items-center justify-between px-4 py-3 bg-white/5 border-b border-white/5">
                <div className="flex gap-2">
                    <div className="w-3 h-3 rounded-full bg-red-500/80 shadow-sm" />
                    <div className="w-3 h-3 rounded-full bg-yellow-500/80 shadow-sm" />
                    <div className="w-3 h-3 rounded-full bg-green-500/80 shadow-sm" />
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono opacity-70">
                    <TerminalIcon className="w-3 h-3" />
                    <span>runner@local-machine:~</span>
                </div>
                <div className="flex gap-2 text-muted-foreground">
                    <Minimize2 className="w-3 h-3 cursor-pointer hover:text-white" />
                </div>
            </div>

            {/* Terminal Content */}
            <ScrollArea className="flex-1 p-6 font-mono text-sm leading-relaxed" ref={scrollRef}>
                <div
                    className="whitespace-pre-wrap text-gray-300 terminal-text selection:bg-primary/30"
                    dangerouslySetInnerHTML={{ __html: logs || '<span class="text-zinc-600 italic">Ready for command input...</span>' }}
                />
                {isRunning && (
                    <span className="inline-block w-2 h-4 bg-primary/80 animate-pulse ml-1 align-middle" />
                )}
            </ScrollArea>

            {/* Status Bar */}
            <div className="px-4 py-1.5 bg-white/5 border-t border-white/5 text-[10px] text-zinc-500 font-mono flex justify-between">
                <span>UTF-8</span>
                <span>{logs.length > 0 ? "Active" : "Idle"} Log Stream</span>
            </div>
        </motion.div>
    );
}
