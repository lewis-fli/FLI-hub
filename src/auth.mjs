// Principal from Easy Auth (plan step 2). Fails closed.
// X-MS-CLIENT-PRINCIPAL: Base64 JSON {auth_typ, name_typ, role_typ, claims:[{typ,val}]}
// (https://learn.microsoft.com/en-us/azure/app-service/configure-authentication-user-identities, ms.date 2025-07-02).
// External requests cannot set that header only while Easy Auth is enabled, hence startupCheck().

export const ADMIN_ROLE = "Hub.Admin";

// Returns {name, roles} or null for anything missing or malformed.
export function parsePrincipal(header) {
  if (typeof header !== "string" || !header.trim()) return null;
  if (!/^[A-Za-z0-9+/=_-]+$/.test(header.trim())) return null;
  let obj;
  try { obj = JSON.parse(Buffer.from(header, "base64").toString("utf8")); } catch { return null; }
  if (!obj || typeof obj !== "object" || !Array.isArray(obj.claims)) return null;
  const roleTyp = typeof obj.role_typ === "string" && obj.role_typ ? obj.role_typ : null;
  const nameTyp = typeof obj.name_typ === "string" && obj.name_typ ? obj.name_typ : null;
  const roles = [];
  let name = null;
  for (const c of obj.claims) {
    if (!c || typeof c.typ !== "string" || typeof c.val !== "string") continue;
    if ((roleTyp && c.typ === roleTyp) || c.typ === "roles") roles.push(c.val);
    if (!name && ((nameTyp && c.typ === nameTyp) || c.typ === "name")) name = c.val;
  }
  return { name: name || "Signed-in user", roles: [...new Set(roles)] };
}

// Throws if the process must not start (plan step 2).
export function startupCheck(env) {
  const inAppService = !!env.WEBSITE_SITE_NAME;
  if (inAppService && env.HUB_DEV_PRINCIPAL) throw new Error("HUB_DEV_PRINCIPAL is not allowed in App Service");
  if (inAppService && env.WEBSITE_AUTH_ENABLED !== "True") throw new Error("App Service authentication (Easy Auth) is not enabled");
}

// Principal for one request: the dev principal locally, otherwise the Easy Auth header.
export function principalFor(req, env) {
  if (env.HUB_DEV_PRINCIPAL && !env.WEBSITE_SITE_NAME) {
    const roles = env.HUB_DEV_PRINCIPAL.split(",").map(s => s.trim()).filter(Boolean);
    return { name: "Dev User", roles };
  }
  return parsePrincipal(req.headers["x-ms-client-principal"]);
}

export function withAvailability(list, roles) {
  const set = new Set(roles);
  return list.map(t => ({ ...t, available: set.has(t.role) }));
}
