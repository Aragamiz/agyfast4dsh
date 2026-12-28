import path from "node:path";
import { type AgyFastDshConfig, type AgyFastToolName, toolNameFor } from "./config.js";
import { type DebugLogger, summarizeValue } from "./debug-logger.js";
import { runApplyEdits, type ApplyEditsInput } from "./tools/apply-edits.js";
import { runBatchSearch, type BatchSearchInput } from "./tools/batch-search.js";
import {
  runQuickOutline,
  runReadSlices,
  type QuickOutlineInput,
  type ReadSlicesInput,
} from "./tools/read-slices.js";
import { runChecks, type RunChecksInput } from "./tools/run-checks.js";
import { MCP_CALL_BUDGET_SEC } from "./utils/exec-utils.js";

export interface DshToolContentBlock {
  type: "text";
  text: string;
}

export interface DshWorkingDirectoryServiceLike {
  ensure?(
    agent: NonNullable<DshToolExecContext["agent"]>,
    signal?: AbortSignal,
  ): Promise<unknown> | unknown;
}

export interface DshToolExecContext {
  readonly agent?: {
    readonly session?: {
      readonly cwd?: unknown;
      readonly header?: {
        readonly cwd?: unknown;
      };
    };
  };
  readonly cwd?: unknown;
  readonly signal?: AbortSignal;
}

export interface DshToolOutputValue {
  text: string;
  isError: boolean;
}

export interface DshToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  output: {
    schema: Record<string, unknown>;
    render(args: unknown, value: unknown): DshToolContentBlock[];
  };
  isConcurrencySafe(args: unknown): boolean;
  execute(
    args: Record<string, unknown>,
    exec?: DshToolExecContext,
  ): Promise<DshToolOutputValue>;
}

export interface DshToolsServiceLike {
  register(definition: DshToolDefinition): () => void;
}

const TOOL_OUTPUT_CONTRACT = {
  schema: {
    type: "object",
    properties: {
      text: { type: "string" },
      isError: { type: "boolean" },
    },
    required: ["text", "isError"],
    additionalProperties: false,
  },
  render(_args: unknown, value: unknown): DshToolContentBlock[] {
    const text =
      value !== null && typeof value === "object" && "text" in value
        ? String((value as { text: unknown }).text ?? "")
        : String(value ?? "");
    return [{ type: "text", text }];
  },
};

export function extractSessionCwdWithSource(
  exec?: DshToolExecContext,
): { cwd?: string; source: string } {
  const candidates: Array<{ value: unknown; source: string }> = [
    { value: exec?.agent?.session?.header?.cwd, source: "session.header.cwd" },
    { value: exec?.agent?.session?.cwd, source: "session.cwd" },
    { value: exec?.cwd, source: "exec.cwd" },
  ];
  for (const cand of candidates) {
    if (typeof cand.value === "string" && cand.value.trim()) {
      return { cwd: cand.value.trim(), source: cand.source };
    }
  }
  return { source: "none" };
}

export function extractSessionCwd(exec?: DshToolExecContext): string | undefined {
  return extractSessionCwdWithSource(exec).cwd;
}

export async function resolveDynamicWorkingDirectory(
  exec?: DshToolExecContext,
  workingDirectory?: DshWorkingDirectoryServiceLike,
): Promise<{ cwd?: string; source: string }> {
  if (workingDirectory && typeof workingDirectory.ensure === "function" && exec?.agent) {
    try {
      const ensured = await workingDirectory.ensure(exec.agent, exec.signal);
      if (typeof ensured === "string" && ensured.trim()) {
        return { cwd: ensured.trim(), source: "workingDirectory.ensure" };
      }
      if (
        ensured !== null &&
        typeof ensured === "object" &&
        "cwd" in ensured &&
        typeof (ensured as { cwd?: unknown }).cwd === "string" &&
        (ensured as { cwd: string }).cwd.trim()
      ) {
        return { cwd: (ensured as { cwd: string }).cwd.trim(), source: "workingDirectory.ensure" };
      }
    } catch {
      // Fall back to static session cwd if workingDirectory.ensure fails.
    }
  }
  return extractSessionCwdWithSource(exec);
}

async function resolveEffectiveCwd(
  argCwd: unknown,
  exec?: DshToolExecContext,
  workingDirectory?: DshWorkingDirectoryServiceLike,
): Promise<{ ok: true; cwd: string; source: string } | { ok: false; error: string }> {
  if (argCwd !== undefined && argCwd !== null) {
    if (typeof argCwd !== "string") {
      return {
        ok: false,
        error: `Error: 'cwd' must be a string path (received ${Array.isArray(argCwd) ? "array" : typeof argCwd}).`,
      };
    }
    const trimmed = argCwd.trim();
    if (trimmed && path.isAbsolute(trimmed)) {
      return { ok: true, cwd: trimmed, source: "arg.abs" };
    }
    if (trimmed) {
      const session = await resolveDynamicWorkingDirectory(exec, workingDirectory);
      const baseCwd = session.cwd ?? process.cwd();
      const baseSource = session.cwd ? session.source : "process.cwd";
      return { ok: true, cwd: path.resolve(baseCwd, trimmed), source: `arg.rel(${baseSource})` };
    }
  }
  const session = await resolveDynamicWorkingDirectory(exec, workingDirectory);
  const baseCwd = session.cwd ?? process.cwd();
  const baseSource = session.cwd ? session.source : "process.cwd";
  return { ok: true, cwd: baseCwd, source: baseSource };
}

function clampMaxChars(raw: unknown, maxOutputBytes: number): number | undefined {
  if (raw === undefined || raw === null) return undefined;
  const num = Number(raw);
  if (!Number.isFinite(num)) return undefined;
  return Math.min(maxOutputBytes, Math.trunc(num));
}

export async function wrapExecution(
  toolName: string,
  logger: DebugLogger | undefined,
  exec: DshToolExecContext | undefined,
  args: Record<string, unknown>,
  fn: (cwd: string, signal?: AbortSignal) => Promise<{ text: string; isError?: boolean }>,
  workingDirectory?: DshWorkingDirectoryServiceLike,
): Promise<DshToolOutputValue> {
  const startMs = Date.now();
  const argsSummary = logger?.enabled ? summarizeValue(args) : undefined;
  if (exec?.signal?.aborted) {
    const message = "Tool call aborted before execution.";
    logger?.log("tool:call", {
      tool: toolName,
      aborted: true,
      durationMs: Date.now() - startMs,
      isError: true,
      args: argsSummary,
    });
    throw new Error(message);
  }
  const cwdRes = await resolveEffectiveCwd(args?.cwd, exec, workingDirectory);
  if (exec?.signal?.aborted) {
    const message = "Tool call aborted during cwd resolution.";
    logger?.log("tool:call", {
      tool: toolName,
      aborted: true,
      durationMs: Date.now() - startMs,
      isError: true,
      args: argsSummary,
    });
    throw new Error(message);
  }
  if (!cwdRes.ok) {
    logger?.log("tool:call", {
      tool: toolName,
      cwdSource: "invalid-arg",
      durationMs: Date.now() - startMs,
      isError: true,
      error: cwdRes.error,
      args: argsSummary,
    });
    throw new Error(cwdRes.error);
  }

  let abortReject: ((err: Error) => void) | null = null;
  const onAbort = () => {
    abortReject?.(new Error("Tool call aborted during execution."));
  };
  const abortPromise = exec?.signal
    ? new Promise<never>((_, reject) => {
        abortReject = reject;
        exec.signal?.addEventListener("abort", onAbort, { once: true });
      })
    : null;

  try {
    if (exec?.signal?.aborted) {
      throw new Error("Tool call aborted before execution.");
    }
    const execPromise = fn(cwdRes.cwd, exec?.signal);
    const res = abortPromise
      ? await Promise.race([execPromise, abortPromise])
      : await execPromise;
    const isError = Boolean(res.isError);
    logger?.log("tool:call", {
      tool: toolName,
      cwd: cwdRes.cwd,
      cwdSource: cwdRes.source,
      durationMs: Date.now() - startMs,
      outputBytes: Buffer.byteLength(res.text, "utf8"),
      isError,
      args: argsSummary,
    });
    if (isError) {
      throw new Error(res.text);
    }
    return {
      text: res.text,
      isError: false,
    };
  } catch (err: unknown) {
    const errorObj = err instanceof Error ? err : new Error(String(err));
    logger?.log("tool:error", {
      tool: toolName,
      cwd: cwdRes.cwd,
      cwdSource: cwdRes.source,
      durationMs: Date.now() - startMs,
      error: errorObj.message,
      args: argsSummary,
    });
    throw errorObj;
  } finally {
    if (exec?.signal) {
      exec.signal.removeEventListener("abort", onAbort);
    }
  }
}

export function buildToolDefinitions(
  config: AgyFastDshConfig,
  logger?: DebugLogger,
  workingDirectory?: DshWorkingDirectoryServiceLike,
): DshToolDefinition[] {
  const maxBytes = config.maxOutputBytes;
  const builders: Record<AgyFastToolName, () => DshToolDefinition> = {
    batch_search: () => ({
      name: toolNameFor("batch_search", config.toolPrefix),
      description: `Parallel search: text, regex, symbol (def-first), related (imports/tests/co-change), fuzzy, glob (*/{a,b}, no |), read-only git. enclosing=true expands fn/class. path rel/abs; glob/fileType; skips lockfiles, *.min.*, *.map; multiline spans lines. Defaults: outputMode=content, caseSensitive=true, contextLines=0, maxResults=40, maxChars=${Math.min(8500, maxBytes)} (${maxBytes}B max); glob sortBy=path. cwd defaults to session cwd.`,
      parameters: {
        type: "object",
        properties: {
          cwd: { type: "string" },
          queries: {
            type: "array",
            minItems: 1,
            maxItems: 20,
            items: {
              type: "object",
              properties: {
                type: {
                  type: "string",
                  enum: ["text", "regex", "glob", "fuzzy", "git", "symbol", "related"],
                },
                pattern: { type: "string" },
                path: { type: "string" },
                glob: { type: "string" },
                multiline: { type: "boolean" },
                outputMode: {
                  type: "string",
                  enum: ["content", "files_with_matches", "count"],
                },
                fileType: { type: "string" },
                sortBy: { type: "string", enum: ["path", "mtime"] },
                caseSensitive: { type: "boolean" },
                contextLines: { type: "integer", minimum: 0, maximum: 20 },
                maxResults: { type: "integer", minimum: 1, maximum: 200 },
                enclosing: { type: "boolean" },
              },
              required: ["type", "pattern"],
            },
          },
          maxChars: { type: "integer", minimum: 500, maximum: maxBytes },
        },
        required: ["queries"],
      },
      output: TOOL_OUTPUT_CONTRACT,
      isConcurrencySafe: () => true,
      execute: (args, exec) =>
        wrapExecution(
          toolNameFor("batch_search", config.toolPrefix),
          logger,
          exec,
          args,
          (cwd, signal) =>
            runBatchSearch({
              ...(args as unknown as BatchSearchInput),
              cwd,
              signal,
              maxChars: clampMaxChars(args.maxChars, maxBytes),
            }),
          workingDirectory,
        ),
    }),

    apply_edits: () => ({
      name: toolNameFor("apply_edits", config.toolPrefix),
      description: `Atomic multi-file edits. One edits entry per file; copy exact current target text. Omit line bounds for a unique target; 1-based bounds. bestEffort writes valid files per file. dryRun validates only. verify cmd in cwd after writes (60s/4000 chars, ${MCP_CALL_BUDGET_SEC}s max, CI=1). diff shows +-2 lines. ${maxBytes}B UTF-8 max. Use create XOR hunks; overwrite replaces files; replaceAll covers scope. cwd defaults to session cwd.`,
      parameters: {
        type: "object",
        properties: {
          cwd: { type: "string" },
          edits: {
            type: "array",
            minItems: 1,
            maxItems: 50,
            items: {
              type: "object",
              properties: {
                path: { type: "string" },
                hunks: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      target: { type: "string" },
                      replacement: { type: "string" },
                      startLine: { type: "integer", minimum: 1 },
                      endLine: { type: "integer", minimum: 1 },
                      replaceAll: { type: "boolean" },
                    },
                    required: ["target", "replacement"],
                  },
                },
                create: { type: "string" },
                overwrite: { type: "boolean" },
              },
              required: ["path"],
            },
          },
          dryRun: { type: "boolean" },
          bestEffort: { type: "boolean" },
          diff: { type: "boolean" },
          verify: { type: "string" },
          verifyTimeoutSec: {
            type: "integer",
            minimum: 1,
            maximum: MCP_CALL_BUDGET_SEC,
          },
          maxVerifyChars: {
            type: "integer",
            minimum: 300,
            maximum: 7500,
          },
        },
        required: ["edits"],
      },
      output: TOOL_OUTPUT_CONTRACT,
      isConcurrencySafe: () => false,
      execute: (args, exec) =>
        wrapExecution(
          toolNameFor("apply_edits", config.toolPrefix),
          logger,
          exec,
          args,
          (cwd, signal) =>
            runApplyEdits({
              ...(args as unknown as ApplyEditsInput),
              cwd,
              signal,
            }),
          workingDirectory,
        ),
    }),

    read_slices: () => ({
      name: toolNameFor("read_slices", config.toolPrefix),
      description: `Batch outlines (TS/JS/HTML/Vue/Svelte/CSS/Py/GDScript/Go/Rust/ObjC/Lua/Make/Java/MD/JSON/YAML; prefer 5-8 medium/large, max 40), symbol bodies, and tiny <=120-line slices. For >150 known contiguous lines, prefer built-in file read. symbols: 'path::sym1,Cls.m'; lineRanges: 'path:start-end,s2-e2'; slices: 1-based [start,end]. maxChars ${Math.min(8500, maxBytes)}; ${maxBytes}B cap. cwd defaults to session cwd.`,
      parameters: {
        type: "object",
        properties: {
          cwd: { type: "string" },
          outlines: {
            type: "array",
            maxItems: 40,
            items: { type: "string" },
          },
          symbols: {
            type: "array",
            maxItems: 30,
            items: { type: "string" },
          },
          slices: {
            type: "array",
            maxItems: 30,
            items: {
              type: "object",
              properties: {
                path: { type: "string" },
                ranges: {
                  type: "array",
                  minItems: 1,
                  items: {
                    type: "array",
                    minItems: 2,
                    maxItems: 2,
                    items: { type: "integer", minimum: 1 },
                  },
                },
              },
              required: ["path", "ranges"],
            },
          },
          lineRanges: {
            type: "array",
            maxItems: 30,
            items: { type: "string" },
          },
          maxChars: { type: "integer", minimum: 1000, maximum: maxBytes },
        },
      },
      output: TOOL_OUTPUT_CONTRACT,
      isConcurrencySafe: () => true,
      execute: (args, exec) =>
        wrapExecution(
          toolNameFor("read_slices", config.toolPrefix),
          logger,
          exec,
          args,
          (cwd, signal) => {
            if (signal?.aborted) {
              return Promise.reject(new Error("Tool call aborted before execution."));
            }
            return runReadSlices({
              ...(args as unknown as ReadSlicesInput),
              cwd,
              maxChars: clampMaxChars(args.maxChars, maxBytes),
            });
          },
          workingDirectory,
        ),
    }),

    quick_outline: () => ({
      name: toolNameFor("quick_outline", config.toolPrefix),
      description: `Fast symbol/section outlines or signatures-only skeleton (mode='skeleton') for large files (TS/JS/HTML/Vue/Svelte/CSS/Py/GDScript/Go/Rust/ObjC/Lua/Make/Java/MD/JSON/YAML; prefer 5-8 medium/large, max 40) before ranged file reads. maxChars default ${Math.min(8500, maxBytes)}; ${maxBytes}B UTF-8 max. cwd defaults to session cwd.`,
      parameters: {
        type: "object",
        properties: {
          cwd: { type: "string" },
          paths: {
            type: "array",
            minItems: 1,
            maxItems: 40,
            items: { type: "string" },
          },
          mode: { type: "string", enum: ["outline", "skeleton"] },
          maxChars: { type: "integer", minimum: 1000, maximum: maxBytes },
        },
        required: ["paths"],
      },
      output: TOOL_OUTPUT_CONTRACT,
      isConcurrencySafe: () => true,
      execute: (args, exec) =>
        wrapExecution(
          toolNameFor("quick_outline", config.toolPrefix),
          logger,
          exec,
          args,
          (cwd, signal) => {
            if (signal?.aborted) {
              return Promise.reject(new Error("Tool call aborted before execution."));
            }
            return runQuickOutline({
              ...(args as unknown as QuickOutlineInput),
              cwd,
              maxChars: clampMaxChars(args.maxChars, maxBytes),
            });
          },
          workingDirectory,
        ),
    }),

    run_checks: () => ({
      name: toolNameFor("run_checks", config.toolPrefix),
      description: `Batch >=2 independent non-interactive shell commands concurrently (for 1 command, use your shell tool). Defaults CI=1 when unset (override with empty CI=). outputMode defaults to 'compact' (1-line pass summary + failures); use 'full' ONLY to inspect passing warnings. concurrency default 4; failFast aborts remaining cmds on first failure. Per-cmd timeoutSec default 60; shared ${MCP_CALL_BUDGET_SEC}s budget. command.cwd overrides; name is label. maxChars default ${Math.min(8000, maxBytes)}; ${maxBytes}B UTF-8 max. cwd defaults to session cwd.`,
      parameters: {
        type: "object",
        properties: {
          cwd: { type: "string" },
          commands: {
            type: "array",
            minItems: 1,
            maxItems: 12,
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                command: { type: "string" },
                cwd: { type: "string" },
                timeoutSec: {
                  type: "integer",
                  minimum: 1,
                  maximum: MCP_CALL_BUDGET_SEC,
                },
              },
              required: ["command"],
            },
          },
          concurrency: { type: "integer", minimum: 1, maximum: 8 },
          timeoutSec: {
            type: "integer",
            minimum: 1,
            maximum: MCP_CALL_BUDGET_SEC,
          },
          outputMode: { type: "string", enum: ["compact", "full"] },
          failFast: { type: "boolean" },
          maxChars: { type: "integer", minimum: 500, maximum: maxBytes },
        },
        required: ["commands"],
      },
      output: TOOL_OUTPUT_CONTRACT,
      isConcurrencySafe: () => false,
      execute: (args, exec) =>
        wrapExecution(
          toolNameFor("run_checks", config.toolPrefix),
          logger,
          exec,
          args,
          (cwd, signal) =>
            runChecks({
              ...(args as unknown as RunChecksInput),
              cwd,
              signal,
              maxChars: clampMaxChars(args.maxChars, maxBytes),
            }),
          workingDirectory,
        ),
    }),
  };

  return config.tools.map((toolName) => builders[toolName]());
}

export function registerToolsAtomically(
  tools: DshToolsServiceLike,
  definitions: readonly DshToolDefinition[],
): () => void {
  const disposers: Array<() => void> = [];
  try {
    for (const def of definitions) {
      const dispose = tools.register(def);
      if (typeof dispose === "function") {
        disposers.push(dispose);
      }
    }
  } catch (err) {
    for (const dispose of disposers.splice(0).reverse()) {
      try {
        dispose();
      } catch {
        // Best-effort rollback on partial registration failure.
      }
    }
    throw err;
  }

  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    for (const dispose of disposers.splice(0).reverse()) {
      try {
        dispose();
      } catch {
        // Best-effort cleanup on plugin unload.
      }
    }
  };
}
