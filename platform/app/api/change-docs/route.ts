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

const listMarkdownFiles = async (dir: string): Promise<string[]> => {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
};

export async function GET(request: NextRequest) {
  const dir = resolveChangeDocsDir();
  const { searchParams } = new URL(request.url);
  const name = searchParams.get("name");

  if (!name) {
    const files = await listMarkdownFiles(dir);
    return Response.json({ dir, files });
  }

  if (name.includes("..") || name.includes("/") || name.includes("\\")) {
    return Response.json({ error: "Invalid name" }, { status: 400 });
  }

  const filePath = path.join(dir, name);
  if (!filePath.endsWith(".md")) {
    return Response.json({ error: "Only .md files are supported" }, { status: 400 });
  }

  try {
    const content = await fs.readFile(filePath, "utf-8");
    return Response.json({ dir, name, content });
  } catch {
    return Response.json({ error: "Failed to read change doc" }, { status: 404 });
  }
}
