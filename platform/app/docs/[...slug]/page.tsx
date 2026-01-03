"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/shell";
import { Markdown } from "@/components/docs/markdown";

type DocDetail = {
  title: string;
  type: string;
  route?: string;
  source?: string;
  primary_flow?: string;
  slug: string;
  content: string;
};

export default function DocDetailPage() {
  const params = useParams();
  const slugParam = params?.slug;
  const slug = useMemo(() => {
    if (!slugParam) return "";
    if (Array.isArray(slugParam)) return slugParam.join("/");
    return slugParam;
  }, [slugParam]);

  const [doc, setDoc] = useState<DocDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!slug) return;
    fetch(`/api/llm-docs/${slug}`)
      .then((res) => res.json())
      .then((data) => {
        setDoc(data.doc || null);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [slug]);

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Link
            href="/docs"
            className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="w-4 h-4" />
            返回文档索引
          </Link>
        </div>

        {loading ? (
          <div className="space-y-4">
            <div className="h-8 w-1/3 bg-muted/50 rounded animate-pulse" />
            <div className="h-4 w-2/3 bg-muted/50 rounded animate-pulse" />
            <div className="h-64 bg-muted/50 rounded animate-pulse" />
          </div>
        ) : doc ? (
          <div className="space-y-6">
            <header className="space-y-2">
              <h1 className="text-2xl font-bold text-foreground">{doc.title}</h1>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-muted px-2 py-0.5 text-foreground">
                  {doc.type}
                </span>
                {doc.primary_flow && (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-foreground">
                    {doc.primary_flow}
                  </span>
                )}
              </div>
              <div className="text-sm text-muted-foreground space-y-1">
                {doc.route && <div>路径：{doc.route}</div>}
                {doc.source && <div>源码：{doc.source}</div>}
              </div>
            </header>
            <Markdown content={doc.content} />
          </div>
        ) : (
          <div className="text-sm text-muted-foreground">未找到对应文档。</div>
        )}
      </div>
    </DashboardShell>
  );
}
