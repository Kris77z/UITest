import React from "react";
import { AlertTriangle, CheckCircle2, Sparkles } from "lucide-react";
import { AnalysisResult } from "./types";

// AI Analysis Dashboard Component
export function AIAnalysisDashboard({ analysis }: { analysis: AnalysisResult }) {
    const getComplexityColor = (level: string) => {
        switch (level?.toLowerCase()) {
            case "high": return "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 border-red-200 dark:border-red-800";
            case "medium": return "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-amber-200 dark:border-amber-800";
            case "low": return "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 border-green-200 dark:border-green-800";
            default: return "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400";
        }
    };

    return (
        <div className="space-y-4 animate-in fade-in duration-500">
            <div className="text-sm text-foreground/90 leading-relaxed font-medium">
                {analysis.summary}
            </div>

            <div className="space-y-4">
                <div className="space-y-2">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground flex items-center gap-1.5">
                        <Sparkles className="w-3 h-3" /> 关键发现
                    </div>
                    <div className="bg-white dark:bg-zinc-900/30 border rounded-md p-3 space-y-2">
                        {analysis.key_findings?.map((finding, i) => (
                            <div key={i} className="flex items-start gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                                <CheckCircle2 className="w-3.5 h-3.5 text-green-500 mt-0.5 shrink-0" />
                                <span>{finding}</span>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="space-y-2">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground flex items-center gap-1.5">
                        <AlertTriangle className="w-3 h-3" /> 潜在风险
                    </div>
                    <div className="bg-red-50/50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/30 rounded-md p-3 space-y-2">
                        {analysis.risks?.map((risk, i) => (
                            <div key={i} className="flex items-start gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                                <AlertTriangle className="w-3.5 h-3.5 text-red-500/80 mt-0.5 shrink-0" />
                                <span>{risk}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
