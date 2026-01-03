"use client";

import { Zap, Layers } from "lucide-react";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";

export function TestSuites() {
    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold tracking-tight">Test Suites</h2>
                <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">View All</Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Smoke Test */}
                <motion.div whileHover={{ y: -5 }} transition={{ type: "spring", stiffness: 300 }}>
                    <Card className="border-border/50 shadow-sm hover:shadow-lg transition-all cursor-pointer group">
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-md font-medium group-hover:text-primary transition-colors">Smoke Test</CardTitle>
                            <div className="p-2 bg-orange-50 rounded-full group-hover:bg-orange-100 transition-colors">
                                <Zap className="h-4 w-4 text-orange-500" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">15 Cases</div>
                            <p className="text-xs text-muted-foreground mt-1">Critical path verification</p>
                            <div className="mt-4 h-2 w-full bg-secondary rounded-full overflow-hidden">
                                <motion.div
                                    initial={{ width: 0 }}
                                    animate={{ width: "80%" }}
                                    transition={{ duration: 1, delay: 0.5 }}
                                    className="h-full bg-orange-500"
                                />
                            </div>
                        </CardContent>
                        <CardFooter className="pt-2">
                            <div className="w-full flex justify-between items-center">
                                <span className="text-xs text-muted-foreground">Last run: 2m ago</span>
                                <Button size="sm" variant="outline" className="h-8 opacity-0 group-hover:opacity-100 transition-opacity">Run</Button>
                            </div>
                        </CardFooter>
                    </Card>
                </motion.div>

                {/* Regression */}
                <motion.div whileHover={{ y: -5 }} transition={{ type: "spring", stiffness: 300 }}>
                    <Card className="border-border/50 shadow-sm hover:shadow-lg transition-all cursor-pointer group">
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-md font-medium group-hover:text-primary transition-colors">Full Regression</CardTitle>
                            <div className="p-2 bg-blue-50 rounded-full group-hover:bg-blue-100 transition-colors">
                                <Layers className="h-4 w-4 text-blue-500" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">240 Cases</div>
                            <p className="text-xs text-muted-foreground mt-1">Complete system coverage</p>
                            <div className="mt-4 h-2 w-full bg-secondary rounded-full overflow-hidden">
                                <motion.div
                                    initial={{ width: 0 }}
                                    animate={{ width: "95%" }}
                                    transition={{ duration: 1, delay: 0.6 }}
                                    className="h-full bg-blue-500"
                                />
                            </div>
                        </CardContent>
                        <CardFooter className="pt-2">
                            <div className="w-full flex justify-between items-center">
                                <span className="text-xs text-muted-foreground">Last run: 1d ago</span>
                                <Button size="sm" variant="outline" className="h-8 opacity-0 group-hover:opacity-100 transition-opacity">Run</Button>
                            </div>
                        </CardFooter>
                    </Card>
                </motion.div>
            </div>
        </div>
    );
}
