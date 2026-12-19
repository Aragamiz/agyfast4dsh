import { promises as fs } from "node:fs";
import path from "node:path";
import type { DebugLogger } from "./debug-logger.js";
import { buildWorkspaceSnapshot } from "./utils/snapshot.js";

export interface SnapshotProviderOptions {
  maxBytes: number;
  ttlMs: number;
  gitTimeoutMs?: number;
  maxEntries?: number;
  now?: () => number;
  logger?: DebugLogger;
}

interface CacheEntry {
  text: string;
  expiresAt: number;
}

export class WorkspaceSnapshotProvider {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly inFlight = new Map<string, Promise<string>>();
  private readonly maxBytes: number;
  private readonly ttlMs: number;
  private readonly gitTimeoutMs: number;
  private readonly maxEntries: number;
  private readonly now: () => number;
  private readonly logger?: DebugLogger;

  constructor(options: SnapshotProviderOptions) {
    this.maxBytes = options.maxBytes;
    this.ttlMs = options.ttlMs;
    this.gitTimeoutMs = options.gitTimeoutMs ?? 800;
    this.maxEntries = options.maxEntries ?? 16;
    this.now = options.now ?? (() => Date.now());
    this.logger = options.logger;
  }

  /**
   * Synchronous accessor for hosts (such as DSH `systemPrompt.context`) that
   * require a plain `string` return value rather than a `Promise<string>`.
   * Returns a cached snapshot immediately when available and refreshes stale or
   * missing entries in the background without blocking prompt assembly.
   */
  getSnapshotSync(rawCwd: string | undefined | null): string {
    if (typeof rawCwd !== "string") return "";
    const trimmed = rawCwd.trim();
    if (!trimmed) return "";
    const key = path.resolve(trimmed);

    const nowMs = this.now();
    const cached = this.cache.get(key);
    if (cached) {
      if (this.ttlMs > 0 && cached.expiresAt > nowMs) {
        this.cache.delete(key);
        this.cache.set(key, cached);
        this.logger?.log("snapshot:result", {
          cwd: key,
          cacheHit: true,
          sync: true,
          bytes: Buffer.byteLength(cached.text, "utf8"),
        });
        return cached.text;
      }
      // Refresh stale entry asynchronously and serve the last known value.
      void this.getSnapshot(key).catch(() => {});
      return cached.text;
    }

    // Cache miss: warm asynchronously and return empty string for this step.
    void this.getSnapshot(key).catch(() => {});
    return "";
  }

  async getSnapshot(rawCwd: string | undefined | null): Promise<string> {
    if (typeof rawCwd !== "string") return "";
    const trimmed = rawCwd.trim();
    if (!trimmed) return "";
    const key = path.resolve(trimmed);

    const nowMs = this.now();
    if (this.ttlMs > 0) {
      const cached = this.cache.get(key);
      if (cached && cached.expiresAt > nowMs) {
        // Refresh LRU position.
        this.cache.delete(key);
        this.cache.set(key, cached);
        this.logger?.log("snapshot:result", {
          cwd: key,
          cacheHit: true,
          bytes: Buffer.byteLength(cached.text, "utf8"),
        });
        return cached.text;
      }
    }

    const pending = this.inFlight.get(key);
    if (pending) return pending;

    const startMs = Date.now();
    const task = this.compute(key, startMs).finally(() => {
      if (this.inFlight.get(key) === task) {
        this.inFlight.delete(key);
      }
    });
    this.inFlight.set(key, task);
    return task;
  }

  clear(): void {
    this.cache.clear();
    this.inFlight.clear();
  }

  private async compute(resolvedDir: string, startMs: number): Promise<string> {
    try {
      const stat = await fs.stat(resolvedDir);
      if (!stat.isDirectory()) return "";
    } catch {
      this.logger?.log("snapshot:result", {
        cwd: resolvedDir,
        cacheHit: false,
        bytes: 0,
        durationMs: Date.now() - startMs,
        skipped: "missing-or-not-dir",
      });
      return "";
    }

    let snapshot: string | null = null;
    try {
      snapshot = await buildWorkspaceSnapshot(resolvedDir, {
        maxChars: this.maxBytes,
        maxBytes: this.maxBytes,
        gitTimeoutMs: this.gitTimeoutMs,
      });
    } catch (err) {
      this.logger?.log("snapshot:error", {
        cwd: resolvedDir,
        durationMs: Date.now() - startMs,
        error: err instanceof Error ? err.message : String(err),
      });
      return "";
    }

    const text = snapshot ?? "";
    this.logger?.log("snapshot:result", {
      cwd: resolvedDir,
      cacheHit: false,
      bytes: Buffer.byteLength(text, "utf8"),
      durationMs: Date.now() - startMs,
    });
    if (this.ttlMs > 0) {
      this.cache.delete(resolvedDir);
      this.cache.set(resolvedDir, {
        text,
        expiresAt: this.now() + this.ttlMs,
      });
      while (this.cache.size > this.maxEntries) {
        const oldestKey = this.cache.keys().next().value;
        if (oldestKey === undefined) break;
        this.cache.delete(oldestKey);
      }
    }
    return text;
  }
}
