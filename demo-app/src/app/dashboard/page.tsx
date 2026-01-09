"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function DashboardPage() {
    const router = useRouter();
    const [userEmail, setUserEmail] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        // Check if user is logged in
        const isLoggedIn = localStorage.getItem("isLoggedIn");
        const email = localStorage.getItem("userEmail");

        if (!isLoggedIn) {
            router.push("/");
            return;
        }

        setUserEmail(email);
        setIsLoading(false);
    }, [router]);

    const handleLogout = () => {
        localStorage.removeItem("isLoggedIn");
        localStorage.removeItem("userEmail");
        router.push("/");
    };

    if (isLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-900">
                <div className="animate-spin h-8 w-8 border-4 border-blue-500 border-t-transparent rounded-full"></div>
            </div>
        );
    }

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
                        Welcome back! 👋
                    </h2>
                    <p className="text-slate-400">
                        You have successfully logged in. This is your dashboard.
                    </p>
                </div>

                {/* Stats Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                    <div
                        className="bg-slate-800/50 border border-slate-700 rounded-xl p-6"
                        data-testid="stat-card-1"
                    >
                        <p className="text-slate-400 text-sm mb-1">Total Projects</p>
                        <p className="text-3xl font-bold text-white">12</p>
                    </div>
                    <div
                        className="bg-slate-800/50 border border-slate-700 rounded-xl p-6"
                        data-testid="stat-card-2"
                    >
                        <p className="text-slate-400 text-sm mb-1">Active Tasks</p>
                        <p className="text-3xl font-bold text-white">24</p>
                    </div>
                    <div
                        className="bg-slate-800/50 border border-slate-700 rounded-xl p-6"
                        data-testid="stat-card-3"
                    >
                        <p className="text-slate-400 text-sm mb-1">Completed</p>
                        <p className="text-3xl font-bold text-green-400">89%</p>
                    </div>
                </div>

                {/* Recent Activity */}
                <div className="bg-slate-800/50 border border-slate-700 rounded-xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-700">
                        <h3 className="font-semibold text-white">Recent Activity</h3>
                    </div>
                    <div className="divide-y divide-slate-700/50">
                        {[
                            { action: "Created new project", time: "2 hours ago" },
                            { action: "Completed task: Design review", time: "5 hours ago" },
                            { action: "Updated dashboard settings", time: "1 day ago" },
                        ].map((item, index) => (
                            <div
                                key={index}
                                className="px-6 py-4 flex items-center justify-between"
                                data-testid={`activity-item-${index}`}
                            >
                                <span className="text-slate-300">{item.action}</span>
                                <span className="text-sm text-slate-500">{item.time}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </main>
        </div>
    );
}
