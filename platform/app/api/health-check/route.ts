import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const isLocalHost = (hostname: string): boolean => {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1"
  );
};

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawUrl = searchParams.get("url");
  if (!rawUrl) {
    return Response.json({ ok: false, error: "Missing url" }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return Response.json({ ok: false, error: "Invalid url" }, { status: 400 });
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    return Response.json({ ok: false, error: "Unsupported protocol" }, { status: 400 });
  }

  if (!isLocalHost(parsed.hostname)) {
    return Response.json({ ok: false, error: "Only localhost URLs are allowed" }, { status: 400 });
  }

  const controller = new AbortController();
  // Increase timeout to 8s for slow-starting services (e.g., Next.js dev mode compilation)
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(parsed.toString(), {
      signal: controller.signal,
      // Skip following redirects to speed up check
      redirect: 'manual',
    });
    return Response.json({ ok: response.ok || response.status < 400, status: response.status });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    // Provide a friendlier error message for abort
    const friendlyError = message.includes('aborted')
      ? '服务响应超时（8秒），请确认服务已启动'
      : message;
    return Response.json({
      ok: false,
      error: friendlyError,
    });
  } finally {
    clearTimeout(timeout);
  }
}
