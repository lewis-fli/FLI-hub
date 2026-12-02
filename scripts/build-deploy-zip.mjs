// Builds the App Service deploy package for the hub (plan step 9.5, the deploy): a zip of src/, public/, registry/,
// content/ and package.json, nothing else. Node built-ins only (no npm dependencies, plan Constraints).
//
//   node scripts/build-deploy-zip.mjs [--out <path>]      default: test-output/hub.zip
//
// - Refuses to build if registry/tools.json is invalid (the server would refuse to start anyway, ruling A7).
// - Forward-slash entry names, so Linux App Service unpacks the folders correctly.
// - Reproducible: entries sorted, fixed timestamp (1980-01-01), so the same tree gives the same sha256.
// Prints: deploy-zip: <n> files; <bytes> bytes; sha256 <hex>; <out>

import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname, resolve, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { deflateRawSync, inflateRawSync, crc32 } from "node:zlib";
import { createHash } from "node:crypto";
import { loadRegistry } from "../src/registry.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const INCLUDE_DIRS = ["src", "public", "registry", "content"];
export const INCLUDE_FILES = ["package.json"];
const DOS_DATE = (0 << 9) | (1 << 5) | 1; // 1980-01-01
const DOS_TIME = 0;

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(d => {
    const p = join(dir, d.name);
    return d.isDirectory() ? walk(p) : d.isFile() ? [p] : [];
  });
}

export function listFiles(root = ROOT) {
  const files = [];
  for (const d of INCLUDE_DIRS) {
    const p = join(root, d);
    if (!existsSync(p)) throw new Error(`missing folder ${d}/`);
    files.push(...walk(p));
  }
  for (const f of INCLUDE_FILES) {
    const p = join(root, f);
    if (!existsSync(p)) throw new Error(`missing file ${f}`);
    files.push(p);
  }
  return files.map(p => relative(root, p).split(sep).join("/")).sort();
}

export function makeZip(entries) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const comp = deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8); local.writeUInt16LE(DOS_TIME, 10); local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
    locals.push(local, nameBuf, comp);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8); central.writeUInt16LE(8, 10); central.writeUInt16LE(DOS_TIME, 12);
    central.writeUInt16LE(DOS_DATE, 14); central.writeUInt32LE(crc, 16); central.writeUInt32LE(comp.length, 20);
    central.writeUInt32LE(data.length, 24); central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

// Reads back a zip written by makeZip (used by the tests to prove the round trip).
export function readZip(buf) {
  const endAt = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (endAt < 0) throw new Error("no end of central directory");
  const count = buf.readUInt16LE(endAt + 10);
  let p = buf.readUInt32LE(endAt + 16);
  const out = [];
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("bad central header");
    const csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28);
    const xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), lo = buf.readUInt32LE(p + 42);
    const crc = buf.readUInt32LE(p + 16);
    const name = buf.toString("utf8", p + 46, p + 46 + nlen);
    const lnlen = buf.readUInt16LE(lo + 26), lxlen = buf.readUInt16LE(lo + 28);
    const start = lo + 30 + lnlen + lxlen;
    const data = inflateRawSync(buf.subarray(start, start + csize));
    if (crc32(data) !== crc) throw new Error(`crc mismatch: ${name}`);
    out.push({ name, data });
    p += 46 + nlen + xlen + clen;
  }
  return out;
}

export function buildDeployZip({ root = ROOT, out = join(ROOT, "test-output", "hub.zip") } = {}) {
  const reg = loadRegistry(join(root, "registry", "tools.json"));
  if (!reg.ok) throw new Error(`registry invalid: ${reg.errors.join("; ")}`);
  const names = listFiles(root);
  const zip = makeZip(names.map(name => ({ name, data: readFileSync(join(root, name)) })));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, zip);
  return { names, bytes: zip.length, sha256: createHash("sha256").update(zip).digest("hex"), out };
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const i = process.argv.indexOf("--out");
  const out = i > 0 ? resolve(process.cwd(), process.argv[i + 1]) : undefined;
  try {
    const r = buildDeployZip(out ? { out } : {});
    console.log(`deploy-zip: ${r.names.length} files; ${r.bytes} bytes; sha256 ${r.sha256}; ${relative(process.cwd(), r.out).split(sep).join("/")}`);
  } catch (e) {
    console.log(`deploy-zip: FAIL; ${e.message}`);
    process.exitCode = 1;
  }
}
