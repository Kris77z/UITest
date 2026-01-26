"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/Button";
import { Card } from "@/components/Card";

interface Task {
    id: number;
    title: string;
    completed: boolean;
    priority: "high" | "medium" | "low";
}

export default function DashboardPage() {
    const router = useRouter();
    const [userEmail, setUserEmail] = useState<string | null>(null);
    const [displayName, setDisplayName] = useState<string>("User");
    const [isLoading, setIsLoading] = useState(true);
    const [activeSection, setActiveSection] = useState<"overview" | "tasks" | "analytics">("overview");

    // Quick Tasks
    const [tasks, setTasks] = useState<Task[]>([
        { id: 1, title: "Review project proposal", completed: false, priority: "high" },
        { id: 2, title: "Update documentation", completed: true, priority: "medium" },
        { id: 3, title: "Team meeting prep", completed: false, priority: "low" },
        { id: 4, title: "Code review for PR #42", completed: false, priority: "high" },
    ]);
    const [newTaskTitle, setNewTaskTitle] = useState("");

    useEffect(() => {
        // Check if user is logged in
        const isLoggedIn = localStorage.getItem("isLoggedIn");
        const email = localStorage.getItem("userEmail");
        const name = localStorage.getItem("displayName") || "User";

        if (!isLoggedIn) {
            router.push("/");
            return;
        }

        setUserEmail(email);
        setDisplayName(name);
        setIsLoading(false);
    }, [router]);

    const handleLogout = () => {
        localStorage.removeItem("isLoggedIn");
        localStorage.removeItem("userEmail");
        router.push("/");
    };

    const handleToggleTask = (id: number) => {
        setTasks(tasks.map(task =>
            task.id === id ? { ...task, completed: !task.completed } : task
        ));
    };

    const handleAddTask = (e: React.FormEvent) => {
        e.preventDefault();
        if (!newTaskTitle.trim()) return;

        const newTask: Task = {
            id: Date.now(),
            title: newTaskTitle,
            completed: false,
            priority: "medium",
        };
        setTasks([...tasks, newTask]);
        setNewTaskTitle("");
    };

    const handleDeleteTask = (id: number) => {
        setTasks(tasks.filter(task => task.id !== id));
    };

    if (isLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-900">
                <div className="animate-spin h-8 w-8 border-4 border-blue-500 border-t-transparent rounded-full"></div>
            </div>
        );
    }

    const completedTasks = tasks.filter(t => t.completed).length;
    const pendingTasks = tasks.filter(t => !t.completed).length;

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
            {/* Header */}
            <header className="border-b border-slate-700/50 bg-slate-900/50 backdrop-blur-xl">
                <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-8">
                        <h1 className="text-xl font-bold text-white" data-testid="dashboard-title">
                            Dashboard
                        </h1>
                        <nav className="hidden md:flex gap-4">
                            <button
                                onClick={() => router.push("/projects")}
                                className="text-slate-400 hover:text-white transition-colors"
                                data-testid="nav-projects"
                            >
                                Projects
                            </button>
                            <button
                                onClick={() => router.push("/lab")}
                                className="text-slate-400 hover:text-white transition-colors"
                                data-testid="nav-lab"
                            >
                                Lab
                            </button>
                            <button
                                onClick={() => router.push("/settings")}
                                className="text-slate-400 hover:text-white transition-colors"
                                data-testid="nav-settings"
                            >
                                Settings
                            </button>
                        </nav>
                    </div>
                    <div className="flex items-center gap-4">
                        <span className="text-sm text-slate-400" data-testid="user-email">
                            {userEmail}
                        </span>
                        <button
                            onClick={handleLogout}
                            className="px-4 py-2 text-sm bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
                            data-testid="logout-button"
                        >
                            Logout
                        </button>
                    </div>
                </div>
            </header>

            {/* Main Content */}
            <main className="max-w-7xl mx-auto px-4 py-8">
                {/* Welcome Message */}
                <div
                    className="bg-gradient-to-r from-blue-500/10 to-purple-500/10 border border-blue-500/20 rounded-2xl p-8 mb-8"
                    data-testid="welcome-card"
                >
                    <h2 className="text-2xl font-bold text-white mb-2">
                        Welcome back, {displayName}! 👋
                    </h2>
                    <p className="text-slate-400">
                        You have <span className="text-blue-400 font-semibold">{pendingTasks}</span> pending tasks and{" "}
                        <span className="text-green-400 font-semibold">{completedTasks}</span> completed tasks today.
                    </p>
                </div>

                {/* Section Tabs */}
                <div className="flex gap-2 mb-6">
                    {[
                        { id: "overview", label: "Overview" },
                        { id: "tasks", label: "Quick Tasks" },
                        { id: "analytics", label: "Analytics" },
                    ].map((section) => (
                        <button
                            key={section.id}
                            onClick={() => setActiveSection(section.id as any)}
                            className={`px-4 py-2 rounded-lg font-medium transition-colors ${activeSection === section.id
                                ? "bg-blue-600 text-white"
                                : "bg-slate-800 text-slate-400 hover:text-white"
                                }`}
                            data-testid={`section-${section.id}`}
                        >
                            {section.label}
                        </button>
                    ))}
                </div>

                {/* Overview Section */}
                {activeSection === "overview" && (
                    <div data-testid="overview-section">
                        {/* Stats Grid */}
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
                            <div
                                className="bg-slate-800/50 border border-slate-700 rounded-xl p-6"
                                data-testid="stat-card-projects"
                            >
                                <p className="text-slate-400 text-sm mb-1">Total Projects</p>
                                <p className="text-3xl font-bold text-white">12</p>
                                <p className="text-xs text-green-400 mt-2">↑ 2 this week</p>
                            </div>
                            <div
                                className="bg-slate-800/50 border border-slate-700 rounded-xl p-6"
                                data-testid="stat-card-tasks"
                            >
                                <p className="text-slate-400 text-sm mb-1">Active Tasks</p>
                                <p className="text-3xl font-bold text-white">{pendingTasks}</p>
                                <p className="text-xs text-yellow-400 mt-2">→ Same as yesterday</p>
                            </div>
                            <div
                                className="bg-slate-800/50 border border-slate-700 rounded-xl p-6"
                                data-testid="stat-card-completed"
                            >
                                <p className="text-slate-400 text-sm mb-1">Completed</p>
                                <p className="text-3xl font-bold text-green-400">{completedTasks}</p>
                                <p className="text-xs text-green-400 mt-2">↑ {completedTasks} today</p>
                            </div>
                            <div
                                className="bg-slate-800/50 border border-slate-700 rounded-xl p-6"
                                data-testid="stat-card-rate"
                            >
                                <p className="text-slate-400 text-sm mb-1">Completion Rate</p>
                                <p className="text-3xl font-bold text-blue-400">
                                    {tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 0}%
                                </p>
                                <p className="text-xs text-blue-400 mt-2">↑ 5% from last week</p>
                            </div>
                        </div>

                        {/* Recent Activity */}
                        <div className="bg-slate-800/50 border border-slate-700 rounded-xl overflow-hidden">
                            <div className="px-6 py-4 border-b border-slate-700 flex justify-between items-center">
                                <h3 className="font-semibold text-white">Recent Activity</h3>
                                <button
                                    className="text-sm text-blue-400 hover:text-blue-300"
                                    data-testid="view-all-activity"
                                >
                                    View All
                                </button>
                            </div>
                            <div className="divide-y divide-slate-700/50">
                                {[
                                    { action: "Created new project", time: "2 hours ago", icon: "📁" },
                                    { action: "Completed task: Design review", time: "5 hours ago", icon: "✅" },
                                    { action: "Updated dashboard settings", time: "1 day ago", icon: "⚙️" },
                                    { action: "Added team member", time: "2 days ago", icon: "👤" },
                                ].map((item, index) => (
                                    <div
                                        key={index}
                                        className="px-6 py-4 flex items-center justify-between hover:bg-slate-800/30 transition-colors"
                                        data-testid={`activity-item-${index}`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <span className="text-xl">{item.icon}</span>
                                            <span className="text-slate-300">{item.action}</span>
                                        </div>
                                        <span className="text-sm text-slate-500">{item.time}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* Tasks Section */}
                {activeSection === "tasks" && (
                    <div data-testid="tasks-section">
                        {/* Add Task Form */}
                        <form onSubmit={handleAddTask} className="mb-6 flex gap-3">
                            <input
                                type="text"
                                value={newTaskTitle}
                                onChange={(e) => setNewTaskTitle(e.target.value)}
                                placeholder="Add a new task..."
                                className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                                data-testid="input-new-task"
                            />
                            <button
                                type="submit"
                                className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
                                data-testid="add-task-btn"
                            >
                                Add Task
                            </button>
                        </form>

                        {/* Task List */}
                        <div className="bg-slate-800/50 border border-slate-700 rounded-xl overflow-hidden">
                            <div className="px-6 py-4 border-b border-slate-700">
                                <h3 className="font-semibold text-white">Your Tasks ({tasks.length})</h3>
                            </div>
                            <div className="divide-y divide-slate-700/50">
                                {tasks.length === 0 ? (
                                    <div className="px-6 py-8 text-center text-slate-400">
                                        No tasks yet. Add one above!
                                    </div>
                                ) : (
                                    tasks.map((task) => (
                                        <div
                                            key={task.id}
                                            className={`px-6 py-4 flex items-center justify-between hover:bg-slate-800/30 transition-colors ${task.completed ? "opacity-60" : ""
                                                }`}
                                            data-testid={`task-item-${task.id}`}
                                        >
                                            <div className="flex items-center gap-3">
                                                <input
                                                    type="checkbox"
                                                    checked={task.completed}
                                                    onChange={() => handleToggleTask(task.id)}
                                                    className="w-5 h-5 rounded border-slate-600 bg-slate-800 text-blue-600 focus:ring-blue-500"
                                                    data-testid={`task-checkbox-${task.id}`}
                                                />
                                                <span
                                                    className={`text-slate-300 ${task.completed ? "line-through" : ""
                                                        }`}
                                                >
                                                    {task.title}
                                                </span>
                                                <span
                                                    className={`px-2 py-0.5 text-xs rounded-full ${task.priority === "high"
                                                        ? "bg-red-500/20 text-red-400"
                                                        : task.priority === "medium"
                                                            ? "bg-yellow-500/20 text-yellow-400"
                                                            : "bg-green-500/20 text-green-400"
                                                        }`}
                                                >
                                                    {task.priority}
                                                </span>
                                            </div>
                                            <button
                                                onClick={() => handleDeleteTask(task.id)}
                                                className="text-red-400 hover:text-red-300 text-sm"
                                                data-testid={`delete-task-${task.id}`}
                                            >
                                                Delete
                                            </button>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* Analytics Section */}
                {activeSection === "analytics" && (
                    <div data-testid="analytics-section">
                        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-8">
                            <h3 className="text-xl font-semibold text-white mb-6">Performance Overview</h3>

                            {/* Fake Chart */}
                            <div className="h-64 flex items-end justify-around gap-4 mb-6">
                                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day, i) => {
                                    const height = [65, 80, 45, 90, 70, 40, 55][i];
                                    return (
                                        <div key={day} className="flex flex-col items-center gap-2">
                                            <div
                                                className="w-12 bg-gradient-to-t from-blue-600 to-blue-400 rounded-t-lg transition-all hover:from-blue-500 hover:to-blue-300"
                                                style={{ height: `${height}%` }}
                                                data-testid={`chart-bar-${day.toLowerCase()}`}
                                            ></div>
                                            <span className="text-xs text-slate-400">{day}</span>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="grid grid-cols-3 gap-4 pt-6 border-t border-slate-700">
                                <div className="text-center">
                                    <p className="text-2xl font-bold text-white">156</p>
                                    <p className="text-sm text-slate-400">Tasks Completed</p>
                                </div>
                                <div className="text-center">
                                    <p className="text-2xl font-bold text-white">23h</p>
                                    <p className="text-sm text-slate-400">Time Logged</p>
                                </div>
                                <div className="text-center">
                                    <p className="text-2xl font-bold text-white">92%</p>
                                    <p className="text-sm text-slate-400">On-time Rate</p>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
}
