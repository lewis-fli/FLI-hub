// Tool registry: load and validate registry/tools.json (spec §5.5, plan step 1).
import { readFileSync } from "node:fs";

export const CATEGORIES = ["integrity", "learning", "projects", "utilities"];
export const LAUNCH_TYPES = ["web", "desktop", "rag-ask"];
export const HEALTH_SOURCES = ["http", "azure-vm", "none"];
export const STATUSES = ["live", "pilot", "prototype", "retired"];
export const ROLE_WORDS = ["lead", "owner", "team", "manager", "admin"];
export const CONTACT_WORDS = ["team", "lead", "owner", "support", "tbc"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const isHttps = u => { try { return new URL(u).protocol === "https:"; } catch { return false; } };
const isDate = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const isTime = s => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const nonEmpty = s => typeof s === "string" && s.trim().length > 0;

// Returns an array of error strings for one entry ([] = valid).
export function validateEntry(e) {
  const errs = [];
  const id = e && typeof e.id === "string" ? e.id : "?";
  const err = m => errs.push(`${id}: ${m}`);
  if (!e || typeof e !== "object") return ["entry is not an object"];
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e.id || "")) err("id missing or not kebab-case");
  if (!nonEmpty(e.name)) err("name missing");
  if (!CATEGORIES.includes(e.category)) err(`category must be one of ${CATEGORIES.join(", ")}`);
  if (!nonEmpty(e.summary)) err("summary missing");

  const l = e.launch;
  if (!l || !LAUNCH_TYPES.includes(l.type)) err(`launch.type must be one of ${LAUNCH_TYPES.join(", ")}`);
  else if (!isHttps(l.url)) err("launch.url must be an https URL");
  if (l && l.type === "desktop") {
    if (!nonEmpty(e.version)) err("desktop entry needs version");
    if (!isDate(e.published)) err("desktop entry needs published (YYYY-MM-DD)");
  }

  if (typeof e.role !== "string" || !/^Hub\.[A-Za-z]+\.User$/.test(e.role)) err("role must match Hub.<Tool>.User");

  const h = e.health;
  if (!h || !HEALTH_SOURCES.includes(h.source)) err(`health.source must be one of ${HEALTH_SOURCES.join(", ")}`);
  else if (h.source === "none") {
    if ("url" in h || "resourceId" in h) err("health source none must not carry a url or resourceId");
  } else if (h.source === "http") {
    if (!isHttps(h.url)) err("http health needs an https url");
    if (!Number.isInteger(h.expect)) err("http health needs an integer expect");
  } else if (h.source === "azure-vm") {
    if (!nonEmpty(h.resourceId)) err("azure-vm health needs resourceId");
    const w = h.window;
    if (!w || !Array.isArray(w.days) || !w.days.length || !w.days.every(d => DAYS.includes(d))
      || !isTime(w.start) || !isTime(w.end) || !nonEmpty(w.timezone)) err("azure-vm health needs a window {days,start,end,timezone}");
  }

  if (!STATUSES.includes(e.status)) err(`status must be one of ${STATUSES.join(", ")}`);

  const words = typeof e.owner === "string" ? e.owner.toLowerCase().split(/\s+/) : [];
  if (!words.some(w => ROLE_WORDS.includes(w))) err(`owner must be a role (contain one of: ${ROLE_WORDS.join(", ")}), not a person`);

  const c = typeof e.ownerContact === "string" ? e.ownerContact : "";
  const m = /^([a-z0-9.-]+)@([a-z0-9.-]+\.[a-z]{2,})$/i.exec(c);
  if (!m) err("ownerContact must be an email address");
  else if (!m[1].toLowerCase().split(/[.-]/).every(t => CONTACT_WORDS.includes(t)))
    err(`ownerContact must be a role mailbox (local part from: ${CONTACT_WORDS.join(", ")})`);

  const i = e.icon;
  if (!i || typeof i.letter !== "string" || i.letter.length !== 1 || !/^#[0-9A-Fa-f]{6}$/.test(i.colour || ""))
    err("icon needs a single letter and a #RRGGBB colour");
  return errs;
}

// Validates a whole registry array. Returns {ok, errors}.
export function validateRegistry(list) {
  if (!Array.isArray(list)) return { ok: false, errors: ["registry must be a JSON array"] };
  const errors = list.flatMap(validateEntry);
  const seen = new Map();
  for (const [field, label] of [["id", "id"], ["role", "role"]]) {
    seen.clear();
    for (const e of list) {
      const v = e && e[field];
      if (v && seen.has(v)) errors.push(`${v}: duplicate ${label}`);
      seen.set(v, true);
    }
  }
  return { ok: errors.length === 0, errors };
}

export function loadRegistry(path) {
  const list = JSON.parse(readFileSync(path, "utf8"));
  return { list, ...validateRegistry(list) };
}
