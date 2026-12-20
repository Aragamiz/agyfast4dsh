<div align="center">

# agyfast4dsh `(Beta)`

**把agyfast引入并适配dsh。通过合并多种编辑搜索和调用为单次本地调用，并在会话启动时一次性注入 <50 ms 的工作区快照，显著降低任务耗时、Token 折算额度与上传流量——仅基于官方扩展接口运行，不修改客户端程序，不影响上下文。**

**简体中文（当前）** | [English](./docs/README.en.md) · [更新日志](./CHANGELOG.md) · [演进归总与 TODO](./docs/ROADMAP_AND_TODO.md)

批量搜索 (`batch_search`) · 原子多文件编辑 (`apply_edits`) · 符号大纲与骨架 (`quick_outline`) · 按需片段读取 (`read_slices`) · 并发命令检查 (`run_checks`) · 同步缓存工作区快照 · DSH 客户端设置 UI

<p>
  <img src="https://img.shields.io/badge/Version-0.1.0--beta.3-f59e0b?style=flat-square" alt="Version 0.1.0-beta.3" />
  <img src="https://img.shields.io/badge/Status-Beta%20%7C%20Active%20Updates-ea580c?style=flat-square" alt="Status: Beta Active Updates" />
  <img src="https://img.shields.io/badge/DSH-0.2.x%20%7C%200.3.x-3186ff?style=flat-square" alt="DSH Compatibility" />
  <img src="https://img.shields.io/badge/Node-%3E%3D20.0.0-1e293b?style=flat-square" alt="Node >= 20" />
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20Linux%20%7C%20macOS-1e293b?style=flat-square" alt="Platform" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-2563eb?style=flat-square" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Deps-0%20Runtime-8b5cf6?style=flat-square" alt="Zero Runtime Dependencies" />
</p>

</div>

> [!NOTE]
> **当前版本（`v0.1.0-beta.3`）核心架构与安全边界**
>
> - **默认模式（`mode: "mcp-auto"`，推荐）**：每次启动自动检查本机系统 Node（`>=20`）与已安装的 [`INK-Q/agy-fast`](https://github.com/INK-Q/agy-fast)（`dist/mcp-server.mjs` / `agy-fast-mcp`）是否完整可用。
>   - **已安装且正常**：自动向当前 profile 的 `cordis.patch.yml` 写入带标记块的 `@deepseek-ai/dsh-mcp-client` 配置（重启 DSH 后由官方 MCP 客户端托管 `mcp__agyfast__*`，本插件仅提供路由提示词与同步快照）；若此前处于 `native` 模式且开启了 `autoSwitchToAutoOnDetect`（默认开），也会在启动时自动切回 `mcp-auto`。
>   - **未安装或异常**：默认保持 **停用（`off`）** 并在控制台与 DSH 设置面板醒目提示安装/修复 `agy-fast`；此时可随时在设置页**手动一键切换为 Beta 原生模式（`mode: "native"`）**，或开启 **`fallbackToNativeWhenMissing: true`** 让无 `agy-fast` 时自动启用 Beta 模式。
> - **Beta 原生模式（`mode: "native"`）**：零运行时依赖内置 5 个原生工具（`dist/index.mjs`），无需安装 Google Antigravity 或独立 `agy-fast` 即可独立运行；切回 `native` 时会自动将官方 MCP 标记块置为 `disabled: true`，**两种模式严格互斥，绝不双开**。
> - **DSH 客户端设置面板（`./client`）**：已内置零依赖前端模块（`dist/client.mjs`），在 DSH 客户端「设置」侧栏提供独立的 **`agyfast4dsh`** 设置页，可直接查看健康状态告警、生效模式与探测到的 Node / `agy-fast` 路径，并可视化切换模式与全部开关。
> - **更新 / 卸载 / 切换模式不影响已有对话**：本插件不拥有或改写 DSH 会话存储，也未注册消息投影（`registerMessageProjection`）；在对话轮次间隙更新、卸载或切换模式**不会损坏已有历史记录，也无需重开会话**。

---

## 源自上游 `INK-Q/agy-fast` 的设计理念与实测效用

上游 [**`INK-Q/agy-fast`**](https://github.com/INK-Q/agy-fast)（MIT 协议）将高频代码搜索、多语言符号大纲提取、跨文件原子编辑与并发构建/测试合并为单次本地调用，并配合工作区快照与 `≤8.8 KB` 内联硬上限（超限自动落盘 Spill），大幅减少串行工具往返与无效上下文膨胀。

以下为上游 **`INK-Q/agy-fast`** 在 **Google Antigravity** 环境下公布的实测参考数据（引用自 [上游 README](https://github.com/INK-Q/agy-fast/blob/main/README.zh-CN.md)，仅作原引擎能力参考，**非** DSH 环境实测值）：

| 每 10 操作模型轮次 | 综合折算 Token 额度 | 工具返回上传字节 | 溢盘与客户端侵入 |
| :---: | :---: | :---: | :---: |
| **-33.7%**<br><sub>`≥150k` 长上下文 `-38.2%` · 子代理 `-58.8%`</sub> | **-31.5%**<br><sub>`≥150k` 长上下文 `-36.5%` · 子代理 `-54.0%`</sub> | **-39.7%**<br><sub>未命中缓存新增输入 `-53.7%`</sub> | **0**<br><sub>`≤8.8 KB` 硬上限 · 零客户端补丁</sub> |

> `agyfast4dsh` 默认直接自动桥接你本机安装的 `agy-fast`（复用 DSH 官方 `@deepseek-ai/dsh-mcp-client`，零源码同步负担）；在未安装或检测异常时默认保持 `off` 并提示安装，也可在设置页一键切换为内置原生 Beta 引擎（或开启 `fallbackToNativeWhenMissing: true` 自动启用）。

---

## 核心亮点

- **自动配置官方 MCP 客户端（默认）**：自动发现本机系统 Node（`>=20`）与 `agy-fast`，自动注入 `toolCallTimeoutMs: 180000`、`AGY_FAST_CACHE_DIR` 与本地非 UNC 启动目录，杜绝 Electron 宿主套娃启动与 60 秒早断问题。
- **内置 DSH 客户端设置 UI**：`dist/client.mjs` 零外部依赖复用宿主 React 与 `--dsw-alias-*` 主题变量，通过 loopback 同源保护的 `/agyfast4dsh/settings` 原子读写 `cordis.patch.yml`。
- **零运行时依赖与零构建脚本**：单文件宿主产物 `dist/index.mjs` + 前端产物 `dist/client.mjs`，无需 `node-pty` 等原生编译依赖，不会触发 pnpm 11 的 `ERR_PNPM_IGNORED_BUILDS`。
- **不污染 `~/.gemini/`**：`native` 模式完全脱离 Antigravity 运行；`mcp-auto` 模式仅只读探测本机上游 `agy-fast` 路径，所有溢出缓存与调试日志统一收敛写入 `$DSH_HOME/cache/agyfast4dsh/`。
- **可选 `systemPrompt` 集成**：自动注入匹配当前工具名前缀（`mcp__agyfast__*` 或裸名）的精简路由规则（`agyfast4dsh:routing`）与**同步缓存**工作区快照（`agyfast4dsh:workspace-snapshot`，冷扫异步后台刷新，绝不阻塞或触发 `text.indexOf is not a function`）。
- **深度宿主契约适配（原生模式）**：已对齐 `dsh-tools` 异常抛出归类（`F1`）、动态 `workingDirectory.ensure` 跟随（`F2`，传显式绝对 `cwd` 时自动跳过）与 `exec.signal` 运行中透传取消（`F3` + `apply_edits` 写盘前中止校验与原子回滚）。
- **跨平台实测验证**：已在 Windows（Node `v26.14.0`）、Linux Debian Trixie（Node `v20.19.2`）、`@deepseek-ai/cordis@4.0.1` 及 DeepSeek Harness `0.3.0-rc.4` Desktop/Web 真机完成端到端实测。

---

## 工具一览

*(默认 `mcp-auto` 经官方 MCP 客户端托管时工具名为 `mcp__agyfast__<工具名>`；原生 `native` 模式为裸名或自定义 `toolPrefix`)*

| 工具名 | 核心能力 | 关键参数 / 子模式 | 并发安全（原生） |
| :--- | :--- | :--- | :---: |
| **`batch_search`** | 单次并发执行最多 20 条只读检索 | `text` / `regex` / `symbol` / `related` / `glob` / `fuzzy` / `git`、`enclosing`、`outputMode`、`sortBy`、`multiline`、`contextLines` | `true` |
| **`quick_outline`** | 批量提取代码与文档结构 | `mode: "outline"` / `mode: "skeleton"`（支持 TS/JS/HTML/Vue/Svelte/CSS/Py/Go/Rust/Java/MD/JSON/YAML/SQL/GDScript） | `true` |
| **`read_slices`** | 一次拉取大纲、符号体与精确行切片 | `outlines`、`symbols`（`path::sym1,Cls.m`）、`lineRanges`（`path:s-e`）、`slices` | `true` |
| **`apply_edits`** | 原子化多处 / 多文件编辑 | `hunks`、`create`、`overwrite`、`replaceAll`、`dryRun`、`bestEffort`、`diff`、内联 `verify` | `false` |
| **`run_checks`** | 并发执行非交互 Shell 命令 | `outputMode: "compact"` / `"full"`、`concurrency`、`failFast`、`timeoutSec`（默认 `CI=1`） | `false` |

---

## 快速开始

### 方式一：本地路径链接（开发 / 内测推荐）
在目标 DSH profile 的 `package.json`（例如 `~/.dsh/profiles/desktop/package.json`）中：

```json
{
  "dependencies": {
    "agyfast4dsh": "link:/path/to/agyfast4dsh"
  },
  "dsh": {
    "profile": {
      "bundles": ["agyfast4dsh"]
    }
  }
}
```
在 `node_modules` 建立指向该目录的符号链接（或执行 `pnpm install`），重启 DeepSeek Harness 即可生效。
- 若本机已安装 `agy-fast`：首次启动会自动写入官方 MCP 标记块到 `cordis.patch.yml`，再次重启后由官方 `@deepseek-ai/dsh-mcp-client` 托管；
- 若本机未安装 `agy-fast` 或检测异常：默认保持停用（`off`）并在日志与「设置 → `agyfast4dsh`」面板中提示安装；可按需一键切换为内置 Native Beta 模式（`mode: "native"`）或开启 `fallbackToNativeWhenMissing: true`。

### 方式二：通过 GitHub / DSH 插件市场安装
本仓库已公开并提交至 [`awesome-dsh-plugin`](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)（已符合 `dsh.bundle` 与 `dsh.client` 规范），可直接通过 GitHub URL 安装：

```bash
dsh plugin add github:Aragamiz/agyfast4dsh
```

---

## 配置项与客户端 UI 设置面板

1. **可视化设置面板（推荐）**：打开 DeepSeek Harness 客户端 → **设置** → 左侧 **`agyfast4dsh`**，可直观查看当前生效模式、自动探测到的 Node 与 `agy-fast` 路径，并直接切换 `mode`、各项开关与 `mcpTimeoutMs`（点击保存后会自动原子写入 `cordis.patch.yml`，重启 DSH 生效）。
2. **手动编辑 `cordis.patch.yml`**：也可直接修改当前 profile 的 `cordis.patch.yml`（例如 `~/.dsh/profiles/desktop/cordis.patch.yml`）。注意 DSH patch 会整体替换条目的 `config` 对象，缺省键由 `resolveConfig()` 自动回落默认值：

```yaml
- insert:
    - id: agyfast4dsh
      name: 'agyfast4dsh'
      config:
        enabled: true
        mode: 'mcp-auto'                 # 'mcp-auto' (默认自动检查并连接本地 agy-fast) | 'mcp' | 'native'
        autoWritePatch: true             # 自动维护 profile cordis.patch.yml 中的官方 dsh-mcp-client 标记块
        fallbackToNativeWhenMissing: false  # 未安装或异常时是否自动使用 Beta 原生模式（false 时默认 off 并提示安装）
        autoSwitchToAutoOnDetect: true   # 每次启动检测到正常的本地 agy-fast 时自动切回 mcp-auto
        serverPath: ''                   # 可选：显式指定上游 agy-fast dist/mcp-server.mjs 路径
        mcpTimeoutMs: 180000             # MCP 调用超时（毫秒，10000–600000）
        toolPrefix: ''
        # tools: ['batch_search', 'apply_edits', 'read_slices', 'quick_outline', 'run_checks']
        injectRules: true
        injectSnapshot: true
        snapshotMaxBytes: 1500
        snapshotTtlMs: 30000
        maxOutputBytes: 8800
        debug: false
```

| 配置键 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `enabled` | `true` | 总开关；为 `false` 时不注册任何工具或提示词 |
| `mode` | `"mcp-auto"` | 运行模式（严格互斥）：`"mcp-auto"`（默认：检测本地系统 Node 与 `agy-fast`，正常则自动配置官方 `@deepseek-ai/dsh-mcp-client`；缺失/异常时按 `fallbackToNativeWhenMissing` 决定保持 `off` 提示安装或回退 Beta）、`"mcp"`（强制桥接）、`"native"`（手动 Beta 原生模式并停用官方 MCP 块）；`"auto"` 为 `"mcp-auto"` 兼容别名 |
| `fallbackToNativeWhenMissing` | `false` | **无 `agy-fast` 时默认使用 Beta 开关**：`false`（默认）在未安装或检测异常时停用（`off`）并提示安装 `agy-fast`；设为 `true` 时自动启用内置 Beta 原生模式 |
| `autoSwitchToAutoOnDetect` | `true` | **启动自动切回默认模式开关**：每次拉起插件时检测本地 `agy-fast` 是否安装且健康；为 `true` 时检测到正常即自动切换为 `mcp-auto`，关闭可长期停留在 Beta |
| `autoWritePatch` | `true` | 是否自动维护当前 profile `cordis.patch.yml` 中的 `# >>> agyfast4dsh: mcp-bridge >>>` 标记块（首次写入前自动备份 `cordis.patch.yml.bak-agyfast4dsh`） |
| `serverPath` | `""` | 可选：显式指定上游 `agy-fast` 的 `dist/mcp-server.mjs` 或可执行文件路径 |
| `mcpTimeoutMs` | `180000` | MCP 单次调用超时上限（毫秒，范围 `10000–600000`） |
| `tools` | 全部 5 个 | 按需启用工具子集 |
| `toolPrefix` | `""` | 可选工具名前缀（原生模式生效，如 `"agy_"`） |
| `injectRules` | `true` | 是否向 `systemPrompt.section` 注入精简路由规则 |
| `injectSnapshot` | `true` | 是否向 `systemPrompt.context` 注入同步缓存工作区快照 |
| `snapshotMaxBytes` | `1500` | 工作区快照字节上限（`400–4096`） |
| `snapshotTtlMs` | `30000` | 快照缓存 TTL（毫秒） |
| `maxOutputBytes` | `8800` | 单次工具返回内联字节上限（超限自动 Spill 落盘） |
| `debug` | `false` | 开启 JSONL 调试日志（也可设环境变量 `AGYFAST4DSH_DEBUG=1`） |
| `debugLogPath` | `""` | 自定义调试日志路径（默认 `$DSH_HOME/cache/agyfast4dsh/debug.log`） |

<details>
<summary><strong>技术细节：溢出缓存、调试模式与无 Antigravity 依赖说明（点击展开）</strong></summary>

- **溢出缓存（Spill）**：响应超过 `maxOutputBytes` 时自动截断并写入 `$DSH_HOME/cache/agyfast4dsh/spills/`（或 `~/.dsh/cache/agyfast4dsh/spills/`，可通过 `AGYFAST4DSH_CACHE_DIR` 覆盖）。
- **调试日志**：启用 `debug: true` 后记录 `plugin:apply`、`systemPrompt:attached`、`snapshot:result`、`tool:call`、`tool:error`、`plugin:dispose` 事件；长文本字段（`create`、`target`、`replacement`）自动脱敏为 `<N chars>`，单文件达 `1 MiB` 自动轮转为 `.1`。
- **关于 `ripgrep` 与非 Antigravity 环境**：`batch_search` 优先调用 `PATH` 中的 `rg`；未安装时会自动无缝回退至纯 Node 实现，不依赖 Antigravity 或 `.gemini` 目录。

</details>

---

## 更新、卸载与对话安全说明

- **不影响已有对话历史**：`agyfast4dsh` 不拥有或改写 DSH 会话存储，也不注册消息投影（`ctx.sessions.registerMessageProjection`）。
- **卸载与更新均安全**：在**对话轮次间隙**正常更新、卸载或切换模式，不会损坏已有会话记录，也不需要重开对话；若模型在新轮次误调已卸载的工具，DSH 会返回普通工具错误 `unknown tool`，不会导致宿主崩溃。
- **与上下文压缩插件完全解耦**：与 `billion-context` 等出站上下文压缩层互相独立；更新、卸载或切换 `agyfast4dsh` 模式时，**无需清空、重置或重启 `billion-context`**。
- **卸载清理提示**：卸载后缓存目录 `~/.dsh/cache/agyfast4dsh/` 及 `cordis.patch.yml` 中 `# >>> agyfast4dsh: mcp-bridge >>>` 标记块可按需手动删除（不影响启动）。

## 已知边界与定位

- **定位为本机可信项目工具**：两种模式均直接操作本机文件系统与子进程，不经过 DSH 受管 `ctx.fs` 沙箱与远程执行主机（`exec.host`）。
- **Windows UNC 工作区限制**：实测在 Windows 下若直接将 UNC 路径（如 `\\server\share\...`）作为 `run_checks` 的 `cwd`，`cmd.exe` 会提示不支持 UNC 并回退至 `C:\Windows`；建议在 Windows 下使用映射盘符（如 `G:\...`）或本机盘符路径。
- **变更与演进计划**：完整版本历史见 [**CHANGELOG.md**](./CHANGELOG.md)，待完成的真机 A/B 基准与 `awesome-dsh-plugin` 上架步骤见 [**演进归总与 TODO**](./docs/ROADMAP_AND_TODO.md)。

---

## 本地开发与验证

```bash
npm install
npm run typecheck
npm test
# 一键同步构建产物到本地运行目录：
npm run sync:target -- --target /path/to/agyfast4dsh
```

## 开源协议与致谢

- **MIT License**（见 [LICENSE](./LICENSE)）。
- 核心搜索、大纲提取、原子编辑与并发检查引擎改编自 [`INK-Q/agy-fast`](https://github.com/INK-Q/agy-fast)（MIT License）。
