"use client";

import { useMemo } from "react";

type MarkdownProps = {
  content: string;
};

type InlineNode = string | { type: "code"; text: string };

function parseInline(text: string): InlineNode[] {
  const parts = text.split("`");
  return parts.map((part, index) => {
    if (index % 2 === 1) {
      return { type: "code", text: part };
    }
    return part;
  });
}

function renderInline(nodes: InlineNode[], keyPrefix: string) {
  return nodes.map((node, index) => {
    if (typeof node === "string") {
      return node;
    }
    return (
      <code
        key={`${keyPrefix}-code-${index}`}
        className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs"
      >
        {node.text}
      </code>
    );
  });
}

export function Markdown({ content }: MarkdownProps) {
  const blocks = useMemo(() => {
    const lines = content.replace(/\r\n/g, "\n").split("\n");
    const elements: React.ReactNode[] = [];
    let buffer: string[] = [];
    let listBuffer: string[] = [];
    let codeBuffer: string[] = [];
    let inCode = false;

    const flushParagraph = (key: string) => {
      if (buffer.length === 0) return;
      const text = buffer.join(" ").trim();
      if (text) {
        elements.push(
          <p key={key} className="text-sm text-foreground leading-7">
            {renderInline(parseInline(text), key)}
          </p>,
        );
      }
      buffer = [];
    };

    const flushList = (key: string) => {
      if (listBuffer.length === 0) return;
      elements.push(
        <ul key={key} className="list-disc pl-5 space-y-1 text-sm">
          {listBuffer.map((item, index) => (
            <li key={`${key}-item-${index}`} className="text-foreground">
              {renderInline(parseInline(item), `${key}-item-${index}`)}
            </li>
          ))}
        </ul>,
      );
      listBuffer = [];
    };

    const flushCode = (key: string) => {
      if (codeBuffer.length === 0) return;
      elements.push(
        <pre
          key={key}
          className="rounded-lg bg-black/90 text-zinc-100 text-xs p-4 overflow-x-auto"
        >
          <code>{codeBuffer.join("\n")}</code>
        </pre>,
      );
      codeBuffer = [];
    };

    lines.forEach((line, index) => {
      const trimmed = line.trimEnd();
      const key = `block-${index}`;

      if (trimmed.startsWith("```")) {
        if (inCode) {
          flushCode(key);
          inCode = false;
        } else {
          flushParagraph(`${key}-p`);
          flushList(`${key}-list`);
          inCode = true;
        }
        return;
      }

      if (inCode) {
        codeBuffer.push(trimmed);
        return;
      }

      if (!trimmed) {
        flushParagraph(`${key}-p`);
        flushList(`${key}-list`);
        return;
      }

      if (trimmed.startsWith("# ")) {
        flushParagraph(`${key}-p`);
        flushList(`${key}-list`);
        elements.push(
          <h1 key={key} className="text-2xl font-semibold text-foreground">
            {renderInline(parseInline(trimmed.slice(2)), key)}
          </h1>,
        );
        return;
      }

      if (trimmed.startsWith("## ")) {
        flushParagraph(`${key}-p`);
        flushList(`${key}-list`);
        elements.push(
          <h2 key={key} className="text-xl font-semibold text-foreground">
            {renderInline(parseInline(trimmed.slice(3)), key)}
          </h2>,
        );
        return;
      }

      if (trimmed.startsWith("### ")) {
        flushParagraph(`${key}-p`);
        flushList(`${key}-list`);
        elements.push(
          <h3 key={key} className="text-lg font-semibold text-foreground">
            {renderInline(parseInline(trimmed.slice(4)), key)}
          </h3>,
        );
        return;
      }

      if (trimmed.startsWith("- ")) {
        flushParagraph(`${key}-p`);
        listBuffer.push(trimmed.slice(2));
        return;
      }

      buffer.push(trimmed);
    });

    flushParagraph("final-p");
    flushList("final-list");
    flushCode("final-code");

    return elements;
  }, [content]);

  return <div className="space-y-4">{blocks}</div>;
}
