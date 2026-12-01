// Tool health (plan step 3; spec AC4 as amended in draft 4, P1 = Live while running).
// azure-vm: managed-identity token from IDENTITY_ENDPOINT (user-assigned identity, so client_id is passed:
//   https://learn.microsoft.com/en-us/azure/app-service/overview-managed-identity, ms.date 2026-04-14),
//   then ARM virtualMachines/{name}/instanceView and its PowerState/* status.
// http: 2xx within 5 s = live. none: registry status, monitored false.

const TIMEOUT_MS = 5000;
const ARM = "https://management.azure.com";
const VM_API = "2025-04-01"; // Documented for instanceView: learn.microsoft.com/en-us/rest/api/compute/virtual-machines/instance-view (checked 2026-12-01).

export const ASLEEP_STATES = ["starting", "stopping", "deallocating", "deallocated", "stopped"];

export function stateFromPower(code) {
  const p = String(code || "").replace(/^PowerState\//, "").toLowerCase();
  if (p === "running") return "live";
  if (ASLEEP_STATES.includes(p)) return "asleep";
  return "down";
}

export function windowLabel(w, power) {
  if (String(power).toLowerCase().endsWith("starting")) return "waking";
  if (!w) return null;
  const days = w.days.length === 5 && w.days[0] === "Mon" && w.days[4] === "Fri" ? "Mon to Fri" : w.days.join(", ");
  return `Opens ${days}, ${w.start}`;
}

async function withTimeout(fetchImpl, url, opts = {}) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try { return await fetchImpl(url, { ...opts, signal: ac.signal }); } finally { clearTimeout(t); }
}

async function armToken(fetchImpl, env) {
  const u = new URL(env.IDENTITY_ENDPOINT);
  u.searchParams.set("resource", ARM + "/");
  u.searchParams.set("api-version", "2019-08-01");
  u.searchParams.set("client_id", env.AZURE_CLIENT_ID || "");
  const r = await withTimeout(fetchImpl, u.toString(), { headers: { "X-IDENTITY-HEADER": env.IDENTITY_HEADER || "" } });
  if (!r.ok) throw new Error(`token ${r.status}`);
  const j = await r.json();
  if (!j.access_token) throw new Error("no access_token");
  return j.access_token;
}

async function vmHealth(entry, fetchImpl, env) {
  const h = entry.health;
  const rid = h.resourceId.startsWith("env:") ? env[h.resourceId.slice(4)] : h.resourceId;
  if (!rid || !env.IDENTITY_ENDPOINT || !env.AZURE_CLIENT_ID) return { state: "down", label: "not configured" };
  try {
    const token = await armToken(fetchImpl, env);
    const r = await withTimeout(fetchImpl, `${ARM}${rid}/instanceView?api-version=${VM_API}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) return { state: "down", label: null };
    const j = await r.json();
    const ps = (j.statuses || []).map(s => s.code).find(c => typeof c === "string" && c.startsWith("PowerState/"));
    const state = stateFromPower(ps);
    return { state, label: state === "asleep" ? windowLabel(h.window, ps) : null };
  } catch {
    return { state: "down", label: null };
  }
}

async function httpHealth(entry, fetchImpl) {
  try {
    const r = await withTimeout(fetchImpl, entry.health.url);
    return { state: r.status >= 200 && r.status < 300 ? "live" : "down", label: null };
  } catch {
    return { state: "down", label: null };
  }
}

export function createHealth({ list, env = process.env, fetchImpl = fetch, cacheMs = 60000, now = () => Date.now() }) {
  let cache = null, at = 0;
  async function compute() {
    const out = {};
    await Promise.all(list.map(async e => {
      const src = e.health?.source;
      let r;
      if (src === "azure-vm") r = await vmHealth(e, fetchImpl, env);
      else if (src === "http") r = await httpHealth(e, fetchImpl);
      else r = { state: "unmonitored", label: null };
      out[e.id] = { state: r.state, status: e.status, monitored: src !== "none", label: r.label, checkedAt: new Date(now()).toISOString() };
    }));
    return out;
  }
  return {
    async getAll() {
      if (!cache || now() - at >= cacheMs) { cache = await compute(); at = now(); }
      return cache;
    },
  };
}
