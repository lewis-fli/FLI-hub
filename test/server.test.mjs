import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import os from "node:os";
import { createApp, parseAnnouncements } from "../src/server.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let tmp, server, port;
const tools = JSON.parse(readFileSync(join(ROOT, "registry", "tools.json"), "utf8"));
const extra = {
  id: "new-sample-tool", name: "New Sample", category: "utilities", summary: "Added by test",
  launch: { type: "web", url: "https://example.invalid/new" }, role: "Hub.NewSample.User",
  health: { source: "none" }, status: "pilot", owner: "Training lead", ownerContact: "owner-tbc@example.invalid",
  icon: { letter: "N", colour: "#00B0BE" },
};

function raw(path, principal) {
  return new Promise((res, rej) => {
    const req = http.request({ host: "127.0.0.1", port, path, method: "GET", headers: principal ? { "x-ms-client-principal": principal } : {} }, r => {
      let b = ""; r.on("data", d => (b += d)); r.on("end", () => res({ status: r.statusCode, body: b }));
    });
    req.on("error", rej); req.end();
  });
}
const p = roles => Buffer.from(JSON.stringify({ role_typ: "roles", claims: roles.map(v => ({ typ: "roles", val: v })) })).toString("base64");

before(async () => {
  tmp = mkdtempSync(join(os.tmpdir(), "fli-hub-srv-"));
  mkdirSync(join(tmp, "public"));
  writeFileSync(join(tmp, "public", "index.html"), "<!doctype html><title>hub</title>");
  writeFileSync(join(tmp, "tools.json"), JSON.stringify([...tools, extra]));
  writeFileSync(join(tmp, "ann.md"), "## 2026-12-01 · Release · Sample\nBody line.\n");
  const app = createApp({ registryPath: join(tmp, "tools.json"), publicDir: join(tmp, "public"), announcementsPath: join(tmp, "ann.md"), env: {} });
  server = http.createServer(app);
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  port = server.address().port;
});
after(() => { server.close(); rmSync(tmp, { recursive: true, force: true }); });

test("traversal with ../ is refused", async () => assert.equal((await raw("/../tools.json", p([]))).status, 404));
test("encoded traversal is refused", async () => {
  assert.equal((await raw("/%2e%2e/tools.json", p([]))).status, 404);
  assert.equal((await raw("/%2e%2e%2ftools.json", p([]))).status, 404);
  assert.equal((await raw("/..%5ctools.json", p([]))).status, 404);
});
test("no principal gives 401", async () => assert.equal((await raw("/api/me")).status, 401));
test("admin-only route gives 403 without Hub.Admin, 200 with it", async () => {
  assert.equal((await raw("/api/registry-report", p(["Hub.PipeLearn.User"]))).status, 403);
  const r = await raw("/api/registry-report", p(["Hub.Admin"]));
  assert.equal(r.status, 200);
  assert.equal(JSON.parse(r.body).schema.ok, true);
});
test("a valid new registry entry appears in /api/tools with no code change", async () => {
  const r = JSON.parse((await raw("/api/tools", p(["Hub.NewSample.User"]))).body);
  const t = r.tools.find(x => x.id === "new-sample-tool");
  assert.ok(t);
  assert.equal(t.available, true);
});
test("/healthz needs no principal and reveals nothing", async () => {
  const r = await raw("/healthz");
  assert.equal(r.status, 200);
  assert.equal(r.body, "ok");
});
test("SPA fallback serves index.html for a path with no dot", async () => {
  const r = await raw("/catalogue", p([]));
  assert.equal(r.status, 200);
  assert.match(r.body, /<title>hub<\/title>/);
});
test("announcements are parsed newest first", () => {
  const items = parseAnnouncements("# Announcements\n<!-- format note -->\n## 2026-11-01 · Learning · Old\nA\n## 2026-12-01 | Release | New\nB\n");
  assert.deepEqual(items.map(i => i.title), ["New", "Old"]);
  assert.equal(items[0].tag, "Release");
  assert.equal(items[0].body, "B");
});
test("an invalid registry stops the server starting", () => {
  writeFileSync(join(tmp, "bad.json"), JSON.stringify([{ id: "Bad Id" }]));
  assert.throws(() => createApp({ registryPath: join(tmp, "bad.json"), env: {} }), /registry invalid/);
});
