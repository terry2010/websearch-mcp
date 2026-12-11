// websearch-mcp LIVE e2e — spawn real server, MCP/JSON-RPC over stdio, real network.
// Complements mcp.test.js (offline behavioral). Run: npm run test:e2e
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BIN = new URL("../bin/websearch-mcp.js", import.meta.url).pathname;

async function session(exchange, timeoutMs = 90000) {
  const env = { ...process.env, FS_CACHE_DIR: mkdtempSync(join(tmpdir(), "fs-e2e-mcp-")) };
  const child = spawn("node", [BIN], { env, stdio: ["pipe", "pipe", "pipe"] });
  const pending = new Map();
  let buffer = "";
  child.stdout.on("data", (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.id !== undefined && pending.has(msg.id)) {
          pending.get(msg.id)(msg);
          pending.delete(msg.id);
        }
      } catch { /* partial output */ }
    }
  });
  let idc = 0;
  const send = (method, params) => new Promise((resolve) => {
    const id = ++idc;
    pending.set(id, resolve);
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
  const timer = setTimeout(() => { child.kill(); throw new Error("e2e session timeout"); }, timeoutMs);
  try { await exchange(send); } finally { clearTimeout(timer); child.kill(); }
}

const initParams = { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "e2e", version: "1.0" } };
const textOf = (msg) => (msg.result?.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("\n");

test("e2e MCP handshake + tools/list exposes the web_* trio with full schema", { timeout: 30000 }, async () => {
  await session(async (send) => {
    const init = await send("initialize", initParams);
    assert.ok(init.result?.serverInfo || init.result?.capabilities, "initialize failed");
    const list = await send("tools/list", {});
    const names = (list.result?.tools ?? []).map((t) => t.name).sort();
    assert.deepEqual(names, ["web_fetch", "web_search", "web_search_test"], `unexpected tool roster: ${names}`);
    for (const t of list.result.tools) {
      assert.equal(t._meta?.["anthropic/alwaysLoad"], true, `${t.name} missing alwaysLoad _meta — discovery regression!`);
    }
    assert.ok(typeof init.result?.instructions === "string" && init.result.instructions.length > 50, "initialize instructions missing/thin — discovery weapon regression!");
    const search = list.result.tools.find((t) => t.name === "web_search");
    const props = Object.keys(search.inputSchema?.properties ?? {});
    for (const want of ["query", "engine", "maxResults", "timeRange"]) {
      assert.ok(props.includes(want), `search schema missing '${want}' param — has: ${props}`);
    }
  });
});

test("e2e web_search live: real results over the wire", { timeout: 90000 }, async () => {
  await session(async (send) => {
    await send("initialize", initParams);
    const res = await send("tools/call", { name: "web_search", arguments: { query: "python latest stable release version", maxResults: 3 } });
    const text = textOf(res);
    assert.ok(!res.result?.isError, `tool returned error: ${text.slice(0, 200)}`);
    assert.ok(/https?:\/\//.test(text), `no URLs in search output: ${text.slice(0, 200)}`);
    console.log(`  [e2e] web_search output ${text.length} chars, head: ${text.slice(0, 100).replace(/\n/g, " ")}`);
  });
});

test("e2e web_fetch live: example.com content", { timeout: 60000 }, async () => {
  await session(async (send) => {
    await send("initialize", initParams);
    const res = await send("tools/call", { name: "web_fetch", arguments: { url: "https://example.com" } });
    const text = textOf(res);
    assert.ok(/documentation examples|example domain/i.test(text), `fetch content wrong: ${text.slice(0, 150)}`);
    const res2 = await send("tools/call", { name: "web_fetch", arguments: { url: "https://httpbin.org/html" } });
    const text2 = textOf(res2);
    assert.ok(/moby-?dick|herman melville/i.test(text2), `atypical-page fetch content wrong: ${text2.slice(0, 150)}`);
  });
});

test("e2e web_search_test live: probe matrix reports engine health", { timeout: 120000 }, async () => {
  await session(async (send) => {
    await send("initialize", initParams);
    const res = await send("tools/call", { name: "web_search_test", arguments: {} });
    const text = textOf(res);
    assert.ok(text.length > 100, `probe output too thin: ${text.slice(0, 150)}`);
    assert.ok(/bing|ddg|keenable|tavily|parallel|tinyfish/i.test(text), `probe output missing engine names: ${text.slice(0, 150)}`);
    const okIds = new Set([...text.matchAll(/^- (\w[\w-]*): ok ·/gm)].map((m) => m[1]));
    const inactiveIds = new Set([...text.matchAll(/^- (\w[\w-]*): (?:cooling down|not usable)/gm)].map((m) => m[1]));
    for (const id of inactiveIds) assert.ok(!okIds.has(id), `${id} reported both ok and inactive — false-alive masking!`);
    assert.ok(okIds.size >= 1, "probe reported zero ok engines — fleet fully dead?");
    const statusLines = [...text.matchAll(/^- \w[\w-]*: (?:ok|failed|skipped) ·/gm)];
    assert.ok(statusLines.length >= 5, `probe exercised only ${statusLines.length} engines — coverage regression`);
    console.log(`  [e2e] probe output ${text.length} chars`);
  }, 110000);
});

// ─── feature coverage additions (2026-12-11 audit-driven) ───

test("e2e env override: FS_TOOL_SEARCH renames the wire tool", { timeout: 30000 }, async () => {
  const customEnv = { ...process.env, FS_CACHE_DIR: mkdtempSync(join(tmpdir(), "fs-e2e-env-")), FS_TOOL_SEARCH: "zz_custom_search" };
  const child = spawn("node", [BIN], { env: customEnv, stdio: ["pipe", "pipe", "pipe"] });
  try {
    const out = await new Promise((resolve) => {
      let buf = "";
      child.stdout.on("data", (c) => {
        buf += c.toString();
        if (buf.includes('"tools"') || buf.split("\n").length > 3) resolve(buf);
      });
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: initParams }) + "\n");
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }) + "\n");
      setTimeout(() => resolve(buf), 4000);
    });
    assert.ok(out.includes("zz_custom_search"), `env override dead — roster lacks custom name: ${out.slice(0, 200)}`);
    assert.ok(!out.includes('"web_search"'), `default name leaked despite override`);
  } finally { child.kill(); }
});

test("e2e web_search fan-out: engine all returns consensus over the wire", { timeout: 120000 }, async () => {
  await session(async (send) => {
    await send("initialize", initParams);
    const res = await send("tools/call", { name: "web_search", arguments: { query: "opencode", engine: "all", maxResults: 3 } });
    const text = textOf(res);
    assert.ok(!res.result?.isError, `fan-out error: ${text.slice(0, 150)}`);
    assert.ok(text.length > 100, `fan-out thin: ${text.slice(0, 150)}`);
    console.log(`  [e2e] fan-out wire output ${text.length} chars`);
  }, 110000);
});

test("e2e web_search timeRange param accepted over the wire", { timeout: 90000 }, async () => {
  await session(async (send) => {
    await send("initialize", initParams);
    const res = await send("tools/call", { name: "web_search", arguments: { query: "python", timeRange: "week", maxResults: 2 } });
    const text = textOf(res);
    assert.ok(!res.result?.isError, `timeRange call error: ${text.slice(0, 150)}`);
  });
});

test("e2e error paths: empty query + unknown tool behave sanely", { timeout: 30000 }, async () => {
  await session(async (send) => {
    await send("initialize", initParams);
    const bad = await send("tools/call", { name: "web_search", arguments: { query: "" } });
    const badText = textOf(bad);
    assert.ok(bad.result?.isError || /empty|required|invalid/i.test(badText), `empty query not rejected: ${badText.slice(0, 120)}`);
    const unk = await send("tools/call", { name: "nonexistent_tool", arguments: {} }).catch(() => null);
    if (unk) {
      const ut = textOf(unk);
      assert.ok(unk.result?.isError || unk.error || /unknown/i.test(ut), `unknown tool not flagged`);
    }
  });
});
