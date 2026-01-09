import fs from "fs/promises";
import path from "path";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const resolvePlanPath = () => {
  const baseDir = path.resolve(process.cwd(), "..", "ui-tests", "docs", "plan-samples");
  return {
    dir: baseDir,
    current: path.join(baseDir, "current.json"),
    fallback: path.join(baseDir, "login.json"),
  };
};

export async function GET() {
  const { current, fallback } = resolvePlanPath();
  try {
    const data = await fs.readFile(current, "utf-8");
    return Response.json(JSON.parse(data));
  } catch {
    try {
      const data = await fs.readFile(fallback, "utf-8");
      return Response.json(JSON.parse(data));
    } catch (error) {
      return Response.json({ error: "Plan file not found" }, { status: 404 });
    }
  }
}

export async function POST(request: NextRequest) {
  try {
    const plan = await request.json();
    const { dir, current } = resolvePlanPath();
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(current, JSON.stringify(plan, null, 2));
    return Response.json({ ok: true, path: current });
  } catch (error) {
    return Response.json({ error: "Failed to save plan" }, { status: 500 });
  }
}
