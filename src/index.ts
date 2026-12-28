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
  AGY_FAST_INSTALL_URL,
  type AgyFastHealthReport,
  buildMcpBridgeToolDefinitions,
  checkAgyFastHealth,
  discoverAgyFastServer,
  StdioMcpBridgeClient,
} from "./mcp-bridge.js";
import { buildRoutingRules } from "./rules.js";
import {
  type AgyFastActiveMode,
  type ConnectionServiceLike,
  registerSettingsRoutes,
  saveSettingsPatch,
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

  const health: AgyFastHealthReport = checkAgyFastHealth(config.serverPath);

  let effectiveMode = config.mode;
  let autoSwitchedToAuto = false;
  let activeMode: AgyFastActiveMode = "off";
  let routingPrefix = config.toolPrefix;
  let mcpBridge: StdioMcpBridgeClient | undefined;
  let mcpServerPath: string | undefined;
  let mcpServerSource: string | undefined;
  let mcpCommand: string | undefined;
  let patchSync: AutoMcpPatchResult | undefined;

  // On every startup, if local agy-fast is detected and healthy while in native mode
  // (and autoSwitchToAutoOnDetect is enabled), automatically switch to mcp-auto.
  if (config.mode === "native" && config.autoSwitchToAutoOnDetect && health.ok) {
    effectiveMode = "mcp-auto";
    autoSwitchedToAuto = true;
    if (config.autoWritePatch) {
      const autoSwitchSave = saveSettingsPatch(
        { mode: "mcp-auto" },
        {
          currentConfig: config,
          profilePatchPath: config.profilePatchPath || undefined,
        },
      );
      patchSync = autoSwitchSave.patchSync;
    }
  }

  const effectiveConfig: AgyFastDshConfig =
    effectiveMode === config.mode ? config : { ...config, mode: effectiveMode };

  if (effectiveMode === "native") {
    activeMode = "native";
    if (config.autoWritePatch) {
      patchSync = syncOfficialMcpPatch({
        enabled: false,
        toolCallTimeoutMs: config.mcpTimeoutMs,
        profilePatchPath: config.profilePatchPath || undefined,
      });
    }
    if (!health.ok) {
      logger.log("health:notice", {
        status: health.status,
        message: health.message,
        hint: health.hint,
        runningNativeBeta: true,
      });
    }
  } else if (effectiveMode === "mcp") {
    if (health.ok && health.server) {
      mcpServerPath = health.server.targetPath;
      mcpServerSource = health.server.source;
      mcpCommand = health.server.command;
      activeMode = "mcp-bridge";
      mcpBridge = new StdioMcpBridgeClient({
        server: health.server,
        callTimeoutMs: config.mcpTimeoutMs,
        logger,
      });
      disposers.push(() => mcpBridge?.dispose());
    } else {
      throw new Error(`[agyfast4dsh] mode='mcp' failed: ${health.message} ${health.hint}`);
    }
  } else {
    // Default mode: 'mcp-auto' (and legacy alias 'auto')
    if (health.ok && health.server) {
      mcpServerPath = health.server.targetPath;
      mcpServerSource = health.server.source;
      mcpCommand = health.server.command;

      if (config.autoWritePatch && !patchSync) {
        patchSync = syncOfficialMcpPatch({
          enabled: true,
          server: health.server,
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
        // First-time auto-patch (takes effect after next DSH restart) or non-profile env:
        // serve seamlessly via built-in bridge until restart.
        activeMode = "mcp-bridge";
        mcpBridge = new StdioMcpBridgeClient({
          server: health.server,
          callTimeoutMs: config.mcpTimeoutMs,
          logger,
        });
        disposers.push(() => mcpBridge?.dispose());
      }
    } else {
      // agy-fast is missing or unhealthy: disable official MCP block to avoid broken boot.
      if (config.autoWritePatch) {
        patchSync = syncOfficialMcpPatch({
          enabled: false,
          toolCallTimeoutMs: config.mcpTimeoutMs,
          profilePatchPath: config.profilePatchPath || undefined,
        });
      }
      if (config.fallbackToNativeWhenMissing) {
        activeMode = "native";
        console.warn(
          `[agyfast4dsh] ${health.message} Falling back to Beta (native) mode because fallbackToNativeWhenMissing=true.`,
        );
      } else {
        activeMode = "off";
        console.warn(
          `[agyfast4dsh] ${health.message} Plugin is currently OFF. ${health.hint} (Install: ${AGY_FAST_INSTALL_URL})`,
        );
      }
      logger.log("health:warning", {
        status: health.status,
        message: health.message,
        hint: health.hint,
        activeMode,
        fallbackToNativeWhenMissing: config.fallbackToNativeWhenMissing,
      });
    }
  }

  const tools = getOptionalService<DshToolsServiceLike>(ctx, "tools");
  const registeredToolNames: string[] = [];
  if (activeMode === "mcp-bridge" || activeMode === "native") {
    if (tools && typeof tools.register === "function") {
      const definitions =
        activeMode === "mcp-bridge" && mcpBridge
          ? buildMcpBridgeToolDefinitions(effectiveConfig, mcpBridge, logger, workingDirectory)
          : buildToolDefinitions(effectiveConfig, logger, workingDirectory);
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
    effectiveMode,
    autoSwitchedToAuto,
    activeMode,
    healthStatus: health.status,
    healthMessage: health.message,
    fallbackToNativeWhenMissing: config.fallbackToNativeWhenMissing,
    autoSwitchToAutoOnDetect: config.autoSwitchToAutoOnDetect,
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

  if (activeMode !== "off" && (config.injectRules || config.injectSnapshot)) {
    const sp = getOptionalService<SystemPromptServiceLike>(ctx, "systemPrompt");
    if (sp) {
      disposers.push(
        ...attachSystemPrompt(
          sp,
          effectiveConfig,
          routingPrefix,
          snapshotProvider,
          logger,
          "immediate",
        ),
      );
    } else if (typeof ctx.inject === "function") {
      // Optional injection: never block tool registration if systemPrompt is absent.
      const maybeDispose = ctx.inject(["systemPrompt"], (spCtx) => {
        const lateSp = getOptionalService<SystemPromptServiceLike>(spCtx, "systemPrompt");
        if (!lateSp) return;
        const inner = attachSystemPrompt(
          lateSp,
          effectiveConfig,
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

  const attachSettings = (ws: WebServerServiceLike, scopeCtx: DshPluginContext = ctx) =>
    registerSettingsRoutes(ws, {
      getConfig: () => effectiveConfig,
      getActiveMode: () => activeMode,
      getAutoSwitchedToAuto: () => autoSwitchedToAuto,
      getConnection: () =>
        getOptionalService<ConnectionServiceLike>(scopeCtx, "connection") ??
        getOptionalService<ConnectionServiceLike>(ctx, "connection"),
      profilePatchPath: config.profilePatchPath || undefined,
    });

  const webServer = getOptionalService<WebServerServiceLike>(ctx, "webServer");
  if (webServer) {
    disposers.push(attachSettings(webServer, ctx));
  } else if (typeof ctx.inject === "function") {
    const maybeDispose = ctx.inject(["webServer"], (wsCtx) => {
      const lateWs = getOptionalService<WebServerServiceLike>(wsCtx, "webServer");
      if (!lateWs) return;
      return attachSettings(lateWs, wsCtx);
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
  AGY_FAST_INSTALL_URL,
  checkAgyFastHealth,
  discoverAgyFastServer,
  PLUGIN_VERSION,
  resolveDshPluginCacheDir,
  resolveSafeMcpSpawnCwd,
  resolveSystemNodeBinary,
  StdioMcpBridgeClient,
  buildMcpBridgeToolDefinitions,
  type AgyFastHealthReport,
  type AgyFastHealthStatus,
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
  type ConnectionServiceLike,
  type SaveSettingsResult,
  type SettingsPatchInput,
  type SettingsSnapshot,
  type WebServerServiceLike,
} from "./settings-bridge.js";
export { WorkspaceSnapshotProvider } from "./snapshot-provider.js";
export { buildToolDefinitions, extractSessionCwd, extractSessionCwdWithSource } from "./tools.js";
