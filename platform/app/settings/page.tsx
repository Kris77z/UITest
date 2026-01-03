"use client";

import { Save, Settings } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DashboardShell } from "@/components/dashboard/shell";
import { motion } from "framer-motion";

export default function SettingsPage() {
    const [config, setConfig] = useState<Record<string, string>>({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        fetch('/api/config')
            .then(res => res.json())
            .then(data => {
                setConfig(data);
                setLoading(false);
            })
            .catch(() => {
                toast.error("Failed to load configuration");
                setLoading(false);
            });
    }, []);

    const handleSave = async () => {
        setSaving(true);
        try {
            const res = await fetch('/api/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(config),
            });

            if (res.ok) {
                toast.success("Configuration saved successfully");
            } else {
                throw new Error("Failed to save");
            }
        } catch (error) {
            toast.error("Failed to save configuration");
        } finally {
            setSaving(false);
        }
    };

    return (
        <DashboardShell>
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold flex items-center gap-2 text-foreground">
                        <Settings className="w-6 h-6" /> Configuration Center
                    </h1>
                    <p className="text-muted-foreground mt-1 text-sm">Manage test environment variables and global settings.</p>
                </div>
            </div>

            <motion.div
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.1 }}
                className="grid gap-6 max-w-4xl"
            >
                <Card className="border-border/50 shadow-sm">
                    <CardHeader>
                        <CardTitle>Environment Variables</CardTitle>
                        <CardDescription>
                            These values are saved to the .env file and used directly by the test runner.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        {loading ? (
                            <div className="py-8 text-center text-sm text-muted-foreground animate-pulse">Loading configuration...</div>
                        ) : (
                            <>
                                <div className="grid gap-2">
                                    <Label htmlFor="base-url" className="text-sm font-semibold">BASE_URL</Label>
                                    <Input
                                        id="base-url"
                                        placeholder="https://example.com"
                                        value={config.BASE_URL || ''}
                                        onChange={(e) => setConfig({ ...config, BASE_URL: e.target.value })}
                                        className="font-mono text-sm"
                                    />
                                    <p className="text-[11px] text-muted-foreground">The target application URL for all E2E tests.</p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    {Object.entries(config).map(([key, value]) => {
                                        if (key === 'BASE_URL') return null;
                                        return (
                                            <div key={key} className="space-y-2">
                                                <Label htmlFor={key} className="text-xs font-mono text-muted-foreground">{key}</Label>
                                                <Input
                                                    id={key}
                                                    value={value}
                                                    onChange={(e) => setConfig({ ...config, [key]: e.target.value })}
                                                    className="font-mono text-sm h-9"
                                                />
                                            </div>
                                        );
                                    })}
                                </div>

                                <div className="flex items-center justify-between pt-6 border-t">
                                    <p className="text-xs text-muted-foreground">
                                        Changes are applied immediately after saving. Restarting the runner might be required for some changes to take effect.
                                    </p>
                                    <Button onClick={handleSave} disabled={loading || saving} className="min-w-[120px]">
                                        {saving ? (
                                            <>
                                                <span className="animate-spin mr-2">⟳</span> Saving...
                                            </>
                                        ) : (
                                            <>
                                                <Save className="w-4 h-4 mr-2" /> Save Changes
                                            </>
                                        )}
                                    </Button>
                                </div>
                            </>
                        )}
                    </CardContent>
                </Card>
            </motion.div>
        </DashboardShell>
    );
}
