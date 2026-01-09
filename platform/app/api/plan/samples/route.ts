import fs from "fs/promises";
import path from "path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const resolveSamplesDir = () =>
  path.resolve(process.cwd(), "..", "ui-tests", "docs", "plan-samples");

export async function GET() {
  try {
    const dir = resolveSamplesDir();
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const samples = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
      .map((entry) => entry.name)
      .filter((name) => name !== "current.json")
      .sort();
    return Response.json({ samples });
  } catch (error) {
    return Response.json({ samples: [] });
  }
}
