#!/usr/bin/env node
/**
 * MCP (Model Context Protocol) stdio server for the Cinematic Animation Engine. Zero dependencies (plain JSON-RPC 2.0).
 * Run:  node --import tsx tools/mcp-server.mjs        (tsx lets Node import the engine's TypeScript directly)
 * Tools: get_capabilities, get_digest, validate_project, list_examples, get_example, render_video (spawns tools/render.mjs)
 */
import { readFileSync, readdirSync } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path"; import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { getCapabilities, capabilitiesDigest } = await import("../src/engine/studio/capabilities.ts");
const { validateProject } = await import("../src/engine/studio/validate.ts");
const ex = () => readdirSync(path.join(root, "src/examples")).filter((f) => f.endsWith(".json"));
const TOOLS = [
  { name: "get_capabilities", description: "Structured description of everything the engine supports. section: engine|characters|animations|environments|effects|cameras|lighting|output|schema", inputSchema: { type: "object", properties: { section: { type: "string" } } } },
  { name: "get_digest", description: "Ultra-compact (~1.5k token) text digest of all names/params — put this in your prompt before writing a project.", inputSchema: { type: "object", properties: {} } },
  { name: "validate_project", description: "Validate project JSON. Returns precise errors (path, message, 'did you mean' hint), warnings, and a summary (duration, frames).", inputSchema: { type: "object", properties: { project: { type: "object" } }, required: ["project"] } },
  { name: "list_examples", description: "List example projects.", inputSchema: { type: "object", properties: {} } },
  { name: "get_example", description: "Return an example project JSON by file name.", inputSchema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] } },
  { name: "render_video", description: "Render project JSON to MP4 with the offline renderer (needs `npm run build`, playwright + ffmpeg). Resumable.", inputSchema: { type: "object", properties: { project: { type: "object" }, out: { type: "string" }, scale: { type: "number" }, fps: { type: "number" }, resolution: { type: "string" } }, required: ["project", "out"] } },
];
const text = (o) => ({ content: [{ type: "text", text: typeof o === "string" ? o : JSON.stringify(o, null, 1) }] });
async function call(name, a = {}) {
  switch (name) {
    case "get_capabilities": return text(getCapabilities(a.section));
    case "get_digest": return text(capabilitiesDigest());
    case "validate_project": return text(validateProject(a.project));
    case "list_examples": return text(ex());
    case "get_example": return text(readFileSync(path.join(root, "src/examples", path.basename(a.name)), "utf8"));
    case "render_video": {
      const v = validateProject(a.project); if (!v.ok) return { ...text(v), isError: true };
      const tmp = path.join(root, "out", `mcp_${Date.now()}.json`); (await import("node:fs")).mkdirSync(path.join(root, "out"), { recursive: true }); (await import("node:fs")).writeFileSync(tmp, JSON.stringify(a.project));
      const args = ["tools/render.mjs", tmp, a.out, ...(a.scale ? ["--scale", a.scale] : []), ...(a.fps ? ["--fps", a.fps] : []), ...(a.resolution ? ["--res", a.resolution] : [])].map(String);
      const log = await new Promise((r) => { let s = ""; const c = spawn("node", args, { cwd: root }); c.stdout.on("data", (d) => (s += d)); c.stderr.on("data", (d) => (s += d)); c.on("close", (code) => r(`exit ${code}\n${s.split("\n").slice(-12).join("\n")}`)); });
      return text(log);
    }
    default: throw new Error("unknown tool " + name);
  }
}
let buf = "";
process.stdin.on("data", async (d) => {
  buf += d; let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue;
    let m; try { m = JSON.parse(line); } catch { continue; }
    const reply = (result, error) => m.id !== undefined && process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: m.id, ...(error ? { error } : { result }) }) + "\n");
    try {
      if (m.method === "initialize") reply({ protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "cinematic-animation-engine", version: "1.0.0" } });
      else if (m.method === "tools/list") reply({ tools: TOOLS });
      else if (m.method === "tools/call") reply(await call(m.params.name, m.params.arguments));
      else if (m.method === "ping") reply({});
      else if (m.id !== undefined) reply(undefined, { code: -32601, message: "method not found" });
    } catch (e) { reply(undefined, { code: -32000, message: e.message }); }
  }
});
