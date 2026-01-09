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
                    fontSize: "12px",
                    lineHeight: "1.6",
                }}
                rehypeRewrite={(node, index, parent) => {
                    // Remove anchor links from headings for cleaner display
                    if (
                        node.type === "element" &&
                        node.tagName === "a" &&
                        parent &&
                        typeof parent === "object" &&
                        "tagName" in parent &&
                        /^h[1-6]$/.test(parent.tagName as string)
                    ) {
                        (parent as any).children = (parent as any).children.slice(1);
                    }
                }}
            />
        </div>
    );
}
