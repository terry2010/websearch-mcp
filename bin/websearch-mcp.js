#!/usr/bin/env node
// stdio MCP server — thin shell over free-search-core (createMcpServer).
// Also hosts the family-wide debug-log toggle CLI: `websearch-mcp log on|off|status`.
import { readFileSync } from "node:fs";
import { createScheduler, normalizeConfig, createMcpServer, logEvent, readDebugConfig, writeDebugConfig, logConfigPaths, loadUserConfig } from "free-search-core";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

// --- CLI mode: `log on|off|status` — writes the shared ~/.free-search/config.json.
// Host-agnostic: same toggle as free-mcp-search, one shared config covers the family.
if (process.argv[2] === "log") {
  const action = process.argv[3] ?? "status";
  const paths = logConfigPaths();
  if (action === "on") {
    writeDebugConfig(true);
    console.log(`debug log enabled — writing to ${paths.logDir}/free-search-<date>.jsonl`);
    console.log("(takes effect on next MCP server start; FS_LOG env still overrides the path)");
  } else if (action === "off") {
    writeDebugConfig(false);
    console.log("debug log disabled (default). Existing log files are kept.");
  } else if (action === "status") {
    const { debugLog } = readDebugConfig();
    console.log(`debug log: ${debugLog ? "ON" : "OFF (default)"}`);
    console.log(`config file: ${paths.configFile}`);
    console.log(`log folder:  ${paths.logDir}`);
    if (process.env.FS_LOG) console.log(`FS_LOG override active: ${process.env.FS_LOG}`);
  } else {
    console.error("usage: websearch-mcp log on|off|status");
    process.exit(2);
  }
  process.exit(0);
}

// User control file ~/.free-search/config.json is the base layer: chain ordering,
// disabledEngines, searxngUrl & friends documented in the README actually apply.
const cfg = normalizeConfig(loadUserConfig());
const scheduler = createScheduler({ env: process.env });
logEvent("server-start", { pid: process.pid, version });
const searchToolName = process.env.FS_TOOL_SEARCH || "web_search";
const fetchToolName = process.env.FS_TOOL_FETCH || "web_fetch";
const probeToolName = process.env.FS_TOOL_PROBE || "web_search_test";
await createMcpServer({ scheduler, cfg, fetchToolName, searchToolName, probeToolName, serverInfo: { name: "@websearch/mcp", version } }).serve();
