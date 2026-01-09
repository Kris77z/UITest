import fs from "fs/promises";
import path from "path";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const resolveLogsDir = () =>
  path.resolve(process.cwd(), "..", "quick-logs");

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const id = String(body.id || "");
    const line = String(body.line || "");
    if (!id) {
      return Response.json({ error: "Missing log id" }, { status: 400 });
    }
    const filePath = path.join(resolveLogsDir(), path.basename(id));
    await fs.appendFile(filePath, `${line}\n`);
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: "Failed to append log" }, { status: 500 });
  }
}
