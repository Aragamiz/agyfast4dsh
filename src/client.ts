/**
 * agyfast4dsh — DSH browser settings panel.
 *
 * Registers a dedicated `settings.section` page (plus matching
 * `settings.section.icon`) in DeepSeek Harness Settings. Talks to the host's
 * `/agyfast4dsh/settings` endpoint over same-origin fetch; zero external
 * runtime dependencies (only `require("react")` from the DSH module loader).
 */

interface ReactLike {
  createElement(
    type: unknown,
    props?: Record<string, unknown> | null,
    ...children: unknown[]
  ): unknown;
  useState<T>(initial: T): [T, (next: T | ((prev: T) => T)) => void];
  useEffect(effect: () => void | (() => void), deps?: unknown[]): void;
  useCallback<T extends (...args: never[]) => unknown>(fn: T, deps?: unknown[]): T;
}

interface ModuleLoaderLike {
  load(spec: {
    id: string;
    factory: (require: (id: string) => unknown) => {
      inject: string[];
      apply: (ctx: ClientContextLike) => void;
    };
  }): void;
}

interface SlotsServiceLike {
  inject(slotName: string, factory: () => unknown): unknown;
  register(
    meta: {
      name: string;
      id: string;
      order: number;
      label: () => string;
    },
    component: (props?: Record<string, unknown>) => unknown,
  ): unknown;
}

interface LocaleServiceLike {
  current?: () => string;
  locale?: string;
  language?: string;
  register?(ns: string, dicts: Record<string, Record<string, string>>): () => void;
}

interface ClientContextLike {
  slots: SlotsServiceLike;
  locale?: LocaleServiceLike;
  get?(name: string): unknown;
  effect?(factory: () => void | (() => void), label?: string): unknown;
}

interface BrowserGlobalLike {
  __ModuleLoader__?: ModuleLoaderLike;
  document?: {
    head: { appendChild(node: unknown): void };
    querySelector(selector: string): unknown;
    createElement(tag: string): {
      dataset: Record<string, string>;
      textContent: string;
    };
  };
  navigator?: { language?: string };
  fetch?: (
    url: string,
    init?: { method?: string; cache?: string; headers?: Record<string, string>; body?: string },
  ) => Promise<{
    ok: boolean;
    status: number;
    text(): Promise<string>;
  }>;
}

interface SettingsHealthInfo {
  status: "ok" | "missing" | "unhealthy";
  ok: boolean;
  message: string;
  hint: string;
  installUrl: string;
}

interface SettingsSnapshot {
  configuredMode: "mcp-auto" | "auto" | "mcp" | "native";
  mode: "mcp-auto" | "auto" | "mcp" | "native";
  activeMode: "official-mcp-client" | "mcp-bridge" | "native" | "off";
  autoSwitchedToAuto?: boolean;
  autoWritePatch: boolean;
  fallbackToNativeWhenMissing: boolean;
  autoSwitchToAutoOnDetect: boolean;
  mcpTimeoutMs: number;
  debug: boolean;
  injectRules: boolean;
  injectSnapshot: boolean;
  serverPath: string;
  detectedNodePath: string | null;
  detectedNodeMajor: number | null;
  needsElectronRunAsNode: boolean;
  detectedAgyFastPath: string | null;
  detectedAgyFastSource: string | null;
  health?: SettingsHealthInfo;
  patchPath: string | null;
  officialMcpActiveInPatch: boolean;
  restartRequired: boolean;
  pluginVersion: string;
}

interface DraftSettings {
  mode: "mcp-auto" | "mcp" | "native";
  autoWritePatch: boolean;
  fallbackToNativeWhenMissing: boolean;
  autoSwitchToAutoOnDetect: boolean;
  mcpTimeoutMs: number;
  debug: boolean;
  injectRules: boolean;
  injectSnapshot: boolean;
}

const g = globalThis as unknown as BrowserGlobalLike;
const PACKAGE_ID = "agyfast4dsh";
const SETTINGS_PATH = "/agyfast4dsh/settings";
const SETTINGS_SLOT = "settings.section";
const SETTINGS_NAV_ICON_SLOT = "settings.section.icon";
const SETTINGS_ENTRY_ID = "agyfast4dsh-settings";
const SETTINGS_ORDER = 68;
const STYLE_TAG_ID = "agyfast4dsh/settings.css";
const REPO_URL = "https://github.com/Aragamiz/agyfast4dsh";
const ISSUES_URL = "https://github.com/Aragamiz/agyfast4dsh/issues";

const CSS = [
  ".agf-set{display:flex;flex-direction:column;gap:16px;max-width:720px;color:var(--dsw-alias-label-primary);font-size:14px;line-height:20px}",
  ".agf-set__head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;border-bottom:1px solid var(--dsw-alias-border-l2);padding-bottom:12px}",
  ".agf-set__title{margin:0;font-size:18px;font-weight:600;line-height:24px;color:var(--dsw-alias-label-primary)}",
  ".agf-set__ver{font-size:12px;color:var(--dsw-alias-label-tertiary);font-family:ui-monospace,Consolas,monospace}",
  ".agf-card{border:1px solid var(--dsw-alias-border-l2);border-radius:12px;padding:16px;display:flex;flex-direction:column;gap:12px;background:var(--dsw-alias-bg-module-platform)}",
  ".agf-card__title{margin:0;font-size:14px;font-weight:600;color:var(--dsw-alias-label-primary)}",
  ".agf-kv{display:grid;grid-template-columns:150px 1fr;gap:6px 12px;font-size:13px;align-items:start}",
  ".agf-kv__k{color:var(--dsw-alias-label-tertiary)}",
  ".agf-kv__v{color:var(--dsw-alias-label-secondary);word-break:break-all;font-family:ui-monospace,Consolas,monospace;font-size:12px}",
  ".agf-badge{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:500;font-family:inherit;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}",
  ".agf-badge--ok{color:var(--dsw-alias-state-success-primary)}",
  ".agf-badge--warn{color:var(--dsw-alias-state-warning-primary)}",
  ".agf-field{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:6px 0;border-top:1px solid var(--dsw-alias-border-l2)}",
  ".agf-field:first-of-type{border-top:none;padding-top:0}",
  ".agf-field__meta{display:flex;flex-direction:column;gap:2px}",
  ".agf-field__label{font-size:13px;font-weight:500;color:var(--dsw-alias-label-primary)}",
  ".agf-field__hint{font-size:12px;color:var(--dsw-alias-label-tertiary)}",
  ".agf-select,.agf-input{background:var(--dsw-alias-bg-base,transparent);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:6px 10px;font-size:13px;font-family:inherit;min-width:160px}",
  ".agf-input--num{width:140px;min-width:120px;font-family:ui-monospace,Consolas,monospace}",
  ".agf-switch{width:16px;height:16px;cursor:pointer;accent-color:var(--dsw-alias-brand-primary)}",
  ".agf-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding-top:4px}",
  ".agf-btn{height:34px;padding:0 16px;border-radius:8px;border:none;cursor:pointer;font-size:13px;font-weight:500;font-family:inherit;background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary));color:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-base,#111))}",
  ".agf-btn:hover{opacity:.92}",
  ".agf-btn:disabled{opacity:.5;cursor:default}",
  ".agf-btn--ghost{background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l2)}",
  ".agf-btn--ghost:hover{background:var(--dsw-alias-interactive-bg-hover)}",
  ".agf-msg{font-size:12px;line-height:18px}",
  ".agf-msg--ok{color:var(--dsw-alias-state-success-primary)}",
  ".agf-msg--warn{color:var(--dsw-alias-state-warning-primary)}",
  ".agf-msg--err{color:var(--dsw-alias-state-error-primary)}",
  ".agf-alert{border:1px solid var(--dsw-alias-state-warning-primary);border-radius:12px;padding:14px 16px;display:flex;flex-direction:column;gap:8px;background:var(--dsw-alias-bg-module-platform)}",
  ".agf-alert--err{border-color:var(--dsw-alias-state-error-primary)}",
  ".agf-alert--ok{border-color:var(--dsw-alias-state-success-primary)}",
  ".agf-alert__title{margin:0;font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}",
  ".agf-alert__body{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);word-break:break-word}",
  ".agf-alert__actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding-top:2px}",
  ".agf-link{font-size:12px;color:var(--dsw-alias-link,var(--dsw-alias-brand-primary));text-decoration:underline}",
  ".agf-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l2);font-size:12px;color:var(--dsw-alias-label-tertiary)}",
  ".agf-footer__links{display:flex;align-items:center;gap:14px;flex-wrap:wrap}",
].join("");

const ZH = {
  nav: "agy-fast",
  title: "agy-fast 工具加速设置",
  statusTitle: "运行状态与自动探测",
  activeMode: "当前生效模式",
  nodePath: "Node 运行时",
  agyFastPath: "agy-fast 路径",
  patchPath: "Profile 补丁文件",
  notFound: "未探测到",
  configTitle: "模式与参数配置",
  modeLabel: "运行模式 (mode)",
  modeHint: "mcp-auto 会自动写入官方 MCP 桥接配置；native 使用内置纯 JS 实现。",
  modeMcpAuto: "mcp-auto（推荐）",
  modeMcp: "mcp（强制 stdio 桥接）",
  modeNative: "native（纯内置）",
  timeoutLabel: "MCP 超时时间 (ms)",
  timeoutHint: "单次工具调用超时上限，范围 10000–600000 ms。",
  injectRulesLabel: "注入路由规则 (injectRules)",
  injectRulesHint: "向系统提示词注入 agy-fast 批处理工具路由建议。",
  injectSnapshotLabel: "注入工作区快照 (injectSnapshot)",
  injectSnapshotHint: "自动缓存并注入轻量工作区结构快照。",
  autoWritePatchLabel: "自动同步 MCP 补丁 (autoWritePatch)",
  autoWritePatchHint: "切换 mcp-auto / native 时自动维护 cordis.patch.yml 中的桥接块。",
  fallbackBetaLabel: "无 agy-fast 时默认使用 Beta 模式 (fallbackToNativeWhenMissing)",
  fallbackBetaHint: "关闭时（默认）：未安装或 agy-fast 异常将保持停用 (off) 并提示安装；开启时自动回退至内置 Beta 模式。",
  autoSwitchLabel: "启动检测到 agy-fast 自动切回默认模式 (autoSwitchToAutoOnDetect)",
  autoSwitchHint: "每次启动检查本机 agy-fast 安装状态，若正常则自动切换为 mcp-auto；关闭以长期停留在 Beta。",
  debugLabel: "调试日志 (debug)",
  debugHint: "开启详细 JSONL 调试日志输出。",
  save: "保存设置",
  saving: "保存中…",
  reload: "刷新状态",
  savedNotice: "已保存配置，需重启 DSH 生效。",
  restartBanner: "存在待生效的设置更改，请重启 DSH 后生效。",
  loadFailed: "无法读取设置状态",
  saveFailed: "保存失败",
  loading: "正在读取状态…",
  activeOfficial: "官方 MCP 客户端 (official-mcp-client)",
  activeBridge: "内置 stdio 桥接 (mcp-bridge)",
  activeNative: "原生 Beta 模式 (native)",
  activeOff: "已停用 (off · 未安装或异常)",
  missingTitle: "未检测到本地 agy-fast（当前默认已停用）",
  unhealthyTitle: "本地 agy-fast 检测异常",
  installLink: "前往安装 INK-Q/agy-fast",
  switchToBetaBtn: "手动切换为 Beta 模式",
  autoSwitchedBanner: "本次启动已检测到正常的本地 agy-fast，已自动切换为默认 mcp-auto 模式。",
  repoHint: "遇到问题或建议？欢迎前往项目仓库提交 Issue：",
  repoLink: "GitHub 仓库 (Aragamiz/agyfast4dsh)",
  issuesLink: "反馈问题 / 提交 Issue",
};

const EN = {
  nav: "agy-fast",
  title: "agy-fast Settings",
  statusTitle: "Runtime Status & Discovery",
  activeMode: "Active mode",
  nodePath: "Node runtime",
  agyFastPath: "agy-fast path",
  patchPath: "Profile patch file",
  notFound: "Not detected",
  configTitle: "Mode & Options",
  modeLabel: "Execution mode (mode)",
  modeHint: "mcp-auto syncs DSH's built-in MCP client patch; native uses the bundled implementation.",
  modeMcpAuto: "mcp-auto (recommended)",
  modeMcp: "mcp (forced stdio bridge)",
  modeNative: "native (Beta built-in)",
  timeoutLabel: "MCP timeout (ms)",
  timeoutHint: "Per-call timeout limit, range 10000–600000 ms.",
  injectRulesLabel: "Inject routing rules (injectRules)",
  injectRulesHint: "Append agy-fast batch tool routing guidelines to the system prompt.",
  injectSnapshotLabel: "Inject workspace snapshot (injectSnapshot)",
  injectSnapshotHint: "Cache and inject a lightweight workspace overview into context.",
  autoWritePatchLabel: "Auto-sync MCP patch (autoWritePatch)",
  autoWritePatchHint: "Keep the bridge block in cordis.patch.yml synced when toggling modes.",
  fallbackBetaLabel: "Fallback to Beta when agy-fast is missing",
  fallbackBetaHint: "Off (default): stay OFF and prompt to install agy-fast when missing/unhealthy. On: automatically fall back to Beta (native) mode.",
  autoSwitchLabel: "Auto-switch to mcp-auto when agy-fast is detected",
  autoSwitchHint: "Check local agy-fast on every startup and automatically switch to mcp-auto once healthy. Disable to stay on Beta.",
  debugLabel: "Debug logging (debug)",
  debugHint: "Write detailed JSONL debug logs for troubleshooting.",
  save: "Save settings",
  saving: "Saving…",
  reload: "Refresh",
  savedNotice: "Settings saved. Restart DSH for changes to take effect.",
  restartBanner: "Pending changes require restarting DSH to take effect.",
  loadFailed: "Failed to load settings",
  saveFailed: "Failed to save settings",
  loading: "Loading settings…",
  activeOfficial: "Official MCP client (official-mcp-client)",
  activeBridge: "Built-in stdio bridge (mcp-bridge)",
  activeNative: "Native Beta mode (native)",
  activeOff: "Off (missing or unhealthy agy-fast)",
  missingTitle: "Local agy-fast not detected (OFF by default)",
  unhealthyTitle: "Local agy-fast health check failed",
  installLink: "Install INK-Q/agy-fast",
  switchToBetaBtn: "Switch manually to Beta mode",
  autoSwitchedBanner: "Detected healthy local agy-fast on startup and automatically switched to mcp-auto.",
  repoHint: "Found a bug or have feedback? Open an issue on GitHub:",
  repoLink: "GitHub Repo (Aragamiz/agyfast4dsh)",
  issuesLink: "Report an Issue",
};

type Dict = typeof ZH;

function isZhLanguage(ctx: ClientContextLike | null): boolean {
  try {
    const loc = ctx?.locale ?? (typeof ctx?.get === "function" ? (ctx.get("locale") as LocaleServiceLike | undefined) : undefined);
    const raw =
      (typeof loc?.current === "function" ? loc.current() : undefined) ||
      loc?.locale ||
      loc?.language ||
      g.navigator?.language ||
      "en";
    return String(raw).toLowerCase().startsWith("zh");
  } catch {
    return String(g.navigator?.language || "en").toLowerCase().startsWith("zh");
  }
}

function getDict(ctx: ClientContextLike | null): Dict {
  return isZhLanguage(ctx) ? ZH : EN;
}

function installStyles(): void {
  const doc = g.document;
  if (!doc) return;
  if (doc.querySelector(`style[data-plugin-css="${STYLE_TAG_ID}"]`) !== null) return;
  const style = doc.createElement("style");
  style.dataset.plugin = PACKAGE_ID;
  style.dataset.pluginCss = STYLE_TAG_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}

function readJson(res: { text(): Promise<string> }): Promise<Record<string, unknown> | null> {
  return res.text().then((text) => {
    if (!text) return null;
    try {
      return JSON.parse(text) as Record<string, unknown>;
    } catch {
      return null;
    }
  });
}

function toDraft(snap: SettingsSnapshot): DraftSettings {
  const mode = snap.mode === "auto" ? "mcp-auto" : snap.mode;
  return {
    mode: mode === "mcp" || mode === "native" ? mode : "mcp-auto",
    autoWritePatch: snap.autoWritePatch !== false,
    fallbackToNativeWhenMissing: Boolean(snap.fallbackToNativeWhenMissing),
    autoSwitchToAutoOnDetect: snap.autoSwitchToAutoOnDetect !== false,
    mcpTimeoutMs: typeof snap.mcpTimeoutMs === "number" ? snap.mcpTimeoutMs : 180000,
    debug: Boolean(snap.debug),
    injectRules: snap.injectRules !== false,
    injectSnapshot: snap.injectSnapshot !== false,
  };
}

function activeModeLabel(activeMode: SettingsSnapshot["activeMode"], t: Dict): string {
  if (activeMode === "official-mcp-client") return t.activeOfficial;
  if (activeMode === "mcp-bridge") return t.activeBridge;
  if (activeMode === "off") return t.activeOff;
  return t.activeNative;
}

if (g.__ModuleLoader__ && typeof g.__ModuleLoader__.load === "function") {
  g.__ModuleLoader__.load({
    id: PACKAGE_ID,
    factory: (require) => {
      const React = require("react") as ReactLike;
      const h = React.createElement;
      let hostContext: ClientContextLike | null = null;

      function SettingsNavIcon(props?: Record<string, unknown>) {
        const size = typeof props?.size === "number" ? props.size : 16;
        return h(
          "svg",
          {
            xmlns: "http://www.w3.org/2000/svg",
            viewBox: "0 0 16 16",
            width: size,
            height: size,
            fill: "currentColor",
            "aria-hidden": "true",
            focusable: "false",
          },
          h("path", {
            d: "M9.4 1.5 3.6 8.8h3.7L6.6 14.5l5.8-7.3H8.7l.7-5.7Z",
          }),
        );
      }

      function SettingsPage() {
        const t = getDict(hostContext);
        const [snapshot, setSnapshot] = React.useState<SettingsSnapshot | null>(null);
        const [draft, setDraft] = React.useState<DraftSettings | null>(null);
        const [loading, setLoading] = React.useState(true);
        const [saving, setSaving] = React.useState(false);
        const [error, setError] = React.useState<string | null>(null);
        const [notice, setNotice] = React.useState<string | null>(null);

        const load = React.useCallback(() => {
          if (typeof g.fetch !== "function") {
            setLoading(false);
            setError(t.loadFailed);
            return;
          }
          setLoading(true);
          setError(null);
          g.fetch(SETTINGS_PATH, {
            cache: "no-store",
            headers: { accept: "application/json" },
          })
            .then((res) => readJson(res).then((body) => ({ ok: res.ok, status: res.status, body })))
            .then(({ ok, status, body }) => {
              setLoading(false);
              if (!ok || !body) {
                setError(String(body?.error || `${t.loadFailed} (HTTP ${status})`));
                return;
              }
              const snap = body as unknown as SettingsSnapshot;
              setSnapshot(snap);
              setDraft(toDraft(snap));
            })
            .catch(() => {
              setLoading(false);
              setError(t.loadFailed);
            });
        }, [t.loadFailed]);

        React.useEffect(() => {
          load();
        }, [load]);

        const submitPayload = React.useCallback(
          (payload: Record<string, unknown>) => {
            if (typeof g.fetch !== "function") return;
            setSaving(true);
            setError(null);
            setNotice(null);
            g.fetch(SETTINGS_PATH, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify(payload),
            })
              .then((res) => readJson(res).then((body) => ({ ok: res.ok, status: res.status, body })))
              .then(({ ok, status, body }) => {
                setSaving(false);
                if (!ok || body?.ok === false) {
                  setError(String(body?.error || `${t.saveFailed} (HTTP ${status})`));
                  return;
                }
                if (body?.snapshot && typeof body.snapshot === "object") {
                  const nextSnap = body.snapshot as SettingsSnapshot;
                  setSnapshot(nextSnap);
                  setDraft(toDraft(nextSnap));
                }
                setNotice(t.savedNotice);
              })
              .catch(() => {
                setSaving(false);
                setError(t.saveFailed);
              });
          },
          [t.saveFailed, t.savedNotice],
        );

        const save = React.useCallback(() => {
          if (!draft) return;
          const timeoutVal = Number.isFinite(draft.mcpTimeoutMs)
            ? Math.min(600000, Math.max(10000, Math.trunc(draft.mcpTimeoutMs)))
            : 180000;
          submitPayload({
            mode: draft.mode,
            autoWritePatch: draft.autoWritePatch,
            fallbackToNativeWhenMissing: draft.fallbackToNativeWhenMissing,
            autoSwitchToAutoOnDetect: draft.autoSwitchToAutoOnDetect,
            mcpTimeoutMs: timeoutVal,
            debug: draft.debug,
            injectRules: draft.injectRules,
            injectSnapshot: draft.injectSnapshot,
          });
        }, [draft, submitPayload]);

        const switchToBetaNow = React.useCallback(() => {
          if (!draft) return;
          submitPayload({
            mode: "native",
            autoWritePatch: draft.autoWritePatch,
            fallbackToNativeWhenMissing: draft.fallbackToNativeWhenMissing,
            autoSwitchToAutoOnDetect: draft.autoSwitchToAutoOnDetect,
            mcpTimeoutMs: draft.mcpTimeoutMs,
            debug: draft.debug,
            injectRules: draft.injectRules,
            injectSnapshot: draft.injectSnapshot,
          });
        }, [draft, submitPayload]);

        if (loading && !snapshot) {
          return h("div", { className: "agf-set" }, h("div", { className: "agf-msg" }, t.loading));
        }

        const nodeText = snapshot?.detectedNodePath
          ? `${snapshot.detectedNodePath}${snapshot.detectedNodeMajor ? ` (v${snapshot.detectedNodeMajor})` : ""}`
          : t.notFound;
        const agyFastText = snapshot?.detectedAgyFastPath
          ? `${snapshot.detectedAgyFastPath}${snapshot.detectedAgyFastSource ? ` [${snapshot.detectedAgyFastSource}]` : ""}`
          : t.notFound;
        const health = snapshot?.health;
        const showHealthAlert = Boolean(health && !health.ok);

        return h(
          "div",
          { className: "agf-set" },
          h(
            "div",
            { className: "agf-set__head" },
            h("h2", { className: "agf-set__title" }, t.title),
            snapshot
              ? h("span", { className: "agf-set__ver" }, `v${snapshot.pluginVersion || "0.1.0-beta.3"}`)
              : null,
          ),
          snapshot?.autoSwitchedToAuto
            ? h(
                "div",
                { className: "agf-alert agf-alert--ok" },
                h("p", { className: "agf-alert__body" }, t.autoSwitchedBanner),
              )
            : null,
          showHealthAlert && health
            ? h(
                "div",
                {
                  className:
                    health.status === "unhealthy" ? "agf-alert agf-alert--err" : "agf-alert",
                },
                h(
                  "h3",
                  { className: "agf-alert__title" },
                  health.status === "unhealthy" ? t.unhealthyTitle : t.missingTitle,
                ),
                h("p", { className: "agf-alert__body" }, health.message),
                health.hint ? h("p", { className: "agf-alert__body" }, health.hint) : null,
                h(
                  "div",
                  { className: "agf-alert__actions" },
                  h(
                    "a",
                    {
                      className: "agf-link",
                      href: health.installUrl || "https://github.com/INK-Q/agy-fast",
                      target: "_blank",
                      rel: "noreferrer",
                    },
                    t.installLink,
                  ),
                  draft && draft.mode !== "native"
                    ? h(
                        "button",
                        {
                          type: "button",
                          className: "agf-btn agf-btn--ghost",
                          disabled: saving,
                          onClick: switchToBetaNow,
                        },
                        t.switchToBetaBtn,
                      )
                    : null,
                ),
              )
            : null,
          snapshot?.restartRequired && !notice
            ? h("div", { className: "agf-msg agf-msg--warn" }, t.restartBanner)
            : null,
          h(
            "div",
            { className: "agf-card" },
            h("h3", { className: "agf-card__title" }, t.statusTitle),
            h(
              "div",
              { className: "agf-kv" },
              h("span", { className: "agf-kv__k" }, t.activeMode),
              h(
                "span",
                { className: "agf-kv__v" },
                snapshot
                  ? h(
                      "span",
                      {
                        className:
                          snapshot.activeMode === "off"
                            ? "agf-badge agf-badge--warn"
                            : snapshot.activeMode === "native"
                              ? "agf-badge"
                              : "agf-badge agf-badge--ok",
                      },
                      activeModeLabel(snapshot.activeMode, t),
                    )
                  : "-",
              ),
              h("span", { className: "agf-kv__k" }, t.nodePath),
              h("span", { className: "agf-kv__v" }, nodeText),
              h("span", { className: "agf-kv__k" }, t.agyFastPath),
              h("span", { className: "agf-kv__v" }, agyFastText),
              h("span", { className: "agf-kv__k" }, t.patchPath),
              h("span", { className: "agf-kv__v" }, snapshot?.patchPath || t.notFound),
            ),
          ),
          draft
            ? h(
                "div",
                { className: "agf-card" },
                h("h3", { className: "agf-card__title" }, t.configTitle),
                h(
                  "div",
                  { className: "agf-field" },
                  h(
                    "div",
                    { className: "agf-field__meta" },
                    h("label", { className: "agf-field__label" }, t.modeLabel),
                    h("span", { className: "agf-field__hint" }, t.modeHint),
                  ),
                  h(
                    "select",
                    {
                      className: "agf-select",
                      value: draft.mode,
                      onChange: (ev: { target: { value: string } }) => {
                        const nextMode = ev.target.value as DraftSettings["mode"];
                        setDraft((prev) => (prev ? { ...prev, mode: nextMode } : prev));
                      },
                    },
                    h("option", { value: "mcp-auto" }, t.modeMcpAuto),
                    h("option", { value: "mcp" }, t.modeMcp),
                    h("option", { value: "native" }, t.modeNative),
                  ),
                ),
                h(
                  "div",
                  { className: "agf-field" },
                  h(
                    "div",
                    { className: "agf-field__meta" },
                    h("label", { className: "agf-field__label" }, t.timeoutLabel),
                    h("span", { className: "agf-field__hint" }, t.timeoutHint),
                  ),
                  h("input", {
                    type: "number",
                    className: "agf-input agf-input--num",
                    min: 10000,
                    max: 600000,
                    step: 1000,
                    value: draft.mcpTimeoutMs,
                    onChange: (ev: { target: { value: string } }) => {
                      const val = Number.parseInt(ev.target.value, 10);
                      setDraft((prev) =>
                        prev ? { ...prev, mcpTimeoutMs: Number.isFinite(val) ? val : prev.mcpTimeoutMs } : prev,
                      );
                    },
                  }),
                ),
                h(
                  "div",
                  { className: "agf-field" },
                  h(
                    "div",
                    { className: "agf-field__meta" },
                    h("label", { className: "agf-field__label" }, t.injectRulesLabel),
                    h("span", { className: "agf-field__hint" }, t.injectRulesHint),
                  ),
                  h("input", {
                    type: "checkbox",
                    className: "agf-switch",
                    checked: draft.injectRules,
                    onChange: (ev: { target: { checked: boolean } }) => {
                      const checked = Boolean(ev.target.checked);
                      setDraft((prev) => (prev ? { ...prev, injectRules: checked } : prev));
                    },
                  }),
                ),
                h(
                  "div",
                  { className: "agf-field" },
                  h(
                    "div",
                    { className: "agf-field__meta" },
                    h("label", { className: "agf-field__label" }, t.injectSnapshotLabel),
                    h("span", { className: "agf-field__hint" }, t.injectSnapshotHint),
                  ),
                  h("input", {
                    type: "checkbox",
                    className: "agf-switch",
                    checked: draft.injectSnapshot,
                    onChange: (ev: { target: { checked: boolean } }) => {
                      const checked = Boolean(ev.target.checked);
                      setDraft((prev) => (prev ? { ...prev, injectSnapshot: checked } : prev));
                    },
                  }),
                ),
                h(
                  "div",
                  { className: "agf-field" },
                  h(
                    "div",
                    { className: "agf-field__meta" },
                    h("label", { className: "agf-field__label" }, t.fallbackBetaLabel),
                    h("span", { className: "agf-field__hint" }, t.fallbackBetaHint),
                  ),
                  h("input", {
                    type: "checkbox",
                    className: "agf-switch",
                    checked: draft.fallbackToNativeWhenMissing,
                    onChange: (ev: { target: { checked: boolean } }) => {
                      const checked = Boolean(ev.target.checked);
                      setDraft((prev) =>
                        prev ? { ...prev, fallbackToNativeWhenMissing: checked } : prev,
                      );
                    },
                  }),
                ),
                h(
                  "div",
                  { className: "agf-field" },
                  h(
                    "div",
                    { className: "agf-field__meta" },
                    h("label", { className: "agf-field__label" }, t.autoSwitchLabel),
                    h("span", { className: "agf-field__hint" }, t.autoSwitchHint),
                  ),
                  h("input", {
                    type: "checkbox",
                    className: "agf-switch",
                    checked: draft.autoSwitchToAutoOnDetect,
                    onChange: (ev: { target: { checked: boolean } }) => {
                      const checked = Boolean(ev.target.checked);
                      setDraft((prev) =>
                        prev ? { ...prev, autoSwitchToAutoOnDetect: checked } : prev,
                      );
                    },
                  }),
                ),
                h(
                  "div",
                  { className: "agf-field" },
                  h(
                    "div",
                    { className: "agf-field__meta" },
                    h("label", { className: "agf-field__label" }, t.autoWritePatchLabel),
                    h("span", { className: "agf-field__hint" }, t.autoWritePatchHint),
                  ),
                  h("input", {
                    type: "checkbox",
                    className: "agf-switch",
                    checked: draft.autoWritePatch,
                    onChange: (ev: { target: { checked: boolean } }) => {
                      const checked = Boolean(ev.target.checked);
                      setDraft((prev) => (prev ? { ...prev, autoWritePatch: checked } : prev));
                    },
                  }),
                ),
                h(
                  "div",
                  { className: "agf-field" },
                  h(
                    "div",
                    { className: "agf-field__meta" },
                    h("label", { className: "agf-field__label" }, t.debugLabel),
                    h("span", { className: "agf-field__hint" }, t.debugHint),
                  ),
                  h("input", {
                    type: "checkbox",
                    className: "agf-switch",
                    checked: draft.debug,
                    onChange: (ev: { target: { checked: boolean } }) => {
                      const checked = Boolean(ev.target.checked);
                      setDraft((prev) => (prev ? { ...prev, debug: checked } : prev));
                    },
                  }),
                ),
              )
            : null,
          h(
            "div",
            { className: "agf-actions" },
            h(
              "button",
              {
                type: "button",
                className: "agf-btn",
                disabled: saving || !draft,
                onClick: save,
              },
              saving ? t.saving : t.save,
            ),
            h(
              "button",
              {
                type: "button",
                className: "agf-btn agf-btn--ghost",
                disabled: loading || saving,
                onClick: load,
              },
              t.reload,
            ),
            notice ? h("span", { className: "agf-msg agf-msg--warn" }, notice) : null,
            error ? h("span", { className: "agf-msg agf-msg--err" }, error) : null,
          ),
          h(
            "div",
            { className: "agf-footer" },
            h("span", null, t.repoHint),
            h(
              "div",
              { className: "agf-footer__links" },
              h(
                "a",
                { className: "agf-link", href: REPO_URL, target: "_blank", rel: "noreferrer" },
                t.repoLink,
              ),
              h(
                "a",
                { className: "agf-link", href: ISSUES_URL, target: "_blank", rel: "noreferrer" },
                t.issuesLink,
              ),
            ),
          ),
        );
      }

      const inject = ["slots"];

      function apply(ctx: ClientContextLike) {
        hostContext = ctx;
        installStyles();
        try {
          const loc = ctx.locale ?? (typeof ctx.get === "function" ? (ctx.get("locale") as LocaleServiceLike | undefined) : undefined);
          if (loc && typeof loc.register === "function") {
            const disposeLocale = loc.register(PACKAGE_ID, { zh: ZH, en: EN });
            if (typeof ctx.effect === "function") {
              ctx.effect(() => disposeLocale, "agyfast4dsh: locale");
            }
          }
        } catch {
          // Optional locale service.
        }
        try {
          ctx.slots.inject(SETTINGS_NAV_ICON_SLOT, () =>
            ctx.slots.register(
              {
                name: SETTINGS_NAV_ICON_SLOT,
                id: SETTINGS_ENTRY_ID,
                order: SETTINGS_ORDER,
                label: () => getDict(hostContext).nav,
              },
              SettingsNavIcon,
            ),
          );
        } catch {
          // Fallback to shell's default gear icon.
        }
        try {
          ctx.slots.inject(SETTINGS_SLOT, () =>
            ctx.slots.register(
              {
                name: SETTINGS_SLOT,
                id: SETTINGS_ENTRY_ID,
                order: SETTINGS_ORDER,
                label: () => getDict(hostContext).nav,
              },
              () => h(SettingsPage, null),
            ),
          );
        } catch {
          // Never break DSH settings shell if slot API differs.
        }
      }

      return { inject, apply };
    },
  });
}
