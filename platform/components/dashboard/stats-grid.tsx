"use client";

import { useEffect, useState } from "react";
import { Activity, Play, TrendingUp, Layers, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";

export function StatsGrid() {
    const [healthStatus, setHealthStatus] = useState<"checking" | "healthy" | "issue">("checking");
    const [healthScore, setHealthScore] = useState(0);

    useEffect(() => {
        // Simulate system check
        const timer = setTimeout(() => {
            setHealthStatus("healthy");
            setHealthScore(100);
        }, 1500);
        return () => clearTimeout(timer);
    }, []);

    const container = {
        hidden: { opacity: 0 },
        show: {
            opacity: 1,
            transition: {
                staggerChildren: 0.1
            }
        }
    };

    const item = {
        hidden: { opacity: 0, y: 20 },
        show: { opacity: 1, y: 0 }
    };

    return (
        <motion.div
            variants={container}
            initial="hidden"
            animate="show"
            className="grid grid-cols-1 md:grid-cols-4 gap-6"
        >
            {/* System Health Card */}
            <motion.div variants={item}>
                <Card className="border-border/50 shadow-sm hover:shadow-md transition-all duration-300 bg-gradient-to-br from-card to-secondary/20">
                    <CardContent className="p-6">
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="text-sm font-medium text-muted-foreground">System Health</p>
                                <div className="flex items-baseline gap-2 mt-2">
                                    {healthStatus === "checking" ? (
                                        <span className="text-3xl font-bold text-muted-foreground animate-pulse">--%</span>
                                    ) : (
                                        <motion.h2
                                            initial={{ scale: 0.8, opacity: 0 }}
                                            animate={{ scale: 1, opacity: 1 }}
                                            className="text-3xl font-bold"
                                        >
                                            {healthScore}%
                                        </motion.h2>
                                    )}
                                </div>
                            </div>
                            <div className={`p-2 rounded-lg transition-colors ${healthStatus === "checking" ? "bg-yellow-50 text-yellow-600" :
                                    healthStatus === "healthy" ? "bg-green-50 text-green-600" : "bg-red-50 text-red-600"
                                }`}>
                                {healthStatus === "checking" ? <Loader2 className="w-5 h-5 animate-spin" /> : <Activity className="w-5 h-5" />}
                            </div>
                        </div>
                        <div className="mt-4 flex items-center text-sm font-medium">
                            {healthStatus === "checking" ? (
                                <span className="text-muted-foreground">Running diagnostics...</span>
                            ) : (
                                <motion.div
                                    initial={{ opacity: 0, x: -10 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    className="flex items-center text-green-600"
                                >
                                    <CheckCircle2 className="w-4 h-4 mr-1" />
                                    <span>All drivers operational</span>
                                </motion.div>
                            )}
                        </div>
                    </CardContent>
                </Card>
            </motion.div>

            {/* Pass Rate Card */}
            <motion.div variants={item}>
                <Card className="border-border/50 shadow-sm hover:shadow-md transition-all duration-300">
                    <CardContent className="p-6">
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="text-sm font-medium text-muted-foreground">Test Pass Rate</p>
                                <h2 className="text-3xl font-bold mt-2">94.2%</h2>
                            </div>
                            <div className="p-2 bg-blue-50 rounded-lg text-blue-600">
                                <Layers className="w-5 h-5" />
                            </div>
                        </div>
                        <div className="mt-4 flex items-center text-sm font-medium text-green-600">
                            <TrendingUp className="w-4 h-4 mr-1" />
                            <span>+2.5% vs last week</span>
                        </div>
                    </CardContent>
                </Card>
            </motion.div>

            {/* Action Card */}
            <motion.div variants={item} className="md:col-span-2">
                <Card className="border-border/50 shadow-sm h-full relative overflow-hidden group">
                    <div className="absolute inset-0 bg-gradient-to-r from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                    <CardContent className="p-6 flex items-center justify-between relative z-10">
                        <div>
                            <h3 className="text-lg font-semibold">Ready for Automation?</h3>
                            <p className="text-muted-foreground text-sm mt-1 max-w-sm">
                                Environment is stable. 15 smoke tests and 240 regression tests are queued.
                            </p>
                        </div>
                        <Button size="lg" className="shadow-lg hover:shadow-xl transition-all hover:scale-105 active:scale-95">
                            <Play className="w-4 h-4 mr-2" /> Quick Start
                        </Button>
                    </CardContent>
                </Card>
            </motion.div>
        </motion.div>
    );
}
