import { type AgyFastToolName, toolNameFor } from "./config.js";

export function buildRoutingRules(
  tools: readonly AgyFastToolName[],
  prefix: string,
): string {
  const enabled = new Set(tools);
  const nameOf = (base: AgyFastToolName): string => toolNameFor(base, prefix);
  const lines: string[] = [
    "## agyfast4dsh — Batched Tool Routing",
    "",
    "Prefer these high-throughput native tools to cut round-trips and keep context compact:",
  ];

  if (enabled.has("batch_search")) {
    lines.push(
      `- \`${nameOf("batch_search")}\`: pack >=2 independent text/regex/symbol/related/glob/fuzzy/read-only git queries into one call (start broad scans with \`outputMode: "files_with_matches"\` or \`"count"\`; use \`enclosing: true\` instead of high \`contextLines\`).`,
    );
  }
  if (enabled.has("quick_outline")) {
    lines.push(
      `- \`${nameOf("quick_outline")}\`: inspect symbol/section outlines (or \`mode: "skeleton"\` for signatures only) across large files before reading line ranges.`,
    );
  }
  if (enabled.has("read_slices")) {
    lines.push(
      `- \`${nameOf("read_slices")}\`: fetch batch outlines, specific symbol bodies (\`path::sym1,Cls.m\`), and tiny <=120-line slices in one call; for >150 known contiguous lines, use your built-in file read tool.`,
    );
  }
  if (enabled.has("apply_edits")) {
    lines.push(
      `- \`${nameOf("apply_edits")}\`: apply >=2-file edits or edits plus inline \`verify\` atomically (keep single-file edits without \`verify\` on your built-in file edit tool). Omit \`startLine\`/\`endLine\` on unique target blocks; pass \`bestEffort: true\` for >=3 files.`,
    );
  }
  if (enabled.has("run_checks")) {
    lines.push(
      `- \`${nameOf("run_checks")}\`: run >=2 independent non-interactive shell commands concurrently (default \`outputMode: "compact"\`, \`CI=1\`). Keep single short interactive commands on your shell tool.`,
    );
  }

  lines.push(
    "",
    "When output includes `[Full output saved: <path> ...]`, inspect targeted ranges from that file instead of re-running broad commands.",
  );
  return lines.join("\n");
}
