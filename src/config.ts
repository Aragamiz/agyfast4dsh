export const ALL_TOOLS = [
  "batch_search",
  "apply_edits",
  "read_slices",
  "quick_outline",
  "run_checks",
] as const;

export type AgyFastToolName = (typeof ALL_TOOLS)[number];

const ALL_TOOL_SET = new Set<string>(ALL_TOOLS);

export type AgyFastMode = "mcp-auto" | "auto" | "mcp" | "native";

export interface AgyFastDshConfig {
  enabled: boolean;
  mode: AgyFastMode;
  autoWritePatch: boolean;
  fallbackToNativeWhenMissing: boolean;
  autoSwitchToAutoOnDetect: boolean;
  profilePatchPath: string;
  serverPath: string;
  mcpTimeoutMs: number;
  tools: AgyFastToolName[];
  toolPrefix: string;
  injectRules: boolean;
  injectSnapshot: boolean;
  snapshotMaxBytes: number;
  snapshotTtlMs: number;
  maxOutputBytes: number;
  debug: boolean;
  debugLogPath: string;
}

export interface RawAgyFastDshConfig {
  enabled?: unknown;
  mode?: unknown;
  autoWritePatch?: unknown;
  fallbackToNativeWhenMissing?: unknown;
  autoSwitchToAutoOnDetect?: unknown;
  profilePatchPath?: unknown;
  serverPath?: unknown;
  mcpTimeoutMs?: unknown;
  tools?: unknown;
  toolPrefix?: unknown;
  injectRules?: unknown;
  injectSnapshot?: unknown;
  snapshotMaxBytes?: unknown;
  snapshotTtlMs?: unknown;
  maxOutputBytes?: unknown;
  debug?: unknown;
  debugLogPath?: unknown;
}

export const DEFAULT_CONFIG: Readonly<AgyFastDshConfig> = Object.freeze({
  enabled: true,
  mode: "mcp-auto",
  autoWritePatch: true,
  fallbackToNativeWhenMissing: false,
  autoSwitchToAutoOnDetect: true,
  profilePatchPath: "",
  serverPath: "",
  mcpTimeoutMs: 180_000,
  tools: [...ALL_TOOLS],
  toolPrefix: "",
  injectRules: true,
  injectSnapshot: true,
  snapshotMaxBytes: 1500,
  snapshotTtlMs: 30_000,
  maxOutputBytes: 8800,
  debug: false,
  debugLogPath: "",
});

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(num)));
}

function normalizeTools(raw: unknown): AgyFastToolName[] {
  if (!Array.isArray(raw)) return [...ALL_TOOLS];
  const valid: AgyFastToolName[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (ALL_TOOL_SET.has(trimmed) && !seen.has(trimmed)) {
      seen.add(trimmed);
      valid.push(trimmed as AgyFastToolName);
    }
  }
  return valid.length > 0 ? valid : [...ALL_TOOLS];
}

function normalizePrefix(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  // Keep DSH / model tool identifiers safe (alphanumeric, underscore, hyphen).
  return /^[A-Za-z0-9_-]{1,24}$/.test(trimmed) ? trimmed : "";
}

function normalizeMode(raw: unknown): AgyFastMode {
  if (typeof raw !== "string") return DEFAULT_CONFIG.mode;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "mcp-auto" || trimmed === "auto" || trimmed === "mcp" || trimmed === "native") {
    return trimmed;
  }
  return DEFAULT_CONFIG.mode;
}

export function resolveConfig(raw?: RawAgyFastDshConfig | null): AgyFastDshConfig {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_CONFIG, tools: [...ALL_TOOLS] };
  }
  return {
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : DEFAULT_CONFIG.enabled,
    mode: normalizeMode(raw.mode),
    autoWritePatch:
      typeof raw.autoWritePatch === "boolean"
        ? raw.autoWritePatch
        : DEFAULT_CONFIG.autoWritePatch,
    fallbackToNativeWhenMissing:
      typeof raw.fallbackToNativeWhenMissing === "boolean"
        ? raw.fallbackToNativeWhenMissing
        : DEFAULT_CONFIG.fallbackToNativeWhenMissing,
    autoSwitchToAutoOnDetect:
      typeof raw.autoSwitchToAutoOnDetect === "boolean"
        ? raw.autoSwitchToAutoOnDetect
        : DEFAULT_CONFIG.autoSwitchToAutoOnDetect,
    profilePatchPath:
      typeof raw.profilePatchPath === "string" ? raw.profilePatchPath.trim() : "",
    serverPath: typeof raw.serverPath === "string" ? raw.serverPath.trim() : "",
    mcpTimeoutMs: clampInt(
      raw.mcpTimeoutMs,
      DEFAULT_CONFIG.mcpTimeoutMs,
      10_000,
      600_000,
    ),
    tools: normalizeTools(raw.tools),
    toolPrefix: normalizePrefix(raw.toolPrefix),
    injectRules:
      typeof raw.injectRules === "boolean" ? raw.injectRules : DEFAULT_CONFIG.injectRules,
    injectSnapshot:
      typeof raw.injectSnapshot === "boolean"
        ? raw.injectSnapshot
        : DEFAULT_CONFIG.injectSnapshot,
    snapshotMaxBytes: clampInt(
      raw.snapshotMaxBytes,
      DEFAULT_CONFIG.snapshotMaxBytes,
      400,
      4096,
    ),
    snapshotTtlMs: clampInt(
      raw.snapshotTtlMs,
      DEFAULT_CONFIG.snapshotTtlMs,
      0,
      600_000,
    ),
    maxOutputBytes: clampInt(
      raw.maxOutputBytes,
      DEFAULT_CONFIG.maxOutputBytes,
      1000,
      8800,
    ),
    debug: typeof raw.debug === "boolean" ? raw.debug : DEFAULT_CONFIG.debug,
    debugLogPath: typeof raw.debugLogPath === "string" ? raw.debugLogPath.trim() : "",
  };
}

export function toolNameFor(base: AgyFastToolName, prefix: string): string {
  return prefix ? `${prefix}${base}` : base;
}
