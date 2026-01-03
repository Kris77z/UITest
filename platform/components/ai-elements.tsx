import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Maximize2, Minimize2, Check, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { VisualStream, Step } from "@/components/runner/visual-stream";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

// --- Confirmation Component (New) ---
export function Confirmation({ message, onConfirm, onCancel }: { message: string, onConfirm: () => void, onCancel?: () => void }) {
    return (
        <Card className="p-4 border shadow-sm bg-card max-w-md animate-in fade-in zoom-in-95 duration-300">
            <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-full bg-yellow-500/10 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5 text-yellow-600 dark:text-yellow-500" />
                </div>
                <div className="flex-1 space-y-2">
                    <h3 className="font-medium text-sm">Action Required</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                        {message}
                    </p>
                    <div className="flex gap-2 mt-3">
                        <Button size="sm" onClick={onConfirm} className="bg-blue-600 hover:bg-blue-700 text-white">
                            Confirm
                        </Button>
                        <Button size="sm" variant="outline" onClick={onCancel}>
                            Cancel
                        </Button>
                    </div>
                </div>
            </div>
        </Card>
    );
}

// --- Chain of Thought Component (Updated) ---
export function ChainOfThought({ text, title = "Reasoning Process" }: { text: string, title?: string }) {
    const [expanded, setExpanded] = useState(false);

    return (
        <div className="my-2 border rounded-lg overflow-hidden bg-zinc-50 dark:bg-zinc-900/50">
            <button
                onClick={() => setExpanded(!expanded)}
                className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
                <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                    {title}
                </div>
                {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            <AnimatePresence>
                {expanded && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="px-3 pb-3"
                    >
                        <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400 font-mono leading-relaxed whitespace-pre-wrap">
                            {text}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

// --- Enhanced Execution Canvas (Updated) ---
export function ExecutionCanvas({ planId, onClose }: { planId: string, onClose?: () => void }) {
    const [isExpanded, setIsExpanded] = useState(false);
    const [mockSteps, setMockSteps] = useState<Step[]>([
        { id: '1', name: 'Validating Login UI', description: 'Checking inputs & buttons', status: 'pending' },
        { id: '2', name: 'Injecting Credentials', description: 'Typing admin / *****', status: 'pending' },
        { id: '3', name: 'Verifying Redirect', description: 'Waiting for navigation', status: 'pending' }
    ]);
    const [mockLog, setMockLog] = useState("");
    const [done, setDone] = useState(false);

    useEffect(() => {
        let i = 0;
        const interval = setInterval(() => {
            if (i >= 3) {
                clearInterval(interval);
                setDone(true);
                return;
            }
            setMockSteps(prev => prev.map((s, idx) => idx === i ? { ...s, status: 'running' } : idx < i ? { ...s, status: 'success' } : s));
            setMockLog(prev => prev + `> [${new Date().toISOString().split('T')[1].split('.')[0]}] Executing step ${i + 1}\n  Selector found. Interaction verified.\n`);
            i++;
        }, 1500);
        return () => clearInterval(interval);
    }, []);

    const containerClasses = isExpanded
        ? "fixed inset-4 z-[100] shadow-2xl animate-in fade-in zoom-in-95 duration-300"
        : "relative w-full mt-2 animate-in slide-in-from-bottom-5 fade-in";

    return (
        <>
            {isExpanded && <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-[90]" onClick={() => setIsExpanded(false)} />}
            <Card className={cn("overflow-hidden border-zinc-800 bg-black rounded-xl ring-4 ring-black/5 flex flex-col transition-all", containerClasses)}>
                <div className="flex items-center justify-between px-4 py-2 bg-zinc-900/80 border-b border-zinc-800 shrink-0">
                    <div className="flex gap-2">
                        <div className="w-3 h-3 rounded-full bg-red-500/80" />
                        <div className="w-3 h-3 rounded-full bg-yellow-500/80" />
                        <div className="w-3 h-3 rounded-full bg-green-500/80" />
                    </div>
                    <div className="text-xs font-mono text-zinc-500 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                        Playwright Runner
                    </div>
                    <div>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-zinc-500 hover:text-zinc-300"
                            onClick={() => setIsExpanded(!isExpanded)}
                        >
                            {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                        </Button>
                    </div>
                </div>

                <div className={cn("grid grid-cols-1 md:grid-cols-2 bg-black transition-all", isExpanded ? "flex-1" : "h-[450px]")}>
                    <div className="border-r border-zinc-800 bg-black/50 p-4 overflow-y-auto">
                        <VisualStream steps={mockSteps} />
                    </div>
                    <div className="p-4 font-mono text-xs text-zinc-400 bg-[#0A0A0A] overflow-y-auto">
                        <pre className="whitespace-pre-wrap">{mockLog}</pre>
                        {done && <div className="text-green-500 font-bold mt-4 border-t border-zinc-800 pt-2">✓ TEST EXECUTION COMPLETED</div>}
                    </div>
                </div>
            </Card>
        </>
    );
}
