import fs from "fs/promises";
import path from "path";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const slugify = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "")
    .slice(0, 80) || "suite";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const suite = String(body.suite || "").trim();
    const stepIndex = Number(body.stepIndex);
    const screenshotPath = String(body.screenshotPath || "").trim();

    if (!suite || !Number.isFinite(stepIndex) || !screenshotPath) {
      return Response.json(
        { error: "suite, stepIndex, and screenshotPath are required" },
        { status: 400 },
      );
    }

    const resultsRoot = path.resolve(process.cwd(), "..", "ui-tests", "test-results");
    const baselinesRoot = path.resolve(process.cwd(), "..", "ui-tests", "visual-baselines");
    const resolvedScreenshot = path.resolve(screenshotPath);

    if (resolvedScreenshot !== resultsRoot && !resolvedScreenshot.startsWith(`${resultsRoot}${path.sep}`)) {
      return Response.json({ error: "Invalid screenshot path" }, { status: 400 });
    }

    const suiteDir = path.join(baselinesRoot, slugify(suite));
    await fs.mkdir(suiteDir, { recursive: true });
    const fileName = `step-${String(stepIndex + 1).padStart(2, "0")}.png`;
    const baselinePath = path.join(suiteDir, fileName);
    await fs.copyFile(resolvedScreenshot, baselinePath);

    return Response.json({ ok: true, baselinePath });
  } catch (error) {
    return Response.json({ error: "Failed to set baseline" }, { status: 500 });
  }
}
