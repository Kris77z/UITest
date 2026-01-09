import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AGENT_SERVICE_URL = process.env.AGENT_SERVICE_URL || "http://localhost:8000";
const DEMO_APP_URL = process.env.DEMO_APP_URL || "http://localhost:3002";

const checkUrl = async (url: string, timeoutMs = 1500) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    return { ok: response.ok, status: response.status };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Unknown error" };
  } finally {
    clearTimeout(timeout);
  }
};

export async function GET(_request: NextRequest) {
  const agentConfigured = Boolean(process.env.AGENT_SERVICE_URL);
  const demoConfigured = Boolean(process.env.DEMO_APP_URL);

  const [agentStatus, demoStatus] = await Promise.all([
    checkUrl(AGENT_SERVICE_URL),
    checkUrl(DEMO_APP_URL),
  ]);

  return Response.json({
    agentService: {
      url: AGENT_SERVICE_URL,
      configured: agentConfigured,
      ...agentStatus,
    },
    demoApp: {
      url: DEMO_APP_URL,
      configured: demoConfigured,
      ...demoStatus,
    },
  });
}
