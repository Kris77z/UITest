"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type RunStatus = "idle" | "running" | "done" | "error";
type QuickTask = {
  name: string;
  task: string;
  type?: "agent" | "plan";
  sample?: string;
};

const QUICK_TASKS: QuickTask[] = [
  {
    name: "Valid Login -> Dashboard",
    task:
      "Go to http://localhost:3002. Enter test@example.com / password123, submit, and verify the dashboard shows the user email.",
  },
  {
    name: "Invalid Login Error",
    task:
      "Go to http://localhost:3002. Enter test@example.com / wrongpassword, submit, and confirm the error message 'Invalid email or password'.",
  },
  {
    name: "Route Protection",
    task:
      "Go directly to http://localhost:3002/dashboard without logging in. Immediately read window.location.pathname (expect /dashboard), then wait 1s and confirm it becomes /. Also verify the dashboard is not visible.",
  },
  {
    name: "Lab: Dropdown Search",
    task:
      "Go to http://localhost:3002/lab. Open the dropdown, type 'Bravo', select 'Bravo Team', and confirm the dropdown closes with the trigger showing the selected label.",
  },
  {
    name: "Lab: Modal Overlay + ESC",
    task:
      "Go to http://localhost:3002/lab. Open the modal, click the overlay to close it, reopen the modal, press Escape, and confirm the modal is closed.",
  },
  {
    name: "Lab: Drawer Overlay + Close",
    task:
      "Go to http://localhost:3002/lab. Open the drawer, click the overlay to close it, reopen the drawer, click the close button, and confirm the drawer panel is hidden.",
  },
  {
    name: "Lab: Table Search + Pagination",
    task:
      "Go to http://localhost:3002/lab. Search for 'Project 12', verify only one row is visible, clear search, click Next page, and confirm the pagination indicator changes.",
  },
  {
    name: "Lab: Drag & Drop Reorder",
    task:
      "Go to http://localhost:3002/lab. Drag the first item in the drag list to the bottom and confirm the order has changed.",
    type: "agent",
  },
  {
    name: "Lab: A11y Roles + Labels",
    task:
      "Go to http://localhost:3002/lab. Verify the status element has role='status', the form inputs have accessible labels, and the submit button is focusable via keyboard.",
  },
];

export default function QuickRunPage() {
  const [status, setStatus] = useState<RunStatus>("idle");
  const [logs, setLogs] = useState<string[]>([]);
  const [logId, setLogId] = useState<string>("");
  const logIdRef = useRef<string>("");

  const appendLog = (line: string, overrideId?: string) => {
    const id = overrideId ?? logIdRef.current;
    if (!id) return;
    fetch("/api/quick/logs/append", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, line }),
    }).catch(() => undefined);
  };

  const stamp = () => new Date().toISOString();

  const startLog = async (task: string, name: string) => {
    setStatus("running");
    setLogs((prev) => [...prev, `> Starting: ${task}`]);

    try {
      const res = await fetch("/api/quick/logs/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, task }),
      });
      if (res.ok) {
        const data = await res.json();
        setLogId(data.id);
        logIdRef.current = data.id;
        appendLog(`${stamp()} > Starting: ${task}`, data.id);
      }
    } catch {
      setLogId("");
      logIdRef.current = "";
    }
  };

  const runPlanTask = async (task: string, name: string, sample: string) => {
    await startLog(task, name);

    try {
      const planRes = await fetch(`/api/plan/sample?name=${encodeURIComponent(sample)}`);
      if (!planRes.ok) throw new Error("Failed to load plan sample");
      const plan = await planRes.json();
      const saveRes = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(plan),
      });
      if (!saveRes.ok) throw new Error("Failed to save plan");

      const url = new URL("/api/plan/run", window.location.origin);
      url.searchParams.set("headless", "false");
      url.searchParams.set("stepDelayMs", "800");
      url.searchParams.set("keepOpenMs", "3000");

      const eventSource = new EventSource(url.toString());
      eventSource.onmessage = (event) => {
        if (!event.data) return;
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === "log" || payload.type === "status") {
            setLogs((prev) => [...prev, payload.message]);
            appendLog(`${stamp()} ${payload.message}`);
          }
          if (payload.type === "error") {
            setLogs((prev) => [...prev, `Error: ${payload.message}`]);
            appendLog(`${stamp()} Error: ${payload.message}`);
            setStatus("error");
          }
          if (payload.type === "done") {
            setLogs((prev) => [...prev, payload.ok ? "Done: success" : "Done: failed"]);
            appendLog(`${stamp()} Done: ${payload.ok ? "success" : "failed"}`);
            setStatus(payload.ok ? "done" : "error");
            eventSource.close();
          }
        } catch {
          setLogs((prev) => [...prev, event.data]);
          appendLog(`${stamp()} ${event.data}`);
        }
      };
      eventSource.onerror = () => {
        setStatus("error");
        appendLog(`${stamp()} Error: Plan run connection failed.`);
        eventSource.close();
      };
    } catch (error) {
      setStatus("error");
      appendLog(`${stamp()} Error: ${error instanceof Error ? error.message : "Plan run failed"}`);
    }
  };

  const runAgentTask = async (task: string, name: string) => {
    await startLog(task, name);

    const ws = new WebSocket("ws://localhost:8000/ws/run");

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          task,
          max_steps: 12,
          keep_open: false,
        })
      );
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === "log") {
        setLogs((prev) => [...prev, data.message]);
        appendLog(`${stamp()} ${data.message}`);
      } else if (data.type === "step") {
        const step = data.data?.step ?? "?";
        const action = data.data?.action ?? "unknown";
        const url = data.data?.url ?? "";
        const thought = data.data?.thought ?? "";
        const screenshot = data.data?.screenshot ? "screenshot: yes" : "screenshot: no";
        const line = `[Step ${step}] ${action} ${url ? `| ${url}` : ""} | ${screenshot}`;
        setLogs((prev) => [...prev, line]);
        appendLog(`${stamp()} ${line}`);
        if (thought) {
          const thoughtLine = `Thought: ${thought}`;
          setLogs((prev) => [...prev, thoughtLine]);
          appendLog(`${stamp()} ${thoughtLine}`);
        }
      } else if (data.type === "done") {
        setLogs((prev) => [
          ...prev,
          `Done: ${data.data.success ? "success" : "failed"}`,
          `Result: ${data.data.final_result}`,
        ]);
        appendLog(`${stamp()} Done: ${data.data.success ? "success" : "failed"}`);
        appendLog(`${stamp()} Result: ${data.data.final_result}`);
        setStatus("done");
        ws.close();
      } else if (data.type === "error") {
        setLogs((prev) => [...prev, `Error: ${data.message}`]);
        appendLog(`${stamp()} Error: ${data.message}`);
        setStatus("error");
        ws.close();
      } else {
        const raw = typeof event.data === "string" ? event.data : JSON.stringify(event.data);
        setLogs((prev) => [...prev, raw]);
        appendLog(`${stamp()} ${raw}`);
      }
    };

    ws.onerror = () => {
      setLogs((prev) => [...prev, "Error: WebSocket connection failed."]);
      appendLog(`${stamp()} Error: WebSocket connection failed.`);
      setStatus("error");
    };
  };

  const runTask = async (item: QuickTask) => {
    if (item.type === "plan" && item.sample) {
      await runPlanTask(item.task, item.name, item.sample);
      return;
    }
    await runAgentTask(item.task, item.name);
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 px-6 py-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">Quick Agent Run</h1>
          <p className="text-sm text-zinc-400 mt-2">
            Run a small fixed task set and keep the browser open for manual
            inspection.
          </p>
        </div>

        <div className="grid gap-3">
          {QUICK_TASKS.map((item) => (
            <Card
              key={item.name}
              className="p-4 bg-zinc-900/60 border-zinc-800 flex items-center justify-between"
            >
              <div>
                <div className="font-medium">{item.name}</div>
                <div className="text-xs text-zinc-400 mt-1">{item.task}</div>
              </div>
              <Button
                onClick={() => runTask(item)}
                disabled={status === "running"}
              >
                Run
              </Button>
            </Card>
          ))}
        </div>

        <Card className="p-4 bg-zinc-900/60 border-zinc-800">
          <div className="text-sm text-zinc-400 mb-2">
            Status: {status}
          </div>
          <div className="font-mono text-xs whitespace-pre-wrap text-zinc-200 min-h-[120px]">
            {logs.join("\n") || "Logs will appear here."}
          </div>
        </Card>
      </div>
    </div>
  );
}
