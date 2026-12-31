const { expect } = require("chai");
const express = require("express");
const loadConnectionData = require("../components/loadConnectionData");
const createClient = require("../Client");

// G-197 — A 200 THAT IS NOT A MANIFEST IS A FAILED ATTEMPT.
//
// Reported by BUApp from a human's chat: two `::commit` records wearing
// `Cannot read properties of undefined (reading 'forEach')`, against two perfectly healthy commits,
// which sent their author diagnosing the records, the hub and the transcript on disk before the
// real site surfaced. The client had destructured a dev server's `index.html` as connection data.
//
// TWO PROPERTIES ARE LOCKED HERE AND THEY FAIL SEPARATELY, which is why the gap carries four claims
// rather than one: the RETRY (a non-manifest must consume an attempt, so `limit`/`wait` govern it
// the way they govern a refused connection) and the SENTENCE (the refusal must name what answered).
// A terse `throw new Error("bad manifest")` satisfies the first and fails the second completely.
//
// THE ATTEMPT COUNT IS THE INSTRUMENT, NOT ELAPSED TIME — the filer's own correction, and it is
// load-bearing: a refused connection rejects at ECONNREFUSED speed while a 200 costs a full round
// trip per attempt, so wall-clock differs even when the schedule is identical.
const HTML =
  '<!DOCTYPE html>\n<html lang="en"><head><title>App</title></head><body><div id="root"></div></body></html>';

// A deadline of this suite's OWN. Against the pre-fix code the resolve path is instant, so this is
// not guarding a hang here — it is guarding the retry arithmetic: `limit` × `wait` is a schedule a
// future change could multiply without any assertion noticing.
const within = (promise, ms, label) =>
  Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`DEADLINE ${ms}ms: ${label}`)), ms)
    ),
  ]);

describe("loadConnectionData — a 200 that is not a manifest (G-197)", () => {
  const quiet = {};
  beforeAll(() => {
    quiet.error = console.error;
    console.error = () => {};
  });
  afterAll(() => {
    console.error = quiet.error;
  });

  const answering = (body) => ({ request: async () => body });

  it("counts a non-manifest as an ATTEMPT — it reaches `limit`, where before the fix it was 1", async () => {
    let calls = 0;
    const html = {
      request: async () => {
        calls++;
        return HTML;
      },
    };
    const url = "http://localhost:9/profiles";

    const errors = await within(
      loadConnectionData(html, url, { limit: 4, wait: 10 }).then(
        () => {
          throw new Error("RESOLVED — a non-manifest must never resolve as connection data");
        },
        (e) => e
      ),
      4000,
      "loadConnectionData never settled against a 200 non-manifest"
    );

    // The request really was re-sent: the count is server-side-equivalent evidence of the retry,
    // not an inference from the errors array's length alone.
    expect(calls).to.equal(4);
    expect(Array.isArray(errors)).to.equal(true);
    expect(errors).to.have.lengthOf(4);
  });

  it("rejects with a sentence naming the URL, that it was ANSWERED, and that the answer was not a manifest", async () => {
    const url = "http://localhost:9/profiles";
    const errors = await loadConnectionData(answering(HTML), url, {
      limit: 2,
      wait: 10,
    }).catch((e) => e);

    const message = errors[errors.length - 1].message;
    expect(message).to.include(url);
    expect(message).to.include("was answered");
    expect(message).to.include("not a service manifest");
    // What arrived, so a human reading one log line knows a static server answered for the api
    // rather than going to look at their serializer.
    expect(message).to.include("<!DOCTYPE html>");
    // The whole point: never our own destructure.
    expect(message).to.not.include("forEach");
  });

  it("refuses every non-manifest shape, and accepts an EMPTY `modules` array as the real service it is", async () => {
    const refused = [HTML, null, undefined, 42, "", [], { ok: true }, { modules: "no" }];
    for (const body of refused) {
      const outcome = await loadConnectionData(answering(body), "http://localhost:9/s", {
        limit: 1,
        wait: 1,
      }).then(
        () => "resolved",
        () => "rejected"
      );
      expect(outcome, `a body of ${JSON.stringify(body) || String(body)} must be refused`).to.equal(
        "rejected"
      );
    }

    // THE LENGTH IS NEVER THE TEST. A `startService` with no `.module()` call is a real service,
    // and requiring a non-empty array would refuse it — a framework rejecting a legitimate service
    // is a worse failure than the one being fixed.
    const empty = { modules: [], host: "localhost", port: 1, route: "r" };
    const resolved = await loadConnectionData(answering(empty), "http://localhost:9/s", {
      limit: 1,
      wait: 1,
    });
    expect(resolved).to.deep.equal(empty);
  });

  it("reaches a real consumer as that sentence — loadService against a dev server's history fallback", async () => {
    const port = 5881;
    const url = `http://localhost:${port}/profiles`;
    const server = await new Promise((r) => {
      const s = express()
        .use((req, res) => res.status(200).type("html").send(HTML))
        .listen(port, () => r(s));
    });
    try {
      const failure = await within(
        createClient()
          .loadService(url, { limit: 2, wait: 10 })
          .then(() => null, (e) => e),
        6000,
        "loadService never settled against a 200 non-manifest"
      );

      expect(failure, "loadService resolved against an HTML body").to.not.equal(null);
      const last = Array.isArray(failure) ? failure[failure.length - 1] : failure;
      // Pre-fix this is a TypeError whose message is `Cannot read properties of undefined
      // (reading 'forEach')` — the exact sentence that reached a human's chat.
      expect(last.name).to.equal("Error");
      expect(last.message).to.include("not a service manifest");
      expect(last.message).to.not.include("forEach");
    } finally {
      await new Promise((r) => server.close(r));
    }
  });
});
