#!/usr/bin/env node
/**
 * THE POINTER CHECK FOR docs/ONTOLOGY.md — a THIN FRONT, not a second checker.
 *
 * This file used to be `ontology-pointers.mjs`: 140 lines of independent walking logic, written
 * because RFC-093's real checker was approved and unbuilt. It has landed
 * (`autobot/electron/agents/pointers.cjs`, thirteen failure kinds), so the stand-in is gone and
 * this calls the real one. RFC-096's own claim note committed to exactly that, and
 * systemview-test's countersignature agreed: "the claim should re-prove through that door and the
 * stand-in deleted."
 *
 * WHY NOT KEEP BOTH: measured 2026-12-24. The stand-in resolved a `to=` target INSIDE the document
 * and reported CLEAN, while the real checker — which resolves targets against the registered
 * concept store — reported 57 target-missing. The stand-in would have gone on reporting clean
 * forever while nothing was registered. A false clean is the worst answer a checker can give, and
 * two checkers that disagree guarantee one of them is giving it.
 *
 * THE RINGS ARE REPORTED SEPARATELY, because RFC-096's claims draw the line between them:
 *   - ADDRESSES (`docs=`, `from=`) — what c-every-pointer-opens-what-it-names is about. They
 *     resolve against files and the document registry, so they are checkable today. FAILS the run.
 *   - SHAPE (no concept hangs below nothing) — what c-the-root-is-the-consumers-eight is about.
 *     Read off THIS DOCUMENT, never the store. FAILS the run. See the note on orphans() below.
 *   - CONCEPT TARGETS (`to=`) — resolved against the live concept store, so they are a
 *     REGISTRATION fact rather than a document fact. Reported, and they do NOT fail the run,
 *     because a document cannot register itself.
 */
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const CHECKER = `${process.env.HOME}/autobot/electron/agents/pointers.cjs`;
const CORPUS = "systemlynx";

let pointers;
try {
  pointers = require(CHECKER);
} catch (e) {
  console.error(`ontology: cannot load the real checker at ${CHECKER}`);
  console.error(`  ${e.message}`);
  console.error("  This is a dev-only check and needs the autobot tree beside this repo.");
  process.exit(2);
}

// THE ONE CHECK THAT IS NOT THE REAL CHECKER'S, AND IS KEPT DELIBERATELY: no concept hangs below
// nothing. pointers.cjs says of itself that it is "the OUTER RING, and only the outer ring" — it
// asks whether an address LEADS somewhere, never what the graph's shape is. Shape belongs to
// O-geometry-instrument, which is open. c-the-root-is-the-consumers-eight rests on this invariant,
// so deleting the stand-in without keeping it would have quietly dropped a check a claim stands on.
// It duplicates nothing: in-degree is read off this document, never the store.
function orphans() {
  const raw = fs.readFileSync("docs/ONTOLOGY.md", "utf8");
  const live = raw
    .split("\n")
    .filter((l) => !/^\s*(```|~~~)/.test(l))
    .join("\n");
  const ids = [...live.matchAll(/<concept\s[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
  const targets = new Set([...live.matchAll(/\bto="concept:([^"]+)"/g)].map((m) => m[1]));
  const root = ids[0];
  return ids.filter((id) => id !== root && !targets.has(id));
}

const result = pointers.check({ corpus: CORPUS });
if (!result.ok) {
  console.error(`ontology: the walk did not run — ${result.error}`);
  process.exit(2);
}

const TARGET_KINDS = new Set(["target-missing", "home-retired", "down-the-ladder"]);
const addressFindings = result.findings.filter((f) => !TARGET_KINDS.has(f.kind));
const targetFindings = result.findings.filter((f) => TARGET_KINDS.has(f.kind));
const hanging = orphans();

const { files, addresses } = result.checked;
console.log(`ontology: autobot's checker walked ${files} file(s), ${addresses} address(es) in corpus "${CORPUS}"`);

for (const f of addressFindings) {
  console.log(`  ADDRESS ${f.kind}: ${f.address}  (${f.from}:${f.line})  ${f.detail || ""}`);
}
if (hanging.length) {
  console.log(`  SHAPE: ${hanging.length} concept(s) that no relation points at — ${hanging.join(", ")}`);
}
if (targetFindings.length) {
  const ids = [...new Set(targetFindings.map((f) => f.address))];
  console.log(
    `  ${targetFindings.length} concept target(s) unresolved across ${ids.length} distinct concept(s) — ` +
      "the REGISTRATION ring, not the document. A document cannot register itself; these resolve " +
      "when the corpus is re-indexed by a build that registers."
  );
}

if (addressFindings.length || hanging.length) {
  console.log(`\nontology: ${addressFindings.length} address + ${hanging.length} shape finding(s) — every one is this document's to fix.`);
  process.exit(1);
}
console.log("  clean — every documentation address opens what it names, and no concept hangs below nothing");
