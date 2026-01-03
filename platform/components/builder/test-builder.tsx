"use client";

import { useState } from "react";
import { Sparkles, ArrowRight, Save, FileCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { toast } from "sonner";
import { motion } from "framer-motion";

export function TestBuilder() {
    const [step, setStep] = useState<'input' | 'planning' | 'review' | 'coding' | 'done'>('input');
    const [prompt, setPrompt] = useState("");
    const [plan, setPlan] = useState<any>(null);
    const [tasks, setTasks] = useState<any[]>([]);
    const [finalCode, setFinalCode] = useState<string>("");
    const [filename, setFilename] = useState<string>("");

    // Load tasks on mount
    useState(() => {
        fetch('/api/inspect-tasks').then(r => r.json()).then(d => setTasks(d.tasks || []));
    });

    const createPlan = async () => {
        if (!prompt.trim()) return;
        setStep('planning');
        try {
            const res = await fetch('/api/ai/architect', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'plan', requirement: prompt, tasks }),
            });
            const data = await res.json();
            setPlan(data);
            setStep('review');
        } catch (e) {
            toast.error("Planning failed");
            setStep('input');
        }
    };

    const generateCode = async () => {
        setStep('coding');
        try {
            const res = await fetch('/api/ai/architect', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'generate', plan, tasks }),
            });
            const data = await res.json();
            setFinalCode(data.code);
            setFilename(data.filename);
            setStep('done');
            toast.success("Code generated!");
        } catch (e) {
            toast.error("Generation failed");
            setStep('review');
        }
    };

    return (
        <div className="flex gap-6 h-full">
            {/* Left Column: Interaction */}
            <div className="flex-1 flex flex-col gap-6">
                <Card className="flex-1 border-primary/20 shadow-lg flex flex-col">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Sparkles className="w-5 h-5 text-primary" />
                            Smart Architect
                        </CardTitle>
                        <CardDescription>
                            {step === 'input' && "Describe your test scenario. I will plan it based on your available tasks."}
                            {step === 'review' && "Review the proposed test plan before generating code."}
                            {step === 'done' && "Test generated successfully!"}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="flex-1 flex flex-col">
                        {step === 'input' && (
                            <div className="flex-1 flex flex-col gap-4">
                                <Textarea
                                    className="flex-1 text-base p-4 resize-none"
                                    placeholder="e.g. Try to login with an invalid email and verify the error message."
                                    value={prompt}
                                    onChange={e => setPrompt(e.target.value)}
                                />
                                <div className="flex justify-between items-center bg-muted/30 p-3 rounded text-xs text-muted-foreground">
                                    <span>Analyzed {tasks.length} Capabilities</span>
                                    <Button onClick={createPlan} disabled={!prompt.trim()}>
                                        Analyze & Plan <ArrowRight className="ml-2 w-4 h-4" />
                                    </Button>
                                </div>
                            </div>
                        )}

                        {(step === 'planning' || step === 'coding') && (
                            <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground gap-4">
                                <Sparkles className="w-12 h-12 animate-pulse text-primary/50" />
                                <p>{step === 'planning' ? "Architecting Solution..." : "Writing TypeScript Code..."}</p>
                            </div>
                        )}

                        {step === 'review' && plan && (
                            <div className="flex-1 flex flex-col gap-4">
                                <div className="bg-secondary/50 p-4 rounded-lg space-y-3 flex-1 overflow-auto">
                                    <h3 className="font-bold text-foreground">{plan.title}</h3>
                                    <div className="space-y-2">
                                        {plan.steps.map((s: string, i: number) => (
                                            <div key={i} className="flex gap-2 text-sm">
                                                <span className="bg-primary/20 text-primary w-5 h-5 rounded-full flex items-center justify-center text-xs shrink-0">{i + 1}</span>
                                                <span>{s}</span>
                                            </div>
                                        ))}
                                    </div>
                                    {plan.missingTasks?.length > 0 && (
                                        <div className="text-xs text-amber-500 bg-amber-500/10 p-2 rounded border border-amber-500/20">
                                            <strong>Warning:</strong> Missing capabilities: {plan.missingTasks.join(', ')}
                                        </div>
                                    )}
                                </div>
                                <div className="flex gap-2 justify-end">
                                    <Button variant="ghost" onClick={() => setStep('input')}>Back</Button>
                                    <Button onClick={generateCode}>Generate Script <FileCode className="ml-2 w-4 h-4" /></Button>
                                </div>
                            </div>
                        )}

                        {step === 'done' && (
                            <div className="flex-1 flex flex-col items-center justify-center gap-4">
                                <div className="w-16 h-16 bg-green-500/10 rounded-full flex items-center justify-center text-green-500">
                                    <Save className="w-8 h-8" />
                                </div>
                                <h3 className="font-medium text-lg">Script Saved!</h3>
                                <p className="text-sm text-muted-foreground font-mono">{filename}</p>
                                <Button onClick={() => setStep('input')} variant="outline">Create Another</Button>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* Right Column: Code Preview */}
            <div className="flex-1 h-full">
                {finalCode ? (
                    <Card className="h-full border-green-500/20 shadow-lg flex flex-col overflow-hidden bg-zinc-950 text-white border-0">
                        <div className="flex items-center justify-between px-4 py-3 bg-white/10 border-b border-white/5">
                            <span className="font-mono text-xs text-zinc-400">{filename}</span>
                        </div>
                        <div className="flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed text-zinc-300">
                            <pre>{finalCode}</pre>
                        </div>
                    </Card>
                ) : (
                    <div className="h-full rounded-xl border-2 border-dashed border-muted flex items-center justify-center text-muted-foreground p-8 text-center text-sm">
                        Code preview will appear here
                    </div>
                )}
            </div>
        </div>
    );
}
