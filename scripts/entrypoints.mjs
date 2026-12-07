#!/usr/bin/env node
// THE "BUILD" LEG OF `npm run gate` — this repo has no build, so this is its honest analogue.
//
// Nothing here is transpiled or bundled, which means the thing that can actually break between a
// green suite and a broken consumer is NOT a compile step: it is WHAT THE PUBLISHED TARBALL
// CONTAINS. `package.json`'s `files` array decides that, the suites never exercise it, and the
// failure mode is a consumer getting MODULE_NOT_FOUND on a fresh install while every test here
// passes. So the gate checks the two things a consumer's first second depends on:
//
//   1. the entry points LOAD   — require('.') and the client package's ESM entry
//   2. the tarball CONTAINS them, plus every directory they reach into
//
// DELIBERATELY NOT HERE: whether the BROWSER entry resolves without Node built-ins. That is G-32,
// it is open, and asserting it would fail the gate on a known-and-accepted defect — worse, loading
// client.js under Node PASSES precisely because it reaches for Node built-ins, so the check would
// read green for the reason the bug exists. It belongs to G-32's own fix, with its own claim.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(ROOT, "package.json"));
const fails = [];
const oks = [];

function check(label, fn) {
  try {
    fn();
    oks.push(label);
  } catch (err) {
    fails.push(`${label}\n      ${err && err.message ? err.message : String(err)}`);
  }
}

// ── 1. the entry points load ────────────────────────────────────────────────
check("require('systemlynx') — the Node entry", () => {
  const lib = require(join(ROOT, "index.js"));
  if (!lib || typeof lib !== "object") throw new Error(`index.js exported ${typeof lib}`);
  // Not an exhaustive API assertion — just that the entry is wired, not an empty object. A silent
  // {} is the shape a broken barrel file takes, and it is indistinguishable from fine at a glance.
  const keys = Object.keys(lib);
  if (!keys.length) throw new Error("index.js exported an empty object — the barrel is not wired");
});

const clientEntry = pathToFileURL(join(ROOT, "systemlynx-client", "index.mjs")).href;
const clientLoad = import(clientEntry).then(
  (m) => {
    if (!m || !Object.keys(m).length) throw new Error("index.mjs exported nothing");
    oks.push("import('systemlynx-client') — the ESM entry");
  },
  (err) => fails.push(`import('systemlynx-client') — the ESM entry\n      ${err.message}`)
);

// ── 2. the tarball contains them ────────────────────────────────────────────
// `npm pack --dry-run` reports exactly what a consumer would receive, which is the only authority
// on this — reading the `files` array and reasoning about it is how you convince yourself a
// missing directory is present.
function packedFiles(dir) {
  const out = execFileSync("npm", ["pack", "--dry-run", "--json"], {
    cwd: dir,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"],
  });
  return JSON.parse(out)[0].files.map((f) => f.path);
}

let libPacked = [];
let clientPacked = [];
check("npm pack --dry-run (systemlynx)", () => {
  libPacked = packedFiles(ROOT);
});
check("npm pack --dry-run (systemlynx-client)", () => {
  clientPacked = packedFiles(join(ROOT, "systemlynx-client"));
});

// What each package's entry points and documented surface actually need to be there.
const LIB_REQUIRED = ["index.js", "client.js", "package.json"];
const LIB_REQUIRED_DIRS = ["systemlynx/", "utils/", "docs/"];
const CLIENT_REQUIRED = ["index.mjs", "package.json"];
const CLIENT_REQUIRED_DIRS = ["systemlynx/"];

function assertPacked(label, packed, files, dirs) {
  if (!packed.length) return; // its pack step already failed and said so
  check(label, () => {
    const missing = files.filter((f) => !packed.includes(f));
    const emptyDirs = dirs.filter((d) => !packed.some((p) => p.startsWith(d)));
    if (missing.length || emptyDirs.length) {
      throw new Error(
        [
          missing.length ? `missing file(s): ${missing.join(", ")}` : "",
          emptyDirs.length ? `nothing packed under: ${emptyDirs.join(", ")}` : "",
        ]
          .filter(Boolean)
          .join(" · ") + ` — check package.json "files"`
      );
    }
  });
}

await clientLoad;
assertPacked("the systemlynx tarball carries its entries", libPacked, LIB_REQUIRED, LIB_REQUIRED_DIRS);
assertPacked("the systemlynx-client tarball carries its entries", clientPacked, CLIENT_REQUIRED, CLIENT_REQUIRED_DIRS);

for (const ok of oks) console.log(`  ok    ${ok}`);
for (const f of fails) console.error(`  FAIL  ${f}`);

if (fails.length) {
  console.error(`\nentrypoints: ${fails.length} failed, ${oks.length} passed.`);
  process.exit(1);
}
console.log(`\nentrypoints: all ${oks.length} passed — both packages load and ship their entries.`);
