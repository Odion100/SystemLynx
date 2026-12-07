#!/usr/bin/env node
// THE LINT GATE — a RATCHET, not a clean-room.
//
// This repo had never been linted when this landed, and `eslint:recommended` reported 37 findings.
// Requiring zero would have meant either a 37-fix cleanup before anybody could land anything, or
// (far more likely) switching the lint off. So instead: every rule keeps the allowance it already
// had, and the gate fails only when a count GROWS.
//
//   a rule at 29 today may be at 29 tomorrow        → pass
//   a rule at 29 today that reads 30 tomorrow       → FAIL, and it names the rule
//   a rule not in the baseline that appears at all  → FAIL (a new class of defect)
//   a rule at 29 today that reads 20 tomorrow       → pass, and it says so
//
// Lowering is never automatic. `npm run lint:baseline` rewrites the file, and that is a deliberate
// act someone commits — so a ratchet can only be loosened on purpose and in the diff.
//
// A PARSE ERROR IS NEVER ALLOWED, baselined or not. A file eslint cannot read is not a style
// finding; every rule silently stops applying to it, so tolerating one would quietly disable the
// gate for that file.
//
// Usage:  node scripts/lint-gate.mjs          check against the baseline
//         node scripts/lint-gate.mjs --write  record the current counts AS the baseline
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BASELINE = join(ROOT, "lint-baseline.json");
const PARSE = "(parse-error)";
const write = process.argv.includes("--write");

// eslint exits 1 when it has findings, which is not a failure of the run — only a non-zero with no
// parseable stdout is. Anything else (a bad config, a crash) shows up as unreadable JSON below.
function runEslint() {
  try {
    return execFileSync("npx", ["eslint", ".", "--format", "json"], {
      cwd: ROOT,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch (err) {
    if (err.stdout && err.stdout.trim().startsWith("[")) return err.stdout;
    console.error("lint-gate: eslint did not run.");
    console.error(err.stderr || err.message);
    process.exit(2); // 2 = could not measure. Never confused with "the code is fine".
  }
}

let report;
try {
  report = JSON.parse(runEslint());
} catch {
  console.error("lint-gate: eslint produced output that is not JSON — cannot measure.");
  process.exit(2);
}

const counts = {};
const examples = {};
for (const file of report) {
  for (const m of file.messages) {
    const rule = m.ruleId || PARSE;
    counts[rule] = (counts[rule] || 0) + 1;
    if (!examples[rule]) {
      examples[rule] = `${file.filePath.replace(ROOT + "/", "")}:${m.line} — ${m.message}`;
    }
  }
}

if (write) {
  const sorted = Object.fromEntries(Object.entries(counts).sort((a, b) => b[1] - a[1]));
  writeFileSync(BASELINE, JSON.stringify(sorted, null, 2) + "\n");
  const total = Object.values(sorted).reduce((a, b) => a + b, 0);
  console.log(`lint-gate: baseline written — ${total} finding(s) across ${Object.keys(sorted).length} rule(s)`);
  for (const [rule, n] of Object.entries(sorted)) console.log(`  ${String(n).padStart(4)}  ${rule}`);
  process.exit(0);
}

if (!existsSync(BASELINE)) {
  console.error("lint-gate: no lint-baseline.json. Run `npm run lint:baseline` once and commit it.");
  process.exit(2);
}

const baseline = JSON.parse(readFileSync(BASELINE, "utf8"));
const grew = [];
const appeared = [];
const shrank = [];

if (counts[PARSE]) {
  console.error(`lint-gate: ${counts[PARSE]} PARSE ERROR(S) — never allowed, baselined or not.`);
  console.error(`  ${examples[PARSE]}`);
  console.error("  A file eslint cannot read has every rule silently switched off for it.");
  process.exit(1);
}

for (const [rule, n] of Object.entries(counts)) {
  const allowed = baseline[rule];
  if (allowed === undefined) appeared.push([rule, n]);
  else if (n > allowed) grew.push([rule, n, allowed]);
  else if (n < allowed) shrank.push([rule, n, allowed]);
}

const total = Object.values(counts).reduce((a, b) => a + b, 0);
const allowedTotal = Object.values(baseline).reduce((a, b) => a + b, 0);

if (!grew.length && !appeared.length) {
  console.log(`lint-gate: PASS — ${total} finding(s), baseline allows ${allowedTotal}.`);
  for (const [rule, n, was] of shrank) {
    console.log(`  improved: ${rule} ${was} → ${n}  (lower it with \`npm run lint:baseline\`)`);
  }
  process.exit(0);
}

console.error(`lint-gate: FAIL — ${total} finding(s) against a baseline of ${allowedTotal}.\n`);
for (const [rule, n] of appeared) {
  console.error(`  NEW RULE  ${rule}  ${n} finding(s) — not in the baseline at all`);
  console.error(`            ${examples[rule]}`);
}
for (const [rule, n, was] of grew) {
  console.error(`  GREW      ${rule}  ${was} → ${n}`);
  console.error(`            ${examples[rule]}`);
}
console.error(
  "\nFix the new finding, or — if the growth is genuinely intended — lower/raise the baseline\n" +
    "with `npm run lint:baseline` so the change is visible in the diff."
);
process.exit(1);
