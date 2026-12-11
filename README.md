# @websearch/mcp

[![npm](https://img.shields.io/npm/v/@websearch/mcp)](https://www.npmjs.com/package/@websearch/mcp)
[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![engines](https://img.shields.io/badge/keyless%20engines-25-blue)](https://github.com/terry2010/free-search-core)
[![llms.txt](https://img.shields.io/badge/llms.txt-agent--readable-purple)](llms.txt)


Keyless web search MCP server — stdio tools for Claude Code, Cursor and MCP hosts, 25 free engines, no API keys.

Part of the [free-search](https://github.com/terry2010/free-search) family — the same keyless multi-engine engine chain, packaged under this name.

## Works with every agent host

One MCP server, every harness. Dedicated zero-approval plugins exist for most hosts — or configure the MCP server directly anywhere:

| Host | Install |
|---|---|
| Claude Code | `claude plugin marketplace add terry2010/claude-free-search` |
| Cursor / Antigravity / Kilo / Mistral Vibe / Cline / JetBrains Junie / Warp | see the `terry2010/<host>-free-search` repos on GitHub |
| Copilot CLI | `copilot plugin install terry2010/copilot-free-search` |
| Codex | `~/.codex/config.toml` `[mcp_servers]` — command `npx`, args `["-y", "free-mcp-search"]` |
| Any other MCP host | stdio: `npx -y free-mcp-search` |

Zero keys, zero accounts, works with any model — including local and non-US models that hosted search tools abandon.

## Install

```bash
npm install -g @websearch/mcp
```

## Use

```bash
websearch-mcp          # starts the stdio MCP server (meant for MCP host configuration)
```

Point your MCP host at it:

```json
{ "mcpServers": { "websearch-mcp": { "command": "npx", "args": ["-y", "@websearch/mcp"] } } }
```

Tools exposed: `web_search` (search with fallback or fan-out), `web_fetch` (fetch a page as clean markdown) and `web_search_test` (live engine health probe).

## Why it exists

- **Zero API keys, zero accounts** — every engine in the chain is free and anonymous
- **Failure-aware fallback** — soft-blocked or rate-limited engines cool down automatically, the chain reorders itself
- **25 engines** — Bing, DuckDuckGo, Baidu-family, independent indexes and more
- **Consensus fan-out** — `--all` queries engines in parallel and ranks URLs seen by multiple engines higher

## Family

- [free-search](https://www.npmjs.com/package/free-search) — flagship CLI + MCP server
- [free-search-core](https://www.npmjs.com/package/free-search-core) — the engine chain library everything here is built on
- [opencode-free-search](https://www.npmjs.com/package/opencode-free-search) — opencode plugin
- [pi-free-search](https://www.npmjs.com/package/pi-free-search) — pi coding agent extension

Sibling packages sharing the same engine chain: installing more than one is fine — overlapping command names resolve to the same implementation.

## License

MIT
