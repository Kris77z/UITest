"use client";

import { MoreVertical } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { motion } from "framer-motion";

export function RecentRuns() {
    const runs = [
        { id: 1024, name: "Smoke Test", type: "Automated trigger", duration: "2m 14s", status: "passed", time: "2m ago" },
        { id: 1023, name: "Smoke Test", type: "Manual trigger", duration: "2m 10s", status: "failed", time: "1h ago" },
        { id: 1022, name: "Regression", type: "Schedule", duration: "45m 12s", status: "passed", time: "5h ago" },
    ];

    return (
        <Card className="border-border/50 shadow-sm mt-6">
            <CardHeader>
                <CardTitle>Recent Executions</CardTitle>
                <CardDescription>Performance overview of the last 24 hours</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-2">
                    {runs.map((run, i) => (
                        <motion.div
                            key={run.id}
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.1 * i }}
                            className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50 transition-colors group cursor-pointer"
                        >
                            <div className="flex items-center gap-4">
                                <div className={`w-2 h-2 rounded-full ring-4 ring-opacity-20 ${run.status === 'failed' ? 'bg-red-500 ring-red-500' : 'bg-green-500 ring-green-500'}`} />
                                <div>
                                    <p className="font-medium text-sm group-hover:text-primary transition-colors">{run.name} #{run.id}</p>
                                    <p className="text-xs text-muted-foreground">{run.type}</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-4">
                                <span className="text-xs font-mono text-muted-foreground hidden md:inline-block">{run.duration}</span>
                                <Badge variant="outline" className={run.status === 'failed' ? "text-red-700 border-red-200 bg-red-50" : "text-green-700 border-green-200 bg-green-50"}>
                                    {run.status === "failed" ? "Failed" : "Passed"}
                                </Badge>
                                <Button variant="ghost" size="icon" className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <MoreVertical className="w-4 h-4" />
                                </Button>
                            </div>
                        </motion.div>
                    ))}
                </div>
            </CardContent>
        </Card>
    );
}
