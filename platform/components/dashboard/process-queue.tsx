"use client";

import { Play, Zap, Eye, RotateCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";

export function ProcessQueue() {
    return (
        <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3 }}
            className="space-y-6 sticky top-6"
        >
            <Card className="border-border/50 shadow-sm h-full bg-sidebar/50 backdrop-blur-sm">
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <CardTitle className="text-lg">Process Queue</CardTitle>
                        <Badge variant="secondary" className="text-xs font-normal">Idle</Badge>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="space-y-6">
                        <div className="flex gap-4">
                            <div className="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center shrink-0 border border-border shadow-inner">
                                <Play className="w-6 h-6 text-muted-foreground/50" />
                            </div>
                            <div className="space-y-1">
                                <h4 className="font-medium text-sm">No active jobs</h4>
                                <p className="text-xs text-muted-foreground leading-relaxed">
                                    The runner is currently idle. Start a test suite to see realtime progress here.
                                </p>
                            </div>
                        </div>

                        <div className="border-t pt-5 space-y-3">
                            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Quick Actions</h4>
                            <div className="grid grid-cols-1 gap-2">
                                <Button variant="outline" size="sm" className="w-full justify-start text-xs h-9 hover:bg-background hover:text-primary transition-colors group">
                                    <Zap className="w-3.5 h-3.5 mr-2 text-orange-500 group-hover:scale-110 transition-transform" />
                                    Re-run Last Failures
                                </Button>
                                <Button variant="outline" size="sm" className="w-full justify-start text-xs h-9 hover:bg-background hover:text-primary transition-colors group">
                                    <Eye className="w-3.5 h-3.5 mr-2 text-blue-500 group-hover:scale-110 transition-transform" />
                                    Update Visual Snapshots
                                </Button>
                                <Button variant="outline" size="sm" className="w-full justify-start text-xs h-9 hover:bg-background hover:text-primary transition-colors group">
                                    <RotateCw className="w-3.5 h-3.5 mr-2 text-green-500 group-hover:rotate-180 transition-transform duration-500" />
                                    Clean Environment
                                </Button>
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </motion.div>
    );
}

import { Badge } from "@/components/ui/badge";
