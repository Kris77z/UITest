import { NextRequest } from "next/server";
import { spawn } from "child_process";
import path from "path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const buildEnv = (headless: string, stepDelay?: string, keepOpenMs?: string) => {
  const uiTestsDir = path.resolve(process.cwd(), "..", "ui-tests");
  const planPath = path.join(uiTestsDir, "docs", "plan-samples", "current.json");

  const env = {
    ...process.env,
    PLAN_PATH: planPath,
    HEADLESS: headless,
  } as Record<string, string>;

  if (stepDelay) {
    env.PLAN_STEP_DELAY = stepDelay;
  }
  if (keepOpenMs) {
    env.PLAN_KEEP_OPEN_MS = keepOpenMs;
  }

  return { env, uiTestsDir };
};

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const headless = searchParams.get("headless") === "false" ? "false" : "true";
  const stepDelay = searchParams.get("stepDelayMs") ?? undefined;
  const keepOpenMs = searchParams.get("keepOpenMs") ?? undefined;
  const { env, uiTestsDir } = buildEnv(headless, stepDelay || undefined, keepOpenMs || undefined);

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(`data: {"type":"status","message":"Starting plan run..."}\n\n`));

      const child = spawn("npx", ["playwright", "test", "tests/plan-runner.spec.ts"], {
        cwd: uiTestsDir,
        env: { ...env, FORCE_COLOR: "0", NODE_ENV: process.env.NODE_ENV ?? "development" },
        shell: true,
      });

      child.stdout?.on("data", (data: Buffer) => {
        const lines = data.toString().split("\n").filter((line) => line.trim());
        for (const line of lines) {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: "log", message: line })}\n\n`),
          );
        }
      });

      child.stderr?.on("data", (data: Buffer) => {
        const lines = data.toString().split("\n").filter((line) => line.trim());
        for (const line of lines) {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: "error", message: line })}\n\n`),
          );
        }
      });

      child.on("close", (code) => {
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({
              type: "done",
              exitCode: code,
              ok: code === 0,
            })}\n\n`,
          ),
        );
        controller.close();
      });

      child.on("error", (err) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ type: "error", message: err.message })}\n\n`),
        );
        controller.close();
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const headless = body.headless === false ? "false" : "true";
    const stepDelay = body.stepDelayMs ? String(body.stepDelayMs) : undefined;
    const keepOpenMs = body.keepOpenMs ? String(body.keepOpenMs) : undefined;
    const { env, uiTestsDir } = buildEnv(headless, stepDelay, keepOpenMs);

    const { execa } = await import("execa");
    const subprocess = execa("npx", ["playwright", "test", "tests/plan-runner.spec.ts"], {
      cwd: uiTestsDir,
      env,
    });

    const { stdout, stderr, exitCode } = await subprocess;

    return Response.json({
      ok: exitCode === 0,
      exitCode,
      stdout,
      stderr,
    });
  } catch (error) {
    return Response.json({ error: "Failed to run plan" }, { status: 500 });
  }
}
