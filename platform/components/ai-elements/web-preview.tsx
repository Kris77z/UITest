"use client";

import React, { createContext, useContext, useState, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger
} from "@/components/ui/tooltip";
import { RefreshCcw, LayoutTemplate, AlertCircle, Info, XCircle } from "lucide-react";

// --- Types ---

interface WebPreviewContextType {
    url: string;
    setUrl: (url: string) => void;
    isLoading: boolean;
    setIsLoading: (isLoading: boolean) => void;
}

interface WebPreviewProps extends React.HTMLAttributes<HTMLDivElement> {
    defaultUrl?: string;
    onUrlChange?: (url: string) => void;
}

interface LogEntry {
    level: "log" | "warn" | "error";
    message: string;
    timestamp: Date;
}

// --- Context ---

const WebPreviewContext = createContext<WebPreviewContextType | undefined>(undefined);

function useWebPreview() {
    const context = useContext(WebPreviewContext);
    if (!context) {
        throw new Error("useWebPreview must be used within a WebPreview");
    }
    return context;
}

// --- Components ---

export function WebPreview({
    children,
    defaultUrl = "/",
    onUrlChange,
    className,
    ...props
}: WebPreviewProps) {
    const [url, setUrlState] = useState(defaultUrl);
    const [isLoading, setIsLoading] = useState(false);

    const setUrl = (newUrl: string) => {
        setUrlState(newUrl);
        onUrlChange?.(newUrl);
    };

    return (
        <WebPreviewContext.Provider value={{ url, setUrl, isLoading, setIsLoading }}>
            <TooltipProvider>
                <div
                    className={cn(
                        "flex flex-col w-full h-full border rounded-xl overflow-hidden bg-background shadow-sm",
                        className
                    )}
                    {...props}
                >
                    {children}
                </div>
            </TooltipProvider>
        </WebPreviewContext.Provider>
    );
}

export function WebPreviewNavigation({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex items-center gap-2 px-4 py-2 border-b bg-muted/40">
            <div className="flex items-center gap-1">{children}</div>
        </div>
    );
}

export function WebPreviewNavigationButton({
    onClick,
    tooltip,
    children,
    className,
}: {
    onClick?: () => void;
    tooltip?: string;
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon"
                    className={cn("h-8 w-8 text-muted-foreground hover:text-foreground", className)}
                    onClick={onClick}
                >
                    {children}
                </Button>
            </TooltipTrigger>
            {tooltip && <TooltipContent>{tooltip}</TooltipContent>}
        </Tooltip>
    );
}

export function WebPreviewUrl({ className }: { className?: string }) {
    const { url, setUrl } = useWebPreview();
    const [inputValue, setInputValue] = useState(url);

    useEffect(() => {
        setInputValue(url);
    }, [url]);

    return (
        <div className={cn("flex-1 mx-2", className)}>
            <Input
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === "Enter") {
                        setUrl(inputValue);
                    }
                }}
                className="h-8 text-xs font-mono bg-background"
                placeholder="Enter URL..."
            />
        </div>
    );
}

export function WebPreviewBody({ src, snapshot, className }: { src?: string; snapshot?: string; className?: string }) {
    const { url } = useWebPreview();
    // Using iframe to simulate robust preview, or just a placeholder if no src provided

    return (
        <div className={cn("flex-1 relative bg-white dark:bg-zinc-950 isolate", className)}>
            {snapshot ? (
                <div className="w-full h-full flex items-center justify-center bg-zinc-100 dark:bg-zinc-900">
                    <img
                        src={`data:image/jpeg;base64,${snapshot}`}
                        alt="Live Preview"
                        className="max-w-full max-h-full object-contain shadow-sm border border-zinc-200 dark:border-zinc-800"
                    />
                </div>
            ) : src ? (
                <iframe
                    src={src}
                    className="w-full h-full border-0"
                    title="Preview"
                    sandbox="allow-same-origin allow-scripts allow-forms"
                />
            ) : (
                <div className="absolute inset-0 flex items-center justify-center bg-grid-zinc-100 dark:bg-grid-zinc-900/50">
                    <div className="text-center space-y-4 opacity-30">
                        <LayoutTemplate className="w-16 h-16 mx-auto" />
                        <p className="font-mono text-sm">{url}</p>
                    </div>
                </div>
            )}
        </div>
    );
}

export function WebPreviewConsole({ logs, className }: { logs: LogEntry[]; className?: string }) {
    // Auto scroll to bottom
    const scrollRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (scrollRef.current) {
            const viewport = scrollRef.current.querySelector('[data-radix-scroll-area-viewport]');
            if (viewport) viewport.scrollTop = viewport.scrollHeight;
        }
    }, [logs]);

    return (
        <div className={cn("h-32 border-t bg-muted/20 flex flex-col", className)}>
            <div className="px-4 py-1 border-b bg-muted/40 text-[10px] uppercase font-semibold text-muted-foreground flex justify-between items-center">
                <span>Console</span>
                <Button variant="ghost" size="sm" className="h-5 text-[10px] px-2 hover:bg-transparent">
                    Clear
                </Button>
            </div>
            <ScrollArea ref={scrollRef} className="flex-1">
                <div className="p-2 font-mono text-[10px] space-y-1">
                    {logs.length === 0 && <p className="text-muted-foreground italic px-2">No logs...</p>}
                    {logs.map((log, i) => (
                        <div key={i} className="flex gap-2 px-2 py-0.5 hover:bg-muted/50 rounded">
                            <span className="text-muted-foreground shrink-0 w-16">
                                {log.timestamp.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                            </span>
                            <span className={cn(
                                "shrink-0",
                                log.level === 'error' ? "text-red-500" :
                                    log.level === 'warn' ? "text-yellow-500" :
                                        "text-blue-500"
                            )}>
                                {log.level === 'error' ? <XCircle className="w-3 h-3" /> :
                                    log.level === 'warn' ? <AlertCircle className="w-3 h-3" /> :
                                        <Info className="w-3 h-3" />
                                }
                            </span>
                            <span className={cn(
                                "break-all",
                                log.level === 'error' ? "text-red-600 dark:text-red-400" :
                                    log.level === 'warn' ? "text-yellow-600 dark:text-yellow-400" :
                                        "text-foreground"
                            )}>
                                {log.message}
                            </span>
                        </div>
                    ))}
                </div>
            </ScrollArea>
        </div>
    );
}
