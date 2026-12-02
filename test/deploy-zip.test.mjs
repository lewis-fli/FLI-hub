import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, cpSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { listFiles, buildDeployZip, readZip, makeZip } from "../scripts/build-deploy-zip.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = () => mkdtempSync(join(tmpdir(), "fli-hub-zip-"));

test("deploy zip holds only the runtime files", () => {
  const names = listFiles(ROOT);
  for (const must of ["package.json", "src/server.mjs", "registry/tools.json", "public/index.html", "content/announcements.md"]) {
    assert.ok(names.includes(must), `missing ${must}`);
  }
  for (const n of names) {
    assert.match(n, /^(src|public|registry|content)\/|^package\.json$/, `unexpected ${n}`);
    assert.ok(!n.includes("\\"), `backslash in ${n}`);
  }
});

test("deploy zip round-trips byte for byte", () => {
  const dir = tmp();
  try {
    const r = buildDeployZip({ root: ROOT, out: join(dir, "hub.zip") });
    const entries = readZip(readFileSync(r.out));
    assert.deepEqual(entries.map(e => e.name), r.names);
    for (const e of entries) assert.ok(e.data.equals(readFileSync(join(ROOT, e.name))), `content differs: ${e.name}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("deploy zip is reproducible", () => {
  const dir = tmp();
  try {
    const a = buildDeployZip({ root: ROOT, out: join(dir, "a.zip") });
    const b = buildDeployZip({ root: ROOT, out: join(dir, "b.zip") });
    assert.equal(a.sha256, b.sha256);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("deploy zip refuses an invalid registry", () => {
  const dir = tmp();
  try {
    for (const d of ["src", "public", "registry", "content"]) cpSync(join(ROOT, d), join(dir, d), { recursive: true });
    cpSync(join(ROOT, "package.json"), join(dir, "package.json"));
    writeFileSync(join(dir, "registry", "tools.json"), JSON.stringify([{ id: "x" }]));
    assert.throws(() => buildDeployZip({ root: dir, out: join(dir, "out", "hub.zip") }), /registry invalid/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("readZip detects corruption", () => {
  const zip = makeZip([{ name: "a.txt", data: Buffer.from("hello hello hello") }]);
  assert.equal(readZip(zip)[0].data.toString(), "hello hello hello");
  const bad = Buffer.from(zip);
  const cdAt = bad.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  bad.writeUInt32LE((bad.readUInt32LE(cdAt + 16) ^ 1) >>> 0, cdAt + 16);
  assert.throws(() => readZip(bad), /crc mismatch/);
});
