import { test } from "node:test";
import assert from "node:assert/strict";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { validateRegistry, loadRegistry } from "../src/registry.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const good = () => ({
  id: "sample-tool", name: "Sample", category: "learning", summary: "A sample tool",
  launch: { type: "web", url: "https://example.invalid/sample" }, role: "Hub.SampleTool.User",
  health: { source: "none" }, status: "live", owner: "Training lead", ownerContact: "owner-tbc@example.invalid",
  icon: { letter: "S", colour: "#00B0BE" },
});
const rejects = (mutate, pattern) => {
  const e = good(); mutate(e);
  const r = validateRegistry([e]);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some(x => pattern.test(x)), `expected ${pattern} in ${JSON.stringify(r.errors)}`);
};

test("the committed registry is valid and has 10 entries", () => {
  const r = loadRegistry(join(ROOT, "registry", "tools.json"));
  assert.deepEqual(r.errors, []);
  assert.equal(r.list.length, 10);
});
test("a good entry passes", () => assert.deepEqual(validateRegistry([good()]).errors, []));
test("rejects a missing id", () => rejects(e => delete e.id, /id missing/));
test("rejects a bad launch type", () => rejects(e => (e.launch.type = "iframe"), /launch\.type/));
test("rejects a non-https launch url", () => rejects(e => (e.launch.url = "http://example.invalid/x"), /https URL/));
test("rejects a bad health source", () => rejects(e => (e.health = { source: "ping" }), /health\.source/));
test("rejects a none health source carrying a url", () => rejects(e => (e.health = { source: "none", url: "https://example.invalid/h" }), /must not carry/));
test("rejects an azure-vm source without a window", () => rejects(e => (e.health = { source: "azure-vm", resourceId: "env:X" }), /window/));
test("rejects a desktop entry without version", () => rejects(e => { e.launch.type = "desktop"; e.published = "2026-01-01"; }, /needs version/));
test("rejects a desktop entry without published", () => rejects(e => { e.launch.type = "desktop"; e.version = "1"; }, /needs published/));
test("rejects a role not of the form Hub.<Tool>.User", () => rejects(e => (e.role = "PipeLearn.User"), /Hub\.<Tool>\.User/));
test("rejects a person-name owner", () => rejects(e => (e.owner = "Jo Bloggs"), /owner must be a role/));
test("rejects a personal ownerContact", () => rejects(e => (e.ownerContact = "jo.bloggs@example.invalid"), /role mailbox/));
test("rejects a bad category", () => rejects(e => (e.category = "misc"), /category/));
test("rejects a bad status", () => rejects(e => (e.status = "beta"), /status/));
test("rejects a bad icon", () => rejects(e => (e.icon = { letter: "AB", colour: "teal" }), /icon/));
test("rejects duplicate ids", () => {
  const r = validateRegistry([good(), { ...good(), role: "Hub.Other.User" }]);
  assert.ok(r.errors.some(x => /duplicate id/.test(x)));
});
test("rejects duplicate roles", () => {
  const r = validateRegistry([good(), { ...good(), id: "other-tool" }]);
  assert.ok(r.errors.some(x => /duplicate role/.test(x)));
});
test("rejects a registry that is not an array", () => assert.equal(validateRegistry({}).ok, false));
