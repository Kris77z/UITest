import { NextResponse } from "next/server";
import { readLlmDoc } from "@/lib/llm-docs";

type Params = {
  slug: string[];
};

export async function GET(
  _request: Request,
  context: { params: Promise<Params> },
) {
  try {
    const { slug } = await context.params;
    const doc = await readLlmDoc(slug);
    if (!doc) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ doc });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to load LLM doc." },
      { status: 500 },
    );
  }
}
