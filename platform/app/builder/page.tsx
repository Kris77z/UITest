"use client";

import { DashboardShell } from "@/components/dashboard/shell";
import { TestBuilder } from "@/components/builder/test-builder";
import { Wand2 } from "lucide-react";

export default function BuilderPage() {
    return (
        <DashboardShell>
            <div className="flex items-center justify-between mb-2">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                        <Wand2 className="w-6 h-6" />
                        No-Code Builder
                    </h1>
                    <p className="text-muted-foreground text-sm">
                        Turn natural language requirements into executable Playwright test scripts.
                    </p>
                </div>
            </div>

            <div className="h-[calc(100vh-12rem)] min-h-[600px]">
                <TestBuilder />
            </div>
        </DashboardShell>
    );
}
