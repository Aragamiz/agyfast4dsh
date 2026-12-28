import fs from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import {
  type AutoMcpPatchResult,
  isOfficialMcpBridgeActiveInContent,
  resolveProfilePatchPath,
  syncOfficialMcpPatch,
} from "./auto-mcp-patch.js";
import {
  type AgyFastDshConfig,
  type AgyFastMode,
  resolveConfig,
} from "./config.js";
import {
  type AgyFastHealthStatus,
  checkAgyFastHealth,
  PLUGIN_VERSION,
  resolveSystemNodeBinary,
} from "./mcp-bridge.js";

export const SETTINGS_ROUTE = "/agyfast4dsh/settings";
export const LOOPBACK_HOSTNAMES = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
const MAX_BODY_BYTES = 64 * 1024;
const DEFAULT_PLUGIN_VERSION = PLUGIN_VERSION;

export type AgyFastActiveMode = "official-mcp-client" | "mcp-bridge" | "native" | "off";

export interface SettingsHealthInfo {
  status: AgyFastHealthStatus;
  ok: boolean;
  message: string;
  hint: string;
  installUrl: string;
}

export interface SettingsSnapshot {
  configuredMode: AgyFastMode;
  mode: AgyFastMode;
  activeMode: AgyFastActiveMode;
  autoSwitchedToAuto: boolean;
  autoWritePatch: boolean;
  fallbackToNativeWhenMissing: boolean;
  autoSwitchToAutoOnDetect: boolean;
  mcpTimeoutMs: number;
  debug: boolean;
  injectRules: boolean;
  injectSnapshot: boolean;
  serverPath: string;
  detectedNodePath: string | null;
  detectedNodeMajor: number | null;
  needsElectronRunAsNode: boolean;
  detectedAgyFastPath: string | null;
  detectedAgyFastSource: string | null;
  health: SettingsHealthInfo;
  patchPath: string | null;
  officialMcpActiveInPatch: boolean;
  restartRequired: boolean;
  pluginVersion: string;
}

export interface SettingsPatchInput {
  mode?: unknown;
  autoWritePatch?: unknown;
  fallbackToNativeWhenMissing?: unknown;
  autoSwitchToAutoOnDetect?: unknown;
  mcpTimeoutMs?: unknown;
  debug?: unknown;
  injectRules?: unknown;
  injectSnapshot?: unknown;
  serverPath?: unknown;
}

export interface SaveSettingsResult {
  ok: boolean;
  restartRequired: boolean;
  patchPath?: string;
  patchSync?: AutoMcpPatchResult;
  error?: string;
}

export interface WebServerRoute {
  kind: "exact" | "prefix";
  path: string;
  auth?: "required" | "none";
  handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;
}

export interface ConnectionServiceLike {
  requestRejection?: (req: IncomingMessage) => number | null | undefined | false;
  admit?: (req: IncomingMessage) => boolean;
}

export interface WebServerServiceLike {
  register?(route: WebServerRoute): (() => void) | void;
}

export interface GetSettingsSnapshotOptions {
  config: AgyFastDshConfig;
  activeMode: AgyFastActiveMode;
  autoSwitchedToAuto?: boolean;
  patchPath?: string;
  restartRequired?: boolean;
  pluginVersion?: string;
}

export interface SaveSettingsPatchOptions {
  currentConfig: AgyFastDshConfig;
  profilePatchPath?: string;
}

const VALID_MODES = new Set<AgyFastMode>(["mcp-auto", "auto", "mcp", "native"]);

function normalizeModeStrict(raw: unknown): AgyFastMode | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim().toLowerCase() as AgyFastMode;
  return VALID_MODES.has(trimmed) ? trimmed : undefined;
}

function formatYamlScalar(value: string | number | boolean): string {
  if (typeof value === "boolean" || typeof value === "number") {
    return String(value);
  }
  return `'${value.replace(/'/g, "''")}'`;
}

function readPatchFileSafe(patchPath: string | undefined): string {
  if (!patchPath) return "";
  try {
    return fs.readFileSync(patchPath, "utf8");
  } catch {
    return "";
  }
}

export function getSettingsSnapshot(
  options: GetSettingsSnapshotOptions,
): SettingsSnapshot {
  const { config, activeMode } = options;
  const nodeInfo = resolveSystemNodeBinary();
  const health = checkAgyFastHealth(config.serverPath);
  const discovered = health.server;
  const patchPath = resolveProfilePatchPath(
    options.patchPath || config.profilePatchPath || undefined,
  );
  const patchContent = readPatchFileSafe(patchPath);
  const officialMcpActiveInPatch = isOfficialMcpBridgeActiveInContent(patchContent);

  return {
    configuredMode: config.mode,
    mode: config.mode,
    activeMode,
    autoSwitchedToAuto: Boolean(options.autoSwitchedToAuto),
    autoWritePatch: config.autoWritePatch,
    fallbackToNativeWhenMissing: config.fallbackToNativeWhenMissing,
    autoSwitchToAutoOnDetect: config.autoSwitchToAutoOnDetect,
    mcpTimeoutMs: config.mcpTimeoutMs,
    debug: config.debug,
    injectRules: config.injectRules,
    injectSnapshot: config.injectSnapshot,
    serverPath: config.serverPath,
    detectedNodePath: nodeInfo.command || null,
    detectedNodeMajor: nodeInfo.major ?? null,
    needsElectronRunAsNode: nodeInfo.needsElectronRunAsNode,
    detectedAgyFastPath: discovered?.targetPath ?? null,
    detectedAgyFastSource: discovered?.source ?? null,
    health: {
      status: health.status,
      ok: health.ok,
      message: health.message,
      hint: health.hint,
      installUrl: health.installUrl,
    },
    patchPath: patchPath ?? null,
    officialMcpActiveInPatch,
    restartRequired: Boolean(options.restartRequired),
    pluginVersion: options.pluginVersion || DEFAULT_PLUGIN_VERSION,
  };
}

interface PatchUpdateValues {
  mode: AgyFastMode;
  autoWritePatch: boolean;
  fallbackToNativeWhenMissing: boolean;
  autoSwitchToAutoOnDetect: boolean;
  mcpTimeoutMs: number;
  debug: boolean;
  injectRules: boolean;
  injectSnapshot: boolean;
  serverPath?: string;
}

const ENTRY_START_RE = /^(\s*)-\s+(id|name):\s*['"]?agyfast4dsh['"]?\s*(?:#.*)?$/;
const TOP_LEVEL_ITEM_RE = /^-\s+/;
const CONFIG_KEY_RE = /^(\s*)config:\s*(?:#.*)?$/;

function findEntryRange(lines: string[]): { start: number; end: number; itemIndent: number } | null {
  for (let i = 0; i < lines.length; i += 1) {
    const match = ENTRY_START_RE.exec(lines[i]);
    if (!match) continue;
    const itemIndent = match[1].length;
    let end = lines.length;
    for (let j = i + 1; j < lines.length; j += 1) {
      const line = lines[j];
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const indent = line.length - line.trimStart().length;
      if (indent <= itemIndent && TOP_LEVEL_ITEM_RE.test(line.trimStart())) {
        end = j;
        break;
      }
      if (indent < itemIndent) {
        end = j;
        break;
      }
    }
    return { start: i, end, itemIndent };
  }
  return null;
}

function updateConfigBlockLines(
  blockLines: string[],
  itemIndent: number,
  updates: PatchUpdateValues,
): string[] {
  const entries: Array<[string, string | number | boolean]> = [
    ["mode", updates.mode],
    ["autoWritePatch", updates.autoWritePatch],
    ["fallbackToNativeWhenMissing", updates.fallbackToNativeWhenMissing],
    ["autoSwitchToAutoOnDetect", updates.autoSwitchToAutoOnDetect],
    ["mcpTimeoutMs", updates.mcpTimeoutMs],
    ["debug", updates.debug],
    ["injectRules", updates.injectRules],
    ["injectSnapshot", updates.injectSnapshot],
  ];
  if (updates.serverPath !== undefined) {
    entries.push(["serverPath", updates.serverPath]);
  }
  const updateMap = new Map<string, string | number | boolean>(entries);
  const propIndent = " ".repeat(itemIndent + 2);
  const childIndent = " ".repeat(itemIndent + 4);

  let configIdx = -1;
  for (let i = 1; i < blockLines.length; i += 1) {
    if (CONFIG_KEY_RE.test(blockLines[i])) {
      configIdx = i;
      break;
    }
  }

  // Case 1: Entry has no config: section yet -> append one before trailing blanks/comments.
  if (configIdx === -1) {
    let insertAt = blockLines.length;
    while (insertAt > 1 && blockLines[insertAt - 1].trim() === "") {
      insertAt -= 1;
    }
    const newLines = [
      `${propIndent}config:`,
      ...entries.map(([k, v]) => `${childIndent}${k}: ${formatYamlScalar(v)}`),
    ];
    return [
      ...blockLines.slice(0, insertAt),
      ...newLines,
      ...blockLines.slice(insertAt),
    ];
  }

  // Case 2: Update existing keys inside config:, preserving unknown keys and comments.
  const configIndent = blockLines[configIdx].length - blockLines[configIdx].trimStart().length;
  let configEnd = blockLines.length;
  let detectedChildIndent = childIndent;
  for (let i = configIdx + 1; i < blockLines.length; i += 1) {
    const line = blockLines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const indent = line.length - line.trimStart().length;
    if (indent <= configIndent) {
      configEnd = i;
      break;
    }
    if (detectedChildIndent === childIndent && indent > configIndent) {
      detectedChildIndent = " ".repeat(indent);
    }
  }

  const seen = new Set<string>();
  const out = [...blockLines];
  for (let i = configIdx + 1; i < configEnd; i += 1) {
    const line = out[i];
    const match = /^(\s*)([A-Za-z0-9_]+):\s*/.exec(line);
    if (!match) continue;
    const indent = match[1].length;
    if (indent !== detectedChildIndent.length) continue;
    const key = match[2];
    if (!updateMap.has(key)) continue;
    seen.add(key);
    out[i] = `${match[1]}${key}: ${formatYamlScalar(updateMap.get(key)!)}`;
  }

  const missing: string[] = [];
  for (const [k, v] of entries) {
    if (!seen.has(k)) {
      missing.push(`${detectedChildIndent}${k}: ${formatYamlScalar(v)}`);
    }
  }
  if (missing.length > 0) {
    let insertAt = configEnd;
    while (insertAt > configIdx + 1 && out[insertAt - 1].trim() === "") {
      insertAt -= 1;
    }
    out.splice(insertAt, 0, ...missing);
  }
  return out;
}

export function upsertAgyFastConfigInPatch(
  content: string,
  updates: PatchUpdateValues,
): string {
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const normalized = content.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const range = findEntryRange(lines);

  if (range) {
    const updatedBlock = updateConfigBlockLines(
      lines.slice(range.start, range.end),
      range.itemIndent,
      updates,
    );
    const merged = [
      ...lines.slice(0, range.start),
      ...updatedBlock,
      ...lines.slice(range.end),
    ];
    return merged.join(eol);
  }

  const trimmedEnd = normalized.replace(/\n+$/, "");
  const appended: string[] = [
    "- id: agyfast4dsh",
    "  disabled: false",
    "  config:",
    `    mode: ${formatYamlScalar(updates.mode)}`,
    `    autoWritePatch: ${formatYamlScalar(updates.autoWritePatch)}`,
    `    fallbackToNativeWhenMissing: ${formatYamlScalar(updates.fallbackToNativeWhenMissing)}`,
    `    autoSwitchToAutoOnDetect: ${formatYamlScalar(updates.autoSwitchToAutoOnDetect)}`,
    `    mcpTimeoutMs: ${formatYamlScalar(updates.mcpTimeoutMs)}`,
    `    debug: ${formatYamlScalar(updates.debug)}`,
    `    injectRules: ${formatYamlScalar(updates.injectRules)}`,
    `    injectSnapshot: ${formatYamlScalar(updates.injectSnapshot)}`,
  ];
  if (updates.serverPath !== undefined) {
    appended.push(`    serverPath: ${formatYamlScalar(updates.serverPath)}`);
  }

  const prefix = trimmedEnd ? `${trimmedEnd}\n\n` : "";
  return `${prefix}${appended.join("\n")}\n`.replace(/\n/g, eol);
}

function writePatchAtomically(patchPath: string, original: string, updated: string): void {
  const backupPath = `${patchPath}.bak-agyfast4dsh`;
  if (original && !fs.existsSync(backupPath)) {
    try {
      fs.writeFileSync(backupPath, original, "utf8");
    } catch {
      // Best-effort backup; proceed with patch update.
    }
  }
  const tmpPath = `${patchPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, updated, "utf8");
  try {
    fs.renameSync(tmpPath, patchPath);
  } catch {
    fs.writeFileSync(patchPath, updated, "utf8");
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup failure.
    }
  }
}

export function saveSettingsPatch(
  input: SettingsPatchInput,
  options: SaveSettingsPatchOptions,
): SaveSettingsResult {
  if (!input || typeof input !== "object") {
    return {
      ok: false,
      restartRequired: false,
      error: "Invalid settings payload.",
    };
  }

  if (input.mode !== undefined && normalizeModeStrict(input.mode) === undefined) {
    return {
      ok: false,
      restartRequired: false,
      error: `Invalid mode '${String(input.mode)}'. Expected one of: mcp-auto, mcp, native.`,
    };
  }

  const patchPath = resolveProfilePatchPath(
    options.profilePatchPath || options.currentConfig.profilePatchPath || undefined,
  );
  if (!patchPath) {
    return {
      ok: false,
      restartRequired: false,
      error: "Could not locate DSH profile cordis.patch.yml.",
    };
  }

  const merged = resolveConfig({
    ...options.currentConfig,
    ...(input.mode !== undefined ? { mode: input.mode } : {}),
    ...(input.autoWritePatch !== undefined ? { autoWritePatch: input.autoWritePatch } : {}),
    ...(input.fallbackToNativeWhenMissing !== undefined
      ? { fallbackToNativeWhenMissing: input.fallbackToNativeWhenMissing }
      : {}),
    ...(input.autoSwitchToAutoOnDetect !== undefined
      ? { autoSwitchToAutoOnDetect: input.autoSwitchToAutoOnDetect }
      : {}),
    ...(input.mcpTimeoutMs !== undefined ? { mcpTimeoutMs: input.mcpTimeoutMs } : {}),
    ...(input.debug !== undefined ? { debug: input.debug } : {}),
    ...(input.injectRules !== undefined ? { injectRules: input.injectRules } : {}),
    ...(input.injectSnapshot !== undefined ? { injectSnapshot: input.injectSnapshot } : {}),
    ...(input.serverPath !== undefined ? { serverPath: input.serverPath } : {}),
  });

  let original = "";
  try {
    original = fs.readFileSync(patchPath, "utf8");
  } catch (err) {
    return {
      ok: false,
      restartRequired: false,
      patchPath,
      error: `Failed to read ${path.basename(patchPath)}: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  const updated = upsertAgyFastConfigInPatch(original, {
    mode: merged.mode,
    autoWritePatch: merged.autoWritePatch,
    fallbackToNativeWhenMissing: merged.fallbackToNativeWhenMissing,
    autoSwitchToAutoOnDetect: merged.autoSwitchToAutoOnDetect,
    mcpTimeoutMs: merged.mcpTimeoutMs,
    debug: merged.debug,
    injectRules: merged.injectRules,
    injectSnapshot: merged.injectSnapshot,
    serverPath: input.serverPath !== undefined ? merged.serverPath : undefined,
  });

  try {
    if (updated !== original) {
      writePatchAtomically(patchPath, original, updated);
    }
  } catch (err) {
    return {
      ok: false,
      restartRequired: false,
      patchPath,
      error: `Failed to write ${path.basename(patchPath)}: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  let patchSync: AutoMcpPatchResult | undefined;
  if (merged.mode === "native") {
    patchSync = syncOfficialMcpPatch({
      enabled: false,
      toolCallTimeoutMs: merged.mcpTimeoutMs,
      profilePatchPath: patchPath,
    });
  } else if (merged.autoWritePatch && (merged.mode === "mcp-auto" || merged.mode === "auto")) {
    const health = checkAgyFastHealth(merged.serverPath);
    patchSync = syncOfficialMcpPatch({
      enabled: health.ok,
      server: health.server,
      toolCallTimeoutMs: merged.mcpTimeoutMs,
      profilePatchPath: patchPath,
    });
  }

  return {
    ok: true,
    restartRequired: true,
    patchPath,
    patchSync,
  };
}

export function isSameOriginLoopback(headers: IncomingMessage["headers"]): boolean {
  const host = headers.host;
  const origin = headers.origin;
  if (typeof host !== "string" || !host) return false;
  let hostUrl: URL;
  try {
    hostUrl = new URL(`http://${host}`);
  } catch {
    return false;
  }
  if (!LOOPBACK_HOSTNAMES.has(hostUrl.hostname.toLowerCase())) {
    return false;
  }
  // Same-origin browser requests always send matching Origin; allow absent Origin
  // only for local non-browser diagnostics against loopback.
  if (!origin) return true;
  if (typeof origin !== "string") return false;
  try {
    const originUrl = new URL(origin);
    return originUrl.host === hostUrl.host;
  } catch {
    return false;
  }
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error("Request body exceeds 64 KB limit."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Invalid JSON body."));
      }
    });
    req.on("error", (err) => reject(err));
  });
}

export interface RegisterSettingsRoutesOptions {
  getConfig: () => AgyFastDshConfig;
  getActiveMode: () => AgyFastActiveMode;
  getAutoSwitchedToAuto?: () => boolean;
  getConnection?: () => ConnectionServiceLike | undefined;
  profilePatchPath?: string;
  pluginVersion?: string;
}

function checkHostConnectionAdmission(
  conn: ConnectionServiceLike | undefined,
  req: IncomingMessage,
): number | null {
  if (!conn) {
    return 403;
  }
  if (typeof conn.requestRejection === "function") {
    const rejection = conn.requestRejection(req);
    return typeof rejection === "number" && rejection > 0 ? rejection : null;
  }
  if (typeof conn.admit === "function") {
    return conn.admit(req) ? null : 403;
  }
  return 403;
}

export function registerSettingsRoutes(
  webServer: WebServerServiceLike,
  options: RegisterSettingsRoutesOptions,
): () => void {
  if (typeof webServer?.register !== "function") {
    return () => {};
  }

  let pendingRestart = false;

  const dispose = webServer.register({
    kind: "exact",
    path: SETTINGS_ROUTE,
    auth: "required",
    async handler(req, res) {
      const admissionStatus = checkHostConnectionAdmission(options.getConnection?.(), req);
      if (admissionStatus !== null) {
        sendJson(res, admissionStatus, {
          ok: false,
          error: "DSH host connection admission required.",
        });
        return;
      }

      const method = (req.method || "GET").toUpperCase();
      if (method === "GET") {
        const snapshot = getSettingsSnapshot({
          config: options.getConfig(),
          activeMode: options.getActiveMode(),
          autoSwitchedToAuto: options.getAutoSwitchedToAuto?.(),
          patchPath: options.profilePatchPath,
          restartRequired: pendingRestart,
          pluginVersion: options.pluginVersion,
        });
        sendJson(res, 200, snapshot);
        return;
      }

      if (method === "POST" || method === "PUT") {
        if (!isSameOriginLoopback(req.headers)) {
          sendJson(res, 403, { ok: false, error: "Same-origin loopback request required." });
          return;
        }
        let body: unknown;
        try {
          body = await readJsonBody(req);
        } catch (err) {
          sendJson(res, 400, {
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          });
          return;
        }

        const currentConfig = options.getConfig();
        const result = saveSettingsPatch(body as SettingsPatchInput, {
          currentConfig,
          profilePatchPath: options.profilePatchPath,
        });
        if (!result.ok) {
          const status = result.error?.startsWith("Invalid") ? 400 : 500;
          sendJson(res, status, result);
          return;
        }

        if (result.restartRequired) {
          pendingRestart = true;
        }

        const nextConfig = resolveConfig({
          ...currentConfig,
          ...(body && typeof body === "object" ? (body as Record<string, unknown>) : {}),
        });
        const snapshot = getSettingsSnapshot({
          config: nextConfig,
          activeMode: options.getActiveMode(),
          autoSwitchedToAuto: options.getAutoSwitchedToAuto?.(),
          patchPath: result.patchPath || options.profilePatchPath,
          restartRequired: pendingRestart,
          pluginVersion: options.pluginVersion,
        });
        sendJson(res, 200, { ...result, snapshot });
        return;
      }

      sendJson(res, 405, { ok: false, error: `Method ${method} not allowed.` });
    },
  });

  return typeof dispose === "function" ? dispose : () => {};
}
