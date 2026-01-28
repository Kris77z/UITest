import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_AGENT_URL = process.env.AGENT_SERVICE_URL || "http://localhost:8000";
const DEFAULT_DEMO_URL = process.env.DEMO_APP_URL || "http://localhost:3002";
const DEFAULT_BROWSER_AGENT_URL = process.env.BROWSER_AGENT_URL || "http://localhost:8001";

const checkUrl = async (url: string, timeoutMs = 4000) => {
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

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);

  // Allow overriding URLs via query so前端输入框能生效
  const agentUrl = searchParams.get("agent_url") || DEFAULT_AGENT_URL;
  const demoUrl = searchParams.get("demo_url") || DEFAULT_DEMO_URL;
  const browserAgentUrl = searchParams.get("browser_agent_url") || DEFAULT_BROWSER_AGENT_URL;

  const agentConfigured = Boolean(process.env.AGENT_SERVICE_URL);
  const demoConfigured = Boolean(process.env.DEMO_APP_URL);
  const browserAgentConfigured = Boolean(process.env.BROWSER_AGENT_URL);

  const [agentStatus, demoStatus, browserAgentStatus] = await Promise.all([
    checkUrl(agentUrl),
    checkUrl(demoUrl),
    checkUrl(`${browserAgentUrl}/health`),
  ]);

  return Response.json({
    agentService: {
      url: agentUrl,
      configured: agentConfigured,
      ...agentStatus,
    },
    demoApp: {
      url: demoUrl,
      configured: demoConfigured,
      ...demoStatus,
    },
    browserAgent: {
      url: browserAgentUrl,
      configured: browserAgentConfigured,
      ...browserAgentStatus,
    },
  });
}
