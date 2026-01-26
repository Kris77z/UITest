"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

interface UserSettings {
    displayName: string;
    email: string;
    theme: "dark" | "light" | "system";
    notifications: {
        email: boolean;
        push: boolean;
        weekly: boolean;
    };
    language: string;
}

export default function SettingsPage() {
    const router = useRouter();
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [showSuccess, setShowSuccess] = useState(false);
    const [activeTab, setActiveTab] = useState<"profile" | "notifications" | "security">("profile");

    const [settings, setSettings] = useState<UserSettings>({
        displayName: "",
        email: "",
        theme: "dark",
        notifications: {
            email: true,
            push: false,
            weekly: true,
        },
        language: "zh-CN",
    });

    const [passwords, setPasswords] = useState({
        current: "",
        new: "",
        confirm: "",
    });
    const [passwordError, setPasswordError] = useState("");

    useEffect(() => {
        const isLoggedIn = localStorage.getItem("isLoggedIn");
        if (!isLoggedIn) {
            router.push("/");
            return;
        }

        // Load user settings
        const email = localStorage.getItem("userEmail") || "test@example.com";
        const savedName = localStorage.getItem("displayName") || "Test User";
        const savedTheme = localStorage.getItem("theme") || "dark";

        setSettings((prev) => ({
            ...prev,
            email,
            displayName: savedName,
            theme: savedTheme as "dark" | "light" | "system",
        }));

        setIsLoading(false);
    }, [router]);

    const handleSaveProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);

        // Simulate API call
        await new Promise((resolve) => setTimeout(resolve, 1000));

        localStorage.setItem("displayName", settings.displayName);
        localStorage.setItem("theme", settings.theme);

        setIsSaving(false);
        setShowSuccess(true);
        setTimeout(() => setShowSuccess(false), 3000);
    };

    const handleChangePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setPasswordError("");

        if (passwords.current !== "password123") {
            setPasswordError("当前密码不正确");
            return;
        }

        if (passwords.new.length < 8) {
            setPasswordError("新密码至少需要8个字符");
            return;
        }

        if (passwords.new !== passwords.confirm) {
            setPasswordError("两次输入的密码不一致");
            return;
        }

        setIsSaving(true);
        await new Promise((resolve) => setTimeout(resolve, 1000));

        setPasswords({ current: "", new: "", confirm: "" });
        setIsSaving(false);
        setShowSuccess(true);
        setTimeout(() => setShowSuccess(false), 3000);
    };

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
                        <h1 className="text-xl font-bold text-white" data-testid="settings-title">
                            Settings
                        </h1>
                        <nav className="hidden md:flex gap-4">
                            <button
                                onClick={() => router.push("/dashboard")}
                                className="text-slate-400 hover:text-white transition-colors"
                                data-testid="nav-dashboard"
                            >
                                Dashboard
                            </button>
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
                        </nav>
                    </div>
                    <button
                        onClick={handleLogout}
                        className="px-4 py-2 text-sm bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
                        data-testid="logout-button"
                    >
                        Logout
                    </button>
                </div>
            </header>

            {/* Success Toast */}
            {showSuccess && (
                <div className="fixed top-20 right-4 bg-green-500/90 text-white px-6 py-3 rounded-lg shadow-lg z-50 animate-pulse" data-testid="success-toast">
                    ✓ 保存成功
                </div>
            )}

            {/* Main Content */}
            <main className="max-w-4xl mx-auto px-4 py-8">
                {/* Back Button */}
                <button
                    onClick={() => router.push("/dashboard")}
                    className="text-slate-400 hover:text-white mb-6 flex items-center gap-2"
                    data-testid="back-button"
                >
                    ← 返回 Dashboard
                </button>

                <div className="bg-slate-800/50 border border-slate-700 rounded-2xl overflow-hidden">
                    {/* Tabs */}
                    <div className="flex border-b border-slate-700">
                        {[
                            { id: "profile", label: "个人资料", icon: "👤" },
                            { id: "notifications", label: "通知设置", icon: "🔔" },
                            { id: "security", label: "安全设置", icon: "🔐" },
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id as any)}
                                className={`flex-1 px-6 py-4 text-sm font-medium transition-colors ${activeTab === tab.id
                                        ? "text-blue-400 border-b-2 border-blue-400 bg-slate-800/50"
                                        : "text-slate-400 hover:text-white"
                                    }`}
                                data-testid={`tab-${tab.id}`}
                            >
                                <span className="mr-2">{tab.icon}</span>
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* Tab Content */}
                    <div className="p-6">
                        {/* Profile Tab */}
                        {activeTab === "profile" && (
                            <form onSubmit={handleSaveProfile} data-testid="profile-form">
                                <div className="space-y-6">
                                    <div>
                                        <label className="block text-slate-300 mb-2 font-medium">
                                            显示名称
                                        </label>
                                        <input
                                            type="text"
                                            value={settings.displayName}
                                            onChange={(e) =>
                                                setSettings({ ...settings, displayName: e.target.value })
                                            }
                                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                                            data-testid="input-display-name"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-slate-300 mb-2 font-medium">
                                            邮箱地址
                                        </label>
                                        <input
                                            type="email"
                                            value={settings.email}
                                            disabled
                                            className="w-full bg-slate-900/50 border border-slate-700 rounded-lg px-4 py-3 text-slate-500 cursor-not-allowed"
                                            data-testid="input-email"
                                        />
                                        <p className="text-xs text-slate-500 mt-1">邮箱地址不可修改</p>
                                    </div>

                                    <div>
                                        <label className="block text-slate-300 mb-2 font-medium">
                                            界面主题
                                        </label>
                                        <select
                                            value={settings.theme}
                                            onChange={(e) =>
                                                setSettings({
                                                    ...settings,
                                                    theme: e.target.value as "dark" | "light" | "system",
                                                })
                                            }
                                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                                            data-testid="select-theme"
                                        >
                                            <option value="dark">深色模式</option>
                                            <option value="light">浅色模式</option>
                                            <option value="system">跟随系统</option>
                                        </select>
                                    </div>

                                    <div>
                                        <label className="block text-slate-300 mb-2 font-medium">
                                            语言
                                        </label>
                                        <select
                                            value={settings.language}
                                            onChange={(e) =>
                                                setSettings({ ...settings, language: e.target.value })
                                            }
                                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                                            data-testid="select-language"
                                        >
                                            <option value="zh-CN">简体中文</option>
                                            <option value="en-US">English (US)</option>
                                            <option value="ja-JP">日本語</option>
                                        </select>
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={isSaving}
                                        className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/50 text-white font-medium rounded-lg transition-colors"
                                        data-testid="save-profile-btn"
                                    >
                                        {isSaving ? "保存中..." : "保存更改"}
                                    </button>
                                </div>
                            </form>
                        )}

                        {/* Notifications Tab */}
                        {activeTab === "notifications" && (
                            <div className="space-y-6" data-testid="notifications-panel">
                                <div className="flex items-center justify-between p-4 bg-slate-900/50 rounded-lg">
                                    <div>
                                        <p className="text-white font-medium">邮件通知</p>
                                        <p className="text-sm text-slate-400">接收重要更新的邮件通知</p>
                                    </div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={settings.notifications.email}
                                            onChange={(e) =>
                                                setSettings({
                                                    ...settings,
                                                    notifications: {
                                                        ...settings.notifications,
                                                        email: e.target.checked,
                                                    },
                                                })
                                            }
                                            className="sr-only peer"
                                            data-testid="toggle-email-notif"
                                        />
                                        <div className="w-11 h-6 bg-slate-700 peer-focus:ring-2 peer-focus:ring-blue-500 rounded-full peer peer-checked:bg-blue-600 after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-full"></div>
                                    </label>
                                </div>

                                <div className="flex items-center justify-between p-4 bg-slate-900/50 rounded-lg">
                                    <div>
                                        <p className="text-white font-medium">推送通知</p>
                                        <p className="text-sm text-slate-400">在浏览器中接收实时推送</p>
                                    </div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={settings.notifications.push}
                                            onChange={(e) =>
                                                setSettings({
                                                    ...settings,
                                                    notifications: {
                                                        ...settings.notifications,
                                                        push: e.target.checked,
                                                    },
                                                })
                                            }
                                            className="sr-only peer"
                                            data-testid="toggle-push-notif"
                                        />
                                        <div className="w-11 h-6 bg-slate-700 peer-focus:ring-2 peer-focus:ring-blue-500 rounded-full peer peer-checked:bg-blue-600 after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-full"></div>
                                    </label>
                                </div>

                                <div className="flex items-center justify-between p-4 bg-slate-900/50 rounded-lg">
                                    <div>
                                        <p className="text-white font-medium">周报摘要</p>
                                        <p className="text-sm text-slate-400">每周一发送活动摘要邮件</p>
                                    </div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={settings.notifications.weekly}
                                            onChange={(e) =>
                                                setSettings({
                                                    ...settings,
                                                    notifications: {
                                                        ...settings.notifications,
                                                        weekly: e.target.checked,
                                                    },
                                                })
                                            }
                                            className="sr-only peer"
                                            data-testid="toggle-weekly-notif"
                                        />
                                        <div className="w-11 h-6 bg-slate-700 peer-focus:ring-2 peer-focus:ring-blue-500 rounded-full peer peer-checked:bg-blue-600 after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-full"></div>
                                    </label>
                                </div>
                            </div>
                        )}

                        {/* Security Tab */}
                        {activeTab === "security" && (
                            <form onSubmit={handleChangePassword} data-testid="security-form">
                                <h3 className="text-lg font-semibold text-white mb-6">修改密码</h3>

                                {passwordError && (
                                    <div className="mb-4 p-4 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm" data-testid="password-error">
                                        {passwordError}
                                    </div>
                                )}

                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-slate-300 mb-2 font-medium">
                                            当前密码
                                        </label>
                                        <input
                                            type="password"
                                            value={passwords.current}
                                            onChange={(e) =>
                                                setPasswords({ ...passwords, current: e.target.value })
                                            }
                                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                                            data-testid="input-current-password"
                                            placeholder="输入当前密码"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-slate-300 mb-2 font-medium">
                                            新密码
                                        </label>
                                        <input
                                            type="password"
                                            value={passwords.new}
                                            onChange={(e) =>
                                                setPasswords({ ...passwords, new: e.target.value })
                                            }
                                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                                            data-testid="input-new-password"
                                            placeholder="输入新密码（至少8个字符）"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-slate-300 mb-2 font-medium">
                                            确认新密码
                                        </label>
                                        <input
                                            type="password"
                                            value={passwords.confirm}
                                            onChange={(e) =>
                                                setPasswords({ ...passwords, confirm: e.target.value })
                                            }
                                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                                            data-testid="input-confirm-password"
                                            placeholder="再次输入新密码"
                                        />
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={isSaving || !passwords.current || !passwords.new || !passwords.confirm}
                                        className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors mt-4"
                                        data-testid="change-password-btn"
                                    >
                                        {isSaving ? "修改中..." : "修改密码"}
                                    </button>
                                </div>

                                {/* Danger Zone */}
                                <div className="mt-8 pt-6 border-t border-slate-700">
                                    <h4 className="text-red-400 font-medium mb-4">危险操作</h4>
                                    <button
                                        type="button"
                                        className="px-4 py-2 bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-600/30 rounded-lg transition-colors"
                                        data-testid="delete-account-btn"
                                        onClick={() => alert("账户删除功能暂未开放")}
                                    >
                                        删除账户
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}
