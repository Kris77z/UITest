import fs from "fs/promises";
import path from "path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const resolveChangeDocsDir = () => {
  const envDir = process.env.CHANGE_DOCS_DIR;
  if (envDir) return path.resolve(envDir);
  return path.resolve(process.cwd(), "..", "llm-docs", "changes");
};

const parseStatus = (content: string): "PASS" | "FAIL" | "UNKNOWN" => {
  const match = content.match(/结论状态[:：]\s*(PASS|FAIL)/i);
  if (!match) return "UNKNOWN";
  return match[1].toUpperCase() as "PASS" | "FAIL";
};

export async function GET() {
  const changeDocsDir = resolveChangeDocsDir();
  const runsDir = path.join(changeDocsDir, "runs");
  try {
    const entries = await fs.readdir(runsDir, { withFileTypes: true });
    const runs = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const runId = entry.name;
      const metaPath = path.join(runsDir, runId, "meta.json");
      const resultPath = path.join(runsDir, runId, "final-result.md");
      try {
        const [metaRaw, resultRaw] = await Promise.all([
          fs.readFile(metaPath, "utf-8"),
          fs.readFile(resultPath, "utf-8"),
        ]);
        const meta = JSON.parse(metaRaw);
        runs.push({
          runId,
          createdAt: meta.createdAt,
          changeDocName: meta.changeDocName,
          targetUrl: meta.targetUrl,
          status: parseStatus(resultRaw),
          preview: resultRaw.slice(0, 220),
        });
      } catch {
        continue;
      }
    }
    runs.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    return Response.json({ runs });
  } catch {
    return Response.json({ runs: [] });
  }
}
