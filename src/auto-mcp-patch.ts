import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  type DiscoveredMcpServer,
  resolveDshPluginCacheDir,
  resolveSafeMcpSpawnCwd,
} from "./mcp-bridge.js";

export const MCP_PATCH_MARKER_START = "# >>> agyfast4dsh: mcp-bridge (machine written) >>>";
export const MCP_PATCH_MARKER_END = "# <<< agyfast4dsh: mcp-bridge <<<";
export const OFFICIAL_MCP_SERVER_NAME = "agyfast";
export const OFFICIAL_MCP_TOOL_PREFIX = `mcp__${OFFICIAL_MCP_SERVER_NAME}__`;

export interface AutoMcpPatchResult {
  patchPath?: string;
  action: "skipped" | "unchanged" | "written" | "disabled";
  activeInPatch: boolean;
  restartRequired: boolean;
  reason?: string;
}

function yamlSingleQuote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

export function resolveProfilePatchPath(explicitPath?: string): string | undefined {
  const envOverride = process.env.AGYFAST4DSH_PROFILE_PATCH?.trim();
  if (explicitPath?.trim()) {
    return path.resolve(explicitPath.trim());
  }
  if (envOverride) {
    return path.resolve(envOverride);
  }

  // When loaded inside a real DSH profile, process.cwd() is the profile dir
  // (e.g. ~/.dsh/profiles/desktop) which contains cordis.yml and cordis.patch.yml.
  const cwdPatch = path.join(process.cwd(), "cordis.patch.yml");
  const cwdCordis = path.join(process.cwd(), "cordis.yml");
  if (fs.existsSync(cwdPatch) && fs.existsSync(cwdCordis)) {
    return cwdPatch;
  }

  const dshHome = process.env.DSH_HOME?.trim() || path.join(os.homedir(), ".dsh");
  const desktopPatch = path.join(dshHome, "profiles", "desktop", "cordis.patch.yml");
  const desktopCordis = path.join(dshHome, "profiles", "desktop", "cordis.yml");
  if (fs.existsSync(desktopPatch) && fs.existsSync(desktopCordis)) {
    return desktopPatch;
  }

  return undefined;
}

export function renderOfficialMcpPatchBlock(options: {
  enabled: boolean;
  server?: DiscoveredMcpServer;
  toolCallTimeoutMs: number;
  cacheDir?: string;
  spawnCwd?: string;
}): string {
  if (!options.enabled || !options.server) {
    return [
      MCP_PATCH_MARKER_START,
      "# Managed by agyfast4dsh (disabled because native mode is active).",
      "- id: agyfast-mcp-bridge",
      "  disabled: true",
      MCP_PATCH_MARKER_END,
    ].join("\n");
  }

  const cacheDir = options.cacheDir || resolveDshPluginCacheDir();
  const spawnCwd = options.spawnCwd || resolveSafeMcpSpawnCwd();
  const lines = [
    MCP_PATCH_MARKER_START,
    "# Managed by agyfast4dsh: connects DSH built-in @deepseek-ai/dsh-mcp-client to local agy-fast.",
    "- id: agyfast-mcp-bridge",
    "  disabled: false",
    "  config:",
    `    serverName: ${OFFICIAL_MCP_SERVER_NAME}`,
    "    transport: stdio",
    `    command: ${yamlSingleQuote(options.server.command)}`,
  ];

  if (options.server.args.length > 0) {
    lines.push("    args:");
    for (const arg of options.server.args) {
      lines.push(`      - ${yamlSingleQuote(arg)}`);
    }
  } else {
    lines.push("    args: []");
  }

  lines.push(
    `    cwd: ${yamlSingleQuote(spawnCwd)}`,
    `    toolCallTimeoutMs: ${options.toolCallTimeoutMs}`,
    "    startupTimeoutMs: 30000",
    "    failOnStartupError: false",
    "    reconnect:",
    "      enabled: true",
    "      initialDelayMs: 500",
    "      maxDelayMs: 30000",
    "      maxAttempts: 10",
    "    env:",
    `      AGY_FAST_CACHE_DIR: ${yamlSingleQuote(cacheDir)}`,
  );

  if (options.server.needsElectronRunAsNode) {
    lines.push("      ELECTRON_RUN_AS_NODE: '1'");
  }

  lines.push(MCP_PATCH_MARKER_END);
  return lines.join("\n");
}

function extractMarkerRange(content: string): { start: number; end: number; block: string } | null {
  const start = content.indexOf(MCP_PATCH_MARKER_START);
  if (start === -1) return null;
  const endMarkerIdx = content.indexOf(MCP_PATCH_MARKER_END, start);
  if (endMarkerIdx === -1) return null;
  const end = endMarkerIdx + MCP_PATCH_MARKER_END.length;
  return { start, end, block: content.slice(start, end) };
}

export function isOfficialMcpBridgeActiveInContent(content: string): boolean {
  const range = extractMarkerRange(content);
  if (!range) return false;
  return /^\s*disabled:\s*false\b/m.test(range.block);
}

export function syncOfficialMcpPatch(options: {
  enabled: boolean;
  server?: DiscoveredMcpServer;
  toolCallTimeoutMs: number;
  profilePatchPath?: string;
  cacheDir?: string;
  spawnCwd?: string;
}): AutoMcpPatchResult {
  const patchPath = resolveProfilePatchPath(options.profilePatchPath);
  if (!patchPath) {
    return {
      action: "skipped",
      activeInPatch: false,
      restartRequired: false,
      reason: "no-dsh-profile-patch",
    };
  }

  let existing = "";
  try {
    existing = fs.readFileSync(patchPath, "utf8");
  } catch (err) {
    return {
      patchPath,
      action: "skipped",
      activeInPatch: false,
      restartRequired: false,
      reason: err instanceof Error ? err.message : String(err),
    };
  }

  const eol = existing.includes("\r\n") ? "\r\n" : "\n";
  const currentRange = extractMarkerRange(existing);
  const wasActive = isOfficialMcpBridgeActiveInContent(existing);

  if (!options.enabled) {
    if (!currentRange || !wasActive) {
      return {
        patchPath,
        action: "unchanged",
        activeInPatch: false,
        restartRequired: false,
      };
    }
    const disabledBlock = renderOfficialMcpPatchBlock({
      enabled: false,
      toolCallTimeoutMs: options.toolCallTimeoutMs,
    }).replace(/\r?\n/g, eol);

    const updated =
      existing.slice(0, currentRange.start) + disabledBlock + existing.slice(currentRange.end);
    writeWithOnceBackup(patchPath, existing, updated);
    return {
      patchPath,
      action: "disabled",
      activeInPatch: false,
      restartRequired: true,
    };
  }

  if (!options.server) {
    return {
      patchPath,
      action: "skipped",
      activeInPatch: wasActive,
      restartRequired: false,
      reason: "server-not-found",
    };
  }

  const desiredBlock = renderOfficialMcpPatchBlock({
    enabled: true,
    server: options.server,
    toolCallTimeoutMs: options.toolCallTimeoutMs,
    cacheDir: options.cacheDir,
    spawnCwd: options.spawnCwd,
  }).replace(/\r?\n/g, eol);

  if (currentRange && currentRange.block === desiredBlock) {
    return {
      patchPath,
      action: "unchanged",
      activeInPatch: true,
      restartRequired: false,
    };
  }

  let updated: string;
  if (currentRange) {
    updated =
      existing.slice(0, currentRange.start) + desiredBlock + existing.slice(currentRange.end);
  } else {
    const trimmedEnd = existing.replace(/[\r\n]+$/, "");
    updated = `${trimmedEnd}${eol}${eol}${desiredBlock}${eol}`;
  }

  writeWithOnceBackup(patchPath, existing, updated);
  return {
    patchPath,
    action: "written",
    activeInPatch: true,
    restartRequired: true,
  };
}

function writeWithOnceBackup(patchPath: string, original: string, updated: string): void {
  const backupPath = `${patchPath}.bak-agyfast4dsh`;
  if (!fs.existsSync(backupPath)) {
    try {
      fs.writeFileSync(backupPath, original, "utf8");
    } catch {
      // Best-effort backup; proceed with patch write.
    }
  }
  fs.writeFileSync(patchPath, updated, "utf8");
}
