#!/usr/bin/env node
// stdio MCP server — thin shell over free-search-core (createMcpServer).
import { readFileSync } from "node:fs";
import { createScheduler, normalizeConfig, createMcpServer } from "free-search-core";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const cfg = normalizeConfig({});
const scheduler = createScheduler({ env: process.env });
await createMcpServer({ scheduler, cfg, fetchToolName: "web_fetch", probeToolName: "web_search_test", serverInfo: { name: "@websearch/mcp", version } }).serve();
