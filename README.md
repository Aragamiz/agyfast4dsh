<div align="center">

# agyfast4dsh

**面向 DeepSeek Harness (`dsh`) 的原生批量工具加速插件**

**简体中文（当前）** | [English](./docs/README.en.md)

批量搜索 (`batch_search`) · 原子多文件编辑 (`apply_edits`) · 符号大纲与骨架 (`quick_outline`) · 按需片段读取 (`read_slices`) · 并发命令检查 (`run_checks`) · 同步缓存工作区快照 · 结构化调试日志

<p>
  <img src="https://img.shields.io/badge/Version-0.1.0-0f172a?style=flat-square" alt="Version 0.1.0" />
  <img src="https://img.shields.io/badge/DSH-0.2.x%20%7C%200.3.x-3186ff?style=flat-square" alt="DSH Compatibility" />
  <img src="https://img.shields.io/badge/Node-%3E%3D20.0.0-1e293b?style=flat-square" alt="Node >= 20" />
  <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20Linux%20%7C%20macOS-1e293b?style=flat-square" alt="Platform" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-2563eb?style=flat-square" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Deps-0%20Runtime-8b5cf6?style=flat-square" alt="Zero Runtime Dependencies" />
</p>

</div>

> **致谢与独立运行声明**
>
> - 本插件基于开源项目 [**`INK-Q/agy-fast`**](https://github.com/INK-Q/agy-fast)（`v0.3.5`，MIT 协议）核心逻辑移植构建，将上游经过实战验证的批处理加速引擎以 **DeepSeek Harness (`dsh`)** 原生 Cordis `ctx.tools.register` 形式接入。
> - **无需安装 Google Antigravity，也无需另行安装 `agy-fast` 即可在 DSH 中独立运行**（核心模块已内置打包至 `dist/index.mjs`，零运行时依赖、零 MCP 子进程开销；若你同时使用 Antigravity，请另行为其安装上游原版 [`INK-Q/agy-fast`](https://github.com/INK-Q/agy-fast)）。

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
- **不依赖 Antigravity**：已移除 `.gemini` 默认路径、MCP 宿主兼容层与 Antigravity 专属提示词；溢出缓存与调试日志统一写入 `$DSH_HOME/cache/agyfast4dsh/`。
- **可选 `systemPrompt` 集成**：自动注入精简路由规则（`agyfast4dsh:routing`）与**同步缓存**工作区快照（`agyfast4dsh:workspace-snapshot`，冷扫异步后台刷新，绝不阻塞或触发 `text.indexOf is not a function`）。若宿主缺少 `systemPrompt`，工具仍正常注册运行。
- **跨平台实测验证**：已在 Windows（Node `v26.14.0`）、Linux Debian Trixie（Node `v20.19.2`）、真实 `@deepseek-ai/cordis@4.0.1` 内核以及 DeepSeek Harness `0.3.0-rc.2` Desktop/Web 宿主完成端到端实测。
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

## 配置项（`cordis.patch.yml`）

> 注意：DSH patch 会整体替换条目的 `config` 对象；缺省键将由 `resolveConfig()` 自动回落默认值。

```yaml
- insert:
    - id: agyfast4dsh
      name: 'agyfast4dsh'
      config:
        enabled: true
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

## 本地开发与验证

```bash
npm install
npm run typecheck
npm test
```

## 开源协议与致谢

- **MIT License**（见 [LICENSE](./LICENSE)）。
- 核心搜索、大纲提取、原子编辑与并发检查引擎改编自 [`INK-Q/agy-fast`](https://github.com/INK-Q/agy-fast)（MIT License）。
