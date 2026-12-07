// THE LINT HALF OF `npm run gate`.
//
// Deliberately eslint:recommended and nothing else — no style rules. This repo has never been
// linted, so a style pass would bury the handful of rules that actually catch bugs under hundreds
// of findings nobody reads. `eslint:recommended` is the set that only fires on something wrong.
//
// Nothing here has to be clean to land work: scripts/lint-gate.mjs holds a per-rule BASELINE at
// today's counts, and the gate fails only when a count GROWS. Lowering a baseline is free and
// permanent (the gate rewrites nothing; you edit lint-baseline.json down when you fix things).
//
// Three worlds in one repo and they need different globals, which is the whole reason this file
// is not one block:
//   - the library            CommonJS, Node globals
//   - the browser client     ESM (.mjs), and it must NOT see Node globals — a `require` or a
//                            `process` reaching the browser bundle is exactly the G-32 class of
//                            bug, so no-undef is the thing catching it
//   - the suites             the library's globals plus jest's
import js from "@eslint/js";

const NODE_GLOBALS = {
  require: "readonly",
  module: "writable",
  exports: "writable",
  process: "readonly",
  __dirname: "readonly",
  __filename: "readonly",
  console: "readonly",
  Buffer: "readonly",
  setTimeout: "readonly",
  clearTimeout: "readonly",
  setInterval: "readonly",
  clearInterval: "readonly",
  setImmediate: "readonly",
  URL: "readonly",
  TextEncoder: "readonly",
  TextDecoder: "readonly",
  fetch: "readonly",
  AbortController: "readonly",
};

const JEST_GLOBALS = {
  describe: "readonly",
  it: "readonly",
  test: "readonly",
  expect: "readonly",
  beforeAll: "readonly",
  afterAll: "readonly",
  beforeEach: "readonly",
  afterEach: "readonly",
  jest: "readonly",
};

// The browser client's own window. No `require`, no `process` — that absence is load-bearing.
const BROWSER_GLOBALS = {
  window: "readonly",
  document: "readonly",
  console: "readonly",
  setTimeout: "readonly",
  clearTimeout: "readonly",
  setInterval: "readonly",
  clearInterval: "readonly",
  URL: "readonly",
  FormData: "readonly",
  Blob: "readonly",
  File: "readonly",
  fetch: "readonly",
  localStorage: "readonly",
  AbortController: "readonly",
  TextEncoder: "readonly",
  TextDecoder: "readonly",
};

export default [
  {
    // Not ours to lint, and .systemview is the plugin's scratch (already ignored by jest).
    ignores: [
      "node_modules/**",
      "systemlynx-client/node_modules/**",
      ".systemview/**",
      "coverage/**",
      "lint-baseline.json",
      // Gitignored build output. It was being linted before this line existed, and it reported
      // `window is not defined` in a bundle — a finding about a file nobody edits.
      "dist/**",
    ],
  },

  // ── the library: CommonJS on Node ──────────────────────────────────────────
  {
    files: ["**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "commonjs",
      globals: NODE_GLOBALS,
    },
    rules: js.configs.recommended.rules,
  },

  // ── the suites: same, plus jest ────────────────────────────────────────────
  {
    files: ["**/*.test.js", "**/tests/**/*.js", "**/test/**/*.js"],
    languageOptions: { globals: { ...NODE_GLOBALS, ...JEST_GLOBALS } },
  },

  // ── the browser client: ESM, and no Node globals on purpose ───────────────
  {
    files: ["systemlynx-client/**/*.mjs"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: BROWSER_GLOBALS,
    },
    rules: js.configs.recommended.rules,
  },

  // ── the browser client's integration test runs on NODE, not in a browser ──
  // It stands up a real express server, so it genuinely needs both sets.
  {
    files: ["systemlynx-client/**/test/**/*.mjs", "systemlynx-client/**/*.test.mjs"],
    languageOptions: { globals: { ...BROWSER_GLOBALS, ...NODE_GLOBALS } },
  },

  // ── the environment probes, which EXIST to touch globals that may not be there ──
  // Every reference in these two files is `typeof`-guarded before it is dereferenced, and the
  // dereference is what no-undef sees. Granting the globals HERE rather than baselining 11
  // findings is deliberate: a baseline would also absorb a genuinely new no-undef in the same
  // file, and no-undef staying strict is exactly what catches a `require` or a `process`
  // reaching the browser client (the G-32 class of bug).
  {
    files: ["utils/ProcessChecker.js", "systemlynx-client/utils/ProcessChecker.mjs"],
    languageOptions: {
      globals: {
        window: "readonly",
        document: "readonly",
        navigator: "readonly",
        self: "readonly",
        process: "readonly",
        Deno: "readonly",
      },
    },
  },

  // ── this repo's own tooling: ESM on Node ──────────────────────────────────
  {
    files: ["scripts/**/*.mjs", "eslint.config.mjs"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: NODE_GLOBALS,
    },
    rules: js.configs.recommended.rules,
  },
];
