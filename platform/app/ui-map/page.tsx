"use client";

import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DashboardShell } from "@/components/dashboard/shell";

type PageMap = {
  route: string;
  title: string;
  components: string[];
  notes?: string;
};

type CardVariant = {
  name: string;
  className: string;
  usage: string;
};

const PAGE_MAP: PageMap[] = [
  {
    route: "/",
    title: "Home",
    components: ["UnifiedTestFlow"],
    notes: "主流程：准备页 → 分析页 → 执行页",
  },
  {
    route: "/plan",
    title: "Plan Editor",
    components: ["DashboardShell", "PlanEditor"],
  },
  {
    route: "/quick",
    title: "Quick Runs",
    components: ["Button", "Card"],
  },
  {
    route: "/reports",
    title: "Reports",
    components: ["DashboardShell", "Card", "Button"],
  },
  {
    route: "/catalog",
    title: "Task Catalog",
    components: ["DashboardShell", "Input", "TaskCard"],
  },
  {
    route: "/builder",
    title: "No-Code Builder",
    components: ["DashboardShell", "TestBuilder"],
  },
  {
    route: "/runner",
    title: "Runner",
    components: ["DashboardShell", "ControlPanel", "AiAudit", "MissionControl"],
  },
  {
    route: "/settings",
    title: "Settings",
    components: ["DashboardShell", "Card", "Input", "Label", "Button"],
  },
  {
    route: "/docs",
    title: "Docs Index",
    components: ["DashboardShell", "Card", "Markdown"],
  },
  {
    route: "/docs/[...slug]",
    title: "Doc Detail",
    components: ["DashboardShell", "Markdown"],
  },
];

const CARD_VARIANTS: CardVariant[] = [
  {
    name: "Default",
    className: "bg-card text-card-foreground flex flex-col gap-6 rounded-xl border py-6 shadow-sm",
    usage: "基础卡片样式（全局默认）",
  },
  {
    name: "Docs List",
    className: "border-border/60 bg-card/60",
    usage: "文档索引卡片（Docs Page）",
  },
  {
    name: "Reports Container",
    className: "border-border/50 shadow-sm bg-white",
    usage: "报告页面容器（Reports Page）",
  },
  {
    name: "Settings Section",
    className: "border-border/50 shadow-sm",
    usage: "设置页分区卡片（Settings Page）",
  },
];

export default function UiMapPage() {
  return (
    <DashboardShell>
      <div className="space-y-8">
        <header className="space-y-2">
          <h1 className="text-2xl font-bold text-foreground">UI Map</h1>
          <p className="text-sm text-muted-foreground">
            页面与组件映射总览，以及卡片样式定义。
          </p>
        </header>

        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-foreground">页面 → 组件</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {PAGE_MAP.map((item) => (
              <Card key={item.route} className="border-border/60 bg-card/60 px-6 py-4">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold text-foreground">{item.title}</div>
                  <div className="text-xs text-muted-foreground">{item.route}</div>
                </div>
                {item.notes && (
                  <div className="text-xs text-muted-foreground mt-1">{item.notes}</div>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {item.components.map((component) => (
                    <span
                      key={`${item.route}-${component}`}
                      className="rounded-full bg-muted px-2 py-0.5 text-xs text-foreground"
                    >
                      {component}
                    </span>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-foreground">卡片样式</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {CARD_VARIANTS.map((variant) => (
              <div key={variant.name} className="space-y-3">
                <Card className={variant.className}>
                  <CardHeader>
                    <CardTitle>{variant.name} Card</CardTitle>
                    <CardDescription>{variant.usage}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">状态</span>
                      <span className="text-foreground font-medium">Ready</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">更新时间</span>
                      <span className="text-foreground">刚刚</span>
                    </div>
                    <div className="text-muted-foreground text-xs">
                      示例内容：用于展示卡片排版与间距。
                    </div>
                  </CardContent>
                  <CardFooter className="justify-end gap-2">
                    <Button variant="outline" size="sm">取消</Button>
                    <Button size="sm">确认</Button>
                  </CardFooter>
                </Card>
                <div className="rounded-md border bg-background px-3 py-2 text-xs font-mono text-muted-foreground">
                  {variant.className}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}
