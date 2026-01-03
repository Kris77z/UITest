"use client";

import { motion } from "framer-motion";
import { Sparkles, AlertTriangle, CheckCircle2, Lightbulb, XCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";

interface AuditReport {
    status: "success" | "failure" | "warning";
    summary: string;
    rootCause?: string;
    suggestions: string[];
    confidence: number;
}

interface AiAuditProps {
    logs: string;
}

export function AiAudit({ logs }: AiAuditProps) {
    const [analyzing, setAnalyzing] = useState(false);
    const [report, setReport] = useState<AuditReport | null>(null);

    const runAudit = async () => {
        setAnalyzing(true);
        try {
            const response = await fetch('/api/ai/audit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ logs }),
            });

            if (!response.ok) throw new Error(response.statusText);

            const reader = response.body?.getReader();
            const decoder = new TextDecoder();
            let accumulatedJson = '';

            if (reader) {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    accumulatedJson += decoder.decode(value, { stream: true });
                }
            }

            // Try to find the JSON block if the model outputted extra text (though we asked for ONLY JSON)
            // It might be wrapped in ```json ... ``` or just raw
            let jsonString = accumulatedJson.trim();
            if (jsonString.includes('```json')) {
                jsonString = jsonString.split('```json')[1].split('```')[0].trim();
            } else if (jsonString.includes('```')) {
                jsonString = jsonString.split('```')[1].split('```')[0].trim();
            }

            const parsedReport = JSON.parse(jsonString) as AuditReport;
            setReport(parsedReport);

        } catch (error) {
            console.error(error);
            setReport({
                status: "warning",
                confidence: 0,
                summary: "Failed to connect to AI service.",
                suggestions: ["Check your network connection", "Verify valid API Key in .env"],
                rootCause: String(error)
            });
        } finally {
            setAnalyzing(false);
        }
    };

    if (!report && !analyzing) {
        return (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <Button
                    onClick={runAudit}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-500/20"
                >
                    <Sparkles className="w-4 h-4 mr-2" />
                    Run AI Log Audit
                </Button>
            </motion.div>
        );
    }

    if (analyzing) {
        return (
            <Card className="border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-950/20 overflow-hidden relative">
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent skew-x-12 translate-x-[-100%] animate-shimmer" />
                <CardContent className="p-6 flex flex-col items-center justify-center text-center py-10">
                    <Sparkles className="w-8 h-8 text-indigo-500 animate-pulse mb-4" />
                    <h3 className="font-semibold text-indigo-700 dark:text-indigo-300">Analyzing Execution Logs...</h3>
                    <p className="text-xs text-muted-foreground mt-2">Identifying patterns and potential optimizations</p>
                </CardContent>
            </Card>
        );
    }

    return (
        <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
        >
            <Card className={`border-l-4 shadow-md ${report?.status === 'failure' ? 'border-l-red-500' : 'border-l-green-500'
                }`}>
                <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                        <CardTitle className="text-lg flex items-center gap-2">
                            <Sparkles className="w-5 h-5 text-indigo-500" />
                            AI Audit Report
                        </CardTitle>
                        <span className="text-xs font-mono text-muted-foreground bg-muted px-2 py-1 rounded">
                            Confidence: {report?.confidence}%
                        </span>
                    </div>
                </CardHeader>
                <CardContent className="space-y-4">
                    {/* Summary Section */}
                    <div className="p-3 rounded-lg bg-secondary/50 text-sm">
                        <p className="font-medium">{report?.summary}</p>
                    </div>

                    {/* Root Cause (only if failure) */}
                    {report?.status === 'failure' && (
                        <div className="flex gap-3 items-start p-3 rounded-lg bg-red-50 border border-red-100 text-red-900">
                            <AlertTriangle className="w-5 h-5 shrink-0 text-red-600" />
                            <div>
                                <h4 className="text-xs font-bold uppercase tracking-wider text-red-600 mb-1">Potential Root Cause</h4>
                                <p className="text-sm">{report.rootCause}</p>
                            </div>
                        </div>
                    )}

                    {/* Suggestions */}
                    <div className="space-y-2">
                        <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                            <Lightbulb className="w-3 h-3" /> Suggestions
                        </h4>
                        <ul className="space-y-2">
                            {report?.suggestions.map((suggestion, i) => (
                                <li key={i} className="flex gap-2 text-sm text-foreground/80 bg-white/50 p-2 rounded border border-border/50">
                                    <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0 mt-0.5" />
                                    <span>{suggestion}</span>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div className="pt-2 flex justify-end">
                        <Button variant="ghost" size="sm" onClick={() => setReport(null)} className="text-xs h-8">
                            Close Report
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </motion.div>
    );
}
