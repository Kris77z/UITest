"use client";

import { FileJson } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/shell";
import { PlanEditor } from "@/components/plan/plan-editor";

export default function PlanPage() {
  return (
    <DashboardShell>
      <div className="flex items-center justify-between mb-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <FileJson className="w-6 h-6" />
            Plan 编辑器
          </h1>
          <p className="text-muted-foreground text-sm">
            编辑 Plan JSON 并应用 Patch（insert/replace/delete）。
          </p>
        </div>
      </div>

      <div className="h-[calc(100vh-12rem)] min-h-[600px]">
        <PlanEditor />
      </div>
    </DashboardShell>
  );
}
