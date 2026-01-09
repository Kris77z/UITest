import fs from "fs/promises";
import path from "path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const getContentType = (filePath: string): string => {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  return "application/octet-stream";
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const fileParam = searchParams.get("path");
  if (!fileParam) {
    return new Response("Missing path", { status: 400 });
  }

  const resultsRoot = path.resolve(process.cwd(), "..", "ui-tests", "test-results");
  const baselinesRoot = path.resolve(process.cwd(), "..", "ui-tests", "visual-baselines");
  const resolvedPath = path.resolve(fileParam);

  const allowedRoots = [resultsRoot, baselinesRoot];
  const isAllowed = allowedRoots.some(
    (root) => resolvedPath === root || resolvedPath.startsWith(`${root}${path.sep}`),
  );
  if (!isAllowed) {
    return new Response("Invalid path", { status: 400 });
  }

  try {
    const data = await fs.readFile(resolvedPath);
    return new Response(data, {
      headers: {
        "Content-Type": getContentType(resolvedPath),
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
