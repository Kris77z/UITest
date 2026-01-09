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

const safeName = (name: string) => name.replace(/[^a-z0-9._-]/gi, "_");

export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") {
      return Response.json({ error: "Missing file" }, { status: 400 });
    }
    const originalName = safeName(file.name || "change-doc.md");
    if (!originalName.endsWith(".md")) {
      return Response.json({ error: "Only .md files are supported" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const dir = resolveChangeDocsDir();
    await fs.mkdir(dir, { recursive: true });
    const targetPath = path.join(dir, originalName);
    await fs.writeFile(targetPath, buffer);
    return Response.json({ ok: true, name: originalName });
  } catch {
    return Response.json({ error: "Failed to upload file" }, { status: 500 });
  }
}
