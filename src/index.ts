import {
  type AutoMcpPatchResult,
  OFFICIAL_MCP_TOOL_PREFIX,
  syncOfficialMcpPatch,
} from "./auto-mcp-patch.js";
import {
  type AgyFastDshConfig,
  type RawAgyFastDshConfig,
  resolveConfig,
} from "./config.js";
import { DebugLogger } from "./debug-logger.js";
import {
  buildMcpBridgeToolDefinitions,
  discoverAgyFastServer,
  StdioMcpBridgeClient,
} from "./mcp-bridge.js";
import { buildRoutingRules } from "./rules.js";
import {
  registerSettingsRoutes,
  type WebServerServiceLike,
} from "./settings-bridge.js";
import { WorkspaceSnapshotProvider } from "./snapshot-provider.js";
import {
  buildToolDefinitions,
  type DshToolExecContext,
  type DshToolsServiceLike,
  type DshWorkingDirectoryServiceLike,
  extractSessionCwdWithSource,
  registerToolsAtomically,
} from "./tools.js";

export const name = "agyfast4dsh";
export const inject = ["tools"] as const;

export interface SystemPromptServiceLike {
  section?(entry: {
    name: string;
    order?: number;
    text: string | ((assembly?: DshToolExecContext) => string);
    interpolate?: boolean;
  }): (() => void) | void;
  context?(entry: {
    name: string;
    order?: number;
    text: string | ((assembly?: DshToolExecContext) => string);
  }): (() => void) | void;
}

export interface DshPluginContext {
  tools?: DshToolsServiceLike;
  systemPrompt?: SystemPromptServiceLike;
  get?(serviceName: string): unknown;
  inject?(deps: string[], callback: (ctx: DshPluginContext) => void | (() => void)): unknown;
  effect?(factory: () => () => void): unknown;
}

function getOptionalService<T>(
  ctx: DshPluginContext,
  serviceName: string,
): T | undefined {
  try {
    if (typeof ctx.get === "function") {
      const value = ctx.get(serviceName);
      if (value !== undefined) return value as T;
    }
  } catch {
    // Cordis reflection proxy may refuse unknown lookups in strict modes.
  }
  try {
    const direct = (ctx as Record<string, unknown>)[serviceName];
    return direct as T | undefined;
  } catch {
    return undefined;
  }
}

function attachSystemPrompt(
  sp: SystemPromptServiceLike,
  config: AgyFastDshConfig,
  routingPrefix: string,
  snapshotProvider: WorkspaceSnapshotProvider,
  logger: DebugLogger,
  mode: "immediate" | "late-inject",
): Array<() => void> {
  const disposers: Array<() => void> = [];
  const attached: string[] = [];
  if (config.injectRules && typeof sp.section === "function") {
    const d = sp.section({
      name: "agyfast4dsh:routing",
      order: 112,
      text: buildRoutingRules(config.tools, routingPrefix),
      interpolate: false,
    });
    if (typeof d === "function") disposers.push(d);
    attached.push("routing");
  }
  if (config.injectSnapshot && typeof sp.context === "function") {
    const d = sp.context({
      name: "agyfast4dsh:workspace-snapshot",
      order: 113,
      text: (assembly) => {
        const session = extractSessionCwdWithSource(assembly);
        if (!session.cwd) {
          logger.log("snapshot:skip", { reason: "no-session-cwd" });
          return "";
        }
        return snapshotProvider.getSnapshotSync(session.cwd);
      },
    });
    if (typeof d === "function") disposers.push(d);
    attached.push("workspace-snapshot");
  }
  logger.log("systemPrompt:attached", { mode, entries: attached });
  return disposers;
}

export function apply(
  ctx: DshPluginContext,
  rawConfig?: RawAgyFastDshConfig,
): () => void {
  const config = resolveConfig(rawConfig);
  if (!config.enabled) {
    return () => {};
  }

  const logger = new DebugLogger({
    enabled: config.debug,
    logPath: config.debugLogPath || undefined,
  });

  const disposers: Array<() => void> = [];
  const snapshotProvider = new WorkspaceSnapshotProvider({
    maxBytes: config.snapshotMaxBytes,
    ttlMs: config.snapshotTtlMs,
    logger,
  });

  // Dynamic workingDirectory wrapper resolves late-injected service lazily at call time.
  const workingDirectory: DshWorkingDirectoryServiceLike = {
    ensure(agent, signal) {
      const svc = getOptionalService<DshWorkingDirectoryServiceLike>(ctx, "workingDirectory");
      return svc?.ensure?.(agent, signal);
    },
  };

  let activeMode: "official-mcp-client" | "mcp-bridge" | "native" = "native";
  let routingPrefix = config.toolPrefix;
  let mcpBridge: StdioMcpBridgeClient | undefined;
  let mcpServerPath: string | undefined;
  let mcpServerSource: string | undefined;
  let mcpCommand: string | undefined;
  let patchSync: AutoMcpPatchResult | undefined;

  if (config.mode === "native") {
    if (config.autoWritePatch) {
      patchSync = syncOfficialMcpPatch({
        enabled: false,
        toolCallTimeoutMs: config.mcpTimeoutMs,
        profilePatchPath: config.profilePatchPath || undefined,
      });
    }
  } else {
    const discovered = discoverAgyFastServer(config.serverPath);
    if (discovered) {
      mcpServerPath = discovered.targetPath;
      mcpServerSource = discovered.source;
      mcpCommand = discovered.command;

      if (config.autoWritePatch && (config.mode === "mcp-auto" || config.mode === "auto")) {
        patchSync = syncOfficialMcpPatch({
          enabled: true,
          server: discovered,
          toolCallTimeoutMs: config.mcpTimeoutMs,
          profilePatchPath: config.profilePatchPath || undefined,
        });
      }

      if (patchSync?.action === "unchanged" && patchSync.activeInPatch) {
        // DSH built-in @deepseek-ai/dsh-mcp-client already loaded mcp__agyfast__* on boot.
        // Do not register duplicate tools; only supply matching routing rules & snapshot.
        activeMode = "official-mcp-client";
        routingPrefix = OFFICIAL_MCP_TOOL_PREFIX;
      } else {
        // Either first-time auto-patch (takes effect after next DSH restart),
        // non-profile test environment, or explicit mode='mcp': serve seamlessly via bridge.
        activeMode = "mcp-bridge";
        mcpBridge = new StdioMcpBridgeClient({
          server: discovered,
          callTimeoutMs: config.mcpTimeoutMs,
          logger,
        });
        disposers.push(() => mcpBridge?.dispose());
      }
    } else if (config.mode === "mcp") {
      throw new Error(
        "[agyfast4dsh] mode='mcp' requires upstream agy-fast (dist/mcp-server.mjs or agy-fast-mcp), but none was found. Set config.serverPath or switch mode to 'mcp-auto' / 'native'.",
      );
    }
  }

  const tools = getOptionalService<DshToolsServiceLike>(ctx, "tools");
  const registeredToolNames: string[] = [];
  if (activeMode !== "official-mcp-client") {
    if (tools && typeof tools.register === "function") {
      const definitions =
        activeMode === "mcp-bridge" && mcpBridge
          ? buildMcpBridgeToolDefinitions(config, mcpBridge, logger, workingDirectory)
          : buildToolDefinitions(config, logger, workingDirectory);
      disposers.push(registerToolsAtomically(tools, definitions));
      for (const def of definitions) registeredToolNames.push(def.name);
    } else {
      console.warn("[agyfast4dsh] ctx.tools is unavailable; tools were not registered.");
    }
  }

  logger.log("plugin:apply", {
    node: process.version,
    execPath: process.execPath,
    electron: (process.versions as Record<string, string | undefined>).electron || null,
    platform: process.platform,
    arch: process.arch,
    processCwd: process.cwd(),
    configuredMode: config.mode,
    activeMode,
    routingPrefix,
    mcpCommand,
    mcpServerPath,
    mcpServerSource,
    mcpTimeoutMs: config.mcpTimeoutMs,
    patchSync,
    tools: registeredToolNames,
    toolPrefix: config.toolPrefix,
    injectRules: config.injectRules,
    injectSnapshot: config.injectSnapshot,
    snapshotMaxBytes: config.snapshotMaxBytes,
    snapshotTtlMs: config.snapshotTtlMs,
    maxOutputBytes: config.maxOutputBytes,
    debugLogPath: logger.logPath,
  });

  if (config.injectRules || config.injectSnapshot) {
    const sp = getOptionalService<SystemPromptServiceLike>(ctx, "systemPrompt");
    if (sp) {
      disposers.push(
        ...attachSystemPrompt(sp, config, routingPrefix, snapshotProvider, logger, "immediate"),
      );
    } else if (typeof ctx.inject === "function") {
      // Optional injection: never block tool registration if systemPrompt is absent.
      const maybeDispose = ctx.inject(["systemPrompt"], (spCtx) => {
        const lateSp = getOptionalService<SystemPromptServiceLike>(spCtx, "systemPrompt");
        if (!lateSp) return;
        const inner = attachSystemPrompt(
          lateSp,
          config,
          routingPrefix,
          snapshotProvider,
          logger,
          "late-inject",
        );
        return () => {
          for (const d of inner.splice(0).reverse()) {
            try {
              d();
            } catch {
              // Best-effort cleanup.
            }
          }
        };
      });
      if (typeof maybeDispose === "function") {
        disposers.push(maybeDispose as () => void);
      }
    }
  }

  const attachSettings = (ws: WebServerServiceLike) =>
    registerSettingsRoutes(ws, {
      getConfig: () => config,
      getActiveMode: () => activeMode,
      profilePatchPath: config.profilePatchPath || undefined,
    });

  const webServer = getOptionalService<WebServerServiceLike>(ctx, "webServer");
  if (webServer) {
    disposers.push(attachSettings(webServer));
  } else if (typeof ctx.inject === "function") {
    const maybeDispose = ctx.inject(["webServer"], (wsCtx) => {
      const lateWs = getOptionalService<WebServerServiceLike>(wsCtx, "webServer");
      if (!lateWs) return;
      return attachSettings(lateWs);
    });
    if (typeof maybeDispose === "function") {
      disposers.push(maybeDispose as () => void);
    }
  }

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    logger.log("plugin:dispose", { tools: registeredToolNames });
    snapshotProvider.clear();
    for (const d of disposers.splice(0).reverse()) {
      try {
        d();
      } catch {
        // Best-effort cleanup on unload.
      }
    }
  };

  if (typeof ctx.effect === "function") {
    ctx.effect(() => dispose);
  }
  return dispose;
}

export {
  isOfficialMcpBridgeActiveInContent,
  MCP_PATCH_MARKER_END,
  MCP_PATCH_MARKER_START,
  OFFICIAL_MCP_SERVER_NAME,
  OFFICIAL_MCP_TOOL_PREFIX,
  renderOfficialMcpPatchBlock,
  resolveProfilePatchPath,
  syncOfficialMcpPatch,
  type AutoMcpPatchResult,
} from "./auto-mcp-patch.js";
export {
  resolveConfig,
  ALL_TOOLS,
  type AgyFastMode,
  type AgyFastDshConfig,
  type RawAgyFastDshConfig,
} from "./config.js";
export { DebugLogger, resolveDefaultDebugLogPath, summarizeValue } from "./debug-logger.js";
export {
  discoverAgyFastServer,
  PLUGIN_VERSION,
  resolveDshPluginCacheDir,
  resolveSafeMcpSpawnCwd,
  resolveSystemNodeBinary,
  StdioMcpBridgeClient,
  buildMcpBridgeToolDefinitions,
} from "./mcp-bridge.js";
export { buildRoutingRules } from "./rules.js";
export {
  getSettingsSnapshot,
  isSameOriginLoopback,
  registerSettingsRoutes,
  saveSettingsPatch,
  SETTINGS_ROUTE,
  upsertAgyFastConfigInPatch,
  type AgyFastActiveMode,
  type SaveSettingsResult,
  type SettingsPatchInput,
  type SettingsSnapshot,
  type WebServerServiceLike,
} from "./settings-bridge.js";
export { WorkspaceSnapshotProvider } from "./snapshot-provider.js";
export { buildToolDefinitions, extractSessionCwd, extractSessionCwdWithSource } from "./tools.js";
