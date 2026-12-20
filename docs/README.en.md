<div align="center">

# agyfast4dsh `(Beta)`

**Native batched tool accelerator plugin for DeepSeek Harness (`dsh`) — Beta & Actively Updated**

[简体中文](../README.md) | **English (Current)** · [Roadmap & TODO](./ROADMAP_AND_TODO.md)

`batch_search` · `apply_edits` · `quick_outline` · `read_slices` · `run_checks` · Cached sync workspace snapshots · Structured debug logging

<p>
  <img src="https://img.shields.io/badge/Version-0.1.0--beta-f59e0b?style=flat-square" alt="Version 0.1.0-beta" />
  <img src="https://img.shields.io/badge/Status-Beta%20%7C%20Active%20Updates-ea580c?style=flat-square" alt="Status: Beta Active Updates" />
  <img src="https://img.shields.io/badge/DSH-0.2.x%20%7C%200.3.x-3186ff?style=flat-square" alt="DSH Compatibility" />
  <img src="https://img.shields.io/badge/Node-%3E%3D20.0.0-1e293b?style=flat-square" alt="Node >= 20" />
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20Linux%20%7C%20macOS-1e293b?style=flat-square" alt="Platform" />
  <a href="../LICENSE"><img src="https://img.shields.io/badge/License-MIT-2563eb?style=flat-square" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Deps-0%20Runtime-8b5cf6?style=flat-square" alt="Zero Runtime Dependencies" />
</p>

</div>

> [!WARNING]
> **Beta Status & Active Development**
>
> - This plugin is currently in **Beta and actively evolving**: all 5 tools and cached workspace snapshots are verified working in live DeepSeek Harness `0.3.0-rc.x` sessions, while deeper DSH host-contract alignment (host-level error propagation, dynamic `workingDirectory`, in-flight `exec.signal` forwarding) is tracked for upcoming releases.
> - Planned dual-channel roadmap: an auto-configured **MCP Bridge** (default, connecting to upstream `agy-fast` without duplicating core source) plus this optional **Native Beta** channel (**mutually exclusive — never enable both in the same profile**). See [Roadmap & TODO](./ROADMAP_AND_TODO.md).
> - **Updating, uninstalling, or switching modes does NOT affect existing conversations**: `agyfast4dsh` owns no DSH session storage and registers no `registerMessageProjection`. Existing transcripts stay intact without restarting or migrating sessions.

> **Upstream Attribution & Standalone Runtime Note**
>
> - Ported from [`INK-Q/agy-fast`](https://github.com/INK-Q/agy-fast) (`v0.3.5`, MIT License) and adapted natively for **DeepSeek Harness (`dsh`)** via Cordis `ctx.tools.register`.
> - **This Native Beta build does not require Google Antigravity or a separate `agy-fast` installation** — the core engine is bundled directly into `dist/index.mjs` with zero runtime dependencies and zero MCP subprocess overhead. (If you also use Google Antigravity, install upstream [`INK-Q/agy-fast`](https://github.com/INK-Q/agy-fast) separately for Antigravity.)

---

## Upstream `INK-Q/agy-fast` Design & Reference Impact

Upstream **`agy-fast`** collapses high-frequency code search, multi-language symbol outlines, atomic multi-file edits, and concurrent build/test commands into single local calls, paired with fast workspace snapshots and an `≤8.8 KB` inline cap (with automatic spill-to-disk for large outputs).

Reference metrics published by upstream **`INK-Q/agy-fast`** on **Google Antigravity** (quoted from the [upstream README](https://github.com/INK-Q/agy-fast#readme) — **Antigravity reference benchmarks, not DSH measurements**):

| Model Turns / 10 Ops | Blended Token Quota | Tool Return Upload Bytes | Spills & Client Patches |
| :---: | :---: | :---: | :---: |
| **-33.7%**<br><sub>`≥150k` long ctx `-38.2%` · subagents `-58.8%`</sub> | **-31.5%**<br><sub>`≥150k` long ctx `-36.5%` · subagents `-54.0%`</sub> | **-39.7%**<br><sub>uncached input `-53.7%`</sub> | **0**<br><sub>`≤8.8 KB` hard cap · zero client patches</sub> |

> `agyfast4dsh` reuses this core engine inside DSH without an MCP stdio subprocess layer.

---

## Highlights

- **Zero MCP overhead**: Registers 5 native tools directly via `ctx.tools.register`, defaulting `cwd` to `exec.agent.session.header.cwd` with accurate `isConcurrencySafe` flags.
- **Zero runtime dependencies**: Single bundled ESM artifact (`dist/index.mjs`); no native build scripts (`ERR_PNPM_IGNORED_BUILDS`-free).
- **No Antigravity dependency**: Spill cache and debug logs live under `$DSH_HOME/cache/agyfast4dsh/`. Works cleanly on hosts without Antigravity or `ripgrep`.
- **Optional `systemPrompt` integration**: Injects concise routing rules (`agyfast4dsh:routing`) and a **synchronous cached** workspace snapshot (`agyfast4dsh:workspace-snapshot`), refreshing stale entries in the background. Degrades gracefully when `systemPrompt` is absent.
- **Cross-platform verified**: Tested on Windows (Node `v26.14.0`), Linux Debian Trixie (Node `v20.19.2`), `@deepseek-ai/cordis@4.0.1`, and DeepSeek Harness `0.3.0-rc.2` Desktop/Web.
- **Structured debug mode**: `debug: true` (or `AGYFAST4DSH_DEBUG=1`) writes redacted JSONL diagnostics to `$DSH_HOME/cache/agyfast4dsh/debug.log` (1 MiB rotation).

---

## Tools

| Tool | Purpose | Key Modes / Options | Concurrency Safe |
| :--- | :--- | :--- | :--- |
| **`batch_search`** | Run up to 20 read-only queries in parallel | `text`, `regex`, `symbol`, `related`, `glob`, `fuzzy`, `git`, `enclosing`, `outputMode`, `sortBy`, `multiline`, `contextLines` | `true` |
| **`quick_outline`** | Batch symbol/section outlines or signatures | `mode: "outline"` / `mode: "skeleton"` | `true` |
| **`read_slices`** | Fetch outlines, symbol bodies, and line ranges together | `outlines`, `symbols` (`path::sym`), `lineRanges`, `slices` | `true` |
| **`apply_edits`** | Atomic multi-hunk / multi-file edits | `hunks`, `create`, `overwrite`, `replaceAll`, `dryRun`, `bestEffort`, `diff`, inline `verify` | `false` |
| **`run_checks`** | Concurrent non-interactive shell commands | `compact` / `full`, `concurrency`, `failFast`, `timeoutSec` (default `CI=1`) | `false` |

---

## Configuration & Client UI

> **Client Settings UI (`v0.1.0-beta.2`)**: Ships a zero-dependency `./client` bundle (`dist/client.mjs`) that registers an **`agyfast4dsh`** section in the DeepSeek Harness Settings UI. Inspect the active mode and discovered Node / `agy-fast` paths, toggle `mode` (`mcp-auto` / `mcp` / `native`), `debug`, `injectRules`, `injectSnapshot`, `autoWritePatch`, and `mcpTimeoutMs` directly from Settings (persists to `cordis.patch.yml`; restart DSH to apply). On Windows, avoid passing raw UNC paths (`\\server\share\...`) as `run_checks` `cwd` because `cmd.exe` falls back to `C:\Windows`.

```yaml
- insert:
    - id: agyfast4dsh
      name: 'agyfast4dsh'
      config:
        enabled: true
        mode: 'mcp-auto'      # 'mcp-auto' (auto-configure official dsh-mcp-client for local agy-fast, else Native Beta) | 'mcp' | 'native'
        autoWritePatch: true  # Auto-manage marked @deepseek-ai/dsh-mcp-client block in profile cordis.patch.yml
        serverPath: ''        # Optional path to upstream agy-fast dist/mcp-server.mjs
        mcpTimeoutMs: 180000  # MCP call timeout (ms)
        toolPrefix: ''
        injectRules: true
        injectSnapshot: true
        snapshotMaxBytes: 1500
        snapshotTtlMs: 30000
        maxOutputBytes: 8800
        debug: false
```

## Update, Uninstall & Conversation Safety

- **Zero impact on existing conversations**: `agyfast4dsh` registers runtime tools and `systemPrompt` sections only — it never owns or mutates DSH session logs and does not call `ctx.sessions.registerMessageProjection()`.
- **Safe updates & uninstalls**: Updating, uninstalling, or switching between `mode: "auto"`, `"mcp"`, and `"native"` between turns leaves prior conversation history completely intact. If a model later references a removed tool name, DSH returns a standard `unknown tool` error without crashing.
- **Decoupled from context compressors**: Independent from outbound context layers such as `billion-context`; uninstalling or switching `agyfast4dsh` never requires resetting or restarting them.
- **Scope & boundaries**: Runs against local Node `fs`/`child_process` (not remote `exec.host` / sandboxed `ctx.fs`). Now supports `dsh-tools` error throwing (`F1`), dynamic `workingDirectory.ensure` (`F2`), in-flight `exec.signal` cancellation (`F3`), and zero-dep MCP Bridge mode (`src/mcp-bridge.ts`). See [Roadmap & TODO](./ROADMAP_AND_TODO.md) for remaining A/B benchmarks and listing steps.

## Development

```bash
npm install
npm run typecheck
npm test
```

## License

MIT — core utilities adapted from [`INK-Q/agy-fast`](https://github.com/INK-Q/agy-fast) (MIT License).
