"use client";

import Link from "next/link";
import { LayoutDashboard, Play, FileText, Settings, Database, Wand2, BookOpen, FileJson } from "lucide-react";
import * as motion from "framer-motion/client";

export function AppSidebar() {
  return (
    <motion.aside
      initial={{ x: -100, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.5 }}
      className="w-64 border-r bg-sidebar md:flex hidden flex-col h-screen fixed left-0 top-0 pt-6"
    >
      {/* Logo Removed as per user request */}
      <div className="h-4"></div>

      {/* Navigation */}
      <nav className="flex-1 px-4 space-y-1">
        <Link href="/" className="flex items-center gap-3 px-3 py-2 text-sm font-medium text-sidebar-foreground bg-sidebar-accent rounded-md transition-colors">
          <LayoutDashboard className="w-4 h-4" />
          <span>仪表盘</span>
        </Link>
        <Link href="/runner" className="flex items-center gap-3 px-3 py-2 text-sm font-medium text-muted-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent rounded-md transition-colors">
          <Play className="w-4 h-4" />
          <span>执行器</span>
        </Link>
        <Link href="/reports" className="flex items-center gap-3 px-3 py-2 text-sm font-medium text-muted-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent rounded-md transition-colors">
          <FileText className="w-4 h-4" />
          <span>报告</span>
        </Link>
        <Link href="/catalog" className="flex items-center gap-3 px-3 py-2 text-sm font-medium text-muted-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent rounded-md transition-colors">
          <Database className="w-4 h-4" />
          <span>资产库</span>
        </Link>
        <Link href="/docs" className="flex items-center gap-3 px-3 py-2 text-sm font-medium text-muted-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent rounded-md transition-colors">
          <BookOpen className="w-4 h-4" />
          <span>LLM 文档</span>
        </Link>
        <Link href="/builder" className="flex items-center gap-3 px-3 py-2 text-sm font-medium text-muted-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent rounded-md transition-colors bg-gradient-to-r from-purple-500/10 to-transparent border border-purple-500/20 text-purple-700">
          <span className="flex items-center gap-3">
            <span className="w-4 h-4 flex items-center justify-center"><Wand2 className="w-3.5 h-3.5" /></span>
            <span>构建器</span>
          </span>
        </Link>
        <Link href="/plan" className="flex items-center gap-3 px-3 py-2 text-sm font-medium text-muted-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent rounded-md transition-colors">
          <FileJson className="w-4 h-4" />
          <span>Plan 编辑</span>
        </Link>
        <Link href="/settings" className="flex items-center gap-3 px-3 py-2 text-sm font-medium text-muted-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent rounded-md transition-colors">
          <Settings className="w-4 h-4" />
          <span>设置</span>
        </Link>
      </nav>

      {/* User / Footer */}
      <div className="p-4 border-t border-sidebar-border mt-auto">
        <div className="flex items-center gap-3 px-3 py-2">
          <div className="w-8 h-8 rounded-full bg-sidebar-primary/10 flex items-center justify-center text-sidebar-primary font-bold text-xs">
            QA
          </div>
          <div className="text-sm">
            <p className="font-medium text-sidebar-foreground">测试管理员</p>
            <p className="text-xs text-muted-foreground">admin@example.com</p>
          </div>
        </div>
      </div>
    </motion.aside>
  );
}
