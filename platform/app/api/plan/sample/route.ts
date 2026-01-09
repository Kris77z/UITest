import fs from "fs/promises";
import path from "path";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const resolveSamplesDir = () =>
  path.resolve(process.cwd(), "..", "ui-tests", "docs", "plan-samples");

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const name = searchParams.get("name");
  if (!name || !name.endsWith(".json")) {
    return Response.json({ error: "Invalid sample name" }, { status: 400 });
  }

  const safeName = path.basename(name);
  const dir = resolveSamplesDir();
  const filePath = path.join(dir, safeName);

  try {
    const raw = await fs.readFile(filePath, "utf-8");
    return Response.json(JSON.parse(raw));
  } catch (error) {
    return Response.json({ error: "Sample not found" }, { status: 404 });
  }
}
