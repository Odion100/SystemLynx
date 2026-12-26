// G-32 — PROVE THE BROWSER ENTRY BUNDLES, AND THEN RUNS.
//
// `package.json`'s `browser` field redirects `index.js` to `client.js` and maps the Node-only
// modules to false. Nothing in the jest suite can tell you whether that is true: jest runs in Node,
// where every one of those modules resolves, so the suite stays green over an entry a browser
// cannot build. The only instrument that answers is a bundler.
//
// TWO QUESTIONS, because passing the first and failing the second is a real state. It BUILDS —
// esbuild resolves the graph with no Node built-in in it and no polyfill — and it RUNS: the bundle
// is executed in a vm context shaped like a browser, with `process` UNDEFINED, which is what makes
// `isNode` false and sends every guarded branch down its browser side. A build alone would pass over
// a bundle whose first statement throws.
//
// NOT IN `npm run gate`, on purpose: esbuild is not a dependency and this fetches it through npx,
// so the gate would need the network. Same call as `npm run ontology`.
//
// SPLIT INTO A TRANSCRIBER AND A CLI, 2026-12-25, so the claim this proves can carry a spec rather
// than a command. `probeBrowserBundle()` CALLS, READS, COUNTS AND HANDS BACK — it decides nothing
// and never exits, because a non-zero exit here is ambiguous between four different failures (the
// build, the run, a leaked `process`, a missing export) and a claim's proof has to say which. The
// CLI below is the only thing that judges, and it prints and exits exactly as it always has.
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, symlinkSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import vm from "node:vm";

const NODE_ONLY = ["fs", "path", "stream", "form-data"];
const EXPECTED = ["Client", "HttpClient", "Dispatcher"];

export function probeBrowserBundle() {
  const REPO = resolve(import.meta.dirname, "..");
  const dir = mkdtempSync(join(tmpdir(), "systemlynx-browser-"));
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "probe", private: true }));
  writeFileSync(
    join(dir, "entry.js"),
    // The consumer's line, verbatim from the gap's repro.
    `import { Client, HttpClient, Dispatcher } from "systemlynx";\n` +
      `globalThis.__probe = { Client: typeof Client, HttpClient: typeof HttpClient, Dispatcher: typeof Dispatcher };\n`
  );
  mkdirSync(join(dir, "node_modules"), { recursive: true });
  symlinkSync(REPO, join(dir, "node_modules", "systemlynx"));

  const out = join(dir, "out.js");
  const result = {
    built: false,
    buildError: null,
    bytes: 0,
    leaked: [],
    ran: false,
    runError: null,
    processDefined: false,
    exposed: {},
    missing: EXPECTED.slice(),
  };

  try {
    execFileSync(
      "npx",
      ["--yes", "esbuild@0.24.0", "entry.js", "--bundle", "--platform=browser", "--format=iife", `--outfile=${out}`],
      { cwd: dir, stdio: "pipe" }
    );
    result.built = true;
  } catch (e) {
    result.buildError = (e.stderr || e.stdout || "").toString();
    return result;
  }

  const code = readFileSync(out, "utf8");
  result.bytes = code.length;
  result.leaked = [...code.matchAll(/require\("(fs|path|stream|form-data)"\)/g)].map((m) => m[1]);

  // A browser-shaped global. `process` is deliberately absent — that is the whole switch.
  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    // Read off globalThis rather than named bare: these are Node-version-dependent globals, and a
    // bare reference is both a lint error and a crash on whichever runtime lacks one.
    URL: globalThis.URL,
    URLSearchParams: globalThis.URLSearchParams,
    TextEncoder: globalThis.TextEncoder,
    TextDecoder: globalThis.TextDecoder,
    Blob: globalThis.Blob,
    FormData: globalThis.FormData,
    Event: globalThis.Event,
    EventTarget: globalThis.EventTarget,
    XMLHttpRequest: function XMLHttpRequest() {},
    fetch: () => Promise.reject(Error("no network in the probe")),
    navigator: { userAgent: "Mozilla/5.0 (Macintosh)", product: "Gecko" },
    location: new globalThis.URL("http://localhost/"),
    btoa: (s) => Buffer.from(s).toString("base64"),
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.document = { createElement: () => ({ setAttribute() {}, style: {} }), cookie: "" };
  vm.createContext(sandbox);

  try {
    vm.runInContext(code, sandbox);
    result.ran = true;
  } catch (e) {
    result.runError = e.message;
    return result;
  }

  result.processDefined = typeof sandbox.process !== "undefined";
  result.exposed = sandbox.__probe || {};
  result.missing = EXPECTED.filter(
    (k) => result.exposed[k] !== "object" && result.exposed[k] !== "function"
  );
  return result;
}

// ── the CLI. The only thing here that judges. ────────────────────────────────────────────────────
const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename);

if (invokedDirectly) {
  const r = probeBrowserBundle();

  if (!r.built) {
    console.error("browser-bundle: BUILD FAILED — the browser entry reaches something a browser cannot resolve\n");
    console.error(r.buildError);
    process.exit(1);
  }
  if (!r.ran) {
    console.error(`browser-bundle: BUILT BUT DID NOT RUN — ${r.runError}`);
    process.exit(1);
  }
  if (r.processDefined) {
    console.error("browser-bundle: the probe is not browser-shaped — `process` is defined in it");
    process.exit(1);
  }
  if (r.missing.length) {
    console.error(`browser-bundle: the bundle ran but did not expose ${r.missing.join(", ")}`);
    process.exit(1);
  }

  const kb = (r.bytes / 1024).toFixed(1);
  console.log(`browser-bundle: import { Client } from "systemlynx" BUILDS (${kb}kb) and RUNS with process undefined`);
  console.log(
    r.leaked.length
      ? `  note: ${r.leaked.join(", ")} still required in the bundle`
      : `  no ${NODE_ONLY.slice(0, 3).join(", ")} or form-data require survives in the bundle — no polyfill, no stub needed at the call`
  );
}
