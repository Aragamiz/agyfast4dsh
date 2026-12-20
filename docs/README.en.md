<div align="center">

# agyfast4dsh `(Beta)`

**Brings and adapts `agy-fast` for DeepSeek Harness (`dsh`). Combines multi-file edits, searches, and shell/outline calls into single local invocations and injects a `<50 ms` workspace snapshot on session start, significantly reducing task latency, token quota usage, and upload traffic — runs strictly via official extension APIs without patching the client or altering conversation context.**

[简体中文](../README.md) | **English (Current)** · [Changelog](../CHANGELOG.md) · [Roadmap & TODO](./ROADMAP_AND_TODO.md)

`batch_search` · `apply_edits` · `quick_outline` · `read_slices` · `run_checks` · Cached sync workspace snapshots · DSH Settings UI

<p>
  <img src="https://img.shields.io/badge/Version-0.1.0--beta.3-f59e0b?style=flat-square" alt="Version 0.1.0-beta.3" />
  <img src="https://img.shields.io/badge/Status-Beta%20%7C%20Active%20Updates-ea580c?style=flat-square" alt="Status: Beta Active Updates" />
  <img src="https://img.shields.io/badge/DSH-0.2.x%20%7C%200.3.x-3186ff?style=flat-square" alt="DSH Compatibility" />
  <img src="https://img.shields.io/badge/Node-%3E%3D20.0.0-1e293b?style=flat-square" alt="Node >= 20" />
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20Linux%20%7C%20macOS-1e293b?style=flat-square" alt="Platform" />
  <a href="../LICENSE"><img src="https://img.shields.io/badge/License-MIT-2563eb?style=flat-square" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Deps-0%20Runtime-8b5cf6?style=flat-square" alt="Zero Runtime Dependencies" />
</p>

</div>

> [!NOTE]
> **`v0.1.0-beta.3` Dual-Mode Architecture & Safety**
>
> - **Default mode (`mode: "mcp-auto"`, recommended)**: Checks system Node (`>=20`) and local [`INK-Q/agy-fast`](https://github.com/INK-Q/agy-fast) health on every startup.
>   - **Healthy install detected**: Auto-configures `@deepseek-ai/dsh-mcp-client` in `cordis.patch.yml` (after restart, official MCP hosts `mcp__agyfast__*` with zero duplicate tools). If currently in `native` mode with `autoSwitchToAutoOnDetect: true` (default), automatically switches back to `mcp-auto`.
>   - **Missing or unhealthy**: Stays **OFF (`activeMode: "off"`) by default** and prompts to install/fix `agy-fast` in logs and Settings UI; users can switch manually to Beta (`native`) with one click or enable `fallbackToNativeWhenMissing: true`.
> - **Native Beta mode (`mode: "native"`)**: Zero-dependency bundled engine (`dist/index.mjs`) with 5 native tools — requires neither Google Antigravity nor a separate `agy-fast` install. Automatically disables the official MCP block to enforce mutual exclusion.
> - **Client Settings UI (`./client`)**: Ships a zero-dependency frontend bundle (`dist/client.mjs`) in DSH Settings with health alerts, one-click switch to Beta, and toggles for `fallbackToNativeWhenMissing` and `autoSwitchToAutoOnDetect`.
> - **Zero impact on existing conversations**: Owns no DSH session storage and registers no `registerMessageProjection`. Updating, uninstalling, or switching modes between turns keeps all history intact.

---

## Upstream `INK-Q/agy-fast` Design & Reference Impact

Upstream [**`INK-Q/agy-fast`**](https://github.com/INK-Q/agy-fast) (MIT) collapses high-frequency code search, multi-language symbol outlines, atomic multi-file edits, and concurrent build/test commands into single local calls, paired with workspace snapshots and an `≤8.8 KB` inline cap (with automatic spill-to-disk).

Reference metrics published by upstream **`INK-Q/agy-fast`** on **Google Antigravity** (quoted from the [upstream README](https://github.com/INK-Q/agy-fast#readme) — **Antigravity reference benchmarks, not DSH measurements**):

| Model Turns / 10 Ops | Blended Token Quota | Tool Return Upload Bytes | Spills & Client Patches |
| :---: | :---: | :---: | :---: |
| **-33.7%**<br><sub>`≥150k` long ctx `-38.2%` · subagents `-58.8%`</sub> | **-31.5%**<br><sub>`≥150k` long ctx `-36.5%` · subagents `-54.0%`</sub> | **-39.7%**<br><sub>uncached input `-53.7%`</sub> | **0**<br><sub>`≤8.8 KB` hard cap · zero client patches</sub> |

---

## Highlights

- **Auto-configured official MCP client**: Finds system Node (`>=20`) + local `agy-fast`, configures `toolCallTimeoutMs: 180000`, `AGY_FAST_CACHE_DIR`, and a non-UNC local `cwd` automatically.
- **Built-in DSH Settings UI**: Zero-dependency `dist/client.mjs` reusing host React and `--dsw-alias-*` theme tokens, backed by loopback-checked `/agyfast4dsh/settings`.
- **Zero runtime dependencies**: Bundled `dist/index.mjs` + `dist/client.mjs` with no native build scripts (`ERR_PNPM_IGNORED_BUILDS`-free).
- **No `~/.gemini/` writes**: All spills and debug logs live under `$DSH_HOME/cache/agyfast4dsh/`.
- **Optional `systemPrompt` integration**: Prefix-aware routing rules (`mcp__agyfast__*` or bare names) and a **synchronous cached** workspace snapshot (`agyfast4dsh:workspace-snapshot`).
- **Deep native host alignment**: Supports `dsh-tools` error throwing (`F1`), dynamic `workingDirectory.ensure` (`F2`, bypassed on explicit absolute `cwd`), and in-flight `exec.signal` cancellation (`F3` + pre-write abort checks in `apply_edits`).

---

## Tools

| Tool | Purpose | Key Modes / Options | Concurrency Safe (Native) |
| :--- | :--- | :--- | :---: |
| **`batch_search`** | Run up to 20 read-only queries in parallel | `text`, `regex`, `symbol`, `related`, `glob`, `fuzzy`, `git`, `enclosing`, `outputMode`, `sortBy`, `multiline`, `contextLines` | `true` |
| **`quick_outline`** | Batch symbol/section outlines or signatures | `mode: "outline"` / `mode: "skeleton"` | `true` |
| **`read_slices`** | Fetch outlines, symbol bodies, and line ranges together | `outlines`, `symbols` (`path::sym`), `lineRanges`, `slices` | `true` |
| **`apply_edits`** | Atomic multi-hunk / multi-file edits | `hunks`, `create`, `overwrite`, `replaceAll`, `dryRun`, `bestEffort`, `diff`, inline `verify` | `false` |
| **`run_checks`** | Concurrent non-interactive shell commands | `compact` / `full`, `concurrency`, `failFast`, `timeoutSec` (default `CI=1`) | `false` |

---

## Configuration & Client UI

1. **Client Settings UI**: Open DSH **Settings** → **`agyfast4dsh`** to view active mode and discovered Node / `agy-fast` paths, toggle `mode`, switches, and `mcpTimeoutMs`, and save atomically to `cordis.patch.yml` (restart DSH to apply).
2. **Manual `cordis.patch.yml`**:

```yaml
- insert:
    - id: agyfast4dsh
      name: 'agyfast4dsh'
      config:
        enabled: true
        mode: 'mcp-auto'                 # 'mcp-auto' (check & auto-configure local agy-fast; OFF by default if missing) | 'mcp' | 'native'
        autoWritePatch: true             # Auto-manage marked @deepseek-ai/dsh-mcp-client block in profile cordis.patch.yml
        fallbackToNativeWhenMissing: false  # Auto-fallback to Beta (native) when agy-fast is missing/unhealthy
        autoSwitchToAutoOnDetect: true   # Auto-switch from native back to mcp-auto on startup once healthy agy-fast is detected
        serverPath: ''                   # Optional path to upstream agy-fast dist/mcp-server.mjs
        mcpTimeoutMs: 180000             # MCP call timeout (ms)
        toolPrefix: ''
        injectRules: true
        injectSnapshot: true
        snapshotMaxBytes: 1500
        snapshotTtlMs: 30000
        maxOutputBytes: 8800
        debug: false
```

## Known Boundaries & Safety

- **Local trusted workspaces only**: Both modes access local Node `fs`/`child_process` directly (not DSH managed `ctx.fs` sandboxes or remote `exec.host`).
- **Windows UNC `cwd` caveat**: Passing raw UNC paths (`\\server\share\...`) as `run_checks` `cwd` causes `cmd.exe` to fall back to `C:\Windows`; use mapped drive letters or local drive paths on Windows.
- **Independent from context compressors**: Updating, uninstalling, or switching `agyfast4dsh` modes never requires resetting or restarting `billion-context`.

## Development

```bash
npm install
npm run typecheck
npm test
npm run sync:target -- --target /path/to/agyfast4dsh
```

## License

MIT — core utilities adapted from [`INK-Q/agy-fast`](https://github.com/INK-Q/agy-fast) (MIT License).
