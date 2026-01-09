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

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const runId = searchParams.get("run");
  if (!runId) {
    return Response.json({ error: "Missing run" }, { status: 400 });
  }
  if (runId.includes("..") || runId.includes("/") || runId.includes("\\")) {
    return Response.json({ error: "Invalid run" }, { status: 400 });
  }

  const changeDocsDir = resolveChangeDocsDir();
  const runDir = path.join(changeDocsDir, "runs", runId);
  try {
    const [metaRaw, resultRaw] = await Promise.all([
      fs.readFile(path.join(runDir, "meta.json"), "utf-8"),
      fs.readFile(path.join(runDir, "final-result.md"), "utf-8"),
    ]);
    return Response.json({ meta: JSON.parse(metaRaw), result: resultRaw });
  } catch {
    return Response.json({ error: "Run not found" }, { status: 404 });
  }
}
