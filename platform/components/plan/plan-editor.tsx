"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";

type PlanTarget = {
  testId?: string;
  role?: string;
  name?: string;
  text?: string;
  css?: string;
};

type PlanStep =
  | { op: "goto"; url: string }
  | { op: "click"; target: PlanTarget }
  | { op: "type"; target: PlanTarget; text: string }
  | { op: "drag"; target: PlanTarget; toTarget: PlanTarget }
  | { op: "use_session"; session: string }
  | {
      op: "expect";
      type: "visible" | "hidden" | "text" | "url" | "title" | "enabled" | "disabled";
      target?: PlanTarget;
      text?: string;
      value?: string;
      mode?: "exact" | "contains";
      timeoutMs?: number;
      pollMs?: number;
    }
  | { op: "wait"; ms?: number; target?: PlanTarget };

type Plan = {
  suite: string;
  baseUrl?: string;
  visualDiff?: {
    enabled?: boolean;
    threshold?: number;
    baselineDir?: string;
    ignoreRegions?: Array<{ x: number; y: number; width: number; height: number }>;
  };
  steps: PlanStep[];
};

type PatchOp = "insert_before" | "insert_after" | "replace" | "delete";

type Patch = {
  op: PatchOp;
  stepIndex: number;
  step?: PlanStep;
  reason?: string;
};

type StepResult = {
  index: number;
  op: string;
  action: string;
  status: "passed" | "failed";
  session?: string;
  url?: string;
  title?: string;
  screenshotPath?: string;
  selectorHints?: {
    target?: string[];
    toTarget?: string[];
  };
  baselinePath?: string;
  diffPath?: string;
  diffRatio?: number;
  diffPassed?: boolean;
  baselineMissing?: boolean;
  errorType?: string;
  error?: string;
  remediation?: string[];
  patches?: Patch[];
};

type PlanRunResult = {
  suite: string;
  baseUrl?: string;
  startedAt: string;
  finishedAt?: string;
  steps: StepResult[];
};

const describeStep = (step: PlanStep): string => {
  if ("session" in step) return `use_session ${step.session}`;
  if ("url" in step) return `goto ${step.url}`;
  if ("text" in step && "target" in step) return `type ${step.text}`;
  if ("target" in step) return `${step.op} ${describeTarget(step.target)}`;
  if ("ms" in step) return `wait ${step.ms ?? ""}`.trim();
  return step.op;
};

const describeTarget = (target?: PlanTarget): string => {
  if (!target) return "target";
  if (target.testId) return `testId=${target.testId}`;
  if (target.role) return `role=${target.role}${target.name ? ` name=${target.name}` : ""}`;
  if (target.text) return `text=${target.text}`;
  if (target.css) return `css=${target.css}`;
  return "target";
};

const applyPatch = (plan: Plan, patch: Patch): Plan => {
  const steps = [...plan.steps];
  const { op, stepIndex, step } = patch;

  if (stepIndex < 0 || stepIndex >= steps.length) {
    throw new Error("Invalid stepIndex");
  }

  if (op === "delete") {
    steps.splice(stepIndex, 1);
    return { ...plan, steps };
  }

  if (!step) {
    throw new Error("Patch step is required for this operation");
  }

  if (op === "insert_before") {
    steps.splice(stepIndex, 0, step);
    return { ...plan, steps };
  }

  if (op === "insert_after") {
    steps.splice(stepIndex + 1, 0, step);
    return { ...plan, steps };
  }

  if (op === "replace") {
    steps.splice(stepIndex, 1, step);
    return { ...plan, steps };
  }

  throw new Error(`Unsupported patch op: ${op}`);
};

export function PlanEditor() {
  const [requirement, setRequirement] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [runLogs, setRunLogs] = useState<string[]>([]);
  const [runStatus, setRunStatus] = useState<"idle" | "running" | "done" | "error">("idle");
  const [planText, setPlanText] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [runResult, setRunResult] = useState<PlanRunResult | null>(null);
  const [isLoadingRun, setIsLoadingRun] = useState(false);
  const [isGeneratingPatch, setIsGeneratingPatch] = useState(false);
  const [isApplyingAndRunning, setIsApplyingAndRunning] = useState(false);
  const [playbackIndex, setPlaybackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeedMs, setPlaybackSpeedMs] = useState(1200);
  const [samples, setSamples] = useState<string[]>([]);
  const [selectedSample, setSelectedSample] = useState<string>("");
  const [patchOp, setPatchOp] = useState<PatchOp>("insert_before");
  const [patchIndex, setPatchIndex] = useState("0");
  const [patchStepText, setPatchStepText] = useState(
    JSON.stringify({ op: "expect", type: "visible", target: { testId: "login-title" } }, null, 2),
  );
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const loadPlan = async () => {
      try {
        const res = await fetch("/api/plan");
        if (!res.ok) throw new Error("Failed to load plan");
        const data = (await res.json()) as Plan;
        setPlan(data);
        setPlanText(JSON.stringify(data, null, 2));
      } catch (error) {
        toast.error("Failed to load plan");
      }
    };
    loadPlan();
  }, []);

  useEffect(() => {
    const loadSamples = async () => {
      try {
        const res = await fetch("/api/plan/samples");
        if (!res.ok) return;
        const data = await res.json();
        setSamples(data.samples || []);
      } catch {
        setSamples([]);
      }
    };
    loadSamples();
  }, []);

  const steps = useMemo(() => plan?.steps ?? [], [plan]);
  const playbackFrames = useMemo(
    () => (runResult?.steps ?? []).filter((step) => step.screenshotPath),
    [runResult],
  );

  const applyPlanJson = () => {
    try {
      const parsed = JSON.parse(planText) as Plan;
      if (!Array.isArray(parsed.steps)) {
        throw new Error("Plan steps must be an array");
      }
      setPlan(parsed);
      toast.success("Plan JSON 已更新");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Invalid JSON");
    }
  };

  const loadSample = async () => {
    if (!selectedSample) {
      toast.error("请选择一个样例");
      return;
    }
    try {
      const res = await fetch(`/api/plan/sample?name=${encodeURIComponent(selectedSample)}`);
      if (!res.ok) throw new Error("Failed to load sample");
      const data = await res.json();
      setPlan(data);
      setPlanText(JSON.stringify(data, null, 2));
      toast.success("已加载样例 Plan");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "加载样例失败");
    }
  };

  const handlePatch = () => {
    if (!plan) return;
    const stepIndex = Number(patchIndex);
    if (!Number.isFinite(stepIndex)) {
      toast.error("stepIndex 必须是数字");
      return;
    }

    let step: PlanStep | undefined;
    if (patchOp !== "delete") {
      try {
        step = JSON.parse(patchStepText) as PlanStep;
      } catch (error) {
        toast.error("Patch step JSON 无法解析");
        return;
      }
    }

    try {
      const nextPlan = applyPatch(plan, { op: patchOp, stepIndex, step });
      setPlan(nextPlan);
      setPlanText(JSON.stringify(nextPlan, null, 2));
      toast.success("Patch 已应用");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Patch failed");
    }
  };

  const handleSave = async () => {
    if (!plan) return;
    setIsSaving(true);
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(plan),
      });
      if (!res.ok) throw new Error("Failed to save plan");
      toast.success("Plan 已保存");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Save failed");
    } finally {
      setIsSaving(false);
    }
  };

  const generateFromRequirement = async () => {
    if (!requirement.trim()) {
      toast.error("请输入测试目标");
      return;
    }
    setIsGenerating(true);
    try {
      const res = await fetch("/api/plan/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requirement }),
      });
      if (!res.ok) throw new Error("Failed to generate plan");
      const data = await res.json();
      setPlan(data.plan);
      setPlanText(JSON.stringify(data.plan, null, 2));
      toast.success("Plan 已生成并保存");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "生成失败");
    } finally {
      setIsGenerating(false);
    }
  };

  const runCurrentPlan = async () => {
    setIsRunning(true);
    setRunStatus("running");
    setRunLogs([]);
    try {
      const url = new URL("/api/plan/run", window.location.origin);
      url.searchParams.set("headless", "false");
      url.searchParams.set("stepDelayMs", "400");

      const eventSource = new EventSource(url.toString());

      eventSource.onmessage = (event) => {
        if (!event.data) return;
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === "log" || payload.type === "status") {
            setRunLogs((prev) => [...prev, payload.message]);
          }
          if (payload.type === "error") {
            setRunLogs((prev) => [...prev, `ERROR: ${payload.message}`]);
            setRunStatus("error");
          }
          if (payload.type === "done") {
            setRunLogs((prev) => [...prev, payload.ok ? "✅ Done" : "❌ Failed"]);
            setRunStatus(payload.ok ? "done" : "error");
            eventSource.close();
            loadLatestRun();
          }
        } catch {
          setRunLogs((prev) => [...prev, event.data]);
        }
      };

      eventSource.onerror = () => {
        setRunStatus("error");
        eventSource.close();
        toast.error("Plan 执行连接中断");
      };
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "执行失败");
      setRunStatus("error");
    } finally {
      setIsRunning(false);
    }
  };

  const loadLatestRun = async () => {
    setIsLoadingRun(true);
    try {
      const res = await fetch("/api/plan/results");
      if (!res.ok) throw new Error("Failed to load run results");
      const data = (await res.json()) as PlanRunResult;
      setRunResult(data);
      setPlaybackIndex(0);
      setIsPlaying(false);
      toast.success("已加载最近运行结果");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "加载失败");
    } finally {
      setIsLoadingRun(false);
    }
  };

  const mergePatchesIntoRunResult = (result: PlanRunResult, patches: Patch[]) => {
    if (patches.length === 0) return result;
    const nextSteps = result.steps.map((step) => {
      const forStep = patches.filter((patch) => patch.stepIndex === step.index);
      if (forStep.length === 0) return step;
      const existing = step.patches ?? [];
      return { ...step, patches: [...existing, ...forStep] };
    });
    return { ...result, steps: nextSteps };
  };

  const generatePatchFromRun = async () => {
    if (!plan || !runResult) {
      toast.error("需要 Plan 与运行结果");
      return;
    }
    setIsGeneratingPatch(true);
    try {
      const res = await fetch("/api/plan/patch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, runResult }),
      });
      if (!res.ok) throw new Error("Failed to generate patch");
      const data = (await res.json()) as { patch?: Patch[] };
      const patches = data.patch ?? [];
      if (patches.length === 0) {
        toast.info("未生成补救 Patch");
        return;
      }
      const nextResult = mergePatchesIntoRunResult(runResult, patches);
      setRunResult(nextResult);
      toast.success("补救 Patch 已生成");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Patch 生成失败");
    } finally {
      setIsGeneratingPatch(false);
    }
  };

  const applySuggestedPatch = (patch: Patch) => {
    if (!plan) return;
    try {
      const nextPlan = applyPatch(plan, patch);
      setPlan(nextPlan);
      setPlanText(JSON.stringify(nextPlan, null, 2));
      toast.success("Patch 已应用到 Plan");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Patch 应用失败");
    }
  };

  const setBaselineForStep = async (step: StepResult) => {
    if (!runResult || !step.screenshotPath) {
      toast.error("缺少截图或运行结果");
      return;
    }
    try {
      const res = await fetch("/api/plan/baseline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          suite: runResult.suite,
          stepIndex: step.index,
          screenshotPath: step.screenshotPath,
        }),
      });
      if (!res.ok) throw new Error("Failed to set baseline");
      const data = (await res.json()) as { baselinePath?: string };
      const nextSteps = runResult.steps.map((item) =>
        item.index === step.index
          ? {
              ...item,
              baselinePath: data.baselinePath ?? item.baselinePath,
              baselineMissing: false,
            }
          : item,
      );
      setRunResult({ ...runResult, steps: nextSteps });
      toast.success("已设为基线");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "设置基线失败");
    }
  };

  const applyAllPatchesAndRun = async () => {
    if (!plan || !runResult) {
      toast.error("需要 Plan 与运行结果");
      return;
    }
    const patches = runResult.steps.flatMap((step) => step.patches ?? []);
    if (patches.length === 0) {
      toast.info("暂无可应用的 Patch");
      return;
    }
    setIsApplyingAndRunning(true);
    try {
      const sorted = [...patches].sort((a, b) => b.stepIndex - a.stepIndex);
      let nextPlan = plan;
      for (const patch of sorted) {
        nextPlan = applyPatch(nextPlan, patch);
      }
      setPlan(nextPlan);
      setPlanText(JSON.stringify(nextPlan, null, 2));
      toast.success("已应用全部 Patch，准备重跑");
      await runCurrentPlan();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Patch 应用失败");
    } finally {
      setIsApplyingAndRunning(false);
    }
  };

  useEffect(() => {
    if (!isPlaying || playbackFrames.length === 0) return;
    const interval = setInterval(() => {
      setPlaybackIndex((prev) => (prev + 1) % playbackFrames.length);
    }, playbackSpeedMs);
    return () => clearInterval(interval);
  }, [isPlaying, playbackFrames.length, playbackSpeedMs]);

  return (
    <div className="flex gap-6 h-full">
      <Card className="flex-1 flex flex-col">
        <CardHeader>
          <CardTitle>Plan JSON</CardTitle>
        </CardHeader>
        <CardContent className="flex-1 flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <label className="text-xs text-muted-foreground">测试目标</label>
            <Textarea
              className="min-h-[80px] text-sm"
              placeholder="例如：登录后显示 dashboard 标题和用户邮箱"
              value={requirement}
              onChange={(e) => setRequirement(e.target.value)}
            />
            <div className="flex gap-2">
              <Button onClick={generateFromRequirement} disabled={isGenerating}>
                {isGenerating ? "生成中..." : "生成 Plan"}
              </Button>
              <Button variant="outline" onClick={runCurrentPlan} disabled={isRunning}>
                {isRunning ? "执行中..." : "执行 Plan"}
              </Button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              value={selectedSample}
              onChange={(e) => setSelectedSample(e.target.value)}
            >
              <option value="">选择样例 Plan</option>
              {samples.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <Button variant="outline" onClick={loadSample} disabled={!selectedSample}>
              加载样例
            </Button>
          </div>
          <Textarea
            className="flex-1 font-mono text-xs"
            value={planText}
            onChange={(e) => setPlanText(e.target.value)}
          />
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={applyPlanJson}>
              应用 JSON
            </Button>
            <Button onClick={handleSave} disabled={isSaving || !plan}>
              {isSaving ? "保存中..." : "保存 Plan"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="flex-1 flex flex-col gap-6">
        <Card className="flex-1">
          <CardHeader>
            <CardTitle>Patch Builder</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">op</label>
                <select
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                  value={patchOp}
                  onChange={(e) => setPatchOp(e.target.value as PatchOp)}
                >
                  <option value="insert_before">insert_before</option>
                  <option value="insert_after">insert_after</option>
                  <option value="replace">replace</option>
                  <option value="delete">delete</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">stepIndex</label>
                <Input value={patchIndex} onChange={(e) => setPatchIndex(e.target.value)} />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">step (JSON)</label>
              <Textarea
                className="min-h-[160px] font-mono text-xs"
                value={patchStepText}
                onChange={(e) => setPatchStepText(e.target.value)}
                disabled={patchOp === "delete"}
              />
            </div>
            <Button onClick={handlePatch} disabled={!plan}>
              应用 Patch
            </Button>
          </CardContent>
        </Card>

        <Card className="flex-1">
          <CardHeader>
            <CardTitle>Steps Preview</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {steps.length === 0 ? (
              <div className="text-muted-foreground text-xs">暂无步骤</div>
            ) : (
              steps.map((step, index) => (
                <div key={index} className="flex gap-3 items-center">
                  <span className="w-7 h-7 rounded-full bg-muted flex items-center justify-center text-xs">
                    {index}
                  </span>
                  <div className="text-xs">
                    <div className="font-medium text-foreground">{describeStep(step)}</div>
                    {"target" in step && step.target && (
                      <div className="text-muted-foreground">{describeTarget(step.target)}</div>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="flex-1">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>执行日志</span>
              <span className="text-xs text-muted-foreground">
                {runStatus === "running" && "运行中"}
                {runStatus === "done" && "完成"}
                {runStatus === "error" && "失败"}
                {runStatus === "idle" && "等待"}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs font-mono whitespace-pre-wrap max-h-[240px] overflow-y-auto bg-muted/30 rounded-lg p-3">
            {runLogs.length === 0 ? "暂无日志" : runLogs.join("\n")}
          </CardContent>
        </Card>

        <Card className="flex-1">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>运行结果与补救 Patch</span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={loadLatestRun}
                  disabled={isLoadingRun}
                >
                  {isLoadingRun ? "加载中..." : "加载最近结果"}
                </Button>
                <Button
                  size="sm"
                  onClick={generatePatchFromRun}
                  disabled={isGeneratingPatch || !runResult}
                >
                  {isGeneratingPatch ? "生成中..." : "生成补救 Patch"}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={applyAllPatchesAndRun}
                  disabled={isApplyingAndRunning || !runResult}
                >
                  {isApplyingAndRunning ? "应用中..." : "应用 Patch + 重跑"}
                </Button>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {!runResult ? (
              <div className="text-muted-foreground">暂无运行结果</div>
            ) : (
              <>
                {playbackFrames.length > 0 && (
                  <div className="border rounded-lg p-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="font-medium">回放播放器</div>
                      <div className="text-muted-foreground">
                        {playbackIndex + 1}/{playbackFrames.length}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setPlaybackIndex((prev) =>
                            prev === 0 ? playbackFrames.length - 1 : prev - 1,
                          )
                        }
                      >
                        上一步
                      </Button>
                      <Button size="sm" onClick={() => setIsPlaying((prev) => !prev)}>
                        {isPlaying ? "暂停" : "播放"}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setPlaybackIndex((prev) => (prev + 1) % playbackFrames.length)
                        }
                      >
                        下一步
                      </Button>
                      <select
                        className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                        value={playbackSpeedMs}
                        onChange={(event) => setPlaybackSpeedMs(Number(event.target.value))}
                      >
                        <option value={800}>0.8s</option>
                        <option value={1200}>1.2s</option>
                        <option value={2000}>2.0s</option>
                      </select>
                    </div>
                    {(() => {
                      const frame = playbackFrames[playbackIndex];
                      if (!frame?.screenshotPath) return null;
                      return (
                        <div className="space-y-2">
                          <div className="text-muted-foreground">
                            Step {frame.index}: {frame.action}
                          </div>
                          <img
                            className="w-full rounded-md border"
                            src={`/api/plan/screenshot?path=${encodeURIComponent(
                              frame.screenshotPath,
                            )}`}
                            alt={`Playback step ${frame.index}`}
                            loading="lazy"
                          />
                        </div>
                      );
                    })()}
                  </div>
                )}
                {runResult.steps.map((step) => (
                <div key={step.index} className="border rounded-lg p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="font-medium">
                      Step {step.index}: {step.action}
                    </div>
                    <span
                      className={
                        step.status === "failed"
                          ? "text-red-500"
                          : "text-green-600"
                      }
                    >
                      {step.status}
                    </span>
                  </div>
                  {step.session && (
                    <div className="text-muted-foreground">Session: {step.session}</div>
                  )}
                  {step.errorType && (
                    <div className="text-muted-foreground">ErrorType: {step.errorType}</div>
                  )}
                  {step.error && (
                    <div className="text-muted-foreground break-all">{step.error}</div>
                  )}
                  {step.url && (
                    <div className="text-muted-foreground">URL: {step.url}</div>
                  )}
                  {step.title && (
                    <div className="text-muted-foreground">Title: {step.title}</div>
                  )}
                  {step.screenshotPath && (
                    <div className="space-y-2">
                      <div className="text-muted-foreground">
                        Screenshot: <span className="font-mono">{step.screenshotPath}</span>
                      </div>
                      <img
                        className="w-full rounded-md border"
                        src={`/api/plan/screenshot?path=${encodeURIComponent(step.screenshotPath)}`}
                        alt={`Step ${step.index} screenshot`}
                        loading="lazy"
                      />
                    </div>
                  )}
                  {(step.diffPath || step.baselinePath || step.baselineMissing) && (
                    <div className="space-y-2">
                      {step.baselinePath && (
                        <div className="text-muted-foreground">
                          Baseline: <span className="font-mono">{step.baselinePath}</span>
                        </div>
                      )}
                      {step.diffRatio !== undefined && (
                        <div className="text-muted-foreground">
                          VisualDiff: {(step.diffRatio * 100).toFixed(2)}%{" "}
                          <span
                            className={
                              step.diffPassed ? "text-green-600" : "text-red-500"
                            }
                          >
                            {step.diffPassed ? "PASS" : "FAIL"}
                          </span>
                        </div>
                      )}
                      {step.diffPath && (
                        <img
                          className="w-full rounded-md border"
                          src={`/api/plan/screenshot?path=${encodeURIComponent(step.diffPath)}`}
                          alt={`Step ${step.index} diff`}
                          loading="lazy"
                        />
                      )}
                      {step.baselinePath && (
                        <img
                          className="w-full rounded-md border"
                          src={`/api/plan/screenshot?path=${encodeURIComponent(step.baselinePath)}`}
                          alt={`Step ${step.index} baseline`}
                          loading="lazy"
                        />
                      )}
                      {step.baselineMissing && (
                        <Button size="sm" onClick={() => setBaselineForStep(step)}>
                          设为基线
                        </Button>
                      )}
                    </div>
                  )}
                  {(step.selectorHints?.target || step.selectorHints?.toTarget) && (
                    <div className="text-muted-foreground">
                      SelectorHints:
                      {step.selectorHints?.target?.length ? (
                        <> target=[{step.selectorHints.target.join(", ")}]</>
                      ) : null}
                      {step.selectorHints?.toTarget?.length ? (
                        <> toTarget=[{step.selectorHints.toTarget.join(", ")}]</>
                      ) : null}
                    </div>
                  )}
                  {step.remediation && step.remediation.length > 0 && (
                    <div className="text-muted-foreground">
                      Remediation: {step.remediation.join(" ")}
                    </div>
                  )}
                  {step.patches && step.patches.length > 0 ? (
                    <div className="space-y-2">
                      <div className="text-muted-foreground">Suggested patches:</div>
                      {step.patches.map((patch, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2">
                          <div className="text-muted-foreground">
                            {patch.op} @ {patch.stepIndex}
                            {patch.reason ? ` - ${patch.reason}` : ""}
                          </div>
                          <Button size="sm" onClick={() => applySuggestedPatch(patch)}>
                            应用 Patch
                          </Button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-muted-foreground">No patch suggestions</div>
                  )}
                </div>
              ))}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
