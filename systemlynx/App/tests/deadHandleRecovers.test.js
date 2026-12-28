// G-126 half two — a peer that was DOWN AT BOOT is reached without restarting the consumer.
//
// The defect: `loadServices` runs once, at init. A peer down for the few seconds of boot left
// `serviceData.client` as the bare `{}` it was initialised with and nothing ever replaced it — so
// `useService` handed back `{}` for the life of the process and the caller got a TypeError on a
// module that genuinely exists. The only recovery was a restart, and nothing said so.
//
// IT IS PROBED THROUGH A MODULE, which is the only place `useService` lives — it is on the
// systemContext a module is applied with, not on the App object. Reaching for `App.useService` is
// the wrong door and costs a cycle; the consumer path is `this.useService(name)` inside a module.
//
// WHAT EACH ASSERTION IS FOR: that the surface is genuinely DEAD at boot (a peer that was up all
// along would pass trivially and prove nothing), and that it RECOVERS on access with the same App
// object — no restart, no rebuild.
"use strict";
const { expect } = require("chai");
const { createApp } = require("../../../index.js");

// THE DEADLINE IS THE ASSERTION, and it must be OURS. Found by falsifying this very file: with the
// fix reverted, `await landed` waited forever and jest sat at its own two-minute ceiling instead of
// failing — "slow" where the truth is "the event never fires", which is the exact defect this suite
// is about. G-31's claims established this discipline in this repo and this test did not follow it
// until it was caught.
const within = (promise, ms, label) =>
  Promise.race([
    promise.then(() => "arrived"),
    new Promise((r) => setTimeout(() => r(`NEVER ARRIVED: ${label}`), ms)),
  ]);

const PEER_PORT = 5871;
const CONSUMER_PORT = 5872;

let consumer;
let peer;
let consumerSystem;

// A RECOVERED CLIENT HOLDS A SOCKET, and jest will not exit while it does — measured here: the
// suite passed in 0.4s and then sat on "Jest did not exit one second after the test run". Closing
// the App is not enough, because the socket belongs to the CLIENT the consumer loaded, not to the
// server it runs. RFC-013 put `disconnect` on the client for exactly this.
afterAll(async () => {
  for (const svc of (consumerSystem && consumerSystem.services) || []) {
    try {
      if (svc.client && typeof svc.client.disconnect === "function") svc.client.disconnect();
    } catch {
      /* a client that never loaded has nothing to let go of */
    }
  }
  if (consumer && consumer.close) await new Promise((r) => consumer.close(r));
  if (peer && peer.close) await new Promise((r) => peer.close(r));
});

describe("G-126 half two — a dead handle recovers without a restart", () => {
  it(
    "is dead at boot, then reachable on access once the peer comes up — same App, no restart",
    async () => {
      // 1 · the consumer boots while the peer does not exist at all. `limit`/`wait` are half ONE's
      //     feature, used here to keep the failure fast — the two halves compose.
      consumer = createApp();
      consumer.loadService("Peer", `http://localhost:${PEER_PORT}/peer`, { limit: 1, wait: 50 });
      consumer.module("Probe", function () {
        this.reach = async () => {
          const svc = this.useService("Peer");
          return { keys: Object.keys(svc), hasThing: Boolean(svc && svc.Thing) };
        };
      });

      const failed = new Promise((r) => consumer.on("failed_connection", r));
      const system = await new Promise((r) =>
        consumer.startService({ route: "consumer", port: CONSUMER_PORT }).on("ready", r)
      );
      await failed; // boot survived the absent peer (G-31) and said so by name
      consumerSystem = system;

      const probe = system.modules.find((m) => m.name === "Probe").module;

      // 2 · the surface really is dead — the state the gap was filed about
      const before = await probe.reach();
      expect(before.hasThing).to.equal(false);
      expect(before.keys).to.deep.equal([]);

      // 3 · the peer comes up, minutes-later in spirit
      peer = createApp();
      peer.module("Thing", function () {
        this.value = async () => ({ ok: true });
      });
      await new Promise((r) => peer.startService({ route: "peer", port: PEER_PORT }).on("ready", r));

      // 4 · ACCESS triggers recovery. This call still gets the bare client BY DESIGN: useService is
      //     synchronous and published, so it was not made async to serve a recovery case.
      const landed = new Promise((r) => consumer.on("service_loaded:Peer", r));
      const during = await probe.reach();
      expect(during.hasThing).to.equal(false); // the triggering call fails as loudly as before
      expect(await within(landed, 8000, "service_loaded:Peer")).to.equal("arrived");

      // 5 · the next access reaches a working surface, on the SAME App object
      const after = await probe.reach();
      expect(after.hasThing).to.equal(true);
      expect(after.keys).to.include("Thing");

      // 6 · and it is a real remote call, not a shape that merely looks right
      const svc = system.modules.find((m) => m.name === "Probe").module.useService("Peer");
      expect(await svc.Thing.value()).to.deep.equal({ ok: true });
    },
    30000
  );

  it(
    "re-attempting twice while one attempt is in flight does not stack attempts",
    async () => {
      // Observed on the ENTRY rather than by counting sockets: a shared attempt means the second
      // call gets the SAME promise object back, which is the mechanism stated directly.
      const app = createApp();
      app.loadService("Absent", "http://localhost:5879/absent", { limit: 1, wait: 50 });
      const failedOnce = new Promise((r) => app.on("failed_connection", r));
      const sys = await new Promise((r) =>
        app.startService({ route: "absent-consumer", port: 5878 }).on("ready", r)
      );
      await failedOnce;

      const first = sys.reattachService("Absent");
      const second = sys.reattachService("Absent");
      expect(first).to.be.a("promise");
      expect(second).to.equal(first); // the same in-flight attempt, not a second one
      await first;

      // And once it has settled, a later access is free to try again rather than being pinned to
      // the first failure forever.
      const third = sys.reattachService("Absent");
      expect(third).to.not.equal(first);
      await third;

      // An unknown name is "not applicable", distinguishable from "attempting".
      expect(sys.reattachService("NoSuchService")).to.equal(null);

      if (app && app.close) await new Promise((r) => app.close(r));
    },
    30000
  );
});
