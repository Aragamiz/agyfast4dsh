# Changelog

All notable changes to `agyfast4dsh` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.4.1-dsh] - 2026-12-28

### Added
- **Synced Upstream `agy-fast v0.4.1` Core Engine & Outliners**:
  - Added Objective-C (`.m`/`.mm`/ObjC `.h`), Lua (`.lua`), and Makefile (`Makefile`, `GNUmakefile`, `*.mk`, `*.mak`) outliners plus `objc`/`objcpp`/`lua`/`make`/`makefile` `fileType` filters in `batch_search` and `#-[...]` shorthand in `read_slices`.
  - Synced C/C++ multi-line return types, template specializations, C++20 `requires` clauses, `.gitignore`-aware `walkFiles` + `workspace-cache` + `path-suggest` improvements, and case-insensitive duplicate `create` path guards on NTFS/APFS in `apply_edits`.
- **DSH 0.2.3+ / 0.3.0 HTTP Route Admission**:
  - Declared `engines.dsh: ">=0.2.3"` and `dsh.compatibility.dsh: ">=0.2.3 <0.4.0"` in `package.json`.
  - Added `auth: "required"` and fail-closed `ctx.connection.requestRejection(req)` / `admit(req)` admission checks on `/agyfast4dsh/settings` (`src/settings-bridge.ts`, `src/index.ts`).

### Changed
- **Single-File Edit Routing & Deterministic CJK Snapshot Sorting**:
  - Aligned `src/rules.ts` with `agy-fast v0.4.1` (keeps single-file edits without inline `verify` on built-in file edit tool, reserving `apply_edits` for `>=2`-file batches and edit + inline `verify`).
  - Replaced `.localeCompare()` in `src/utils/snapshot.ts` with deterministic UTF-16 code-unit sorting across locales.
  - Bumped version to `0.4.1-dsh` to track upstream `INK-Q/agy-fast v0.4.1`.

## [0.1.0-beta.3] - 2026-12-20

### Added
- **Startup Health Check, Default-OFF Guard & Mode Switches**:
  - Checks local `agy-fast` installation and Node `>= 20` health on every startup (`checkAgyFastHealth`).
  - Defaults to `activeMode: "off"` with clear installation/repair prompts when `agy-fast` is missing or unhealthy, while allowing manual one-click switching to Beta (`native`).
  - Added configurable toggles (also exposed in Settings UI): `fallbackToNativeWhenMissing` (default `false`) and `autoSwitchToAutoOnDetect` (default `true`, automatically switches from `native` to `mcp-auto` once healthy `agy-fast` is detected).
  - Added GitHub repository and issue-reporting links in the Settings UI footer (`https://github.com/Aragamiz/agyfast4dsh` / `/issues`).

### Changed
- **README & Version Alignment**: Aligned `package.json`, `PLUGIN_VERSION`, client UI fallback version, `README.md`, and `docs/README.en.md` to `0.1.0-beta.3`, removing stale auto-fallback descriptions and outdated bundle size notes.

## [0.1.0-beta.2] - 2026-12-20

### Added
- **Official `dsh-mcp-client` Auto-Configuration (`mcp-auto` default mode)**: Automatically manages the `agyfast-mcp-bridge` entry in DSH `cordis.patch.yml` (with `.bak-agyfast4dsh` backup), delegates tool ownership to `dsh-mcp-client` after restart, and enforces mutual exclusion when switching back to `native` mode.
- **DSH Client Settings UI (`./client`)**: Added zero-dependency `src/client.ts` (`dist/client.mjs`) and loopback-guarded `/agyfast4dsh/settings` backend (`src/settings-bridge.ts`).
- **Dynamic Working Directory & Cancellation (`F1`–`F3`)**:
  - `F1`: Host-level error throwing in `wrapExecution` for `dsh-tools` error classification.
  - `F2`: Dynamic `workingDirectory.ensure()` integration with explicit absolute `cwd` bypass.
  - `F3`: `AbortSignal` propagation across native tools, `wrapExecution`, and the stdio MCP bridge (`notifications/cancelled`).
- **Sync Script**: Added artifact sync script (`scripts/sync-target.mjs`) for local profile deployment.

### Fixed
- **A1 (`failFast` regression)**: Fixed `run_checks` so an un-aborted host `AbortSignal` with `failFast: false` no longer cancels sibling checks.
- **A2 (Electron system Node detection)**: `resolveSystemNodeBinary()` now probes standalone system `node >= 20` on `PATH` / `Program Files` before falling back to `process.execPath` with `ELECTRON_RUN_AS_NODE=1`.
- **B1–B3 (MCP bridge & tool contract hardening)**:
  - Fixed stdio MCP bridge framing (`Content-Length` + NDJSON), server-initiated `ping` / request ID collision handling (B2), and `AGY_FAST_CACHE_DIR` / safe non-UNC spawn `cwd` resolution.
- **C1 (Abort guard before disk writes)**: `runApplyEdits`, `commitPlannedWrites`, and `writePlannedFiles` now check `signal?.aborted` before writing files to disk (triggering atomic rollback if aborted mid-batch), and `read_slices` / `quick_outline` check `signal?.aborted` at execution boundaries.
- **C4 (Version constant)**: Replaced hardcoded `"0.1.0"` `clientInfo.version` in `src/mcp-bridge.ts` with exported `PLUGIN_VERSION = "0.1.0-beta.2"`.

## [0.1.0-beta.1] - 2026-12-19

### Added
- **Initial Native DSH Port**: Ported `agy-fast` core tools (`batch_search`, `apply_edits`, `read_slices`, `quick_outline`, `run_checks`) to DeepSeek Harness (`agyfast4dsh`) with Cordis plugin lifecycle, atomic tool registration, and DSH-adapted schemas/routing rules.
- **Synchronous Workspace Snapshot**: Added `agyfast4dsh:workspace-snapshot` `systemPrompt.context` hook returning synchronous cached workspace summaries without blocking DSH prompt assembly.
- **Structured Debug Logging & Spill Storage**: Added `DSH_HOME`-aware spill directory (`~/.dsh/cache/agyfast4dsh/spills`) and JSONL debug logger with argument redaction.
