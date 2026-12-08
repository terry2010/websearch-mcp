// websearch-mcp MCP server behavioral tests — spawn bin, JSON-RPC over stdio pipes.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";

const BIN = new URL("../bin/websearch-mcp.js", import.meta.url).pathname;
const html = (q) => `<html><head><title>${q} - Search</title></head><body><ol id="b_results"><li class="b_algo"><h2><a href="https://example.com/${q}">${q} result one</a></h2><p>${q} snippet one padding text here</p></li><li class="b_algo"><h2><a href="https://example.org/${q}-two">${q} result two</a></h2><p>${q} snippet two more padding text</p></li></ol>${"<!-- serp chrome padding -->".repeat(120)}</body></html>`;
let server, port, baseEnv;
before(async () => {
  server = http.createServer((req, res) => {
    const q = (new URL(req.url, "http://x").searchParams.get("q") ?? "opencode").replace(/\W/g, "") || "opencode";
    res.setHeader("content-type", "text/html").end(html(q));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  port = server.address().port;
  baseEnv = { ...process.env, FS_CACHE_DIR: `/tmp/fs-websearch-mcp-test-${port}`, HTTP_PROXY: undefined, HTTPS_PROXY: undefined, http_proxy: undefined, https_proxy: undefined, ALL_PROXY: undefined, all_proxy: undefined, FS_ALIYUN_MCP_URL: `http://127.0.0.1:${port}/fs_aliyun_mcp_url`, FS_ANYSEARCH_URL: `http://127.0.0.1:${port}/fs_anysearch_url`, FS_BAIDU_CHAT_URL: `http://127.0.0.1:${port}/fs_baidu_chat_url`, FS_BAIDU_WEB_URL: `http://127.0.0.1:${port}/fs_baidu_web_url`, FS_BING_URL: `http://127.0.0.1:${port}/fs_bing_url`, FS_BOCHA_URL: `http://127.0.0.1:${port}/fs_bocha_url`, FS_DDG_HTML_URL: `http://127.0.0.1:${port}/fs_ddg_html_url`, FS_DDG_LITE_URL: `http://127.0.0.1:${port}/fs_ddg_lite_url`, FS_DOUBAO_SEARCH_URL: `http://127.0.0.1:${port}/fs_doubao_search_url`, FS_EXA_MCP_URL: `http://127.0.0.1:${port}/fs_exa_mcp_url`, FS_EXA_URL: `http://127.0.0.1:${port}/fs_exa_url`, FS_FIRECRAWL_URL: `http://127.0.0.1:${port}/fs_firecrawl_url`, FS_JINA_URL: `http://127.0.0.1:${port}/fs_jina_url`, FS_KEENABLE_MCP_URL: `http://127.0.0.1:${port}/fs_keenable_mcp_url`, FS_KEENABLE_URL: `http://127.0.0.1:${port}/fs_keenable_url`, FS_METASO_URL: `http://127.0.0.1:${port}/fs_metaso_url`, FS_OUTCRAWL_URL: `http://127.0.0.1:${port}/fs_outcrawl_url`, FS_PARALLEL_MCP_URL: `http://127.0.0.1:${port}/fs_parallel_mcp_url`, FS_PARALLEL_URL: `http://127.0.0.1:${port}/fs_parallel_url`, FS_SERP_BAIDU_BASE: `http://127.0.0.1:${port}/fs_serp_baidu_base`, FS_SERP_SO: `http://127.0.0.1:${port}/fs_serp_so`, FS_SERP_SOGOU_BASE: `http://127.0.0.1:${port}/fs_serp_sogou_base`, FS_SERP_TOUTIAO_BASE: `http://127.0.0.1:${port}/fs_serp_toutiao_base`, FS_SERP_WECHAT_BASE: `http://127.0.0.1:${port}/fs_serp_wechat_base`, FS_SERPBASE_URL: `http://127.0.0.1:${port}/fs_serpbase_url`, FS_SERPER_URL: `http://127.0.0.1:${port}/fs_serper_url`, FS_SERPLY_URL: `http://127.0.0.1:${port}/fs_serply_url`, FS_TAVILY_URL: `http://127.0.0.1:${port}/fs_tavily_url`, FS_TINYFISH_MCP_URL: `http://127.0.0.1:${port}/fs_tinyfish_mcp_url`, FS_TINYFISH_URL: `http://127.0.0.1:${port}/fs_tinyfish_url`, FS_YOUCOM_FREE_URL: `http://127.0.0.1:${port}/fs_youcom_free_url`, FS_YOUCOM_URL: `http://127.0.0.1:${port}/fs_youcom_url`, FS_ZHIHU_MCP_URL: `http://127.0.0.1:${port}/fs_zhihu_mcp_url`, FS_ZHIPU_URL: `http://127.0.0.1:${port}/fs_zhipu_url` };
});
after(() => server.close());

// spawn the server, exchange JSON-RPC messages, collect responses by id
async function session(exchange) {
  const child = spawn("node", [BIN], { env: baseEnv, stdio: ["pipe", "pipe", "pipe"] });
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
      } catch { /* ignore partial/garbage */ }
    }
  });
  const send = (msg) => new Promise((resolve) => {
    pending.set(msg.id, resolve);
    child.stdin.write(JSON.stringify(msg) + "\n");
  });
  try {
    await exchange(send);
  } finally {
    child.kill();
  }
}

test("initialize handshake carries package identity @websearch/mcp", async () => {
  await session(async (send) => {
    const res = await send({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
    assert.equal(res.result.serverInfo.name, "@websearch/mcp");
    assert.ok(res.result.serverInfo.version);
    assert.ok(res.result.protocolVersion);
  });
}, 15000);

test("tools/list exposes web_search and free_search_test", async () => {
  await session(async (send) => {
    const res = await send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    const names = res.result.tools.map((t) => t.name);
    assert.deepEqual(names.sort(), ["free_search_test", "web_fetch", "web_search"]);
  });
}, 15000);

test("web_search end-to-end against mock engine endpoints", async () => {
  await session(async (send) => {
    const res = await send({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "web_search", arguments: { query: "opencode", engine: "bing" } } });
    assert.match(res.result.content[0].text, /example\.(com|org)/);
  });
}, 30000);

test("free_search_test probe returns engine health lines", async () => {
  await session(async (send) => {
    const res = await send({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "free_search_test", arguments: { engine: "bing" } } });
    assert.match(res.result.content[0].text, /Engine test/);
    assert.match(res.result.content[0].text, /bing: /);
  });
}, 30000);

test("fetch tool end-to-end against mock endpoint", async () => {
  await session(async (send) => {
    const res = await send({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "web_fetch", arguments: { url: `http://127.0.0.1:${port}/fetch-target` } } });
    assert.match(res.result.content[0].text, /Fetched: /);
    assert.match(res.result.content[0].text, /result one|opencode/);
  });
}, 30000);

test("tools/list includes the fetch tool web_fetch", async () => {
  await session(async (send) => {
    const res = await send({ jsonrpc: "2.0", id: 6, method: "tools/list" });
    const names = res.result.tools.map((t) => t.name);
    assert.ok(names.includes("web_fetch"));
  });
}, 15000);
