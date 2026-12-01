/* Local preview of the whole Netlify site, functions included, with an in-memory database:
 *   SESSION_SECRET=… ADMIN_EMAIL=you@x ADMIN_PASSWORD=… node tests/dev-server.mjs   ->  http://localhost:8888
 * Set MONGODB_URI instead to use a real database (needs `npm install`). */
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { fakeDb } from "./fake-mongo.mjs";
import { execFile } from "node:child_process";
import admin from "../netlify/functions/admin.mjs";
import content from "../netlify/functions/content.mjs";
import miss from "../netlify/functions/chat-miss.mjs";
import submit from "../netlify/functions/submit.mjs";
import track from "../netlify/functions/track.mjs";

if ((process.env.MONGODB_URI || "").includes("<db_password>")) { console.error("Put the Atlas password in .env (replace <db_password>) and run again."); process.exit(1); }
if (!process.env.MONGODB_URI) globalThis.__RRPL_TEST_DB__ = fakeDb();
const root = fileURLToPath(new URL("../website/", import.meta.url));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".json": "application/json", ".pdf": "application/pdf" };
const port = +(process.env.PORT || 8888);
/* Locally there is no Netlify: "Publish site" calls this address instead, which runs the same build on this computer. */
if (!process.env.NETLIFY_BUILD_HOOK) process.env.NETLIFY_BUILD_HOOK = `http://localhost:${port}/__local-build`;
const repo = fileURLToPath(new URL("../", import.meta.url));
const run = (cmd, args) => new Promise((ok, fail) => execFile(cmd, args, { cwd: repo, env: process.env }, (err, out, errOut) => (err ? fail(new Error((errOut || err.message).trim())) : ok(out.trim()))));
async function localBuild() {
  const log = [];
  if (process.env.MONGODB_URI) log.push(await run(process.execPath, ["scripts/pull-content.mjs"]));
  log.push(await run("python3", ["site-src/build.py"]));
  console.log("Local publish:\n  " + log.join("\n  "));
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  if (url.pathname === "/__local-build" && req.method === "POST") {
    try { await localBuild(); res.writeHead(200); res.end("ok"); } catch (e) { console.error("Local publish failed:", e.message); res.writeHead(500); res.end(e.message); }
    return;
  }
  const fn = url.pathname.startsWith("/api/admin") ? admin : url.pathname === "/api/content" ? content : url.pathname === "/api/chat-miss" ? miss : url.pathname === "/api/submit" ? submit : url.pathname === "/api/track" ? track : null;
  if (fn) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const r = await fn(new Request(url, { method: req.method, headers: req.headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks) }));
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer())); return;
  }
  let p = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, "");
  if (!extname(p) && !p.endsWith("/")) { res.writeHead(301, { Location: url.pathname + "/" + url.search }); res.end(); return; }
  if (p.endsWith("/")) p += "index.html";
  try { const body = await readFile(join(root, p)); res.writeHead(200, { "Content-Type": TYPES[extname(p)] || "application/octet-stream" }); res.end(body); }
  catch { res.writeHead(404); res.end("Not found"); }
}).listen(port, () => console.log(`RRPL preview on http://localhost:${port}  (admin: /admin/)`));
