#!/usr/bin/env node
// stdio MCP server — keyless multi-engine web search tools for MCP hosts.
import { createScheduler, normalizeConfig } from "free-search-core";
import { createMcpServer } from "../lib/mcp-server.js";

const cfg = normalizeConfig({});
const scheduler = createScheduler({ env: process.env });
await createMcpServer({ scheduler, cfg }).serve();
