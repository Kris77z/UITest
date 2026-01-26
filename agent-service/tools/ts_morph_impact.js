/**
 * Compute impacted Next.js entry files using ts-morph (supports path aliases).
 *
 * Input (stdin JSON):
 * { "projectPath": "/abs/path/to/platform", "changedFiles": ["app/foo/bar.tsx", ...] }
 *
 * Output (stdout JSON):
 * { "entries": [ { "entry": "app/foo/page.tsx", "route": "/foo", "via": "src/components/Button.tsx" } ] }
 *
 * This is best-effort: if tsconfig exists, it will be respected (paths/baseUrl).
 */

/* eslint-disable no-console */
const { Project } = require("ts-morph");
const path = require("path");
const fs = require("fs");

function normalize(p, root) {
  const abs = path.resolve(p);
  const rel = path.relative(root, abs);
  return rel || ".";
}

function routeFromEntry(entryRel) {
  const parts = entryRel.split(path.sep);
  const appIdx = parts.indexOf("app");
  if (appIdx === -1) return "";
  const segs = parts.slice(appIdx + 1, -1);
  if (segs.length === 0) return "/";
  return (
    "/" +
    segs
      .map((seg) => {
        if (seg.startsWith("[") && seg.endsWith("]")) {
          return ":" + seg.slice(1, -1).replace(/^\.\.\./, "");
        }
        return seg;
      })
      .join("/")
  );
}

function main() {
  let inputRaw = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk) => (inputRaw += chunk));
  process.stdin.on("end", () => {
    try {
      const { projectPath, changedFiles } = JSON.parse(inputRaw || "{}");
      if (!projectPath || !Array.isArray(changedFiles)) {
        throw new Error("Invalid input");
      }

      const root = path.resolve(projectPath);
      const tsconfig = fs.existsSync(path.join(root, "tsconfig.json"))
        ? path.join(root, "tsconfig.json")
        : undefined;

      const project = new Project(
        tsconfig
          ? { tsConfigFilePath: tsconfig }
          : { compilerOptions: { allowJs: true }, skipAddingFilesFromTsConfig: true }
      );

      if (!tsconfig) {
        project.addSourceFilesAtPaths([
          path.join(root, "**/*.ts"),
          path.join(root, "**/*.tsx"),
          path.join(root, "**/*.js"),
          path.join(root, "**/*.jsx"),
        ]);
      }

      const forward = new Map(); // file -> [imports]
      for (const sf of project.getSourceFiles()) {
        const filePath = normalize(sf.getFilePath(), root);
        const imports = [];
        sf.getImportDeclarations().forEach((decl) => {
          const target = decl.getModuleSpecifierValue();
          const resolved = decl.getModuleSpecifierSourceFile();
          if (!resolved) return;
          const rel = normalize(resolved.getFilePath(), root);
          imports.push(rel);
        });
        forward.set(filePath, imports);
      }

      const reverse = new Map();
      forward.forEach((deps, src) => {
        deps.forEach((dep) => {
          if (!reverse.has(dep)) reverse.set(dep, []);
          reverse.get(dep).push(src);
        });
      });

      const queue = changedFiles.map((f) => normalize(path.join(root, f), root));
      const seen = new Set(queue);
      const impacts = [];

      while (queue.length) {
        const dep = queue.shift();
        const parents = reverse.get(dep) || [];
        for (const parent of parents) {
          if (seen.has(parent)) continue;
          seen.add(parent);
          queue.push(parent);
          const base = path.basename(parent);
          if (["page.tsx", "layout.tsx", "route.ts", "page.jsx", "layout.jsx", "route.js"].includes(base)) {
            impacts.push({
              entry: parent,
              route: routeFromEntry(parent),
              via: dep,
            });
          }
        }
      }

      // dedupe by entry
      const dedup = [];
      const seenEntry = new Set();
      for (const item of impacts) {
        if (seenEntry.has(item.entry)) continue;
        seenEntry.add(item.entry);
        dedup.push(item);
      }

      process.stdout.write(JSON.stringify({ entries: dedup }, null, 2));
    } catch (err) {
      console.error(err?.message || err);
      process.exit(1);
    }
  });
}

main();
