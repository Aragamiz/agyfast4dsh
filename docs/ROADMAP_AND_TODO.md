# agyfast4dsh 演进归总与 TODO

> **归总日期**：2026-12-19  
> **当前版本定位**：`v0.1.0-beta`（独立原生移植预览版，持续更新中）  
> **上游基线**：[`INK-Q/agy-fast`](https://github.com/INK-Q/agy-fast) `v0.3.5`（MIT）  
> **审查宿主基线**：DeepSeek Harness（DSH）Desktop `0.3.0-rc.2` / `0.3.0-rc.4`（Cordis 内核 + 内置 `@deepseek-ai/dsh-mcp-client`）

本文档归总针对 `agyfast4dsh` 独立原生插件生效状态、DSH 宿主契约适配度、双模式（默认 MCP Bridge + 可选原生 Beta）演进路线、卸载/更新安全边界以及与 `billion-context` 分工边界的四份只读技术研究结论，并整理为可执行的分阶段 TODO 清单。

---

## 一、核心结论归总

1. **当前原生 Beta 插件已真实生效，属“功能可用、宿主部分适配”**：
   - 在 DSH `0.3.0-rc.4` 实机桌面会话中，5 个原生工具（`batch_search`、`quick_outline`、`read_slices`、`apply_edits`、`run_checks`）与 `systemPrompt`（`routing` + `workspace-snapshot`）均已正常激活并持续响应（审查截点累计 **32 次真实工具调用**、**466 次快照刷新**，命中率 416/466）。
   - 相比直连 MCP，原生版当前已落地的真实优势：裸工具名、3 个只读工具 `isConcurrencySafe: true` 同回合并行、`systemPrompt` 路由提示与同步缓存工作区快照、零 MCP 子进程开销。
   - 同时存在 5 项需要正视并逐步补齐的缺口（见下文 `F1–F5`）。

2. **长期演进方向：双模式分层，运行期严格互斥**：
   - **默认通道（规划中）—— 零第三方依赖的自动配置 MCP Bridge**：复用上游 `agy-fast` 自带的 `dist/mcp-server.mjs`（实测已通过 DSH 同款 `@modelcontextprotocol/client` 2.2.0 的 `initialize` + `tools/list` 握手，兼容 NDJSON 与 `Content-Length` 帧），自动完成路径发现、超时/缓存/cwd 纠偏与轻量提示词注入，彻底免去维护 ~2.96 万行复制引擎的同步成本。
   - **Beta 通道（当前载体）—— 深度原生同进程移植**：聚焦只有同进程适配才能实现的差异化能力（错误契约对齐、动态 `workingDirectory`、`exec.signal` 运行中即时取消、只读并发、同步快照）。
   - **严禁双开**：默认 MCP 与原生 Beta 在同一 profile 中必须严格互斥，避免提示词膨胀与模型在两套工具名间摇摆。

3. **更新、卸载与切换模式不影响已有对话**：
   - `agyfast4dsh` 不拥有或改写 DSH 会话日志，也未调用 `ctx.sessions.registerMessageProjection()`。
   - DSH 将请求头中的工具 Schema 建模为可变快照；轮次间隙正常更新、卸载或切换模式后，历史消息完整保留，无需重开对话。若模型后续误点名已卸载工具，DSH 会返回普通工具错误 `unknown tool`，不会导致崩溃。
   - 与 `billion-context` 等出站上下文压缩层完全解耦（前者按需管工具，后者全局管出站历史折叠与前缀缓存），卸载或切换 `agyfast4dsh` 时**不要清空或重启 `billion-context`**。

---

## 二、上游组件拆解与去留策略

| 上游模块 / 产物 (`INK-Q/agy-fast v0.3.5`) | 上游职责 | 与 Antigravity 耦合度 | DSH 移植策略 |
| :--- | :--- | :--- | :--- |
| **`dist/mcp-server.mjs`** | 5 个核心工具 stdio MCP Server + `--cli` | 极低 | **默认 MCP 通道直接复用**；Beta 通道复用核心工具算法 |
| **`dist/session-start.mjs`** | `SessionStart` Hook（工作区快照、24KB 规则告警、更新触发） | 高 | 不移植 Hook 入口；仅以 DSH `systemPrompt.context` 重写同步缓存快照 |
| **`rules/AGENTS.md`** | Antigravity 路由规则、46KB `read_file` 白名单、多模态隔离 | 高 | 精简重写为 DSH 专属路由规则，避免与 DSH 内置工具及 `billion-context` 冲突 |
| **`dist/updater.mjs`** | 后台检查 GitHub Release 并替换 `~/.gemini/config/plugins/agy-fast` | 极高 | **放弃移植**，交由 DSH 插件管理器 / npm / 上游独立管理 |
| **`dist/benchmark.mjs`** | 离线解析 `~/.gemini/antigravity*/brain/transcript*.jsonl` | 极高 | **放弃移植**，DSH 侧如需评估直接统计 DSH 会话日志或 `debug.log` |

---

## 三、DSH 宿主契约审查与已知缺口（`F1–F5`）

| 编号 | 严重度 | 缺口描述 | 现状与影响 |
| :--- | :---: | :--- | :--- |
| **F1** | 高 | **宿主级错误被吞并** | `src/tools.ts` 的 `wrapExecution` 在 `cwd` 非法、预中止、未捕获异常或内部 `isError: true` 时仍正常 `return { text, isError }`；DSH `dsh-tools/src/pipeline.ts` 仅将 `execute` 抛错归类为 `toolErrorResult`，导致宿主 UI、遥测与自动回退误判为成功调用。需拆分“基础设施/参数错误（`throw`）”与“命令非零退出但诊断完成（正常返回文本）”。 |
| **F2** | 中高 | **未接入动态 `workingDirectory`、远程 `exec.host` 与受管 `ctx.fs`** | 目前仅读取不可变的 `session.header.cwd`（跨子目录需显式传绝对 `cwd`），并直接调用本机 Node `fs`/`child_process`。定位于“本机可信项目工具”，不适用于远程执行主机或强隔离沙箱。 |
| **F3** | 中 | **取消信号未下传执行中子进程** | 仅在入口检查一次 `exec.signal.aborted`，未将 `signal` 透传至 `runChecks` / `apply_edits(verify)` / `batch_search` 底层（上游 `exec-utils.ts` 的 `spawnAndCollect` 本身已支持 `options.signal`）。 |
| **F4** | 中 | **契约测试覆盖不足** | 当前 7 项单测均基于 fake context 桩测试，缺少针对真实 `dsh-tools` 管线与 `systemPrompt` 装配结构的集成契约测试；`compatibility.dsh` 声明较宽（`>=0.2.0 <0.4.0`）。 |
| **F5** | 中 | **打包与部署一致性缺口** | `package.json#files` 漏掉 `docs/` 目录；本地开发仓库与实际 profile 链接运行副本之间缺少一键同步脚本；排查结束后需关闭 profile 中的 `debug: true`。 |

---

## 四、默认 MCP Bridge 通道关键设计要点

若采用默认 MCP Bridge（路线 A：编排 DSH 内置 `@deepseek-ai/dsh-mcp-client` + 薄提示词插件；或路线 B：基于 DSH 内置 `@modelcontextprotocol/client` 2.2.0 的薄桥插件），必须自动兜底以下 5 项 DSH 适配：

1. **自动发现上游路径**：按 `config.serverPath` → 环境变量 → 常见本地/全局路径定位 `dist/mcp-server.mjs`，校验 Node ≥ 20（绝不透传 Antigravity 的 `${PLUGIN_ROOT}` 模板）。
2. **覆盖超时上限**：DSH 默认 `toolCallTimeoutMs` 仅 `60,000 ms`，低于上游 `run_checks` `150 s` 预算，必须默认覆盖为 `≥ 180,000 ms`（`startupTimeoutMs: 30000`）。
3. **规避 `roots/list` 拒绝与 UNC 路径**：DSH MCP 客户端不声明 `roots` 能力，启动 server 时须指定合法的本机非 Home/非根目录静态 `cwd`（Windows 下避开 UNC 路径）；路线 B 可在转发前注入 DSH 动态 `workingDirectory`。
4. **Spill 缓存目录收敛**：拉起子进程时自动注入 `AGY_FAST_CACHE_DIR=~/.dsh/cache/agyfast4dsh`，避免在纯 DSH 机器上生成 `~/.gemini/`。
5. **错误语义与路由提示**：确保上游 `isError: true` 经 `throw` 触发 DSH `toolErrorResult`，并按实际工具名（`mcp__agyfast__*` 或裸名）注入极简 DSH 路由提示。

---

## 五、分优先级 TODO 清单

### P0 — 近期验证与运维止血（零/极小改动）
- [ ] 在非关键测试会话中完成 **原生 Beta 卸载 / 重开旧会话 / 发新消息** 的实机回归验证，补齐源码契约到实机的最后一块证据。
- [ ] 在备份 profile 后，实机验证 DSH 内置 `@deepseek-ai/dsh-mcp-client` 直连上游 `dist/mcp-server.mjs`（配置 `toolCallTimeoutMs: 180000`、本机非 UNC 静态 `cwd`、`AGY_FAST_CACHE_DIR`），实测 5 个业务工具端到端调用与失败语义（验证时须禁用原生 Beta 保持互斥）。
- [ ] 同步运行副本与开发仓库最新构建，并在非排查期关闭测试 profile 中的 `debug: true`，避免 `debug.log` 持续写入。

### P1 — Beta 最小修补 & 打包规范化
- [x] **修复 F1（宿主错误吞并）** *(代码与单测完成，待真机 DSH 宿主重启复验)*：改造 `src/tools.ts` 的 `wrapExecution`，对非法 `cwd`、预中止 `exec.signal.aborted`、未捕获异常及工具基础设施错误改为 `throw` 交给 DSH 管线；仅将“检查命令退出码非零但完整输出报告”保留为正常业务文本返回。
- [ ] **补齐 F4 真实契约测试**：已补充 fake context 错误/并发/自动配置测试（10/10 PASS），仍待在真机接入 DSH 安装包真实 `dsh-tools` 管线做集成契约测试。
- [x] **修复 F5 打包与发布缺口**：将 `docs/` 加入 `package.json#files`；提供一键构建并同步本地测试目录的脚本（`scripts/sync-target.mjs`）；新增 `.gitattributes` 统一换行符；保持 `README.md` 与 `docs/README.en.md` 同步。
- [x] **落地默认自动配置连接本地 `agy-fast`（官方 `dsh-mcp-client` 范式）** *(代码与单测完成，待 103 真机重启验收)*：参照 `dsh-windows-mcp` 在 `cordis.patch.yml` 声明双行（默认休眠的 `@deepseek-ai/dsh-mcp-client` 行 + 宿主插件）；`src/auto-mcp-patch.ts` 自动探测系统 Node（`>=20`）与本地 `agy-fast` 并幂等写入带标记的配置块，重启后由官方 `dsh-mcp-client` 托管工具并自动互斥停用原生注册；同时修复了 `src/mcp-bridge.ts` 的系统 Node 优先 / `ELECTRON_RUN_AS_NODE=1`、`stdin` 错误监听、服务端请求区分与超时取消。

### P2 — Beta 差异化深化（或按需冻结）
- [x] **打通 F3 取消透传（并修复 A1 `failFast` 回归）** *(代码与单测完成，待真机复验)*：将 `exec.signal` 透传至 `runChecks`、`apply_edits(verify)`、`batch_search`（`rg` / `git`），并拆分 `failFast` 与外部取消信号，确保 `failFast: false` 时单条失败不取消其余命令。
- [x] **接入 F2 动态工作目录** *(代码与单测完成，待真机复验)*：通过可选 `ctx.workingDirectory.ensure(exec.agent, exec.signal)` 在未显式传绝对 `cwd` 时自动跟随目录切换（传显式绝对 `cwd` 时直接跳过 `ensure`），并保留 `session.header.cwd` 回退。
- [x] **新增客户端可视化 UI 设置面板（`./client`）** *(代码与构建单测完成，待 103 重启后在客户端设置页实机确认)*：已实现 `src/settings-bridge.ts` + `src/client.ts`（`dist/client.mjs`），注册 `settings.section` 面板，支持切换 `mode`、查看探测到的 `node` / `agy-fast` 路径、调整超时与 `debug` 开关并写回 `cordis.patch.yml`。
- [ ] **DSH 侧 A/B 基准评估**：在真实 DSH 会话中对比默认官方 MCP 与原生 Beta 的延迟、提示词体积与吞吐，再决定继续打磨原生 Beta 还是将其冻结为实验分支。
- [ ] **公开上架 `awesome-dsh-plugin`**：待方案稳定、仓库满足公开且创建满 1 天后，添加 `dsh-plugin` topic 并提交 `data/plugins/Aragamiz__agyfast4dsh.yml`（分类 `tools`）。

### 明确暂不做（反范围膨胀红线）
- [ ] ~~在原生插件内部手写一套完整 MCP Client 或运行期双引擎热切换器~~（复杂度高，违背低维护原则）。
- [ ] ~~重写上游 3 万行核心引擎以接入 DSH 远程 `exec.host` / 受管 `ctx.fs` 沙箱~~（定位为本机可信效率工具，大改得不偿失）。
- [ ] ~~移植上游 `updater.mjs` 与 `benchmark.mjs`~~（与 Antigravity 目录及日志格式强耦合）。

---

## 六、未验证项追踪（证据透明声明）

以下场景目前仅具备 DSH `0.3.0-rc.4` 源码/文档级契约证据，尚未做实机端到端复现，列入上述 P0/P1 验收：
- DSH 内通过 MCP 直连实际执行 5 个业务工具（已完成官方 SDK `initialize` + `tools/list` 只读冒烟）；
- 实机卸载原生 `agyfast4dsh` 后重开旧对话并发送新消息，以及原生 ↔ MCP 实机来回切换；
- 会话内动态切换工作目录、远程执行主机、运行中点击取消/触发超时；
- 默认 MCP 与原生 Beta 在 DSH 环境下的 A/B 实测性能对比。
