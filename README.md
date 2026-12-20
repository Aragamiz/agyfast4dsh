<div align="center">

# agyfast4dsh `(Beta)`

**面向 DeepSeek Harness (`dsh`) 的原生批量工具加速插件（Beta 持续更新中）**

**简体中文（当前）** | [English](./docs/README.en.md) · [演进归总与 TODO](./docs/ROADMAP_AND_TODO.md)

批量搜索 (`batch_search`) · 原子多文件编辑 (`apply_edits`) · 符号大纲与骨架 (`quick_outline`) · 按需片段读取 (`read_slices`) · 并发命令检查 (`run_checks`) · 同步缓存工作区快照 · 结构化调试日志

<p>
  <img src="https://img.shields.io/badge/Version-0.1.0--beta-f59e0b?style=flat-square" alt="Version 0.1.0-beta" />
  <img src="https://img.shields.io/badge/Status-Beta%20%7C%20Active%20Updates-ea580c?style=flat-square" alt="Status: Beta Active Updates" />
  <img src="https://img.shields.io/badge/DSH-0.2.x%20%7C%200.3.x-3186ff?style=flat-square" alt="DSH Compatibility" />
  <img src="https://img.shields.io/badge/Node-%3E%3D20.0.0-1e293b?style=flat-square" alt="Node >= 20" />
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20Linux%20%7C%20macOS-1e293b?style=flat-square" alt="Platform" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-2563eb?style=flat-square" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Deps-0%20Runtime-8b5cf6?style=flat-square" alt="Zero Runtime Dependencies" />
</p>

</div>

> [!WARNING]
> **Beta 状态与持续演进说明**
>
> - 本项目当前处于 **Beta 阶段且仍在持续更新中**：5 个核心工具与工作区快照已在 DSH `0.3.0-rc.x` 真实会话中验证可用，但部分 DSH 宿主契约（如宿主级错误分类传播、动态 `workingDirectory` 跟随、`exec.signal` 运行中透传等）仍在持续对齐完善中。
> - **双模式架构（严格互斥）**：
>   - **默认模式（`mode: "mcp-auto"`）**：自动探测本机系统 Node（`>=20`）与已安装的 [`INK-Q/agy-fast`](https://github.com/INK-Q/agy-fast)（`dist/mcp-server.mjs` / `agy-fast-mcp`），并参照 `dsh-windows-mcp` 官方范式，自动向当前 profile 的 `cordis.patch.yml` 写入带标记块的 `@deepseek-ai/dsh-mcp-client` 配置（重启 DSH 后由官方 MCP 客户端托管 `mcp__agyfast__*`，本插件不再重复注册工具，仅提供路由提示词与同步工作区快照）。
>   - **Beta 原生模式（`mode: "native"`，亦作为未检测到本机 `agy-fast` 时的平滑回退）**：零运行时依赖内置 5 个原生工具（`dist/index.mjs`），无需安装 Google Antigravity 或独立 `agy-fast` 即可独立运行。切换回 `native` 时会自动将标记块设为 `disabled: true` 保证互斥。
> - **安全与权限边界**：两种模式均面向**本机可信项目**直接操作本机文件系统与子进程，不经过 DSH `ctx.fs` 沙箱或远程 `exec.host`。
> - **更新 / 卸载 / 切换模式不影响已有对话**：本插件不拥有 DSH 会话存储，也未注册消息投影（`registerMessageProjection`）；在对话轮次间隙正常更新、卸载或切换模式**不会损坏已有历史记录，也无需重开会话**（详见下方 [更新、卸载与对话安全说明](#更新卸载与对话安全说明)）。
> - 详细审查归总、证据等级与开发计划见 [**演进归总与 TODO（`docs/ROADMAP_AND_TODO.md`）**](./docs/ROADMAP_AND_TODO.md)。

---

## 源自上游 `INK-Q/agy-fast` 的设计理念与实测效用

上游 **`agy-fast`** 将高频代码搜索、多语言符号大纲提取、跨文件原子编辑与并发构建/测试合并为单次本地调用，并配合工作区快照与 `≤8.8 KB` 内联硬上限（超限自动落盘 Spill），大幅减少串行工具往返与无效上下文膨胀。

以下为上游 **`INK-Q/agy-fast`** 在 **Google Antigravity** 环境下公布的实测参考数据（引用自 [上游 README](https://github.com/INK-Q/agy-fast/blob/main/README.zh-CN.md)，仅作原引擎能力参考，**非** DSH 环境实测值）：

| 每 10 操作模型轮次 | 综合折算 Token 额度 | 工具返回上传字节 | 溢盘与客户端侵入 |
| :---: | :---: | :---: | :---: |
| **-33.7%**<br><sub>`≥150k` 长上下文 `-38.2%` · 子代理 `-58.8%`</sub> | **-31.5%**<br><sub>`≥150k` 长上下文 `-36.5%` · 子代理 `-54.0%`</sub> | **-39.7%**<br><sub>未命中缓存新增输入 `-53.7%`</sub> | **0**<br><sub>`≤8.8 KB` 硬上限 · 零客户端补丁</sub> |

> `agyfast4dsh` 在 DSH 中复用同一套核心算法，并进一步去掉了 MCP stdio 进程通信层，直接通过原生 Cordis 工具注册表运行。

---

## 核心亮点

- **零 MCP 子进程开销**：直接通过 Cordis `ctx.tools.register` 注册 5 个原生工具，自动读取 DSH 会话目录（`exec.agent.session.header.cwd`），并准确声明 `isConcurrencySafe`。
- **零运行时依赖与零构建脚本**：单文件 ESM 产物 `dist/index.mjs`，无需 `node-pty` 等原生编译依赖，不会触发 pnpm 11 的 `ERR_PNPM_IGNORED_BUILDS`。
- **不依赖 Antigravity**：`native` 模式完全脱离 Antigravity 运行；`mcp-auto` 模式仅在发现本机上游 `agy-fast` 时做只读路径探测，所有溢出缓存与调试日志统一写入 `$DSH_HOME/cache/agyfast4dsh/`（不会向 `~/.gemini/` 写入任何数据）。
- **可选 `systemPrompt` 集成**：自动注入精简路由规则（`agyfast4dsh:routing`）与**同步缓存**工作区快照（`agyfast4dsh:workspace-snapshot`，冷扫异步后台刷新，绝不阻塞或触发 `text.indexOf is not a function`）。若宿主缺少 `systemPrompt`，工具仍正常注册运行。
- **跨平台实测验证**：已在 Windows（Node `v26.14.0`）、Linux Debian Trixie（Node `v20.19.2`）、真实 `@deepseek-ai/cordis@4.0.1` 内核以及 DeepSeek Harness `0.3.0-rc.2` / `0.3.0-rc.4` Desktop/Web 宿主完成端到端实测。
- **可观测调试模式**：支持 `debug: true` / `AGYFAST4DSH_DEBUG=1` 输出脱敏 JSONL 诊断日志（1 MiB 自动轮转）。

---

## 工具一览

| 工具名 | 核心能力 | 关键参数 / 子模式 | 并发安全 |
| :--- | :--- | :--- | :--- |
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

### 方式二：公开仓库 / npm 后通过 DSH CLI 安装
仓库转为公开后，可通过 `dsh plugin add` 安装（并符合 `awesome-dsh-plugin` `dsh.bundle` 规范）。

---

## 配置项与客户端 UI 说明

> **客户端 UI 设置面板（`v0.1.0-beta.2` 新增）**：已内置零外部依赖的 `./client` 前端模块（`dist/client.mjs`），会在 DeepSeek Harness 客户端「设置」侧栏注册 **`agyfast4dsh`** 独立设置页，支持直接查看当前运行模式、自动探测到的系统 Node 与本地 `agy-fast` 路径，并可视化切换 `mode`（`mcp-auto` / `mcp` / `native`）、`debug` / `injectRules` / `injectSnapshot` / `autoWritePatch` 开关与 `mcpTimeoutMs`（保存后自动更新 `cordis.patch.yml` 并提示重启 DSH 生效）。  
> **安全与 UNC 边界**：两种模式均面向本机可信项目（不经过 `ctx.fs` 沙箱）；Windows 下若将 UNC 路径（如 `\\server\share\...`）直接作为 `run_checks` 的 `cwd`，`cmd.exe` 会回退至 `C:\Windows`（建议映射盘符或传入本地盘符路径）。  
> 注意：DSH patch 会整体替换条目的 `config` 对象；缺省键将由 `resolveConfig()` 自动回落默认值。

```yaml
- insert:
    - id: agyfast4dsh
      name: 'agyfast4dsh'
      config:
        enabled: true
        mode: 'mcp-auto'      # 'mcp-auto' (自动配置连接本地 agy-fast；未安装则回退 native) | 'mcp' | 'native'
        autoWritePatch: true  # 自动向 profile cordis.patch.yml 写入/停用官方 dsh-mcp-client 标记块
        serverPath: ''        # 可选：显式指定上游 agy-fast dist/mcp-server.mjs 路径
        mcpTimeoutMs: 180000  # MCP 调用超时（毫秒）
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
| `mode` | `"mcp-auto"` | 运行模式（严格互斥）：`"mcp-auto"`（默认：探测本机系统 Node 与 `agy-fast`，自动配置 DSH 内置 `@deepseek-ai/dsh-mcp-client`，未检测到时平滑回退至 Native Beta）、`"mcp"`（强制桥接本地 `agy-fast`）、`"native"`（强制内置 Native Beta 并自动停用官方 MCP 标记块）；`"auto"` 为 `"mcp-auto"` 兼容别名 |
| `autoWritePatch` | `true` | 是否自动维护当前 profile `cordis.patch.yml` 中的 `# >>> agyfast4dsh: mcp-bridge >>>` 标记块（首次写入前自动备份 `cordis.patch.yml.bak-agyfast4dsh`） |
| `serverPath` | `""` | 可选：显式指定上游 `agy-fast` 的 `dist/mcp-server.mjs` 或可执行文件路径 |
| `mcpTimeoutMs` | `180000` | MCP 单次调用超时上限（毫秒，范围 `10000–600000`） |
| `tools` | 全部 5 个 | 按需启用工具子集 |
| `toolPrefix` | `""` | 可选工具名前缀（如 `"agy_"`），用于规避重名冲突 |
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
- **关于 `ripgrep` 与非 Antigravity 环境**：`batch_search` 优先调用 `PATH` 中的 `rg`；未安装时仅在可选探测列表中兼容常见编辑器路径，找不到会自动无缝回退至纯 Node 实现，**完全不依赖 Antigravity 或 `.gemini` 目录**。
- **已知偶发行为**：少数模型可能偶发将 `apply_edits.edits` 传为 JSON 字符串而非数组，此时工具会明确返回格式校验错误，模型下一轮改传数组即可自动恢复。

</details>

---

## 更新、卸载与对话安全说明

- **不影响已有对话历史**：`agyfast4dsh` 仅在运行期向 DSH 注册 5 个工具与 2 段 `systemPrompt` 提示词，**不拥有或改写 DSH 会话存储，也不注册消息投影（`ctx.sessions.registerMessageProjection`）**。
- **卸载与更新均安全**：在**对话轮次间隙**通过 DSH 正常更新或卸载本插件，不会损坏已有会话记录，也不需要重开对话；DSH 会自动记录新的请求头工具表快照，旧轮次完整保留。若模型在新轮次误调已卸载的工具，DSH 会返回普通工具错误 `unknown tool`，不会引发宿主崩溃。
- **与上下文压缩插件完全解耦**：与 `billion-context` 等出站上下文压缩层互相独立；更新、卸载或切换 `agyfast4dsh` 模式时，**无需清空、重置或重启 `billion-context`**（仅首轮可能因工具表变化触发一次常规前缀缓存重算）。
- **操作注意事项**：
  1. 请勿在 `apply_edits` / `run_checks` 正在执行中途强行删除插件目录或杀进程；
  2. 卸载后缓存目录 `~/.dsh/cache/agyfast4dsh/`（含 `debug.log` 与 `spills/`）及 profile 中手写的 `agyfast4dsh` 覆盖块会被保留，不影响启动，可按需手动清理；
  3. 后续若启用默认 MCP Bridge 与原生 Beta 双通道方案，**切勿在同一 profile 中同时启用两者**（先停用旧模式，再启用新模式）。

## 当前 Beta 已知边界（持续优化中）

- **定位为本机可信项目工具**：直接调用本机 Node `fs` 与 `child_process`，暂未接入 DSH 受管 `ctx.fs` 沙箱与远程执行主机（`exec.host`）。
- **默认工作目录**：当前默认基于不可变的初始项目根（`session.header.cwd`），尚未接入 DSH 动态 `workingDirectory` 服务；在会话内切换子目录时建议显式传入绝对 `cwd`。
- **错误语义与运行中取消**：宿主级失败分类传播（`F1`）与 `exec.signal` 运行中透传（`F3`）已列入 [**演进归总与 TODO**](./docs/ROADMAP_AND_TODO.md) 后续迭代计划。

---

## 本地开发与验证

```bash
npm install
npm run typecheck
npm test
```

## 开源协议与致谢

- **MIT License**（见 [LICENSE](./LICENSE)）。
- 核心搜索、大纲提取、原子编辑与并发检查引擎改编自 [`INK-Q/agy-fast`](https://github.com/INK-Q/agy-fast)（MIT License）。
