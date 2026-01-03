"use client";

import { useEffect, useState } from "react";
import { Database, Search, Box } from "lucide-react";
import { Input } from "@/components/ui/input";
import { DashboardShell } from "@/components/dashboard/shell";
import { TaskCard } from "@/components/catalog/task-card";
import { motion } from "framer-motion";

interface Task {
    id: string;
    name: string;
    filename: string;
    params: string[];
    content: string;
}

export default function CatalogPage() {
    const [tasks, setTasks] = useState<Task[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");

    useEffect(() => {
        fetch('/api/catalog')
            .then(res => res.json())
            .then(data => {
                setTasks(data.tasks);
                setLoading(false);
            })
            .catch(err => {
                console.error(err);
                setLoading(false);
            });
    }, []);

    const filteredTasks = tasks.filter(t =>
        t.name.toLowerCase().includes(search.toLowerCase()) ||
        t.filename.toLowerCase().includes(search.toLowerCase())
    );

    return (
        <DashboardShell>
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold flex items-center gap-2 text-foreground">
                        <Database className="w-6 h-6" /> Task Catalog
                    </h1>
                    <p className="text-muted-foreground text-sm mt-1">
                        Reusable automation capabilities available in your codebase.
                    </p>
                </div>
                <div className="w-1/3 relative">
                    <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
                    <Input
                        placeholder="Search capabilities..."
                        className="pl-9 bg-white/50 backdrop-blur-sm"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
            </div>

            {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[1, 2, 3].map(i => (
                        <div key={i} className="h-64 rounded-xl bg-muted/50 animate-pulse" />
                    ))}
                </div>
            ) : filteredTasks.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredTasks.map((task, i) => (
                        <TaskCard key={task.id} task={task} index={i} />
                    ))}
                </div>
            ) : (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="h-96 flex flex-col items-center justify-center text-muted-foreground"
                >
                    <Box className="w-16 h-16 mb-4 opacity-20" />
                    <p className="text-lg font-medium">No tasks found</p>
                    <p className="text-sm">Try scanning the capabilities directory or adjusting your search.</p>
                </motion.div>
            )}
        </DashboardShell>
    );
}
