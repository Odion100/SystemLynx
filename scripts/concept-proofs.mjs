#!/usr/bin/env node
// A thin front onto autobot's concept store, for RFC-096's claim proofs.
//
// WHY THIS FILE EXISTS, AND IT IS NOT STYLE: a <cmd> body is TYPED into the project shell's line
// editor, and zsh's ZLE aborts an over-long typed line before anything runs — measured twice by two
// projects (169 chars clean, 408 eaten), filed as systemview-test G-111, accepted with a design and
// UNBUILT. The five concept proofs in RFC-096 were 376-776 chars: they run fine from a shell, which
// is the only way I ever ran them, and are silently eaten when HE presses the block. An eaten proof
// is indistinguishable from a hang and from a broken claim, which is the worst of the three.
//
// So the bodies move here and each <cmd> becomes short enough to survive the press. The cost is the
// one G-111 names — the reader sees `npm run proof:x` instead of the check — and it is paid back by
// the check being one readable file instead of a 600-char one-liner.
//
// It reaches into autobot's agents the same way scripts/ontology-check.mjs already does: the real
// instrument is theirs, and holding a second opinion about what a concept is is how a checker
// reports a false clean.

import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const AGENTS = path.join(os.homedir(), "autobot", "electron", "agents");
const require = createRequire(path.join(AGENTS, "index.js"));
const concepts = require(path.join(AGENTS, "concepts.cjs"));

const SCOPE = "project:systemlynx";
const rows = () => concepts.read().filter((r) => r.scope === SCOPE);

async function ask(question, k = 5) {
  const r = await concepts.ask({ question, scope: SCOPE, k });
  console.log("Q:", question);
  for (const h of r.results) {
    console.log("   ", h.id, h.score.toFixed(4), h.via || "");
  }
  return r;
}

const checks = {
  // c-the-framework-is-one-project-world
  "one-world"() {
    const all = concepts.read();
    const mine = rows();
    const ids = new Set(mine.map((r) => r.id));
    console.log(
      "service:", !!concepts.lookup({ id: "service", scope: SCOPE }),
      "client:", !!concepts.lookup({ id: "client", scope: SCOPE })
    );
    console.log("leaked to system scope:", all.filter((r) => r.scope === "system" && ids.has(r.id)).length);
    console.log("all homed to my document:", mine.every((r) => r.home === "docs/ONTOLOGY.md"));
  },

  // c-the-root-is-the-consumers-eight
  "root-eight"() {
    const mine = rows();
    const by = Object.fromEntries(mine.map((r) => [r.id, r]));
    const edges = (by["systemlynx"].relations || []).filter((r) => r.verb !== "mentions");
    console.log("root edges:", edges.length, "verbs:", [...new Set(edges.map((x) => x.verb))].join(","));
    console.log("targets:", edges.map((x) => x.to.replace("concept:", "")).join(", "));
    const seen = new Set(["systemlynx"]);
    const q = ["systemlynx"];
    while (q.length) {
      const n = q.shift();
      for (const r of (by[n] && by[n].relations) || []) {
        const t = r.to.replace("concept:", "");
        if (by[t] && !seen.has(t)) { seen.add(t); q.push(t); }
      }
    }
    const orphans = mine.map((r) => r.id).filter((i) => !seen.has(i));
    console.log("reachable from root:", seen.size + "/" + mine.length, "| orphans:", orphans.join(",") || "none");
  },

  // c-a-second-client-is-not-a-reload — the stranger's wording FIRST, then the expert's.
  // The whole point of the claim is the first one, so it is printed first and the `via` column
  // is what says which vector answered: alias on the natural question, body on the mechanism one.
  async "second-client"() {
    await ask("how do I get a second independent SystemLynx client");
    await ask("does calling createClient twice give me two independent clients or do I need forceReload");
  },

  // c-the-silent-pairing-is-told
  async "silent-pairing"() {
    await ask("why does a connected SystemLynx service deliver no events while its methods still answer", 3);
  },

  // c-a-fix-in-one-client-is-not-a-fix
  async "mirror-pair"() {
    await ask("is a fix to the SystemLynx client automatically in the browser client too", 3);
    const mine = rows();
    for (const id of ["node-client", "browser-client"]) {
      const m = (mine.find((x) => x.id === id).relations || []).filter((r) => r.verb === "mirrors");
      console.log(id, "mirrors ->", m.map((x) => x.to).join(","));
    }
  },
};

const name = process.argv[2];
if (!checks[name]) {
  console.error(`usage: node scripts/concept-proofs.mjs <${Object.keys(checks).join("|")}>`);
  process.exit(2);
}
await checks[name]();
process.exit(0);
