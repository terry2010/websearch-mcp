// Artifact validation: npm pack the repo, install the tarball into a clean temp
// dir, spawn the INSTALLED bin, and run a live MCP smoke exchange. This catches
// bundleDependencies/packing regressions that repo-level tests cannot see.
import assert from "node:assert/strict";
import { execSync, spawn } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const repo = new URL("..", import.meta.url).pathname;
const work = mkdtempSync(join(tmpdir(), "fs-artifact-"));
console.log(`[artifact] packing in ${repo}`);
execSync(`npm pack --pack-destination "${work}"`, { cwd: repo, stdio: "pipe" });
const tgz = readdirSync(work).find((f) => f.endsWith(".tgz"));
assert.ok(tgz, "npm pack produced no tarball");
const inst = join(work, "inst");
execSync(`mkdir -p "${inst}"`, { stdio: "pipe" });
execSync(`npm install --no-audit --no-fund --silent "${join(work, tgz)}"`, { cwd: inst, stdio: "pipe" });
const binDir = join(inst, "node_modules", ".bin");
const bins = readdirSync(binDir);
console.log(`[artifact] installed, bins: ${bins}`);
const binName = bins.find((b) => b.includes("search") || b.includes("mcp"));
assert.ok(binName, `no search/mcp bin in artifact install: ${bins}`);

const child = spawn(join(binDir, binName), [], { env: { ...process.env, FS_CACHE_DIR: join(work, "cache") }, stdio: ["pipe", "pipe", "pipe"] });
let buffer = "";
const result = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("artifact handshake timeout")), 25000);
  child.stdout.on("data", (chunk) => {
    buffer += chunk.toString();
    const nl = buffer.indexOf("\n");
    if (nl >= 0) {
      try {
        const msg = JSON.parse(buffer.slice(0, nl));
        if (msg.id === 1) { clearTimeout(timer); resolve(msg); }
      } catch { /* partial */ }
    }
  });
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "artifact-test", version: "1.0" } } }) + "\n");
  child.on("exit", (code) => reject(new Error(`server exited early code=${code}`)));
}).finally(() => child.kill());
assert.ok(result.result?.capabilities || result.result?.serverInfo, "artifact server handshake invalid");
console.log("[artifact] PASS — packed artifact installs, spawns, and answers MCP initialize");
rmSync(work, { recursive: true, force: true });
