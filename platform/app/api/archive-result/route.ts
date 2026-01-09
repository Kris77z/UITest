import fs from "fs/promises";
import path from "path";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const resolveChangeDocsDir = () => {
  const envDir = process.env.CHANGE_DOCS_DIR;
  if (envDir) return path.resolve(envDir);
  return path.resolve(process.cwd(), "..", "llm-docs", "changes");
};

const safeBasename = (name: string): string => {
  return name.replace(/[^a-z0-9._-]/gi, "_");
};

const timestamp = () => {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(
    now.getHours(),
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
};

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const finalResult = String(body.finalResult || "").trim();
    const changeDocName = body.changeDocName ? String(body.changeDocName) : undefined;
    const targetUrl = body.targetUrl ? String(body.targetUrl) : undefined;

    if (!finalResult) {
      return Response.json({ error: "finalResult is required" }, { status: 400 });
    }

    const changeDocsDir = resolveChangeDocsDir();
    const runDir = path.join(changeDocsDir, "runs", timestamp());
    await fs.mkdir(runDir, { recursive: true });

    const resultPath = path.join(runDir, "final-result.md");
    const metaPath = path.join(runDir, "meta.json");
    await fs.writeFile(resultPath, finalResult, "utf-8");
    await fs.writeFile(
      metaPath,
      JSON.stringify({ changeDocName, targetUrl, createdAt: new Date().toISOString() }, null, 2),
      "utf-8",
    );

    if (changeDocName) {
      const safeName = safeBasename(changeDocName);
      const base = safeName.endsWith(".md") ? safeName.slice(0, -3) : safeName;
      const summaryPath = path.join(changeDocsDir, `${base}.result.md`);
      await fs.writeFile(summaryPath, finalResult, "utf-8");
    }

    return Response.json({ ok: true, resultPath });
  } catch (error) {
    return Response.json({ error: "Failed to archive result" }, { status: 500 });
  }
}
