import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const MAX_LOG_BYTES = 1024 * 1024; // 1 MiB rotate threshold
const MAX_SUMMARY_STR = 180;

export interface DebugLoggerOptions {
  enabled: boolean;
  logPath?: string;
  consoleLog?: boolean;
  env?: NodeJS.ProcessEnv;
}

export interface DebugEvent {
  event: string;
  [key: string]: unknown;
}

function truncateStr(value: string, maxLen = MAX_SUMMARY_STR): string {
  if (value.length <= maxLen) return value;
  return `${value.slice(0, maxLen)}…(+${value.length - maxLen} chars)`;
}

/**
 * Produces a compact, safe summary of tool arguments for debug logging without
 * dumping large file contents (`create`, `target`, `replacement`).
 */
export function summarizeValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return truncateStr(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (depth >= 3) return typeof value === "object" ? "[Object]" : String(value);
  if (Array.isArray(value)) {
    const head = value.slice(0, 6).map((item) => summarizeValue(item, depth + 1));
    if (value.length > 6) head.push(`…(+${value.length - 6} more)`);
    return head;
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    const keys = Object.keys(value as Record<string, unknown>);
    for (const key of keys.slice(0, 12)) {
      const v = (value as Record<string, unknown>)[key];
      if ((key === "create" || key === "target" || key === "replacement") && typeof v === "string") {
        out[key] = `<${v.length} chars>`;
      } else {
        out[key] = summarizeValue(v, depth + 1);
      }
    }
    if (keys.length > 12) out.__moreKeys = keys.length - 12;
    return out;
  }
  return String(value);
}

export function resolveDefaultDebugLogPath(env: NodeJS.ProcessEnv = process.env): string {
  const customCache =
    env.AGYFAST4DSH_CACHE_DIR?.trim() || env.AGY_FAST_CACHE_DIR?.trim();
  if (customCache) {
    return path.join(path.resolve(customCache), "debug.log");
  }
  const dshHome = env.DSH_HOME?.trim();
  if (dshHome) {
    return path.join(path.resolve(dshHome), "cache", "agyfast4dsh", "debug.log");
  }
  return path.join(os.homedir(), ".dsh", "cache", "agyfast4dsh", "debug.log");
}

export function isDebugEnvEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = env.AGYFAST4DSH_DEBUG?.trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

export class DebugLogger {
  readonly enabled: boolean;
  readonly logPath: string | null;
  private readonly consoleLog: boolean;
  private dirReady = false;

  constructor(options: DebugLoggerOptions) {
    const env = options.env ?? process.env;
    this.enabled = options.enabled || isDebugEnvEnabled(env);
    this.consoleLog = options.consoleLog ?? true;
    this.logPath = this.enabled
      ? (options.logPath?.trim()
          ? path.resolve(options.logPath.trim())
          : resolveDefaultDebugLogPath(env))
      : null;
  }

  log(event: string, data: Record<string, unknown> = {}): void {
    if (!this.enabled) return;
    const record: DebugEvent = {
      ts: new Date().toISOString(),
      pid: process.pid,
      event,
      ...data,
    };
    const line = JSON.stringify(record);

    if (this.consoleLog) {
      try {
        console.info(`[agyfast4dsh:debug] ${line}`);
      } catch {
        // Ignore broken stdout/stderr pipes.
      }
    }

    if (!this.logPath) return;
    try {
      const dir = path.dirname(this.logPath);
      if (!this.dirReady) {
        fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
        this.dirReady = true;
      }
      try {
        const st = fs.statSync(this.logPath);
        if (st.size >= MAX_LOG_BYTES) {
          fs.renameSync(this.logPath, `${this.logPath}.1`);
        }
      } catch {
        // File does not exist yet or rotate raced; continue appending.
      }
      fs.appendFileSync(this.logPath, `${line}\n`, { encoding: "utf8", mode: 0o600 });
    } catch {
      // Debug logging must always fail open.
    }
  }
}
