"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type RunStatus = "idle" | "running" | "done" | "error";

const QUICK_TASKS = [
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
      "Go directly to http://localhost:3002/dashboard without logging in. Confirm it redirects back to / and the dashboard is not visible.",
  },
];

export default function QuickRunPage() {
  const [status, setStatus] = useState<RunStatus>("idle");
  const [logs, setLogs] = useState<string[]>([]);

  const runTask = (task: string) => {
    setStatus("running");
    setLogs((prev) => [...prev, `> Starting: ${task}`]);

    const ws = new WebSocket("ws://localhost:8000/ws/run");

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          task,
          max_steps: 12,
          keep_open: true,
        })
      );
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === "log") {
        setLogs((prev) => [...prev, data.message]);
      } else if (data.type === "done") {
        setLogs((prev) => [
          ...prev,
          `Done: ${data.data.success ? "success" : "failed"}`,
          `Result: ${data.data.final_result}`,
        ]);
        setStatus("done");
        ws.close();
      } else if (data.type === "error") {
        setLogs((prev) => [...prev, `Error: ${data.message}`]);
        setStatus("error");
        ws.close();
      }
    };

    ws.onerror = () => {
      setLogs((prev) => [...prev, "Error: WebSocket connection failed."]);
      setStatus("error");
    };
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
                onClick={() => runTask(item.task)}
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
