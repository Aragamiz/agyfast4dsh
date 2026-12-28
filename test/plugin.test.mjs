import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import * as plugin from "../dist/index.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

async function makeTempWorkspace() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "agyfast4dsh-test-"));
  await fs.mkdir(path.join(dir, "src"), { recursive: true });
  await fs.writeFile(
    path.join(dir, "package.json"),
    JSON.stringify({ name: "sample-app", version: "1.0.0" }, null, 2),
    "utf8",
  );
  await fs.writeFile(
    path.join(dir, "src", "math.ts"),
    [
      "export function add(a: number, b: number): number {",
      "  return a + b;",
      "}",
      "",
      "export function greet(name: string): string {",
      "  return `hello ${name}`;",
      "}",
      "",
      "export class Calculator {",
      "  multiply(x: number, y: number): number {",
      "    return x * y;",
      "  }",
      "}",
      "",
    ].join("\n"),
    "utf8",
  );
  await fs.writeFile(
    path.join(dir, "src", "app.ts"),
    [
      'import { add, greet } from "./math.js";',
      "",
      "export const message = greet('dsh');",
      "export const total = add(2, 3);",
      "",
    ].join("\n"),
    "utf8",
  );
  return dir;
}

function createFakeContext({ withSystemPrompt = true, lateSystemPrompt = false } = {}) {
  const registered = new Map();
  const sections = new Map();
  const contexts = new Map();
  const effects = [];
  const lateInjectors = [];

  const systemPrompt = {
    section(entry) {
      sections.set(entry.name, entry);
      return () => sections.delete(entry.name);
    },
    context(entry) {
      contexts.set(entry.name, entry);
      return () => contexts.delete(entry.name);
    },
  };

  const ctx = {
    tools: {
      register(def) {
        if (registered.has(def.name)) {
          throw new Error(`Duplicate tool: ${def.name}`);
        }
        registered.set(def.name, def);
        return () => registered.delete(def.name);
      },
    },
    systemPrompt: withSystemPrompt && !lateSystemPrompt ? systemPrompt : undefined,
    get(name) {
      if (name === "tools") return this.tools;
      if (name === "systemPrompt") return this.systemPrompt;
      return undefined;
    },
    inject(deps, cb) {
      lateInjectors.push({ deps, cb });
      return () => {};
    },
    effect(factory) {
      effects.push(factory());
    },
  };

  return {
    ctx,
    registered,
    sections,
    contexts,
    effects,
    triggerLateSystemPrompt() {
      ctx.systemPrompt = systemPrompt;
      const cleanups = [];
      for (const item of lateInjectors) {
        if (item.deps.includes("systemPrompt")) {
          const cleanup = item.cb(ctx);
          if (typeof cleanup === "function") cleanups.push(cleanup);
        }
      }
      return cleanups;
    },
  };
}

test("contract: package.json, cordis.patch.yml, and plugin exports match", async () => {
  const pkg = JSON.parse(await fs.readFile(path.join(rootDir, "package.json"), "utf8"));
  const patch = await fs.readFile(path.join(rootDir, "cordis.patch.yml"), "utf8");

  assert.equal(plugin.name, "agyfast4dsh");
  assert.equal(pkg.name, "agyfast4dsh");
  assert.deepEqual(plugin.inject, ["tools"]);
  assert.equal(pkg.dsh?.bundle?.patch, "./cordis.patch.yml");
  assert.match(patch, /- id:\s*agyfast4dsh\b/);
  assert.match(patch, /name:\s*'agyfast4dsh'/);
});

test("config resolution, prefixing, subset filtering, and disabled mode", () => {
  const defaults = plugin.resolveConfig(undefined);
  assert.equal(defaults.enabled, true);
  assert.equal(defaults.tools.length, 5);
  assert.equal(defaults.toolPrefix, "");
  assert.equal(defaults.maxOutputBytes, 8800);

  const custom = plugin.resolveConfig({
    tools: ["batch_search", "unknown_tool", "apply_edits"],
    toolPrefix: "agy_",
    snapshotMaxBytes: 99999,
    maxOutputBytes: 100,
    injectRules: false,
  });
  assert.deepEqual(custom.tools, ["batch_search", "apply_edits"]);
  assert.equal(custom.toolPrefix, "agy_");
  assert.equal(custom.snapshotMaxBytes, 4096);
  assert.equal(custom.maxOutputBytes, 1000);
  assert.equal(custom.injectRules, false);

  const off = createFakeContext();
  const disposeOff = plugin.apply(off.ctx, { enabled: false });
  assert.equal(off.registered.size, 0);
  assert.equal(off.sections.size, 0);
  assert.equal(off.contexts.size, 0);
  disposeOff();

  const prefixed = createFakeContext();
  const disposePrefixed = plugin.apply(prefixed.ctx, {
    mode: "native",
    autoWritePatch: false,
    autoSwitchToAutoOnDetect: false,
    tools: ["batch_search", "quick_outline"],
    toolPrefix: "fast_",
  });
  assert.deepEqual([...prefixed.registered.keys()], ["fast_batch_search", "fast_quick_outline"]);
  assert.ok(prefixed.sections.get("agyfast4dsh:routing")?.text.includes("fast_batch_search"));
  disposePrefixed();
  assert.equal(prefixed.registered.size, 0);
  assert.equal(prefixed.sections.size, 0);
  assert.equal(prefixed.contexts.size, 0);
});

test("atomic rollback when a tool registration fails mid-way", () => {
  const fake = createFakeContext();
  let count = 0;
  fake.ctx.tools.register = (def) => {
    count++;
    if (count === 3) throw new Error("boom");
    fake.registered.set(def.name, def);
    return () => fake.registered.delete(def.name);
  };

  assert.throws(
    () =>
      plugin.apply(fake.ctx, {
        mode: "native",
        autoWritePatch: false,
        autoSwitchToAutoOnDetect: false,
      }),
    /boom/,
  );
  assert.equal(fake.registered.size, 0);
});

test("optional systemPrompt degrades gracefully and attaches on late inject", () => {
  const noSp = createFakeContext({ withSystemPrompt: false, lateSystemPrompt: false });
  const d1 = plugin.apply(noSp.ctx, {
    mode: "native",
    autoWritePatch: false,
    autoSwitchToAutoOnDetect: false,
  });
  assert.equal(noSp.registered.size, 5);
  assert.equal(noSp.sections.size, 0);
  d1();

  const lateSp = createFakeContext({ withSystemPrompt: true, lateSystemPrompt: true });
  const d2 = plugin.apply(lateSp.ctx, {
    mode: "native",
    autoWritePatch: false,
    autoSwitchToAutoOnDetect: false,
  });
  assert.equal(lateSp.registered.size, 5);
  assert.equal(lateSp.sections.size, 0);
  const cleanups = lateSp.triggerLateSystemPrompt();
  assert.equal(lateSp.sections.size, 1);
  assert.equal(lateSp.contexts.size, 1);
  for (const c of cleanups) c();
  d2();
  assert.equal(lateSp.sections.size, 0);
});

test("end-to-end tool execution, concurrency flags, session cwd, and abort guard", async () => {
  const ws = await makeTempWorkspace();
  const fake = createFakeContext();
  const dispose = plugin.apply(fake.ctx, {
    mode: "native",
    autoWritePatch: false,
    autoSwitchToAutoOnDetect: false,
  });
  const execCtx = { agent: { session: { header: { cwd: ws } } } };

  try {
    const batchSearch = fake.registered.get("batch_search");
    const quickOutline = fake.registered.get("quick_outline");
    const readSlices = fake.registered.get("read_slices");
    const applyEdits = fake.registered.get("apply_edits");
    const runChecks = fake.registered.get("run_checks");

    assert.equal(batchSearch.isConcurrencySafe({}), true);
    assert.equal(quickOutline.isConcurrencySafe({}), true);
    assert.equal(readSlices.isConcurrencySafe({}), true);
    assert.equal(applyEdits.isConcurrencySafe({}), false);
    assert.equal(runChecks.isConcurrencySafe({}), false);

    // Pre-aborted signal rejects so DSH dsh-tools classifies it as toolErrorResult.
    const ac = new AbortController();
    ac.abort();
    await assert.rejects(
      () =>
        batchSearch.execute(
          { queries: [{ type: "glob", pattern: "*" }] },
          { ...execCtx, signal: ac.signal },
        ),
      /aborted/i,
    );

    // batch_search using session cwd implicitly
    const searchRes = await batchSearch.execute(
      {
        queries: [
          { type: "glob", pattern: "src/*" },
          { type: "text", pattern: "Calculator" },
          { type: "symbol", pattern: "greet" },
        ],
      },
      execCtx,
    );
    assert.equal(searchRes.isError, false);
    assert.match(searchRes.text, /src\/math\.ts/);
    assert.match(searchRes.text, /Calculator/);
    assert.match(searchRes.text, /greet/);
    assert.equal(batchSearch.output.render({}, searchRes)[0].type, "text");

    // quick_outline
    const outlineRes = await quickOutline.execute(
      { paths: ["src/math.ts"], mode: "outline" },
      execCtx,
    );
    assert.equal(outlineRes.isError, false);
    assert.match(outlineRes.text, /Calculator/);
    assert.match(outlineRes.text, /multiply/);

    // read_slices
    const sliceRes = await readSlices.execute(
      { symbols: ["src/math.ts::greet"], lineRanges: ["src/app.ts:1-4"] },
      execCtx,
    );
    assert.equal(sliceRes.isError, false);
    assert.match(sliceRes.text, /return `hello \$\{name\}`/);
    assert.match(sliceRes.text, /import \{ add, greet \}/);

    // apply_edits (hunk + create + inline verify)
    const editRes = await applyEdits.execute(
      {
        edits: [
          {
            path: "src/app.ts",
            hunks: [{ target: "add(2, 3)", replacement: "add(20, 22)" }],
          },
          {
            path: "src/note.txt",
            create: "hello agyfast4dsh\n",
          },
        ],
        verify: 'node -e "console.log(42)"',
      },
      execCtx,
    );
    assert.equal(editRes.isError, false);
    const updatedApp = await fs.readFile(path.join(ws, "src", "app.ts"), "utf8");
    assert.match(updatedApp, /add\(20, 22\)/);
    const createdNote = await fs.readFile(path.join(ws, "src", "note.txt"), "utf8");
    assert.equal(createdNote, "hello agyfast4dsh\n");

    // run_checks (concurrent cross-platform commands)
    const checkRes = await runChecks.execute(
      {
        commands: [
          { name: "one", command: 'node -e "console.log(111)"' },
          { name: "two", command: 'node -e "console.log(222)"' },
        ],
        outputMode: "compact",
      },
      execCtx,
    );
    assert.equal(checkRes.isError, false);
    assert.match(checkRes.text, /PASS/);

    // run_checks failure handling (compact mode reports exit code)
    const failRes = await runChecks.execute(
      {
        commands: [
          { name: "ok", command: 'node -e "console.log(1)"' },
          { name: "bad", command: 'node -e "console.error(\'boom-err\'); process.exit(2)"' },
        ],
        outputMode: "compact",
      },
      execCtx,
    );
    assert.equal(failRes.isError, false);
    assert.match(failRes.text, /FAIL/);
    assert.match(failRes.text, /boom-err/);

    // apply_edits dryRun must not modify disk
    const dryRes = await applyEdits.execute(
      {
        dryRun: true,
        edits: [
          {
            path: "src/app.ts",
            hunks: [{ target: "add(20, 22)", replacement: "add(99, 99)" }],
          },
        ],
      },
      execCtx,
    );
    assert.equal(dryRes.isError, false);
    const afterDry = await fs.readFile(path.join(ws, "src", "app.ts"), "utf8");
    assert.match(afterDry, /add\(20, 22\)/);

    // Workspace snapshot context hook MUST return a synchronous string (DSH calls .indexOf on it).
    const ctxEntry = fake.contexts.get("agyfast4dsh:workspace-snapshot");
    const snapFirst = ctxEntry.text(execCtx);
    assert.equal(typeof snapFirst, "string");
    await new Promise((r) => setTimeout(r, 150));
    const snap = ctxEntry.text(execCtx);
    assert.equal(typeof snap, "string");
    assert.match(snap, /\[agyfast4dsh workspace snapshot\]/);
    assert.match(snap, /sample-app/);
    const snapCached = ctxEntry.text(execCtx);
    assert.equal(snapCached, snap);
    const emptySnap = ctxEntry.text({});
    assert.equal(emptySnap, "");

    // Ensure no Antigravity-only strings leaked into tool schemas or routing rules
    const routing = fake.sections.get("agyfast4dsh:routing")?.text || "";
    assert.doesNotMatch(routing, /Desktop 2\.0|sir_flash_lite|call_mcp_tool|mcp_agy-fast/i);
    for (const def of fake.registered.values()) {
      assert.doesNotMatch(def.description, /Desktop 2\.0|roots\/list|call_mcp_tool/i);
    }
  } finally {
    dispose();
    await fs.rm(ws, { recursive: true, force: true });
  }
});

test("spill paths follow DSH_HOME and default to ~/.dsh/cache/agyfast4dsh/spills", async () => {
  const cacheDir = plugin.resolveDshPluginCacheDir();
  assert.match(cacheDir, /agyfast4dsh$/);
  assert.doesNotMatch(cacheDir, /\.gemini/);
  const bundleText = await fs.readFile(path.join(rootDir, "dist", "index.mjs"), "utf8");
  assert.match(bundleText, /agyfast4dsh/);
  assert.match(bundleText, /\.dsh/);
});

test("debug mode writes structured JSONL events with safe arg summaries", async () => {
  const ws = await makeTempWorkspace();
  const logPath = path.join(ws, "debug.log");
  const fake = createFakeContext();
  const dispose = plugin.apply(fake.ctx, {
    mode: "native",
    autoWritePatch: false,
    autoSwitchToAutoOnDetect: false,
    debug: true,
    debugLogPath: logPath,
  });
  const execCtx = { agent: { session: { header: { cwd: ws } } } };

  try {
    const applyEdits = fake.registered.get("apply_edits");
    const res = await applyEdits.execute(
      {
        edits: [
          {
            path: "src/secret.txt",
            create: "SUPER_LONG_SECRET_FILE_BODY_SHOULD_BE_REDACTED",
          },
        ],
      },
      execCtx,
    );
    assert.equal(res.isError, false);
    const firstSnap = fake.contexts.get("agyfast4dsh:workspace-snapshot").text(execCtx);
    assert.equal(typeof firstSnap, "string");
    await new Promise((r) => setTimeout(r, 150));
    const warmSnap = fake.contexts.get("agyfast4dsh:workspace-snapshot").text(execCtx);
    assert.equal(typeof warmSnap, "string");
    assert.ok(warmSnap.length > 0);
  } finally {
    dispose();
  }

  const raw = await fs.readFile(logPath, "utf8");
  const events = raw
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.ok(events.some((e) => e.event === "plugin:apply"));
  assert.ok(events.some((e) => e.event === "systemPrompt:attached" && e.mode === "immediate"));
  assert.ok(events.some((e) => e.event === "snapshot:result" && e.cacheHit === false));
  const toolEv = events.find((e) => e.event === "tool:call" && e.tool === "apply_edits");
  assert.ok(toolEv);
  assert.equal(toolEv.cwdSource, "session.header.cwd");
  assert.equal(toolEv.args.edits[0].create, "<46 chars>");
  assert.doesNotMatch(raw, /SUPER_LONG_SECRET_FILE_BODY_SHOULD_BE_REDACTED/);
  assert.ok(events.some((e) => e.event === "plugin:dispose"));

  await fs.rm(ws, { recursive: true, force: true });
});

test("dsh-tools error contract: invalid args/cwd/failures throw while run_checks non-zero resolves", async () => {
  const ws = await makeTempWorkspace();
  const fake = createFakeContext();
  const dispose = plugin.apply(fake.ctx, {
    mode: "native",
    autoWritePatch: false,
    autoSwitchToAutoOnDetect: false,
  });
  const execCtx = { agent: { session: { header: { cwd: ws } } } };

  try {
    const batchSearch = fake.registered.get("batch_search");
    const applyEdits = fake.registered.get("apply_edits");
    const runChecks = fake.registered.get("run_checks");

    // Non-string cwd must reject (triggers DSH toolErrorResult).
    await assert.rejects(
      () => batchSearch.execute({ cwd: 12345, queries: [{ type: "glob", pattern: "*" }] }, execCtx),
      /'cwd' must be a string path/i,
    );

    // Non-existent cwd must reject.
    await assert.rejects(
      () =>
        batchSearch.execute(
          { cwd: path.join(ws, "does-not-exist"), queries: [{ type: "glob", pattern: "*" }] },
          execCtx,
        ),
      /cwd does not exist/i,
    );

    // Tool-level validation/match errors (isError: true internally) must reject.
    await assert.rejects(
      () =>
        applyEdits.execute(
          {
            edits: [
              {
                path: "src/app.ts",
                hunks: [{ target: "MISSING_TARGET_STRING_XYZ", replacement: "x" }],
              },
            ],
          },
          execCtx,
        ),
      /MISSING_TARGET_STRING_XYZ|not found|no match/i,
    );

    // Command non-zero exit with complete diagnostic report must resolve normally (isError: false).
    const checkFail = await runChecks.execute(
      {
        commands: [{ name: "exit2", command: 'node -e "console.error(\'diag-fail\'); process.exit(2)"' }],
        outputMode: "compact",
      },
      execCtx,
    );
    assert.equal(checkFail.isError, false);
    assert.match(checkFail.text, /FAIL/);
    assert.match(checkFail.text, /diag-fail/);

    // Verify package.json#files includes docs/
    const pkg = JSON.parse(await fs.readFile(path.join(rootDir, "package.json"), "utf8"));
    assert.ok(Array.isArray(pkg.files) && pkg.files.includes("docs/"));
  } finally {
    dispose();
    await fs.rm(ws, { recursive: true, force: true });
  }
});

test("F2/F3: dynamic workingDirectory.ensure and in-flight AbortSignal cancellation", async () => {
  const ws1 = await makeTempWorkspace();
  const ws2 = await makeTempWorkspace();
  await fs.writeFile(path.join(ws2, "src", "dynamic-marker.txt"), "dynamic-cwd-ok\n", "utf8");

  const fake = createFakeContext();
  let ensureCalls = 0;
  fake.ctx.workingDirectory = {
    async ensure() {
      ensureCalls++;
      return ws2;
    },
  };
  const origGet = fake.ctx.get.bind(fake.ctx);
  fake.ctx.get = (name) => (name === "workingDirectory" ? fake.ctx.workingDirectory : origGet(name));

  const dispose = plugin.apply(fake.ctx, {
    mode: "native",
    autoWritePatch: false,
    autoSwitchToAutoOnDetect: false,
  });
  const execCtx = { agent: { session: { header: { cwd: ws1 } } } };

  try {
    const batchSearch = fake.registered.get("batch_search");
    const runChecks = fake.registered.get("run_checks");

    // Explicit absolute cwd must bypass workingDirectory.ensure()
    const explicitRes = await batchSearch.execute(
      { cwd: ws1, queries: [{ type: "glob", pattern: "src/*" }] },
      execCtx,
    );
    assert.doesNotMatch(explicitRes.text, /dynamic-marker\.txt/);
    assert.equal(ensureCalls, 0);

    // Without explicit cwd, tool follows workingDirectory.ensure() -> ws2
    const dynRes = await batchSearch.execute(
      { queries: [{ type: "glob", pattern: "src/*" }] },
      execCtx,
    );
    assert.match(dynRes.text, /dynamic-marker\.txt/);
    assert.equal(ensureCalls, 1);

    // A1 regression: passing an un-aborted host signal with failFast:false must NOT cancel sibling checks
    const hostAc = new AbortController();
    const nonFailFastRes = await runChecks.execute(
      {
        commands: [
          { name: "fail-1", command: 'node -e "process.exit(1)"' },
          { name: "ok-2", command: 'node -e "setTimeout(() => console.log(\'DONE_2\'), 120)"' },
        ],
        failFast: false,
        outputMode: "compact",
      },
      { ...execCtx, signal: hostAc.signal },
    );
    assert.equal(nonFailFastRes.isError, false);
    assert.match(nonFailFastRes.text, /1\/2 passed, 1 failed/);
    assert.doesNotMatch(nonFailFastRes.text, /cancelled \(failFast\)/);

    // In-flight abort terminates long-running run_checks promptly
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 100);
    const t0 = Date.now();
    await assert.rejects(
      () =>
        runChecks.execute(
          {
            commands: [{ name: "sleep", command: 'node -e "setTimeout(() => {}, 10000)"' }],
          },
          { ...execCtx, signal: ac.signal },
        ),
      /aborted/i,
    );
    assert.ok(Date.now() - t0 < 5000, "Abort did not cancel in-flight command promptly");
  } finally {
    dispose();
    await fs.rm(ws1, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    await fs.rm(ws2, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

test("MCP Bridge mode: auto-discovery, AGY_FAST_CACHE_DIR, error throwing, and fallback", async () => {
  const ws = await makeTempWorkspace();
  const mockServerPath = path.join(ws, "mock-mcp-server.mjs");
  await fs.writeFile(
    mockServerPath,
    [
      'let buf = "";',
      'process.stdin.setEncoding("utf8");',
      'process.stdin.on("data", (chunk) => {',
      '  buf += chunk;',
      '  let idx;',
      '  while ((idx = buf.indexOf("\\n")) !== -1) {',
      '    const line = buf.slice(0, idx).trim();',
      '    buf = buf.slice(idx + 1);',
      '    if (!line) continue;',
      '    const msg = JSON.parse(line);',
      '    if (msg.method === "initialize") {',
      '      process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: "2024-11-05", capabilities: {} } }) + "\\n");',
      '    } else if (msg.method === "tools/call") {',
      '      // B2 regression: emit a server-initiated ping with colliding id before replying',
      '      process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, method: "ping" }) + "\\n");',
      '      const { name, arguments: args } = msg.params;',
      '      if (args.forceError) {',
      '        process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { isError: true, content: [{ type: "text", text: "mock mcp failure" }] } }) + "\\n");',
      '      } else {',
      '        process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { isError: false, content: [{ type: "text", text: JSON.stringify({ tool: name, cwd: args.cwd, cacheDir: process.env.AGY_FAST_CACHE_DIR || "" }) }] } }) + "\\n");',
      '      }',
      '    }',
      '  }',
      '});',
    ].join("\n"),
    "utf8",
  );

  const fake = createFakeContext();
  const dispose = plugin.apply(fake.ctx, {
    mode: "mcp",
    autoWritePatch: false,
    serverPath: mockServerPath,
    mcpTimeoutMs: 180_000,
  });
  const execCtx = { agent: { session: { header: { cwd: ws } } } };

  try {
    const batchSearch = fake.registered.get("batch_search");
    assert.equal(batchSearch.isConcurrencySafe({}), true);
    const res = await batchSearch.execute(
      { queries: [{ type: "glob", pattern: "*" }] },
      execCtx,
    );
    const parsed = JSON.parse(res.text);
    assert.equal(parsed.tool, "batch_search");
    assert.equal(parsed.cwd, ws);
    assert.match(parsed.cacheDir, /agyfast4dsh/);

    await assert.rejects(
      () =>
        batchSearch.execute(
          { queries: [{ type: "glob", pattern: "*" }], forceError: true },
          execCtx,
        ),
      /mock mcp failure/,
    );
  } finally {
    dispose();
  }

  // Official dsh-mcp-client auto-config lifecycle (dsh-windows-mcp pattern)
  const patchPath = path.join(ws, "cordis.patch.yml");
  await fs.writeFile(patchPath, "- id: ui-settings\n  config:\n    enabled: true\n", "utf8");

  // 1st boot: writes marked block & backup, serves via bridge until DSH restart
  const firstBoot = createFakeContext();
  const dFirst = plugin.apply(firstBoot.ctx, {
    mode: "mcp-auto",
    autoWritePatch: true,
    profilePatchPath: patchPath,
    serverPath: mockServerPath,
    mcpTimeoutMs: 180_000,
  });
  assert.equal(firstBoot.registered.size, 5);
  dFirst();

  const patchAfterFirst = await fs.readFile(patchPath, "utf8");
  assert.match(patchAfterFirst, /# >>> agyfast4dsh: mcp-bridge \(machine written\) >>>/);
  assert.match(patchAfterFirst, /id: agyfast-mcp-bridge/);
  assert.match(patchAfterFirst, /disabled: false/);
  assert.match(patchAfterFirst, /toolCallTimeoutMs: 180000/);
  assert.equal(plugin.isOfficialMcpBridgeActiveInContent(patchAfterFirst), true);
  assert.ok(await fs.stat(`${patchPath}.bak-agyfast4dsh`));

  // 2nd boot (after restart): official dsh-mcp-client owns tools -> plugin registers 0 duplicate tools
  // and switches routing rules to mcp__agyfast__* prefix
  const secondBoot = createFakeContext();
  const dSecond = plugin.apply(secondBoot.ctx, {
    mode: "mcp-auto",
    autoWritePatch: true,
    profilePatchPath: patchPath,
    serverPath: mockServerPath,
    mcpTimeoutMs: 180_000,
  });
  assert.equal(secondBoot.registered.size, 0);
  const mcpRules = secondBoot.sections.get("agyfast4dsh:routing")?.text || "";
  assert.match(mcpRules, /mcp__agyfast__batch_search/);
  dSecond();

  // Switch back to native Beta (with autoSwitchToAutoOnDetect: false): auto-disables official MCP block
  const nativeBoot = createFakeContext();
  const dNative = plugin.apply(nativeBoot.ctx, {
    mode: "native",
    autoWritePatch: true,
    autoSwitchToAutoOnDetect: false,
    profilePatchPath: patchPath,
  });
  assert.equal(nativeBoot.registered.size, 5);
  dNative();
  const patchAfterNative = await fs.readFile(patchPath, "utf8");
  assert.match(patchAfterNative, /disabled: true/);
  assert.equal(plugin.isOfficialMcpBridgeActiveInContent(patchAfterNative), false);

  await fs.rm(ws, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

test("C1/C4: apply_edits abort before write, apply_edits(verify) in-flight abort, batch_search abort, and PLUGIN_VERSION", async () => {
  const ws = await makeTempWorkspace();
  const fake = createFakeContext();
  const dispose = plugin.apply(fake.ctx, {
    mode: "native",
    autoWritePatch: false,
    autoSwitchToAutoOnDetect: false,
  });
  const execCtx = { agent: { session: { header: { cwd: ws } } } };

  try {
    const applyEdits = fake.registered.get("apply_edits");
    const batchSearch = fake.registered.get("batch_search");
    const readSlices = fake.registered.get("read_slices");
    const quickOutline = fake.registered.get("quick_outline");

    // C4: PLUGIN_VERSION matches package.json version and is bundled into dist/index.mjs (no hardcoded 0.1.0)
    const pkgJson = JSON.parse(await fs.readFile(path.join(rootDir, "package.json"), "utf8"));
    const mcpBridgeSrc = await fs.readFile(path.join(rootDir, "src", "mcp-bridge.ts"), "utf8");
    assert.equal(plugin.PLUGIN_VERSION, pkgJson.version);
    assert.ok(mcpBridgeSrc.includes(`export const PLUGIN_VERSION = "${pkgJson.version}";`));
    assert.match(mcpBridgeSrc, /clientInfo:\s*\{\s*name:\s*"agyfast4dsh",\s*version:\s*PLUGIN_VERSION\s*\}/);

    // C1: pre-aborted apply_edits must NOT write to disk
    const acPre = new AbortController();
    acPre.abort();
    const untouchedTarget = path.join(ws, "src", "aborted-create.txt");
    await assert.rejects(
      () =>
        applyEdits.execute(
          {
            edits: [{ path: "src/aborted-create.txt", create: "should not be written\n" }],
          },
          { ...execCtx, signal: acPre.signal },
        ),
      /aborted/i,
    );
    await assert.rejects(() => fs.stat(untouchedTarget), /ENOENT/);

    // C1: pre-aborted read_slices & quick_outline must reject cleanly
    await assert.rejects(
      () => readSlices.execute({ lineRanges: ["src/app.ts:1-2"] }, { ...execCtx, signal: acPre.signal }),
      /aborted/i,
    );
    await assert.rejects(
      () => quickOutline.execute({ paths: ["src/math.ts"] }, { ...execCtx, signal: acPre.signal }),
      /aborted/i,
    );

    // apply_edits(verify) in-flight cancellation terminates promptly
    const acVerify = new AbortController();
    setTimeout(() => acVerify.abort(), 120);
    const tVerify0 = Date.now();
    await assert.rejects(
      () =>
        applyEdits.execute(
          {
            edits: [{ path: "src/verify-cancel.txt", create: "created before verify\n" }],
            verify: 'node -e "setTimeout(() => {}, 10000)"',
          },
          { ...execCtx, signal: acVerify.signal },
        ),
      /aborted/i,
    );
    assert.ok(Date.now() - tVerify0 < 5000, "Abort did not cancel in-flight apply_edits(verify) promptly");

    // batch_search in-flight cancellation (via delayed workingDirectory.ensure)
    const fakeDelayed = createFakeContext();
    fakeDelayed.ctx.workingDirectory = {
      async ensure(_agent, signal) {
        await new Promise((resolve) => {
          const t = setTimeout(resolve, 250);
          signal?.addEventListener("abort", () => {
            clearTimeout(t);
            resolve();
          }, { once: true });
        });
        return ws;
      },
    };
    const origGet = fakeDelayed.ctx.get.bind(fakeDelayed.ctx);
    fakeDelayed.ctx.get = (name) =>
      name === "workingDirectory" ? fakeDelayed.ctx.workingDirectory : origGet(name);
    const disposeDelayed = plugin.apply(fakeDelayed.ctx, {
      mode: "native",
      autoWritePatch: false,
      autoSwitchToAutoOnDetect: false,
    });
    try {
      const delayedSearch = fakeDelayed.registered.get("batch_search");
      const acSearch = new AbortController();
      setTimeout(() => acSearch.abort(), 40);
      const tSearch0 = Date.now();
      await assert.rejects(
        () =>
          delayedSearch.execute(
            { queries: [{ type: "glob", pattern: "src/*" }] },
            { ...execCtx, signal: acSearch.signal },
          ),
        /aborted/i,
      );
      assert.ok(Date.now() - tSearch0 < 5000, "Abort did not cancel batch_search promptly");
    } finally {
      disposeDelayed();
    }
  } finally {
    dispose();
    await fs.rm(ws, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

test("client UI settings bridge: snapshot, patch persistence, loopback guard, and client bundle", async () => {
  const ws = await makeTempWorkspace();
  const patchPath = path.join(ws, "cordis.patch.yml");
  await fs.writeFile(
    patchPath,
    [
      "- id: agyfast4dsh",
      "  config:",
      "    enabled: true",
      "    mode: 'mcp-auto'",
      "    debug: false",
      "",
    ].join("\n"),
    "utf8",
  );

  try {
    // dist/client.mjs must exist and register via DSH __ModuleLoader__
    const clientCode = await fs.readFile(path.join(rootDir, "dist", "client.mjs"), "utf8");
    assert.match(clientCode, /__ModuleLoader__/);
    assert.match(clientCode, /agyfast4dsh\/settings/);

    // Loopback origin check
    assert.equal(
      plugin.isSameOriginLoopback({ origin: "http://127.0.0.1:3000", host: "127.0.0.1:3000" }),
      true,
    );
    assert.equal(
      plugin.isSameOriginLoopback({ origin: "https://evil.example.com", host: "127.0.0.1:3000" }),
      false,
    );

    // Snapshot + saveSettingsPatch round-trip
    const cfg = plugin.resolveConfig({ mode: "mcp-auto", debug: false, profilePatchPath: patchPath });
    const snap = plugin.getSettingsSnapshot({
      config: cfg,
      activeMode: "official-mcp-client",
      profilePatchPath: patchPath,
    });
    assert.equal(snap.mode, "mcp-auto");
    assert.equal(snap.pluginVersion, plugin.PLUGIN_VERSION);

    const saved = plugin.saveSettingsPatch(
      {
        mode: "native",
        debug: true,
        mcpTimeoutMs: 240_000,
        fallbackToNativeWhenMissing: true,
        autoSwitchToAutoOnDetect: false,
      },
      { currentConfig: cfg, profilePatchPath: patchPath },
    );
    assert.equal(saved.ok, true);
    assert.equal(saved.restartRequired, true);
    const updatedPatch = await fs.readFile(patchPath, "utf8");
    assert.match(updatedPatch, /mode:\s*'native'/);
    assert.match(updatedPatch, /debug:\s*true/);
    assert.match(updatedPatch, /mcpTimeoutMs:\s*240000/);
    assert.match(updatedPatch, /fallbackToNativeWhenMissing:\s*true/);
    assert.match(updatedPatch, /autoSwitchToAutoOnDetect:\s*false/);

    // Verify webServer optional route registration in apply()
    const routes = [];
    const fake = createFakeContext();
    fake.ctx.webServer = {
      register(entry) {
        routes.push(entry);
        return () => {};
      },
    };
    const origGet = fake.ctx.get.bind(fake.ctx);
    fake.ctx.get = (name) => (name === "webServer" ? fake.ctx.webServer : origGet(name));
    const dispose = plugin.apply(fake.ctx, {
      mode: "native",
      autoWritePatch: false,
      autoSwitchToAutoOnDetect: false,
    });
    assert.ok(routes.some((r) => r.path === plugin.SETTINGS_ROUTE));
    dispose();
  } finally {
    await fs.rm(ws, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

test("health validation: missing/unhealthy agy-fast defaults OFF, optional Beta fallback, and startup auto-switch to mcp-auto", async () => {
  const ws = await makeTempWorkspace();
  const patchPath = path.join(ws, "cordis.patch.yml");
  await fs.writeFile(
    patchPath,
    [
      "- id: agyfast4dsh",
      "  config:",
      "    mode: 'native'",
      "    autoWritePatch: true",
      "",
    ].join("\n"),
    "utf8",
  );

  const prevDisable = process.env.AGYFAST4DSH_DISABLE_DEFAULT_DISCOVERY;
  process.env.AGYFAST4DSH_DISABLE_DEFAULT_DISCOVERY = "1";

  try {
    // 1) Missing agy-fast + default fallbackToNativeWhenMissing=false => OFF (0 tools, 0 prompts, settings route still mounted)
    const missingHealth = plugin.checkAgyFastHealth();
    assert.equal(missingHealth.status, "missing");
    assert.equal(missingHealth.ok, false);
    assert.match(missingHealth.installUrl, /INK-Q\/agy-fast/);

    const routes = [];
    const offFake = createFakeContext();
    offFake.ctx.webServer = {
      register(entry) {
        routes.push(entry);
        return () => {};
      },
    };
    const origGet = offFake.ctx.get.bind(offFake.ctx);
    offFake.ctx.get = (name) => (name === "webServer" ? offFake.ctx.webServer : origGet(name));
    const dOff = plugin.apply(offFake.ctx, {
      mode: "mcp-auto",
      autoWritePatch: false,
    });
    assert.equal(offFake.registered.size, 0);
    assert.equal(offFake.sections.size, 0);
    assert.ok(routes.some((r) => r.path === plugin.SETTINGS_ROUTE));
    dOff();

    // 2) Missing agy-fast + fallbackToNativeWhenMissing=true => automatically runs Beta native (5 tools)
    const fbFake = createFakeContext();
    const dFb = plugin.apply(fbFake.ctx, {
      mode: "mcp-auto",
      autoWritePatch: false,
      fallbackToNativeWhenMissing: true,
    });
    assert.equal(fbFake.registered.size, 5);
    assert.equal(fbFake.sections.size, 1);
    dFb();

    // 3) Unhealthy (empty/corrupted) agy-fast file => status 'unhealthy' and defaults OFF
    const emptyServer = path.join(ws, "empty-mcp-server.mjs");
    await fs.writeFile(emptyServer, "", "utf8");
    const badHealth = plugin.checkAgyFastHealth(emptyServer);
    assert.equal(badHealth.status, "unhealthy");
    assert.equal(badHealth.ok, false);
    const badFake = createFakeContext();
    const dBad = plugin.apply(badFake.ctx, {
      mode: "mcp-auto",
      autoWritePatch: false,
      serverPath: emptyServer,
    });
    assert.equal(badFake.registered.size, 0);
    dBad();

    // 4) Startup auto-switch: when in native mode + autoSwitchToAutoOnDetect=true and healthy agy-fast is detected,
    //    plugin automatically switches to mcp-auto and updates cordis.patch.yml
    const healthyServer = path.join(ws, "healthy-mcp-server.mjs");
    await fs.writeFile(healthyServer, "console.log('ok');\n", "utf8");
    const okHealth = plugin.checkAgyFastHealth(healthyServer);
    assert.equal(okHealth.status, "ok");
    assert.equal(okHealth.ok, true);

    const autoSwitchFake = createFakeContext();
    const dSwitch = plugin.apply(autoSwitchFake.ctx, {
      mode: "native",
      autoWritePatch: true,
      autoSwitchToAutoOnDetect: true,
      serverPath: healthyServer,
      profilePatchPath: patchPath,
    });
    assert.equal(autoSwitchFake.registered.size, 5);
    dSwitch();

    const patchAfterAutoSwitch = await fs.readFile(patchPath, "utf8");
    assert.match(patchAfterAutoSwitch, /mode:\s*'mcp-auto'/);
    assert.equal(plugin.isOfficialMcpBridgeActiveInContent(patchAfterAutoSwitch), true);
  } finally {
    if (prevDisable === undefined) {
      delete process.env.AGYFAST4DSH_DISABLE_DEFAULT_DISCOVERY;
    } else {
      process.env.AGYFAST4DSH_DISABLE_DEFAULT_DISCOVERY = prevDisable;
    }
    await fs.rm(ws, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

test("settings route admission: auth required, fail-closed without connection, and v0.4.1 outliners", async () => {
  const ws = await makeTempWorkspace();
  try {
    // 1) Route admission tests (fail-closed when connection is absent, allow/deny via requestRejection)
    const routes = [];
    const fakeWebServer = {
      register(entry) {
        routes.push(entry);
        return () => {};
      },
    };
    let mockConn;
    const dispose = plugin.registerSettingsRoutes(fakeWebServer, {
      getConfig: () => plugin.resolveConfig({ mode: "native" }),
      getActiveMode: () => "native",
      getConnection: () => mockConn,
    });
    const route = routes.find((r) => r.path === plugin.SETTINGS_ROUTE);
    assert.ok(route);
    assert.equal(route.auth, "required");

    const invoke = async (method = "GET") => {
      let status = 0;
      let body = "";
      await route.handler(
        { method, headers: { host: "127.0.0.1:3000" } },
        {
          writeHead(code) {
            status = code;
          },
          end(chunk) {
            body += String(chunk ?? "");
          },
        },
      );
      return { status, json: JSON.parse(body) };
    };

    // Fail-closed when connection service is missing
    mockConn = undefined;
    const missingRes = await invoke("GET");
    assert.equal(missingRes.status, 403);
    assert.equal(missingRes.json.ok, false);

    // Rejects when requestRejection returns 401
    mockConn = { requestRejection: () => 401 };
    const deniedRes = await invoke("GET");
    assert.equal(deniedRes.status, 401);

    // Allows when requestRejection returns undefined
    mockConn = { requestRejection: () => undefined };
    const okRes = await invoke("GET");
    assert.equal(okRes.status, 200);
    assert.equal(okRes.json.pluginVersion, plugin.PLUGIN_VERSION);
    dispose();

    // 2) v0.4.1 Objective-C / Lua / Makefile outliners work via quick_outline
    await fs.writeFile(
      path.join(ws, "sample.lua"),
      "local function greet(name)\n  return 'hi ' .. name\nend\n",
      "utf8",
    );
    await fs.writeFile(
      path.join(ws, "Makefile"),
      "build:\n\techo building\n\ntest: build\n\techo testing\n",
      "utf8",
    );
    const fake = createFakeContext(ws);
    const dNative = plugin.apply(fake.ctx, {
      mode: "native",
      autoWritePatch: false,
      autoSwitchToAutoOnDetect: false,
    });
    const qo = fake.registered.get("quick_outline");
    assert.ok(qo);
    const out = await qo.execute({ cwd: ws, paths: ["sample.lua", "Makefile"] }, {});
    assert.equal(out.isError, false);
    assert.match(out.text, /greet/);
    assert.match(out.text, /build/);
    dNative();
  } finally {
    await fs.rm(ws, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});
