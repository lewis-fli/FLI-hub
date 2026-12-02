// FLI Hub server (plan step 4; contract docs/api-contract.md). Node built-ins only.
import http from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve, sep, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadRegistry, validateRegistry } from "./registry.mjs";
import { startupCheck, principalFor, withAvailability, ADMIN_ROLE } from "./auth.mjs";
import { createHealth } from "./health.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
  ".ico": "image/x-icon", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
};

// "## YYYY-MM-DD | TAG | Title" headings ("·" also accepted as the separator); body = following lines until
// the next "## " line. Anything before the first heading (title, HTML comment) is ignored.
export function parseAnnouncements(md) {
  const items = [];
  let cur = null;
  let inComment = false;
  for (const line of md.split(/\r?\n/)) {
    const m = /^##\s+(\d{4}-\d{2}-\d{2})\s+[|·]\s+([^|·]+?)\s+[|·]\s+(.+)$/.exec(line);
    if (m) { cur = { date: m[1], tag: m[2].trim(), title: m[3].trim(), body: "" }; items.push(cur); continue; }
    if (line.includes("<!--")) inComment = true;
    if (inComment) { if (line.includes("-->")) inComment = false; continue; }
    if (cur && line.trim()) cur.body = (cur.body ? cur.body + " " : "") + line.trim();
  }
  return items.sort((a, b) => b.date.localeCompare(a.date));
}

export function createApp({
  registryPath = join(ROOT, "registry", "tools.json"),
  publicDir = join(ROOT, "public"),
  announcementsPath = join(ROOT, "content", "announcements.md"),
  env = process.env,
  fetchImpl = fetch,
} = {}) {
  startupCheck(env);
  const reg = loadRegistry(registryPath);
  if (!reg.ok) throw new Error("registry invalid:\n" + reg.errors.join("\n"));
  const health = createHealth({ list: reg.list, env, fetchImpl });
  const pubRoot = resolve(publicDir);

  const send = (res, code, body, type = "application/json") => {
    res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  };

  function serveStatic(res, rawPath) {
    let p;
    try { p = decodeURIComponent(rawPath); } catch { return send(res, 404, { error: "not found" }); }
    if (p.includes("\0")) return send(res, 404, { error: "not found" });
    let file = resolve(pubRoot, "." + p);
    if (file !== pubRoot && !file.startsWith(pubRoot + sep)) return send(res, 404, { error: "not found" });
    if (!extname(p) && !(existsSync(file) && statSync(file).isFile())) file = join(pubRoot, "index.html");
    if (!existsSync(file) || !statSync(file).isFile()) return send(res, 404, { error: "not found" });
    send(res, 200, readFileSync(file), TYPES[extname(file).toLowerCase()] || "application/octet-stream");
  }

  return async function handler(req, res) {
    const rawPath = (req.url || "/").split("?")[0];
    if (rawPath === "/healthz") return send(res, 200, "ok", "text/plain; charset=utf-8");
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { error: "method not allowed" });

    const who = principalFor(req, env);
    if (!who) return send(res, 401, { error: "unauthenticated" });
    const isAdmin = who.roles.includes(ADMIN_ROLE);

    try {
      switch (rawPath) {
        case "/api/me": return send(res, 200, { name: who.name, roles: who.roles, isAdmin });
        case "/api/tools": return send(res, 200, { tools: withAvailability(reg.list, who.roles) });
        case "/api/health": return send(res, 200, { health: await health.getAll() });
        case "/api/announcements": {
          const md = existsSync(announcementsPath) ? readFileSync(announcementsPath, "utf8") : "";
          return send(res, 200, { items: parseAnnouncements(md) });
        }
        case "/api/registry-report": {
          if (!isAdmin) return send(res, 403, { error: "forbidden" });
          const fresh = validateRegistry(JSON.parse(readFileSync(registryPath, "utf8")));
          return send(res, 200, { entries: reg.list.length, schema: { ok: fresh.ok, errors: fresh.errors }, health: await health.getAll() });
        }
      }
      if (rawPath.startsWith("/api/")) return send(res, 404, { error: "not found" });
      return serveStatic(res, rawPath);
    } catch {
      return send(res, 500, { error: "internal error" });
    }
  };
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("src/server.mjs")) {
  const handler = createApp();
  const port = Number(process.env.PORT || 8080);
  http.createServer(handler).listen(port, () => console.log(`fli-hub listening on ${port}`));
}
