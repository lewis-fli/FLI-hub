import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parsePrincipal, startupCheck, principalFor, withAvailability } from "../src/auth.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const sample = JSON.parse(readFileSync(join(HERE, "fixtures", "principal-sample.json"), "utf8"));
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64");
const tools = JSON.parse(readFileSync(join(HERE, "..", "registry", "tools.json"), "utf8"));

test("reads roles via role_typ", () => {
  assert.deepEqual(parsePrincipal(b64(sample)).roles, ["Hub.PipeLearn.User"]);
});
test("also accepts claims of type roles", () => {
  const p = parsePrincipal(b64({ claims: [{ typ: "roles", val: "Hub.Admin" }] }));
  assert.deepEqual(p.roles, ["Hub.Admin"]);
});
test("only Hub.PipeLearn.User makes pipelearn alone available", () => {
  const avail = withAvailability(tools, parsePrincipal(b64(sample)).roles).filter(t => t.available).map(t => t.id);
  assert.deepEqual(avail, ["pipelearn"]);
});
test("no header gives no principal (401)", () => {
  assert.equal(principalFor({ headers: {} }, {}), null);
});
test("bad Base64 gives no principal (401)", () => {
  assert.equal(parsePrincipal("not base64 !!!"), null);
  assert.equal(parsePrincipal(Buffer.from("{not json").toString("base64")), null);
});
test("a principal without a claims array is refused", () => {
  assert.equal(parsePrincipal(b64({ role_typ: "x" })), null);
});
test("startup refused in App Service when Easy Auth is off", () => {
  assert.throws(() => startupCheck({ WEBSITE_SITE_NAME: "fli-hub", WEBSITE_AUTH_ENABLED: "False" }), /not enabled/);
  assert.throws(() => startupCheck({ WEBSITE_SITE_NAME: "fli-hub" }), /not enabled/);
});
test("startup refused for a dev principal in App Service", () => {
  assert.throws(() => startupCheck({ WEBSITE_SITE_NAME: "fli-hub", WEBSITE_AUTH_ENABLED: "True", HUB_DEV_PRINCIPAL: "Hub.Admin" }), /not allowed/);
});
test("dev principal ignored when running in App Service", () => {
  assert.equal(principalFor({ headers: {} }, { WEBSITE_SITE_NAME: "x", HUB_DEV_PRINCIPAL: "Hub.Admin" }), null);
});
test("startup allowed locally and in App Service with Easy Auth on", () => {
  startupCheck({});
  startupCheck({ WEBSITE_SITE_NAME: "fli-hub", WEBSITE_AUTH_ENABLED: "True" });
});
