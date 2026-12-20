import { execFileSync, spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { type AgyFastDshConfig, type AgyFastToolName, toolNameFor } from "./config.js";
import { type DebugLogger } from "./debug-logger.js";
import {
  buildToolDefinitions,
  type DshToolDefinition,
  type DshWorkingDirectoryServiceLike,
  wrapExecution,
} from "./tools.js";

export const PLUGIN_VERSION = "0.1.0-beta.3";

export interface DiscoveredMcpServer {
  command: string;
  args: string[];
  targetPath: string;
  source: string;
  nodeMajor?: number;
  needsElectronRunAsNode?: boolean;
}

interface PendingRpc {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
  method: string;
}

function isScriptFile(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  return lower.endsWith(".mjs") || lower.endsWith(".js") || lower.endsWith(".cjs");
}

function findExecutableOnPath(binName: string): string | undefined {
  const rawPath = process.env.PATH || "";
  if (!rawPath) return undefined;
  const exts =
    process.platform === "win32" ? [".cmd", ".exe", ".bat", ".mjs", ".js", ""] : [""];
  for (const dir of rawPath.split(path.delimiter)) {
    const trimmed = dir.trim();
    if (!trimmed) continue;
    for (const ext of exts) {
      const candidate = path.join(trimmed, `${binName}${ext}`);
      try {
        if (fs.statSync(candidate).isFile()) {
          return candidate;
        }
      } catch {
        // Ignore inaccessible entries on PATH.
      }
    }
  }
  return undefined;
}

function isWindowsBatchScript(filePath: string): boolean {
  if (process.platform !== "win32") return false;
  const lower = filePath.toLowerCase();
  return lower.endsWith(".cmd") || lower.endsWith(".bat");
}

function probeNodeMajor(nodeBin: string): number | undefined {
  try {
    const out = execFileSync(nodeBin, ["-v"], {
      timeout: 3000,
      windowsHide: true,
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString("utf8")
      .trim();
    const match = /^v?(\d+)\./.exec(out);
    return match ? Number(match[1]) : undefined;
  } catch {
    return undefined;
  }
}

export function resolveSystemNodeBinary(): {
  command: string;
  major?: number;
  needsElectronRunAsNode: boolean;
} {
  // Prefer a standalone system node >= 20 so Electron hosts (DeepSeek Harness.exe)
  // never spawn a second GUI app instance when launching mcp-server.mjs.
  const isElectron = Boolean((process.versions as Record<string, string | undefined>).electron);
  const candidates: string[] = [];
  const onPath = findExecutableOnPath("node");
  if (onPath && !isWindowsBatchScript(onPath)) {
    candidates.push(onPath);
  }
  if (process.platform === "win32") {
    candidates.push("C:\\Program Files\\nodejs\\node.exe");
  }
  if (!isElectron && process.execPath) {
    candidates.push(process.execPath);
  }

  for (const cand of candidates) {
    try {
      if (!fs.statSync(cand).isFile()) continue;
      const major = probeNodeMajor(cand);
      if (major !== undefined && major >= 20) {
        return { command: cand, major, needsElectronRunAsNode: false };
      }
    } catch {
      // Ignore invalid candidates.
    }
  }

  // Fallback to current runtime; if running inside Electron, require ELECTRON_RUN_AS_NODE=1.
  const currentMajor = Number.parseInt(process.versions.node.split(".")[0] || "0", 10) || undefined;
  return {
    command: process.execPath,
    major: currentMajor,
    needsElectronRunAsNode: isElectron,
  };
}

export const AGY_FAST_INSTALL_URL = "https://github.com/INK-Q/agy-fast";

export type AgyFastHealthStatus = "ok" | "missing" | "unhealthy";

export interface AgyFastHealthReport {
  status: AgyFastHealthStatus;
  ok: boolean;
  server?: DiscoveredMcpServer;
  message: string;
  hint: string;
  installUrl: string;
}

export function discoverAgyFastServer(
  explicitPath?: string,
): DiscoveredMcpServer | undefined {
  const disableDefault = process.env.AGYFAST4DSH_DISABLE_DEFAULT_DISCOVERY === "1";
  const candidates: Array<{ pathValue: string; source: string }> = [];
  if (explicitPath && explicitPath.trim()) {
    candidates.push({ pathValue: explicitPath.trim(), source: "config.serverPath" });
  }
  if (!disableDefault && process.env.AGY_FAST_SERVER_PATH?.trim()) {
    candidates.push({
      pathValue: process.env.AGY_FAST_SERVER_PATH.trim(),
      source: "env.AGY_FAST_SERVER_PATH",
    });
  }

  const home = os.homedir();
  if (!disableDefault && home) {
    candidates.push(
      {
        pathValue: path.join(home, ".gemini", "config", "plugins", "agy-fast", "dist", "mcp-server.mjs"),
        source: "default.gemini-config",
      },
      {
        pathValue: path.join(home, ".gemini", "antigravity", "plugins", "agy-fast", "dist", "mcp-server.mjs"),
        source: "default.gemini-antigravity",
      },
    );
  }

  let cachedNode: ReturnType<typeof resolveSystemNodeBinary> | undefined;
  const getNode = () => (cachedNode ??= resolveSystemNodeBinary());

  for (const cand of candidates) {
    try {
      const resolved = path.resolve(cand.pathValue);
      if (fs.statSync(resolved).isFile()) {
        if (isScriptFile(resolved)) {
          const nodeInfo = getNode();
          return {
            command: nodeInfo.command,
            args: [resolved],
            targetPath: resolved,
            source: cand.source,
            nodeMajor: nodeInfo.major,
            needsElectronRunAsNode: nodeInfo.needsElectronRunAsNode,
          };
        }
        return {
          command: resolved,
          args: [],
          targetPath: resolved,
          source: cand.source,
        };
      }
    } catch {
      // Candidate not found.
    }
  }

  if (!disableDefault) {
    const onPath = findExecutableOnPath("agy-fast-mcp");
    if (onPath) {
      if (isScriptFile(onPath)) {
        const nodeInfo = getNode();
        return {
          command: nodeInfo.command,
          args: [onPath],
          targetPath: onPath,
          source: "PATH.agy-fast-mcp",
          nodeMajor: nodeInfo.major,
          needsElectronRunAsNode: nodeInfo.needsElectronRunAsNode,
        };
      }
      return {
        command: onPath,
        args: [],
        targetPath: onPath,
        source: "PATH.agy-fast-mcp",
      };
    }
  }

  return undefined;
}

export function checkAgyFastHealth(explicitPath?: string): AgyFastHealthReport {
  const trimmedExplicit = explicitPath?.trim() || "";
  if (trimmedExplicit) {
    const resolvedExplicit = path.resolve(trimmedExplicit);
    try {
      const st = fs.statSync(resolvedExplicit);
      if (!st.isFile()) {
        return {
          status: "unhealthy",
          ok: false,
          message: `Configured agy-fast serverPath is not a file: ${resolvedExplicit}`,
          hint: "Check config.serverPath or reinstall agy-fast, or switch to Beta (native) mode.",
          installUrl: AGY_FAST_INSTALL_URL,
        };
      }
    } catch {
      return {
        status: "unhealthy",
        ok: false,
        message: `Configured agy-fast serverPath does not exist or is unreadable: ${resolvedExplicit}`,
        hint: "Fix config.serverPath, install agy-fast, or switch to Beta (native) mode.",
        installUrl: AGY_FAST_INSTALL_URL,
      };
    }
  }

  const server = discoverAgyFastServer(trimmedExplicit || undefined);
  if (!server) {
    return {
      status: "missing",
      ok: false,
      message: "Local agy-fast installation was not detected.",
      hint: `Install INK-Q/agy-fast (${AGY_FAST_INSTALL_URL}) for default auto-MCP mode, or switch manually to Beta (native) mode in Settings.`,
      installUrl: AGY_FAST_INSTALL_URL,
    };
  }

  // Verify the discovered server file is readable and non-empty.
  try {
    const st = fs.statSync(server.targetPath);
    if (!st.isFile() || st.size === 0) {
      return {
        status: "unhealthy",
        ok: false,
        server,
        message: `Detected agy-fast file is empty or corrupted: ${server.targetPath}`,
        hint: `Reinstall INK-Q/agy-fast (${AGY_FAST_INSTALL_URL}) or switch to Beta (native) mode.`,
        installUrl: AGY_FAST_INSTALL_URL,
      };
    }
    fs.accessSync(server.targetPath, fs.constants.R_OK);
  } catch (err) {
    return {
      status: "unhealthy",
      ok: false,
      server,
      message: `Detected agy-fast file cannot be read (${err instanceof Error ? err.message : String(err)}): ${server.targetPath}`,
      hint: `Check file permissions or reinstall INK-Q/agy-fast (${AGY_FAST_INSTALL_URL}).`,
      installUrl: AGY_FAST_INSTALL_URL,
    };
  }

  // Verify Node >= 20 for script-based MCP server launches.
  if (isScriptFile(server.targetPath)) {
    if (server.nodeMajor !== undefined && server.nodeMajor < 20) {
      return {
        status: "unhealthy",
        ok: false,
        server,
        message: `Node.js >= 20 is required to run agy-fast (found v${server.nodeMajor} at ${server.command}).`,
        hint: "Upgrade Node.js to >= 20, or switch to Beta (native) mode.",
        installUrl: AGY_FAST_INSTALL_URL,
      };
    }
    try {
      if (!fs.statSync(server.command).isFile()) {
        return {
          status: "unhealthy",
          ok: false,
          server,
          message: `Node runtime binary not found: ${server.command}`,
          hint: "Install Node.js >= 20 or switch to Beta (native) mode.",
          installUrl: AGY_FAST_INSTALL_URL,
        };
      }
    } catch {
      return {
        status: "unhealthy",
        ok: false,
        server,
        message: `Node runtime binary is inaccessible: ${server.command}`,
        hint: "Install Node.js >= 20 or switch to Beta (native) mode.",
        installUrl: AGY_FAST_INSTALL_URL,
      };
    }
  }

  return {
    status: "ok",
    ok: true,
    server,
    message: `Local agy-fast detected (${server.source}).`,
    hint: "",
    installUrl: AGY_FAST_INSTALL_URL,
  };
}

export function resolveSafeMcpSpawnCwd(): string {
  const candidates = [os.tmpdir(), process.cwd(), os.homedir()];
  for (const dir of candidates) {
    if (!dir) continue;
    // Avoid Windows UNC paths (\\server\share) which cmd/node child_process can reject as cwd.
    if (process.platform === "win32" && dir.startsWith("\\\\")) continue;
    try {
      if (fs.statSync(dir).isDirectory()) {
        return dir;
      }
    } catch {
      // Try next candidate.
    }
  }
  return process.cwd();
}

export function resolveDshPluginCacheDir(): string {
  const dshHome = process.env.DSH_HOME?.trim() || path.join(os.homedir(), ".dsh");
  return path.join(dshHome, "cache", "agyfast4dsh");
}

export class StdioMcpBridgeClient {
  private readonly server: DiscoveredMcpServer;
  private readonly callTimeoutMs: number;
  private readonly startupTimeoutMs: number;
  private readonly logger?: DebugLogger;

  private child: ChildProcessWithoutNullStreams | null = null;
  private initPromise: Promise<void> | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingRpc>();
  private buffer = Buffer.alloc(0);
  private disposed = false;

  constructor(options: {
    server: DiscoveredMcpServer;
    callTimeoutMs: number;
    startupTimeoutMs?: number;
    logger?: DebugLogger;
  }) {
    this.server = options.server;
    this.callTimeoutMs = options.callTimeoutMs;
    this.startupTimeoutMs = options.startupTimeoutMs ?? 30_000;
    this.logger = options.logger;
  }

  private ensureStarted(): Promise<void> {
    if (this.disposed) {
      return Promise.reject(new Error("MCP bridge has been disposed."));
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = (async () => {
      const cacheDir = resolveDshPluginCacheDir();
      fs.mkdirSync(cacheDir, { recursive: true });

      const spawnCwd = resolveSafeMcpSpawnCwd();
      const childEnv: NodeJS.ProcessEnv = {
        ...process.env,
        AGY_FAST_CACHE_DIR: cacheDir,
      };
      if (this.server.needsElectronRunAsNode) {
        childEnv.ELECTRON_RUN_AS_NODE = "1";
      }

      const child = spawn(this.server.command, this.server.args, {
        cwd: spawnCwd,
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
        shell: isWindowsBatchScript(this.server.command),
        env: childEnv,
      });

      this.child = child;
      this.buffer = Buffer.alloc(0);

      child.stdin.on("error", (err) => {
        this.logger?.log("mcp:stdin-error", { error: err.message });
      });

      child.stdout.on("data", (chunk: Buffer) => {
        this.onStdoutData(chunk);
      });

      child.stderr.on("data", (chunk: Buffer) => {
        const msg = chunk.toString("utf8").trim();
        if (msg) {
          this.logger?.log("mcp:stderr", { message: msg.slice(0, 500) });
        }
      });

      child.on("exit", (code, signal) => {
        this.logger?.log("mcp:exit", { code, signal });
        this.resetConnection(
          new Error(`agy-fast MCP server exited unexpectedly (code=${code}, signal=${signal}).`),
        );
      });

      child.on("error", (err) => {
        this.logger?.log("mcp:error", { error: err.message });
        this.resetConnection(err);
      });

      await this.sendRequest(
        "initialize",
        {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "agyfast4dsh", version: PLUGIN_VERSION },
        },
        this.startupTimeoutMs,
      );

      this.sendNotification("notifications/initialized", {});
      this.logger?.log("mcp:ready", {
        server: this.server.targetPath,
        source: this.server.source,
        spawnCwd,
        cacheDir,
        callTimeoutMs: this.callTimeoutMs,
      });
    })().catch((err) => {
      this.resetConnection(err instanceof Error ? err : new Error(String(err)));
      throw err;
    });

    return this.initPromise;
  }

  private resetConnection(reason: Error): void {
    this.initPromise = null;
    const oldChild = this.child;
    this.child = null;
    if (oldChild && !oldChild.killed) {
      try {
        oldChild.kill();
      } catch {
        // Ignore kill error during cleanup.
      }
    }
    for (const [id, entry] of this.pending.entries()) {
      clearTimeout(entry.timer);
      this.pending.delete(id);
      entry.reject(reason);
    }
  }

  private sendNotification(method: string, params: Record<string, unknown>): void {
    if (!this.child || this.child.stdin.destroyed) return;
    const payload = JSON.stringify({ jsonrpc: "2.0", method, params });
    this.child.stdin.write(`${payload}\n`);
  }

  private sendRequest(
    method: string,
    params: Record<string, unknown>,
    timeoutMs: number,
    signal?: AbortSignal,
  ): Promise<unknown> {
    if (!this.child || this.child.stdin.destroyed) {
      return Promise.reject(new Error("MCP server process is not running."));
    }
    if (signal?.aborted) {
      return Promise.reject(new Error("Tool call aborted before sending MCP request."));
    }

    const id = this.nextId++;
    const payload = JSON.stringify({ jsonrpc: "2.0", id, method, params });

    return new Promise((resolve, reject) => {
      let detachSignal: (() => void) | null = null;
      const cleanup = () => {
        detachSignal?.();
      };

      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.sendNotification("notifications/cancelled", {
          requestId: id,
          reason: `Timed out after ${timeoutMs}ms.`,
        });
        cleanup();
        reject(new Error(`MCP request '${method}' timed out after ${timeoutMs}ms.`));
      }, timeoutMs);

      if (signal) {
        const onAbort = () => {
          const entry = this.pending.get(id);
          if (!entry) return;
          clearTimeout(entry.timer);
          this.pending.delete(id);
          this.sendNotification("notifications/cancelled", {
            requestId: id,
            reason: "Aborted by DSH host signal.",
          });
          cleanup();
          reject(new Error("Tool call aborted during MCP execution."));
        };
        signal.addEventListener("abort", onAbort, { once: true });
        detachSignal = () => signal.removeEventListener("abort", onAbort);
      }

      this.pending.set(id, {
        method,
        timer,
        resolve: (v) => {
          cleanup();
          resolve(v);
        },
        reject: (err) => {
          cleanup();
          reject(err);
        },
      });

      this.child?.stdin.write(`${payload}\n`, (err) => {
        if (err) {
          const entry = this.pending.get(id);
          if (entry) {
            clearTimeout(entry.timer);
            this.pending.delete(id);
            cleanup();
            reject(err);
          }
        }
      });
    });
  }

  private onStdoutData(chunk: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length > 0) {
      // Support Content-Length framed messages if a server emits them.
      if (this.buffer.subarray(0, 15).toString("ascii").toLowerCase().startsWith("content-length:")) {
        const headerEnd = this.buffer.indexOf("\r\n\r\n");
        if (headerEnd === -1) return;
        const headerText = this.buffer.subarray(0, headerEnd).toString("ascii");
        const match = /content-length:\s*(\d+)/i.exec(headerText);
        if (!match) {
          this.buffer = this.buffer.subarray(headerEnd + 4);
          continue;
        }
        const bodyLen = Number(match[1]);
        const totalLen = headerEnd + 4 + bodyLen;
        if (this.buffer.length < totalLen) return;
        const body = this.buffer.subarray(headerEnd + 4, totalLen).toString("utf8");
        this.buffer = this.buffer.subarray(totalLen);
        this.handleMessageLine(body);
        continue;
      }

      // Standard NDJSON line framing.
      const nlIdx = this.buffer.indexOf(0x0a);
      if (nlIdx === -1) return;
      const line = this.buffer.subarray(0, nlIdx).toString("utf8").trim();
      this.buffer = this.buffer.subarray(nlIdx + 1);
      if (line) {
        this.handleMessageLine(line);
      }
    }
  }

  private sendResponse(payload: Record<string, unknown>): void {
    if (!this.child || this.child.stdin.destroyed) return;
    this.child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...payload })}\n`);
  }

  private handleMessageLine(line: string): void {
    let msg: {
      id?: unknown;
      method?: unknown;
      result?: unknown;
      error?: { message?: string; code?: number };
    };
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    // Server-initiated request or notification: never collide with client pending IDs.
    if (typeof msg.method === "string") {
      if (msg.id !== undefined && msg.id !== null) {
        if (msg.method === "ping") {
          this.sendResponse({ id: msg.id, result: {} });
        } else {
          this.sendResponse({
            id: msg.id,
            error: { code: -32601, message: `Method not supported: ${msg.method}` },
          });
        }
      }
      return;
    }
    if (typeof msg.id !== "number") return;
    const entry = this.pending.get(msg.id);
    if (!entry) return;
    clearTimeout(entry.timer);
    this.pending.delete(msg.id);
    if (msg.error) {
      entry.reject(
        new Error(msg.error.message || `MCP error (code ${String(msg.error.code ?? "unknown")})`),
      );
      return;
    }
    entry.resolve(msg.result);
  }

  async callTool(
    toolName: AgyFastToolName,
    args: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<{ text: string; isError: boolean }> {
    await this.ensureStarted();
    const result = (await this.sendRequest(
      "tools/call",
      {
        name: toolName,
        arguments: args,
      },
      this.callTimeoutMs,
      signal,
    )) as
      | {
          content?: Array<{ type?: string; text?: string }>;
          isError?: boolean;
        }
      | undefined;

    const text = Array.isArray(result?.content)
      ? result.content
          .filter((item) => item && typeof item.text === "string")
          .map((item) => item.text as string)
          .join("\n")
      : typeof result === "string"
        ? result
        : JSON.stringify(result ?? {});

    return {
      text,
      isError: Boolean(result?.isError),
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resetConnection(new Error("MCP bridge disposed."));
  }
}

export function buildMcpBridgeToolDefinitions(
  config: AgyFastDshConfig,
  bridge: StdioMcpBridgeClient,
  logger?: DebugLogger,
  workingDirectory?: DshWorkingDirectoryServiceLike,
): DshToolDefinition[] {
  // Reuse exact parameter schemas, descriptions, and isConcurrencySafe flags from native definitions,
  // but route execute() through the stdio MCP bridge with dynamic cwd and error normalization.
  const nativeDefs = buildToolDefinitions(config, logger, workingDirectory);
  const nameToBase = new Map<string, AgyFastToolName>();
  for (const base of config.tools) {
    nameToBase.set(toolNameFor(base, config.toolPrefix), base);
  }

  return nativeDefs.map((def) => {
    const baseName = nameToBase.get(def.name)!;
    return {
      ...def,
      execute: (args, exec) =>
        wrapExecution(
          def.name,
          logger,
          exec,
          args,
          (cwd, signal) => bridge.callTool(baseName, { ...args, cwd }, signal),
          workingDirectory,
        ),
    };
  });
}
