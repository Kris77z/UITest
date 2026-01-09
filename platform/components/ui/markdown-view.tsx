"use client";

import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

// Dynamic import to avoid SSR issues with the markdown preview library
const MarkdownPreview = dynamic(
    () => import("@uiw/react-markdown-preview").then((mod) => mod.default),
    {
        ssr: false,
        loading: () => (
            <div className="animate-pulse text-muted-foreground text-xs">
                加载中...
            </div>
        ),
    }
);

interface MarkdownViewProps {
    source: string;
    className?: string;
}

export function MarkdownView({ source, className }: MarkdownViewProps) {
    const { resolvedTheme } = useTheme();
    const [mounted, setMounted] = useState(false);

    // Prevent hydration mismatch by only rendering after mount
    useEffect(() => {
        setMounted(true);
    }, []);

    if (!mounted) {
        return (
            <div className="animate-pulse text-muted-foreground text-xs">
                加载中...
            </div>
        );
    }

    return (
        <div
            data-color-mode={resolvedTheme === "dark" ? "dark" : "light"}
            className={className}
        >
            <MarkdownPreview
                source={source}
                style={{
                    backgroundColor: "transparent",
                    fontSize: "13px",
                    lineHeight: "1.6",
                    fontFamily: "var(--font-mono), monospace",
                    color: "inherit",
                }}
                wrapperElement={{
                    "data-color-mode": resolvedTheme === "dark" ? "dark" : "light"
                }}
                components={{
                    // Override default styles if needed, e.g. code blocks
                }}
            />
        </div>
    );
}
