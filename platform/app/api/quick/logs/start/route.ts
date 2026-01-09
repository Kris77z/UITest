import fs from "fs/promises";
import path from "path";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const resolveLogsDir = () =>
  path.resolve(process.cwd(), "..", "quick-logs");

const sanitize = (value: string) =>
  value.replace(/[^a-zA-Z0-9-_]+/g, "-").replace(/-+/g, "-").slice(0, 48);

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const name = sanitize(String(body.name || "quick-task"));
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const fileName = `${timestamp}-${name}.log`;
    const dir = resolveLogsDir();
    const filePath = path.join(dir, fileName);

    await fs.mkdir(dir, { recursive: true });
    const header = [
      `# Quick Task Log`,
      `name: ${body.name || ""}`,
      `task: ${body.task || ""}`,
      `startedAt: ${new Date().toISOString()}`,
      "",
    ].join("\n");
    await fs.writeFile(filePath, header);

    return Response.json({ id: fileName, path: filePath });
  } catch (error) {
    return Response.json({ error: "Failed to start log" }, { status: 500 });
  }
}
