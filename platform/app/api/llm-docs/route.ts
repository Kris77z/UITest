import { NextResponse } from "next/server";
import { listLlmDocs } from "@/lib/llm-docs";

export async function GET() {
  try {
    const docs = await listLlmDocs();
    return NextResponse.json({ docs });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to load LLM docs." },
      { status: 500 },
    );
  }
}
