import { build } from "esbuild";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");
const outFile = path.join(distDir, "index.mjs");
const clientOutFile = path.join(distDir, "client.mjs");

await fs.mkdir(distDir, { recursive: true });

const bannerText = [
  "// agyfast4dsh — Native DeepSeek Harness Plugin (bundled zero-dependency ESM)",
  "// Derived from INK-Q/agy-fast (v0.3.5) — https://github.com/INK-Q/agy-fast",
  "// Copyright (c) 2026 agy-fast contributors / Copyright (c) 2026 Aragamiz",
  "// Licensed under the MIT License (see LICENSE).",
  "",
].join("\n");

await build({
  entryPoints: [path.join(rootDir, "src", "index.ts")],
  outfile: outFile,
  bundle: true,
  platform: "node",
  target: "node20",
  format: "esm",
  minify: false,
  sourcemap: false,
  legalComments: "none",
  banner: { js: bannerText },
});

await build({
  entryPoints: [path.join(rootDir, "src", "client.ts")],
  outfile: clientOutFile,
  bundle: true,
  platform: "browser",
  target: "es2020",
  format: "iife",
  minify: false,
  sourcemap: false,
  legalComments: "none",
  banner: {
    js: [
      "// agyfast4dsh — DSH Browser Client Settings Panel (zero-dependency bundle)",
      "// Copyright (c) 2026 Aragamiz — Licensed under the MIT License (see LICENSE).",
      "",
    ].join("\n"),
  },
});

const stat = await fs.stat(outFile);
const clientStat = await fs.stat(clientOutFile);
console.log(`Built ${path.relative(rootDir, outFile)} (${(stat.size / 1024).toFixed(1)} KB)`);
console.log(`Built ${path.relative(rootDir, clientOutFile)} (${(clientStat.size / 1024).toFixed(1)} KB)`);
