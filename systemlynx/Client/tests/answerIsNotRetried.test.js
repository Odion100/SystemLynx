const { expect } = require("chai");
const createApp = require("../../App/App");
const createClient = require("../Client");

// G-103 — AN ANSWER IS NOT RETRIED; A SILENCE STILL IS.
//
// Filed by buAPI: a definitive 4xx paid three reconnect cycles before the caller heard it. The
// filing blamed the response marker being mangled in transit (React Native, a proxy), and that
// happens — but the mechanism underneath is worse and needs none of it. `HttpClient`'s catch read:
//
//     if (!error.response) throw error;        // nothing arrived
//     if (!error.response.data) throw error;   // arrived WITH NO BODY — same bare throw
//
// Two different situations collapsed into one, so by the time `ErrorHandler` saw it there was no
// way left to ask whether a response had arrived. It gated on `err.SystemLynxService`, a marker
// that lives on the BODY, and an empty body has nowhere to carry one. A service that refuses
// without a body was therefore indistinguishable from a service that is down.
//
// THE ASSERTION IS A COUNT OF SERVER-SIDE INVOCATIONS, which is what makes it unambiguous: a retry
// re-sends the request, so the method runs again. Before the fix this is 4 (the call plus three
// reconnect-and-retry cycles). After, it is 1. A test that only asserted "the caller got a 403"
// would have passed against the broken code — the caller did get it, three reconnects later.
const DEADLINE = 8000;
const settled = (p) =>
  Promise.race([
    p.then((v) => ({ state: "resolved", v })).catch((e) => ({ state: "rejected", e })),
    new Promise((r) => setTimeout(() => r({ state: "NEVER SETTLED" }), DEADLINE)),
  ]);

describe("G-103 — a definitive refusal reaches the caller without reconnecting", () => {
  const port = 5831;
  const url = `http://localhost:${port}/refuser`;
  let App;
  let calls;

  beforeAll(async () => {
    calls = { refuse: 0, refuseUpload: 0, fine: 0 };
    App = createApp();
    App.module("Door", function () {
      // A definitive refusal with NO BODY — the shape that has nowhere to carry the marker.
      this.refuse = async function () {
        calls.refuse++;
        this.res.status(403).end();
      };
      this.refuseUpload = async function () {
        calls.refuseUpload++;
        this.res.status(403).end();
      };
      this.fine = async function () {
        calls.fine++;
        return { ok: true };
      };
    });
    await new Promise((r) => App.startService({ route: "refuser", port }).on("ready", r));
  });

  afterAll(async () => {
    if (App && App.close) await new Promise((r) => App.close(r));
  });

  it("calls the refusing method ONCE — not once plus three reconnect-and-retry cycles", async () => {
    const client = createClient();
    const svc = await client.loadService(url);

    // Prove the service is genuinely reachable first, so a failure below cannot be read as "the
    // fixture never worked".
    expect(await svc.Door.fine()).to.deep.equal({ ok: true });
    expect(calls.fine).to.equal(1);

    const outcome = await settled(svc.Door.refuse());
    expect(outcome.state).to.equal("rejected");

    // THE WHOLE POINT. Four here is the bug, by name.
    expect(calls.refuse).to.equal(1);
  });

  it("does the same for an upload — the other door with the identical catch", async () => {
    const client = createClient();
    const svc = await client.loadService(url);
    const outcome = await settled(svc.Door.refuseUpload());
    expect(outcome.state).to.equal("rejected");
    expect(calls.refuseUpload).to.equal(1);
  });

  // ITS OWN SERVICE, ON ITS OWN PORT, DELIBERATELY. This is the guard against over-fixing — the
  // cheap way to satisfy the two cases above is to stop retrying altogether, trading a slow refusal
  // for a brittle client. A guard is worth nothing if its verdict can be produced by something
  // other than the thing it guards: sharing the fixture above, this case inherits that service's
  // in-flight retries and reads red for a reason that has nothing to do with silence. Measured
  // while proving this file reddens — against the pre-fix gate all three went red, and only two of
  // those reds were about the bug.
  it("STILL reconnects and retries when nothing answers at all, and ends in a rejection", async () => {
    const ownPort = 5832;
    const ownUrl = `http://localhost:${ownPort}/vanisher`;
    const Own = createApp();
    Own.module("Door", function () {
      this.fine = async function () {
        return { ok: true };
      };
    });
    await new Promise((r) => Own.startService({ route: "vanisher", port: ownPort }).on("ready", r));

    const client = createClient();
    const svc = await client.loadService(ownUrl);
    expect(await svc.Door.fine()).to.deep.equal({ ok: true }); // reachable, then not

    await new Promise((r) => Own.close(r)); // the service goes away mid-life

    const outcome = await settled(svc.Door.fine());
    expect(outcome.state).to.equal("rejected"); // not NEVER SETTLED, and not resolved
  });
});
