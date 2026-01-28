import React from "react";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { Loader } from "@/components/ui/loader";
import { GitChangeInfo } from "./types";

export function GitChangesCard({ gitInfo, isLoading }: { gitInfo: GitChangeInfo | null; isLoading: boolean }) {
    if (isLoading) {
        return (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader variant="circular" size="sm" className="w-3 h-3" />
                <span>检测 Git 变更中...</span>
            </div>
        );
    }

    if (!gitInfo?.success) {
        return (
            <div className="text-xs text-muted-foreground">
                {gitInfo?.error || "Agent 将基于 Git 变更自动聚焦测试范围"}
            </div>
        );
    }

    const totalChanges = (gitInfo.changes?.modified?.length || 0) +
        (gitInfo.changes?.added?.length || 0) +
        (gitInfo.changes?.untracked?.length || 0);

    if (totalChanges === 0) {
        return (
            <div className="text-xs text-muted-foreground">
                ✅ 无本地变更
            </div>
        );
    }

    return (
        <div className="space-y-2">
            <div className="text-xs text-foreground font-medium">
                📊 {gitInfo.summary}
            </div>
            {gitInfo.base_branch && (
                <div className="text-[11px] text-muted-foreground">
                    对比分支: <span className="font-mono text-foreground/80">{gitInfo.base_branch}</span>
                </div>
            )}
            {gitInfo.affected_routes && gitInfo.affected_routes.length > 0 && (
                <div className="flex items-center gap-2 text-xs">
                    <span className="text-muted-foreground">🎯 受影响路由:</span>
                    <div className="flex gap-1.5 flex-wrap">
                        {gitInfo.affected_routes.map((route) => (
                            <span key={route} className="px-1.5 py-0.5 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 rounded text-[10px] font-mono">
                                {route}
                            </span>
                        ))}
                    </div>
                </div>
            )}
            <div className="flex gap-3 text-[11px] text-muted-foreground">
                {(gitInfo.changes?.modified?.length || 0) > 0 && (
                    <span>📝 {gitInfo.changes!.modified.length} modified</span>
                )}
                {(gitInfo.changes?.untracked?.length || 0) > 0 && (
                    <span>✨ {gitInfo.changes!.untracked.length} new</span>
                )}
            </div>
        </div>
    );
}
