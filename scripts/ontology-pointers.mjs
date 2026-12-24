#!/usr/bin/env node
// Walk docs/ONTOLOGY.md and report every address that leads nowhere.
//
// THIS IS A STAND-IN, AND SAYING SO IS THE POINT. The real instrument is autobot's pointer checker
// (RFC-093 slice 1, `electron/agents/pointers.cjs`), which is approved and unbuilt. When it exists,
// this script should be deleted rather than kept beside it — two checkers disagreeing about one
// corpus is worse than neither.
//
// IT COVERS ONE THING THE REAL CHECKER WILL NOT, and that is the reason it was written rather than
// waited for: RFC-093's table has seven failure rows and every one of them is a `docs=` corpus
// address or a `to=`/`ref=` concept address. There is NO ROW for `from=`, the registered-document
// half of provenance — filed as autobot G-108. So on the day `Corpus.check` returns empty, the
// `from=` half will have been checked by nothing. Here it is checked.
//
// THE HEADING RULE IS THE CUTTER'S, NOT THE RESOLVER'S (autobot G-107): a line that only looks like
// a heading because it sits inside a code fence is TEXT. A checker built on a fence-blind resolver
// reports CLEAN for an address naming fence content, which is the worst answer a checker can give.
import { readFileSync, existsSync } from "fs";
import { join } from "path";
import { homedir } from "os";

const ONT = "docs/ONTOLOGY.md";
const CORPORA = {
  systemlynx: process.cwd(),
  "how-we-work": join(homedir(), "Systemly/systemview/docs/how-we-work"),
};
const REGISTRY = join(homedir(), ".autobot/documents.json");

const headings = (path) => {
  const out = [];
  let fence = false;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    if (line.trimStart().startsWith("```")) { fence = !fence; continue; }
    if (fence) continue;
    const m = /^#{1,6}\s+(.*?)\s*$/.exec(line);
    if (m) out.push(m[1]);
  }
  return out;
};

const ont = readFileSync(ONT, "utf8");
const findings = [];
let docsOk = 0, fromOk = 0;

// ── A CHECKER THAT DISAGREES WITH THE ENGINE IS WORSE THAN NO CHECKER, and this one did.
//
// Its first version matched concepts with a DOTALL regex, so an opener pretty-printed across three
// lines matched happily — and it reported CLEAN over a document in which 16 of 19 concepts were
// UNPARSEABLE. autobot's own lost-blocks guard found them. The grammar reads LINE BY LINE and a
// press writes back BY LINE NUMBER, so an opener must be whole on one line, and blocks must sit
// flush-left because four spaces is markdown's code-block trigger.
//
// RFC-093 states this rule one level down — the checker asks the CHUNKER what a heading is, never
// the resolver, because a checker built on a different notion than the engine reports a false clean.
// The same error one level up is a checker that asks ITSELF what a concept is. So the scan below is
// line-oriented on purpose: a split opener now FAILS here instead of passing.
for (const [i, line] of ont.split("\n").entries()) {
  if (!/^\s*<(ontology|concept|relation|uses)\b/.test(line)) continue;
  if (!line.trimEnd().endsWith(">"))
    findings.push({ id: `(line ${i + 1})`, addr: line.trim().slice(0, 60), why: "opener split across lines — the tag never matches and the body never folds" });
  if (/^\s+</.test(line))
    findings.push({ id: `(line ${i + 1})`, addr: line.trim().slice(0, 60), why: "block is indented — four spaces is markdown's code-block trigger, so it renders as code" });
}

// ── docs= — a corpus address, file + heading
for (const [, id, docs] of ont.matchAll(/<concept id="([^"]+)"[^>]*?docs="([^"]+)"/gs)) {
  for (const addr of docs.split("|")) {
    const m = /^corpus:([^:]+):([^#]+)#(.+)$/.exec(addr);
    if (!m) { findings.push({ id, addr, why: "malformed — not corpus:<name>:<source>#<heading>" }); continue; }
    const [, corpus, src, head] = m;
    const root = CORPORA[corpus];
    if (!root) { findings.push({ id, addr, why: `unknown corpus "${corpus}"` }); continue; }
    const file = join(root, src);
    if (!existsSync(file)) { findings.push({ id, addr, why: "file missing" }); continue; }
    const hs = headings(file);
    const n = hs.filter((h) => h === head).length;
    if (n === 0) findings.push({ id, addr, why: "heading missing — renamed, or it is fence content" });
    else if (n > 1) findings.push({ id, addr, why: `heading appears ${n}× — resolves, and the reader cannot see which` });
    else docsOk++;
  }
}

// ── from= — a REGISTERED-DOCUMENT address. The half RFC-093's checker has no row for.
let known = null;
try {
  const raw = JSON.parse(readFileSync(REGISTRY, "utf8"));
  const rows = Array.isArray(raw) ? raw : raw.documents || raw.rows || [];
  known = new Map(rows.filter((r) => r && r.id).map((r) => [r.id, r.project || r.projectCode]));
} catch {
  findings.push({ id: "(registry)", addr: REGISTRY, why: "unreadable — from= could not be checked at all" });
}
if (known) {
  for (const [, id, from] of ont.matchAll(/<concept id="([^"]+)"[^>]*?from="([^"]+)"/gs)) {
    for (const addr of from.split("|")) {
      const i = addr.indexOf(":");
      const [proj, did] = i === -1 ? ["systemlynx", addr] : [addr.slice(0, i), addr.slice(i + 1)];
      if (!known.has(did)) findings.push({ id, addr, why: "names no registered document" });
      // PROJECT NAMES CARRY THEIR REAL CASING in the registry — buAPI, BUApp, BUStudio beside
      // systemview-test and autobot. `buapi:G-91` is not `buAPI:G-91`, and the grammar's own worked
      // example writes the lowercase form.
      else if (known.get(did) !== proj) findings.push({ id, addr, why: `registry says project "${known.get(did)}"` });
      else fromOk++;
    }
  }
}

// ── to= / ref= — a concept address, which must resolve inside this ontology for a bare id
const ids = new Set([...ont.matchAll(/<concept id="([^"]+)"/g)].map((m) => m[1]));
let edges = 0;
for (const [, target] of ont.matchAll(/<(?:relation|uses)[^>]*?(?:to|ref)="concept:([^"]+)"/g)) {
  edges++;
  if (!target.includes(":") && !ids.has(target)) findings.push({ id: "(edge)", addr: `concept:${target}`, why: "no concept with that id in this ontology" });
}

// ── REACHABILITY IS DISTANCE FROM THE ROOT, NOT IN-DEGREE. The first version of this rule asked
// only "does anything point at it", and a blind read found the live counter-example it cannot see:
// `node-client` and `browser-client` pointed ONLY at each other, so each had in-degree 1 and both
// hung below nothing, while §2 commits to "the two-package parity under Client". An in-degree rule
// passes any mutually-pointing pair. `wire-envelope` was only caught because it had in-degree ZERO.
//
// Stricter than the store needs — an edge reads from both ends (RFC-091) — and deliberately so,
// because §2 commits to a SHAPE a reader walks DOWN from the root.
const ROOT = "systemlynx";
const out = new Map([...ids].map((id) => [id, []]));
for (const [, src, body] of ont.matchAll(/<concept id="([^"]+)"[^>]*>([\s\S]*?)<\/concept>/g))
  for (const [, t] of body.matchAll(/<(?:relation|uses)[^>]*?(?:to|ref)="concept:([^"]+)"/g))
    if (out.has(src)) out.get(src).push(t);
const seen = new Set([ROOT]);
const queue = [ROOT];
while (queue.length) for (const n of out.get(queue.shift()) || []) if (!seen.has(n)) { seen.add(n); queue.push(n); }
for (const id of ids)
  if (!seen.has(id))
    findings.push({ id, addr: "(unreachable)", why: `no path of edges from concept:${ROOT} reaches it — it hangs below nothing` });

console.log(`ontology-pointers: ${ids.size} concepts, ${edges} edges, ${docsOk} docs= and ${fromOk} from= resolving`);
const noDocs = [...ids].filter((id) => !new RegExp(`<concept id="${id}"[^>]*?docs="`, "s").test(ont));
if (noDocs.length) console.log(`  ${noDocs.length} concept(s) carry NO docs= — deliberate, each says why in its body: ${noDocs.join(", ")}`);
if (!findings.length) { console.log("  clean — every address opens what it names"); process.exit(0); }
for (const f of findings) console.log(`  FAIL ${f.id} -> ${f.addr}\n        ${f.why}`);
process.exit(1);
