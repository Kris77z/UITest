import { NextRequest } from "next/server";
import fs from "fs/promises";
import path from "path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AGENT_SERVICE_URL = process.env.AGENT_SERVICE_URL || "http://localhost:8000";

const resolvePlanPath = () => {
  const baseDir = path.resolve(process.cwd(), "..", "ui-tests", "docs", "plan-samples");
  return {
    dir: baseDir,
    current: path.join(baseDir, "current.json"),
  };
};

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const requirement = String(body.requirement || "").trim();
    const baseUrl = body.baseUrl || "http://127.0.0.1:3002";
    const userFeedback = body.userFeedback;

    if (!requirement) {
      return Response.json({ error: "requirement is required" }, { status: 400 });
    }

    const response = await fetch(`${AGENT_SERVICE_URL}/api/generate-plan-dsl`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requirement,
        base_url: baseUrl,
        user_feedback: userFeedback,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      return Response.json({ error: errorText }, { status: 500 });
    }

    const plan = await response.json();
    const { dir, current } = resolvePlanPath();
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(current, JSON.stringify(plan, null, 2));
    return Response.json({ ok: true, plan, path: current });
  } catch (error) {
    return Response.json({ error: "Failed to generate plan" }, { status: 500 });
  }
}
