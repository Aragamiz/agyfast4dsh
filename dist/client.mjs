// agyfast4dsh — DSH Browser Client Settings Panel (zero-dependency bundle)
// Copyright (c) 2026 Aragamiz — Licensed under the MIT License (see LICENSE).

"use strict";
(() => {
  // src/client.ts
  var g = globalThis;
  var PACKAGE_ID = "agyfast4dsh";
  var SETTINGS_PATH = "/agyfast4dsh/settings";
  var SETTINGS_SLOT = "settings.section";
  var SETTINGS_NAV_ICON_SLOT = "settings.section.icon";
  var SETTINGS_ENTRY_ID = "agyfast4dsh-settings";
  var SETTINGS_ORDER = 68;
  var STYLE_TAG_ID = "agyfast4dsh/settings.css";
  var REPO_URL = "https://github.com/Aragamiz/agyfast4dsh";
  var ISSUES_URL = "https://github.com/Aragamiz/agyfast4dsh/issues";
  var CSS = [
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
    ".agf-footer__links{display:flex;align-items:center;gap:14px;flex-wrap:wrap}"
  ].join("");
  var ZH = {
    nav: "agy-fast",
    title: "agy-fast \u5DE5\u5177\u52A0\u901F\u8BBE\u7F6E",
    statusTitle: "\u8FD0\u884C\u72B6\u6001\u4E0E\u81EA\u52A8\u63A2\u6D4B",
    activeMode: "\u5F53\u524D\u751F\u6548\u6A21\u5F0F",
    nodePath: "Node \u8FD0\u884C\u65F6",
    agyFastPath: "agy-fast \u8DEF\u5F84",
    patchPath: "Profile \u8865\u4E01\u6587\u4EF6",
    notFound: "\u672A\u63A2\u6D4B\u5230",
    configTitle: "\u6A21\u5F0F\u4E0E\u53C2\u6570\u914D\u7F6E",
    modeLabel: "\u8FD0\u884C\u6A21\u5F0F (mode)",
    modeHint: "mcp-auto \u4F1A\u81EA\u52A8\u5199\u5165\u5B98\u65B9 MCP \u6865\u63A5\u914D\u7F6E\uFF1Bnative \u4F7F\u7528\u5185\u7F6E\u7EAF JS \u5B9E\u73B0\u3002",
    modeMcpAuto: "mcp-auto\uFF08\u63A8\u8350\uFF09",
    modeMcp: "mcp\uFF08\u5F3A\u5236 stdio \u6865\u63A5\uFF09",
    modeNative: "native\uFF08\u7EAF\u5185\u7F6E\uFF09",
    timeoutLabel: "MCP \u8D85\u65F6\u65F6\u95F4 (ms)",
    timeoutHint: "\u5355\u6B21\u5DE5\u5177\u8C03\u7528\u8D85\u65F6\u4E0A\u9650\uFF0C\u8303\u56F4 10000\u2013600000 ms\u3002",
    injectRulesLabel: "\u6CE8\u5165\u8DEF\u7531\u89C4\u5219 (injectRules)",
    injectRulesHint: "\u5411\u7CFB\u7EDF\u63D0\u793A\u8BCD\u6CE8\u5165 agy-fast \u6279\u5904\u7406\u5DE5\u5177\u8DEF\u7531\u5EFA\u8BAE\u3002",
    injectSnapshotLabel: "\u6CE8\u5165\u5DE5\u4F5C\u533A\u5FEB\u7167 (injectSnapshot)",
    injectSnapshotHint: "\u81EA\u52A8\u7F13\u5B58\u5E76\u6CE8\u5165\u8F7B\u91CF\u5DE5\u4F5C\u533A\u7ED3\u6784\u5FEB\u7167\u3002",
    autoWritePatchLabel: "\u81EA\u52A8\u540C\u6B65 MCP \u8865\u4E01 (autoWritePatch)",
    autoWritePatchHint: "\u5207\u6362 mcp-auto / native \u65F6\u81EA\u52A8\u7EF4\u62A4 cordis.patch.yml \u4E2D\u7684\u6865\u63A5\u5757\u3002",
    fallbackBetaLabel: "\u65E0 agy-fast \u65F6\u9ED8\u8BA4\u4F7F\u7528 Beta \u6A21\u5F0F (fallbackToNativeWhenMissing)",
    fallbackBetaHint: "\u5173\u95ED\u65F6\uFF08\u9ED8\u8BA4\uFF09\uFF1A\u672A\u5B89\u88C5\u6216 agy-fast \u5F02\u5E38\u5C06\u4FDD\u6301\u505C\u7528 (off) \u5E76\u63D0\u793A\u5B89\u88C5\uFF1B\u5F00\u542F\u65F6\u81EA\u52A8\u56DE\u9000\u81F3\u5185\u7F6E Beta \u6A21\u5F0F\u3002",
    autoSwitchLabel: "\u542F\u52A8\u68C0\u6D4B\u5230 agy-fast \u81EA\u52A8\u5207\u56DE\u9ED8\u8BA4\u6A21\u5F0F (autoSwitchToAutoOnDetect)",
    autoSwitchHint: "\u6BCF\u6B21\u542F\u52A8\u68C0\u67E5\u672C\u673A agy-fast \u5B89\u88C5\u72B6\u6001\uFF0C\u82E5\u6B63\u5E38\u5219\u81EA\u52A8\u5207\u6362\u4E3A mcp-auto\uFF1B\u5173\u95ED\u4EE5\u957F\u671F\u505C\u7559\u5728 Beta\u3002",
    debugLabel: "\u8C03\u8BD5\u65E5\u5FD7 (debug)",
    debugHint: "\u5F00\u542F\u8BE6\u7EC6 JSONL \u8C03\u8BD5\u65E5\u5FD7\u8F93\u51FA\u3002",
    save: "\u4FDD\u5B58\u8BBE\u7F6E",
    saving: "\u4FDD\u5B58\u4E2D\u2026",
    reload: "\u5237\u65B0\u72B6\u6001",
    savedNotice: "\u5DF2\u4FDD\u5B58\u914D\u7F6E\uFF0C\u9700\u91CD\u542F DSH \u751F\u6548\u3002",
    restartBanner: "\u5B58\u5728\u5F85\u751F\u6548\u7684\u8BBE\u7F6E\u66F4\u6539\uFF0C\u8BF7\u91CD\u542F DSH \u540E\u751F\u6548\u3002",
    loadFailed: "\u65E0\u6CD5\u8BFB\u53D6\u8BBE\u7F6E\u72B6\u6001",
    saveFailed: "\u4FDD\u5B58\u5931\u8D25",
    loading: "\u6B63\u5728\u8BFB\u53D6\u72B6\u6001\u2026",
    activeOfficial: "\u5B98\u65B9 MCP \u5BA2\u6237\u7AEF (official-mcp-client)",
    activeBridge: "\u5185\u7F6E stdio \u6865\u63A5 (mcp-bridge)",
    activeNative: "\u539F\u751F Beta \u6A21\u5F0F (native)",
    activeOff: "\u5DF2\u505C\u7528 (off \xB7 \u672A\u5B89\u88C5\u6216\u5F02\u5E38)",
    missingTitle: "\u672A\u68C0\u6D4B\u5230\u672C\u5730 agy-fast\uFF08\u5F53\u524D\u9ED8\u8BA4\u5DF2\u505C\u7528\uFF09",
    unhealthyTitle: "\u672C\u5730 agy-fast \u68C0\u6D4B\u5F02\u5E38",
    installLink: "\u524D\u5F80\u5B89\u88C5 INK-Q/agy-fast",
    switchToBetaBtn: "\u624B\u52A8\u5207\u6362\u4E3A Beta \u6A21\u5F0F",
    autoSwitchedBanner: "\u672C\u6B21\u542F\u52A8\u5DF2\u68C0\u6D4B\u5230\u6B63\u5E38\u7684\u672C\u5730 agy-fast\uFF0C\u5DF2\u81EA\u52A8\u5207\u6362\u4E3A\u9ED8\u8BA4 mcp-auto \u6A21\u5F0F\u3002",
    repoHint: "\u9047\u5230\u95EE\u9898\u6216\u5EFA\u8BAE\uFF1F\u6B22\u8FCE\u524D\u5F80\u9879\u76EE\u4ED3\u5E93\u63D0\u4EA4 Issue\uFF1A",
    repoLink: "GitHub \u4ED3\u5E93 (Aragamiz/agyfast4dsh)",
    issuesLink: "\u53CD\u9988\u95EE\u9898 / \u63D0\u4EA4 Issue"
  };
  var EN = {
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
    timeoutHint: "Per-call timeout limit, range 10000\u2013600000 ms.",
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
    saving: "Saving\u2026",
    reload: "Refresh",
    savedNotice: "Settings saved. Restart DSH for changes to take effect.",
    restartBanner: "Pending changes require restarting DSH to take effect.",
    loadFailed: "Failed to load settings",
    saveFailed: "Failed to save settings",
    loading: "Loading settings\u2026",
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
    issuesLink: "Report an Issue"
  };
  function isZhLanguage(ctx) {
    try {
      const loc = ctx?.locale ?? (typeof ctx?.get === "function" ? ctx.get("locale") : void 0);
      const raw = (typeof loc?.current === "function" ? loc.current() : void 0) || loc?.locale || loc?.language || g.navigator?.language || "en";
      return String(raw).toLowerCase().startsWith("zh");
    } catch {
      return String(g.navigator?.language || "en").toLowerCase().startsWith("zh");
    }
  }
  function getDict(ctx) {
    return isZhLanguage(ctx) ? ZH : EN;
  }
  function installStyles() {
    const doc = g.document;
    if (!doc) return;
    if (doc.querySelector(`style[data-plugin-css="${STYLE_TAG_ID}"]`) !== null) return;
    const style = doc.createElement("style");
    style.dataset.plugin = PACKAGE_ID;
    style.dataset.pluginCss = STYLE_TAG_ID;
    style.textContent = CSS;
    doc.head.appendChild(style);
  }
  function readJson(res) {
    return res.text().then((text) => {
      if (!text) return null;
      try {
        return JSON.parse(text);
      } catch {
        return null;
      }
    });
  }
  function toDraft(snap) {
    const mode = snap.mode === "auto" ? "mcp-auto" : snap.mode;
    return {
      mode: mode === "mcp" || mode === "native" ? mode : "mcp-auto",
      autoWritePatch: snap.autoWritePatch !== false,
      fallbackToNativeWhenMissing: Boolean(snap.fallbackToNativeWhenMissing),
      autoSwitchToAutoOnDetect: snap.autoSwitchToAutoOnDetect !== false,
      mcpTimeoutMs: typeof snap.mcpTimeoutMs === "number" ? snap.mcpTimeoutMs : 18e4,
      debug: Boolean(snap.debug),
      injectRules: snap.injectRules !== false,
      injectSnapshot: snap.injectSnapshot !== false
    };
  }
  function activeModeLabel(activeMode, t) {
    if (activeMode === "official-mcp-client") return t.activeOfficial;
    if (activeMode === "mcp-bridge") return t.activeBridge;
    if (activeMode === "off") return t.activeOff;
    return t.activeNative;
  }
  if (g.__ModuleLoader__ && typeof g.__ModuleLoader__.load === "function") {
    g.__ModuleLoader__.load({
      id: PACKAGE_ID,
      factory: (require2) => {
        const React = require2("react");
        const h = React.createElement;
        let hostContext = null;
        function SettingsNavIcon(props) {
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
              focusable: "false"
            },
            h("path", {
              d: "M9.4 1.5 3.6 8.8h3.7L6.6 14.5l5.8-7.3H8.7l.7-5.7Z"
            })
          );
        }
        function SettingsPage() {
          const t = getDict(hostContext);
          const [snapshot, setSnapshot] = React.useState(null);
          const [draft, setDraft] = React.useState(null);
          const [loading, setLoading] = React.useState(true);
          const [saving, setSaving] = React.useState(false);
          const [error, setError] = React.useState(null);
          const [notice, setNotice] = React.useState(null);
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
              headers: { accept: "application/json" }
            }).then((res) => readJson(res).then((body) => ({ ok: res.ok, status: res.status, body }))).then(({ ok, status, body }) => {
              setLoading(false);
              if (!ok || !body) {
                setError(String(body?.error || `${t.loadFailed} (HTTP ${status})`));
                return;
              }
              const snap = body;
              setSnapshot(snap);
              setDraft(toDraft(snap));
            }).catch(() => {
              setLoading(false);
              setError(t.loadFailed);
            });
          }, [t.loadFailed]);
          React.useEffect(() => {
            load();
          }, [load]);
          const submitPayload = React.useCallback(
            (payload) => {
              if (typeof g.fetch !== "function") return;
              setSaving(true);
              setError(null);
              setNotice(null);
              g.fetch(SETTINGS_PATH, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify(payload)
              }).then((res) => readJson(res).then((body) => ({ ok: res.ok, status: res.status, body }))).then(({ ok, status, body }) => {
                setSaving(false);
                if (!ok || body?.ok === false) {
                  setError(String(body?.error || `${t.saveFailed} (HTTP ${status})`));
                  return;
                }
                if (body?.snapshot && typeof body.snapshot === "object") {
                  const nextSnap = body.snapshot;
                  setSnapshot(nextSnap);
                  setDraft(toDraft(nextSnap));
                }
                setNotice(t.savedNotice);
              }).catch(() => {
                setSaving(false);
                setError(t.saveFailed);
              });
            },
            [t.saveFailed, t.savedNotice]
          );
          const save = React.useCallback(() => {
            if (!draft) return;
            const timeoutVal = Number.isFinite(draft.mcpTimeoutMs) ? Math.min(6e5, Math.max(1e4, Math.trunc(draft.mcpTimeoutMs))) : 18e4;
            submitPayload({
              mode: draft.mode,
              autoWritePatch: draft.autoWritePatch,
              fallbackToNativeWhenMissing: draft.fallbackToNativeWhenMissing,
              autoSwitchToAutoOnDetect: draft.autoSwitchToAutoOnDetect,
              mcpTimeoutMs: timeoutVal,
              debug: draft.debug,
              injectRules: draft.injectRules,
              injectSnapshot: draft.injectSnapshot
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
              injectSnapshot: draft.injectSnapshot
            });
          }, [draft, submitPayload]);
          if (loading && !snapshot) {
            return h("div", { className: "agf-set" }, h("div", { className: "agf-msg" }, t.loading));
          }
          const nodeText = snapshot?.detectedNodePath ? `${snapshot.detectedNodePath}${snapshot.detectedNodeMajor ? ` (v${snapshot.detectedNodeMajor})` : ""}` : t.notFound;
          const agyFastText = snapshot?.detectedAgyFastPath ? `${snapshot.detectedAgyFastPath}${snapshot.detectedAgyFastSource ? ` [${snapshot.detectedAgyFastSource}]` : ""}` : t.notFound;
          const health = snapshot?.health;
          const showHealthAlert = Boolean(health && !health.ok);
          return h(
            "div",
            { className: "agf-set" },
            h(
              "div",
              { className: "agf-set__head" },
              h("h2", { className: "agf-set__title" }, t.title),
              snapshot ? h("span", { className: "agf-set__ver" }, `v${snapshot.pluginVersion || "0.1.0-beta.3"}`) : null
            ),
            snapshot?.autoSwitchedToAuto ? h(
              "div",
              { className: "agf-alert agf-alert--ok" },
              h("p", { className: "agf-alert__body" }, t.autoSwitchedBanner)
            ) : null,
            showHealthAlert && health ? h(
              "div",
              {
                className: health.status === "unhealthy" ? "agf-alert agf-alert--err" : "agf-alert"
              },
              h(
                "h3",
                { className: "agf-alert__title" },
                health.status === "unhealthy" ? t.unhealthyTitle : t.missingTitle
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
                    rel: "noreferrer"
                  },
                  t.installLink
                ),
                draft && draft.mode !== "native" ? h(
                  "button",
                  {
                    type: "button",
                    className: "agf-btn agf-btn--ghost",
                    disabled: saving,
                    onClick: switchToBetaNow
                  },
                  t.switchToBetaBtn
                ) : null
              )
            ) : null,
            snapshot?.restartRequired && !notice ? h("div", { className: "agf-msg agf-msg--warn" }, t.restartBanner) : null,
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
                  snapshot ? h(
                    "span",
                    {
                      className: snapshot.activeMode === "off" ? "agf-badge agf-badge--warn" : snapshot.activeMode === "native" ? "agf-badge" : "agf-badge agf-badge--ok"
                    },
                    activeModeLabel(snapshot.activeMode, t)
                  ) : "-"
                ),
                h("span", { className: "agf-kv__k" }, t.nodePath),
                h("span", { className: "agf-kv__v" }, nodeText),
                h("span", { className: "agf-kv__k" }, t.agyFastPath),
                h("span", { className: "agf-kv__v" }, agyFastText),
                h("span", { className: "agf-kv__k" }, t.patchPath),
                h("span", { className: "agf-kv__v" }, snapshot?.patchPath || t.notFound)
              )
            ),
            draft ? h(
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
                  h("span", { className: "agf-field__hint" }, t.modeHint)
                ),
                h(
                  "select",
                  {
                    className: "agf-select",
                    value: draft.mode,
                    onChange: (ev) => {
                      const nextMode = ev.target.value;
                      setDraft((prev) => prev ? { ...prev, mode: nextMode } : prev);
                    }
                  },
                  h("option", { value: "mcp-auto" }, t.modeMcpAuto),
                  h("option", { value: "mcp" }, t.modeMcp),
                  h("option", { value: "native" }, t.modeNative)
                )
              ),
              h(
                "div",
                { className: "agf-field" },
                h(
                  "div",
                  { className: "agf-field__meta" },
                  h("label", { className: "agf-field__label" }, t.timeoutLabel),
                  h("span", { className: "agf-field__hint" }, t.timeoutHint)
                ),
                h("input", {
                  type: "number",
                  className: "agf-input agf-input--num",
                  min: 1e4,
                  max: 6e5,
                  step: 1e3,
                  value: draft.mcpTimeoutMs,
                  onChange: (ev) => {
                    const val = Number.parseInt(ev.target.value, 10);
                    setDraft(
                      (prev) => prev ? { ...prev, mcpTimeoutMs: Number.isFinite(val) ? val : prev.mcpTimeoutMs } : prev
                    );
                  }
                })
              ),
              h(
                "div",
                { className: "agf-field" },
                h(
                  "div",
                  { className: "agf-field__meta" },
                  h("label", { className: "agf-field__label" }, t.injectRulesLabel),
                  h("span", { className: "agf-field__hint" }, t.injectRulesHint)
                ),
                h("input", {
                  type: "checkbox",
                  className: "agf-switch",
                  checked: draft.injectRules,
                  onChange: (ev) => {
                    const checked = Boolean(ev.target.checked);
                    setDraft((prev) => prev ? { ...prev, injectRules: checked } : prev);
                  }
                })
              ),
              h(
                "div",
                { className: "agf-field" },
                h(
                  "div",
                  { className: "agf-field__meta" },
                  h("label", { className: "agf-field__label" }, t.injectSnapshotLabel),
                  h("span", { className: "agf-field__hint" }, t.injectSnapshotHint)
                ),
                h("input", {
                  type: "checkbox",
                  className: "agf-switch",
                  checked: draft.injectSnapshot,
                  onChange: (ev) => {
                    const checked = Boolean(ev.target.checked);
                    setDraft((prev) => prev ? { ...prev, injectSnapshot: checked } : prev);
                  }
                })
              ),
              h(
                "div",
                { className: "agf-field" },
                h(
                  "div",
                  { className: "agf-field__meta" },
                  h("label", { className: "agf-field__label" }, t.fallbackBetaLabel),
                  h("span", { className: "agf-field__hint" }, t.fallbackBetaHint)
                ),
                h("input", {
                  type: "checkbox",
                  className: "agf-switch",
                  checked: draft.fallbackToNativeWhenMissing,
                  onChange: (ev) => {
                    const checked = Boolean(ev.target.checked);
                    setDraft(
                      (prev) => prev ? { ...prev, fallbackToNativeWhenMissing: checked } : prev
                    );
                  }
                })
              ),
              h(
                "div",
                { className: "agf-field" },
                h(
                  "div",
                  { className: "agf-field__meta" },
                  h("label", { className: "agf-field__label" }, t.autoSwitchLabel),
                  h("span", { className: "agf-field__hint" }, t.autoSwitchHint)
                ),
                h("input", {
                  type: "checkbox",
                  className: "agf-switch",
                  checked: draft.autoSwitchToAutoOnDetect,
                  onChange: (ev) => {
                    const checked = Boolean(ev.target.checked);
                    setDraft(
                      (prev) => prev ? { ...prev, autoSwitchToAutoOnDetect: checked } : prev
                    );
                  }
                })
              ),
              h(
                "div",
                { className: "agf-field" },
                h(
                  "div",
                  { className: "agf-field__meta" },
                  h("label", { className: "agf-field__label" }, t.autoWritePatchLabel),
                  h("span", { className: "agf-field__hint" }, t.autoWritePatchHint)
                ),
                h("input", {
                  type: "checkbox",
                  className: "agf-switch",
                  checked: draft.autoWritePatch,
                  onChange: (ev) => {
                    const checked = Boolean(ev.target.checked);
                    setDraft((prev) => prev ? { ...prev, autoWritePatch: checked } : prev);
                  }
                })
              ),
              h(
                "div",
                { className: "agf-field" },
                h(
                  "div",
                  { className: "agf-field__meta" },
                  h("label", { className: "agf-field__label" }, t.debugLabel),
                  h("span", { className: "agf-field__hint" }, t.debugHint)
                ),
                h("input", {
                  type: "checkbox",
                  className: "agf-switch",
                  checked: draft.debug,
                  onChange: (ev) => {
                    const checked = Boolean(ev.target.checked);
                    setDraft((prev) => prev ? { ...prev, debug: checked } : prev);
                  }
                })
              )
            ) : null,
            h(
              "div",
              { className: "agf-actions" },
              h(
                "button",
                {
                  type: "button",
                  className: "agf-btn",
                  disabled: saving || !draft,
                  onClick: save
                },
                saving ? t.saving : t.save
              ),
              h(
                "button",
                {
                  type: "button",
                  className: "agf-btn agf-btn--ghost",
                  disabled: loading || saving,
                  onClick: load
                },
                t.reload
              ),
              notice ? h("span", { className: "agf-msg agf-msg--warn" }, notice) : null,
              error ? h("span", { className: "agf-msg agf-msg--err" }, error) : null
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
                  t.repoLink
                ),
                h(
                  "a",
                  { className: "agf-link", href: ISSUES_URL, target: "_blank", rel: "noreferrer" },
                  t.issuesLink
                )
              )
            )
          );
        }
        const inject = ["slots"];
        function apply(ctx) {
          hostContext = ctx;
          installStyles();
          try {
            const loc = ctx.locale ?? (typeof ctx.get === "function" ? ctx.get("locale") : void 0);
            if (loc && typeof loc.register === "function") {
              const disposeLocale = loc.register(PACKAGE_ID, { zh: ZH, en: EN });
              if (typeof ctx.effect === "function") {
                ctx.effect(() => disposeLocale, "agyfast4dsh: locale");
              }
            }
          } catch {
          }
          try {
            ctx.slots.inject(
              SETTINGS_NAV_ICON_SLOT,
              () => ctx.slots.register(
                {
                  name: SETTINGS_NAV_ICON_SLOT,
                  id: SETTINGS_ENTRY_ID,
                  order: SETTINGS_ORDER,
                  label: () => getDict(hostContext).nav
                },
                SettingsNavIcon
              )
            );
          } catch {
          }
          try {
            ctx.slots.inject(
              SETTINGS_SLOT,
              () => ctx.slots.register(
                {
                  name: SETTINGS_SLOT,
                  id: SETTINGS_ENTRY_ID,
                  order: SETTINGS_ORDER,
                  label: () => getDict(hostContext).nav
                },
                () => h(SettingsPage, null)
              )
            );
          } catch {
          }
        }
        return { inject, apply };
      }
    });
  }
})();
