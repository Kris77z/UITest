"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type DocSummary = {
  title: string;
  type: string;
  route?: string;
  source?: string;
  primary_flow?: string;
  slug: string;
};

const typeLabel: Record<string, string> = {
  pages: "页面",
  components: "组件",
  flows: "流程",
  page: "页面",
  component: "组件",
  flow: "流程",
};

export default function DocsPage() {
  const [docs, setDocs] = useState<DocSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/llm-docs")
      .then((res) => res.json())
      .then((data) => {
        setDocs(data.docs || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const grouped = useMemo(() => {
    const map = new Map<string, DocSummary[]>();
    docs.forEach((doc) => {
      const key = doc.type || "pages";
      if (!map.has(key)) map.set(key, []);
      map.get(key)?.push(doc);
    });
    return map;
  }, [docs]);

  return (
    <DashboardShell>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2 text-foreground">
            <BookOpen className="w-6 h-6" />
            LLM 文档
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            供模型理解与前端展示的结构化说明文档。
          </p>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2, 3].map((item) => (
            <div key={item} className="h-32 rounded-xl bg-muted/50 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-8">
          {Array.from(grouped.entries()).map(([type, items]) => (
            <section key={type} className="space-y-3">
              <h2 className="text-lg font-semibold text-foreground">
                {typeLabel[type] || type}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {items.map((doc) => (
                  <Card key={doc.slug} className="border-border/60 bg-card/60">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base font-semibold">
                        {doc.title}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2 text-sm text-muted-foreground">
                      <div className="flex flex-wrap gap-2 text-xs">
                        <span className="rounded-full bg-muted px-2 py-0.5 text-foreground">
                          {typeLabel[doc.type] || doc.type}
                        </span>
                        {doc.primary_flow && (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-foreground">
                            {doc.primary_flow}
                          </span>
                        )}
                      </div>
                      {doc.route && <div>路径：{doc.route}</div>}
                      {doc.source && <div>源码：{doc.source}</div>}
                      <Link
                        href={`/docs/${doc.slug}`}
                        className="inline-flex items-center text-primary hover:underline"
                      >
                        查看详情
                      </Link>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
