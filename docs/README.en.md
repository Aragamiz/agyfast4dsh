<div align="center">

# agyfast4dsh

**Native batched tool accelerator plugin for DeepSeek Harness (`dsh`)**

[简体中文](../README.md) | **English (Current)**

`batch_search` · `apply_edits` · `quick_outline` · `read_slices` · `run_checks` · Cached sync workspace snapshots · Structured debug logging

<p>
  <img src="https://img.shields.io/badge/Version-0.1.0-0f172a?style=flat-square" alt="Version 0.1.0" />
  <img src="https://img.shields.io/badge/DSH-0.2.x%20%7C%200.3.x-3186ff?style=flat-square" alt="DSH Compatibility" />
  <img src="https://img.shields.io/badge/Node-%3E%3D20.0.0-1e293b?style=flat-square" alt="Node >= 20" />
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20Linux%20%7C%20macOS-1e293b?style=flat-square" alt="Platform" />
  <a href="../LICENSE"><img src="https://img.shields.io/badge/License-MIT-2563eb?style=flat-square" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Deps-0%20Runtime-8b5cf6?style=flat-square" alt="Zero Runtime Dependencies" />
</p>

</div>

> **Upstream Attribution & Standalone Runtime Note**
>
> - Ported from [`INK-Q/agy-fast`](https://github.com/INK-Q/agy-fast) (`v0.3.5`, MIT License) and adapted natively for **DeepSeek Harness (`dsh`)** via Cordis `ctx.tools.register`.
> - **Does not require Google Antigravity or a separate `agy-fast` installation** — the core engine is bundled directly into `dist/index.mjs` with zero runtime dependencies and zero MCP subprocess overhead. (If you also use Google Antigravity, install upstream [`INK-Q/agy-fast`](https://github.com/INK-Q/agy-fast) separately for Antigravity.)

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

## Configuration (`cordis.patch.yml`)

```yaml
- insert:
    - id: agyfast4dsh
      name: 'agyfast4dsh'
      config:
        enabled: true
        toolPrefix: ''
        injectRules: true
        injectSnapshot: true
        snapshotMaxBytes: 1500
        snapshotTtlMs: 30000
        maxOutputBytes: 8800
        debug: false
```

## Development

```bash
npm install
npm run typecheck
npm test
```

## License

MIT — core utilities adapted from [`INK-Q/agy-fast`](https://github.com/INK-Q/agy-fast) (MIT License).
