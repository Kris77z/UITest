import fs from "fs/promises";
import path from "path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type FileMatch = {
  path: string;
  mtimeMs: number;
};

const walk = async (dir: string, matches: FileMatch[]) => {
  let entries: Array<import("fs").Dirent>;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true, encoding: "utf8" }) as unknown as Array<import("fs").Dirent>;
  } catch {
    return;
  }

  for (const entry of entries) {
    const entryPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await walk(entryPath, matches);
    } else if (entry.isFile() && entry.name === "plan-results.json") {
      try {
        const stat = await fs.stat(entryPath);
        matches.push({ path: entryPath, mtimeMs: stat.mtimeMs });
      } catch {
        continue;
      }
    }
  }
};

export async function GET() {
  const resultsRoot = path.resolve(process.cwd(), "..", "ui-tests", "test-results");
  const matches: FileMatch[] = [];
  await walk(resultsRoot, matches);

  if (matches.length === 0) {
    return Response.json({ error: "No plan-results.json found" }, { status: 404 });
  }

  matches.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const latest = matches[0];

  try {
    const data = await fs.readFile(latest.path, "utf-8");
    return Response.json(JSON.parse(data));
  } catch (error) {
    return Response.json({ error: "Failed to read plan results" }, { status: 500 });
  }
}
