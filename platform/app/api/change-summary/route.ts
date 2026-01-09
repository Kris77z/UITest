import path from "path";
import { promisify } from "util";
import { exec } from "child_process";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const execAsync = promisify(exec);

const parseChangedFiles = (output: string): string[] => {
  const files = new Set<string>();
  for (const line of output.split("\n")) {
    if (!line.trim()) continue;
    const rawPath = line.slice(3).trim();
    if (!rawPath) continue;
    const resolved = rawPath.includes(" -> ")
      ? rawPath.split(" -> ").pop()?.trim()
      : rawPath;
    if (resolved) files.add(resolved);
  }
  return Array.from(files);
};

const inferRoutes = (files: string[]): string[] => {
  const targets = new Set<string>();
  for (const file of files) {
    const normalized = file.replace(/\\/g, "/");
    if (!normalized.includes("demo-app/src/app/")) continue;
    if (!/\/page\.(t|j)sx?$/.test(normalized)) continue;

    const relative = normalized.split("demo-app/src/app/")[1];
    const withoutPage = relative.replace(/\/page\.(t|j)sx?$/, "");
    const segments = withoutPage
      .split("/")
      .filter(Boolean)
      .filter((segment) => !(segment.startsWith("(") && segment.endsWith(")")));

    const route = `/${segments.join("/")}`.replace(/\/+/g, "/");
    targets.add(route === "/" ? "/" : route.replace(/\/$/, ""));
  }
  return Array.from(targets).sort();
};

export async function GET() {
  const repoRoot = path.resolve(process.cwd(), "..");
  try {
    const { stdout } = await execAsync("git status --porcelain", { cwd: repoRoot });
    const files = parseChangedFiles(stdout);
    const targets = inferRoutes(files);
    return Response.json({ files, targets });
  } catch (error) {
    return Response.json(
      { files: [], targets: [], error: "Failed to read git changes" },
      { status: 200 },
    );
  }
}
