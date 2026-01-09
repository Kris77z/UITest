import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AGENT_SERVICE_URL = process.env.AGENT_SERVICE_URL || "http://localhost:8000";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const plan = body.plan;
    const runResult = body.runResult;

    if (!plan || !runResult) {
      return Response.json({ error: "plan and runResult are required" }, { status: 400 });
    }

    const response = await fetch(`${AGENT_SERVICE_URL}/api/generate-plan-patch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        plan,
        run_result: runResult,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      return Response.json({ error: errorText }, { status: 500 });
    }

    const data = await response.json();
    return Response.json(data);
  } catch (error) {
    return Response.json({ error: "Failed to generate plan patch" }, { status: 500 });
  }
}
