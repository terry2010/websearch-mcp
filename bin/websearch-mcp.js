#!/usr/bin/env node
// stdio MCP server — thin shell over free-search-core (createMcpServer), tool names env-overridable.
import { readFileSync } from "node:fs";
import { createScheduler, normalizeConfig, createMcpServer } from "free-search-core";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const cfg = normalizeConfig({});
const scheduler = createScheduler({ env: process.env });
const searchToolName = process.env.FS_TOOL_SEARCH || "search";
const fetchToolName = process.env.FS_TOOL_FETCH || "fetch";
const probeToolName = process.env.FS_TOOL_PROBE || "probe";
await createMcpServer({ scheduler, cfg, fetchToolName, searchToolName, probeToolName, serverInfo: { name: "@websearch/mcp", version } }).serve();
