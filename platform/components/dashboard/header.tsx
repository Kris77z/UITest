"use client";

import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { motion } from "framer-motion";

export function DashboardHeader() {
    return (
        <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="flex items-center justify-between"
        >
            <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Mission Control</h1>
                <p className="text-muted-foreground text-sm">Overview of your automated testing infrastructure</p>
            </div>
            <div className="flex items-center gap-4 w-1/3">
                <div className="relative w-full group">
                    <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                    <Input
                        className="pl-9 bg-background/50 backdrop-blur-sm border-border/50 shadow-sm focus:bg-background transition-all"
                        placeholder="Search test cases, runs, or logs..."
                    />
                </div>
            </div>
        </motion.div>
    );
}
