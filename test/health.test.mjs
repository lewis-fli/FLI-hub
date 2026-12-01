import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHealth, stateFromPower } from "../src/health.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const dealloc = JSON.parse(readFileSync(join(HERE, "fixtures", "vm-instanceview-deallocated.json"), "utf8"));
const RID = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg/providers/Microsoft.Compute/virtualMachines/vm";
const vmEntry = {
  id: "rapid-rag", status: "live",
  health: { source: "azure-vm", resourceId: "env:RAG_VM_RESOURCE_ID", window: { days: ["Mon", "Tue", "Wed", "Thu", "Fri"], start: "10:00", end: "12:00", timezone: "Europe/London" } },
};
const env = { IDENTITY_ENDPOINT: "http://127.0.0.1:41000/msi/token", IDENTITY_HEADER: "h", AZURE_CLIENT_ID: "client-id-placeholder", RAG_VM_RESOURCE_ID: RID };
const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

function fakeFetch(power, calls = []) {
  return async (url, opts = {}) => {
    calls.push({ url, opts });
    if (url.startsWith(env.IDENTITY_ENDPOINT)) return json(200, { access_token: "t" });
    const body = power === "fixture" ? dealloc : { statuses: [{ code: `PowerState/${power}` }] };
    return json(200, body);
  };
}
const vmState = async power => (await createHealth({ list: [vmEntry], env, fetchImpl: fakeFetch(power) }).getAll())["rapid-rag"];

test("running gives live (P1: also outside the window)", async () => assert.equal((await vmState("running")).state, "live"));
test("deallocated gives asleep with a window label (recorded fixture)", async () => {
  const s = await vmState("fixture");
  assert.equal(s.state, "asleep");
  assert.equal(s.label, "Opens Mon to Fri, 10:00");
});
test("starting gives asleep labelled waking", async () => {
  const s = await vmState("starting");
  assert.equal(s.state, "asleep");
  assert.equal(s.label, "waking");
});
test("stopping gives asleep", async () => assert.equal((await vmState("stopping")).state, "asleep"));
test("deallocating gives asleep", async () => assert.equal((await vmState("deallocating")).state, "asleep"));
test("stopped gives asleep", async () => assert.equal((await vmState("stopped")).state, "asleep"));
test("an unknown power state gives down", () => assert.equal(stateFromPower("PowerState/unknown"), "down"));
test("a failed ARM call gives down", async () => {
  const f = async url => (url.startsWith(env.IDENTITY_ENDPOINT) ? json(200, { access_token: "t" }) : json(500, {}));
  assert.equal((await createHealth({ list: [vmEntry], env, fetchImpl: f }).getAll())["rapid-rag"].state, "down");
});
test("http source: 500 gives down, 200 gives live", async () => {
  const e = { id: "x", status: "live", health: { source: "http", url: "https://example.invalid/h", expect: 200 } };
  assert.equal((await createHealth({ list: [e], fetchImpl: async () => json(500, {}) }).getAll()).x.state, "down");
  assert.equal((await createHealth({ list: [e], fetchImpl: async () => json(200, {}) }).getAll()).x.state, "live");
});
test("a timeout gives down", async () => {
  const e = { id: "x", status: "live", health: { source: "http", url: "https://example.invalid/h", expect: 200 } };
  const hang = (url, { signal }) => new Promise((_, rej) => signal.addEventListener("abort", () => rej(new Error("aborted"))));
  assert.equal((await createHealth({ list: [e], fetchImpl: hang }).getAll()).x.state, "down");
});
test("source none gives unmonitored with monitored:false and the registry status", async () => {
  const e = { id: "p", status: "pilot", health: { source: "none" } };
  const s = (await createHealth({ list: [e] }).getAll()).p;
  assert.equal(s.state, "unmonitored");
  assert.equal(s.monitored, false);
  assert.equal(s.status, "pilot");
});
test("the token request passes client_id and the identity header", async () => {
  const calls = [];
  await createHealth({ list: [vmEntry], env, fetchImpl: fakeFetch("running", calls) }).getAll();
  const tok = calls.find(c => c.url.startsWith(env.IDENTITY_ENDPOINT));
  assert.match(tok.url, /[?&]client_id=client-id-placeholder(&|$)/);
  assert.equal(tok.opts.headers["X-IDENTITY-HEADER"], "h");
});
test("results are cached for 60 s", async () => {
  let n = 0, t = 0;
  const f = async url => { if (!url.startsWith(env.IDENTITY_ENDPOINT)) n++; return url.startsWith(env.IDENTITY_ENDPOINT) ? json(200, { access_token: "t" }) : json(200, { statuses: [{ code: "PowerState/running" }] }); };
  const h = createHealth({ list: [vmEntry], env, fetchImpl: f, now: () => t });
  await h.getAll(); t = 59000; await h.getAll();
  assert.equal(n, 1);
  t = 60000; await h.getAll();
  assert.equal(n, 2);
});
