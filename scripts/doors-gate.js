"use strict";
// THE DOORS, PROVED WITHOUT A STANDING PROCESS.
//
// `testbed/specs/tests/*.json` are saved SystemView specs: SystemView runs them by dialling
// `Test.<Module>.<method>` over HTTP against a live `testbed/test-service.js`. That service is
// started by hand, so a `<test/>` chip on a claim resolves from whoever started it and reads
// unresolvable from every other seat — the failure BUApp's RFC-74 measured and `rfc-execution`
// gained a section for ("the wrapped door must be STANDING").
//
// THIS IS THE OTHER CONSUMER OF THE SAME FILES. It requires the door modules in process, calls the
// same method with the same args, and evaluates the SAME `savedEvaluations` — so the gate asserts
// exactly what the chip asserts, from one set of assertions rather than a second hand-written copy.
// The chip keeps its job (probing a live, registered system); this keeps the claim honest when
// nobody is around.
//
// WHAT IT DELIBERATELY DOES NOT PROVE: the wire. No HTTP, no Router, no registry — so a door that
// works in process and 500s over the network passes here and fails there. That is the chip's half,
// and it is why this REPLACES nothing.
const fs = require("fs");
const path = require("path");

const SPEC_DIR = path.join(__dirname, "../testbed/specs/tests");
const modules = require("../testbed/test-service.js");

// The four validator names these specs actually use. Measured over all 14 files / 70 evaluations —
// not the engine's full set, and an UNKNOWN name is a hard failure rather than a silent pass,
// because a validator nobody implements is an assertion that never ran.
const VALIDATORS = {
  strEquals: (a, v) => String(a) === String(v),
  numEquals: (a, v) => Number(a) === Number(v),
  boolEquals: (a, v) => Boolean(a) === Boolean(v),
  lengthEquals: (a, v) => a != null && Number(a.length) === Number(v),
};

const TYPES = {
  string: (a) => typeof a === "string",
  number: (a) => typeof a === "number",
  boolean: (a) => typeof a === "boolean",
  array: (a) => Array.isArray(a),
  object: (a) => a !== null && typeof a === "object" && !Array.isArray(a),
};

// `results.a.b` against { results: <returnValue> } — the same root the saved specs address.
const resolvePath = (root, dotted) =>
  String(dotted)
    .split(".")
    .reduce((acc, key) => (acc == null ? acc : acc[key]), root);

async function runOne(file) {
  const sections = JSON.parse(fs.readFileSync(path.join(SPEC_DIR, file), "utf8"));
  const failures = [];
  let asserted = 0;

  for (const section of sections) {
    for (const step of section.Main || []) {
      const { moduleName, methodName } = step.namespace || {};
      const Ctor = modules[moduleName];
      if (typeof Ctor !== "function") {
        failures.push(`no module "${moduleName}" exported by test-service.js`);
        continue;
      }
      const instance = new Ctor();
      if (typeof instance[methodName] !== "function") {
        failures.push(`module "${moduleName}" has no door "${methodName}"`);
        continue;
      }
      const args = Array.isArray(step.args) ? step.args : [];
      let returnValue;
      try {
        returnValue = await instance[methodName](...args);
      } catch (e) {
        failures.push(`${moduleName}.${methodName} threw: ${(e && e.message) || e}`);
        continue;
      }
      const root = { results: returnValue };

      for (const ev of step.savedEvaluations || []) {
        const actual = resolvePath(root, ev.namespace);
        if (ev.expected_type && TYPES[ev.expected_type] && !TYPES[ev.expected_type](actual)) {
          failures.push(`${ev.namespace}: expected ${ev.expected_type}, got ${typeof actual} (${JSON.stringify(actual)})`);
          continue;
        }
        for (const v of ev.validations || []) {
          const fn = VALIDATORS[v.name];
          if (!fn) {
            failures.push(`${ev.namespace}: no validator implemented for "${v.name}" — assertion did not run`);
            continue;
          }
          asserted++;
          if (!fn(actual, v.value))
            failures.push(`${ev.namespace}: ${v.name}(${JSON.stringify(v.value)}) got ${JSON.stringify(actual)}`);
        }
      }
    }
  }
  return { file, failures, asserted };
}

async function main() {
  const files = fs.readdirSync(SPEC_DIR).filter((f) => f.endsWith(".json")).sort();
  const results = [];
  for (const f of files) results.push(await runOne(f));

  let totalAsserted = 0;
  for (const r of results) {
    totalAsserted += r.asserted;
    const name = r.file.replace(/\.json$/, "");
    if (r.failures.length) {
      console.log(`  ✗ ${name}`);
      r.failures.forEach((m) => console.log(`      ${m}`));
    } else {
      console.log(`  ✓ ${name} (${r.asserted} assertions)`);
    }
  }
  const bad = results.filter((r) => r.failures.length);
  console.log("");
  if (bad.length) {
    console.log(`doors-gate: FAIL — ${bad.length} of ${results.length} door specs failed (${totalAsserted} assertions ran).`);
    process.exit(1);
  }
  console.log(`doors-gate: ${results.length}/${results.length} door specs pass in process, ${totalAsserted} assertions — the same files SystemView dials over HTTP.`);
  // The doors stand real servers and sockets up and tear them down in-call; a straggling handle
  // would hang the gate rather than fail it, so the exit is explicit after the report is printed.
  process.exit(0);
}

main().catch((e) => {
  console.error("doors-gate: crashed —", (e && e.stack) || e);
  process.exit(1);
});
