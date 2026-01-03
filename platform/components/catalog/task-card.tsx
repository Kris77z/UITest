"use client";

import { motion } from "framer-motion";
import { Copy, Code, ArrowRight } from "lucide-react";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

interface Task {
    id: string;
    name: string;
    filename: string;
    params: string[];
    content: string;
}

interface TaskCardProps {
    task: Task;
    index: number;
}

export function TaskCard({ task, index }: TaskCardProps) {
    const copyUsage = () => {
        const usage = `${task.id}.select({ /* params */ })`;
        navigator.clipboard.writeText(usage);
        toast.success("Copied usage example to clipboard");
    };

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.1 }}
        >
            <Card className="h-full flex flex-col hover:border-primary/50 transition-all duration-300 group">
                <CardHeader>
                    <div className="flex justify-between items-start">
                        <div className="space-y-1">
                            <CardTitle className="text-xl group-hover:text-primary transition-colors">
                                {task.name}
                            </CardTitle>
                            <code className="text-xs text-muted-foreground bg-muted px-1 py-0.5 rounded">
                                {task.filename}
                            </code>
                        </div>
                        <div className="p-2 bg-primary/10 rounded-lg text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                            <Code className="w-5 h-5" />
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="flex-1 space-y-4">
                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            Parameters
                        </label>
                        <div className="flex flex-wrap gap-2 text-sm">
                            {task.params.length > 0 ? (
                                task.params.map((param, i) => (
                                    <Badge key={i} variant="secondary" className="font-mono text-xs text-left whitespace-pre-line py-1 px-2 h-auto">
                                        {param.replace(';', '')}
                                    </Badge>
                                ))
                            ) : (
                                <span className="text-muted-foreground text-xs italic">No parameters detected</span>
                            )}
                        </div>
                    </div>
                </CardContent>
                <CardFooter className="pt-4 border-t bg-muted/20">
                    <div className="w-full flex gap-2">
                        <Button variant="outline" size="sm" className="flex-1 text-xs" onClick={copyUsage}>
                            <Copy className="w-3 h-3 mr-2" /> Copy Usage
                        </Button>
                        <Button size="sm" className="flex-1 text-xs invisible group-hover:visible" onClick={() => { toast("Viewer coming soon") }}>
                            View Source <ArrowRight className="w-3 h-3 ml-2" />
                        </Button>
                    </div>
                </CardFooter>
            </Card>
        </motion.div>
    );
}
