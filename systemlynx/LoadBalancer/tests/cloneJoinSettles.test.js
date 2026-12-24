const { expect } = require("chai");
const express = require("express");
const createApp = require("../../App/App");
const LoadBalancer = require("../LoadBalancer")();

// G-31, THE THIRD SITE — A CLONE JOIN THAT CANNOT CONNECT MUST SETTLE.
//
// `clone.js` awaited `lb.on("connect", resolve)` with no reject path, exactly as both clients'
// `loadService` did. The fix landed at 9a7159f and the other two sites got tests; this one did
// not, so the property it fixed has been unlocked ever since. That is what this file closes.
//
// WHY THIS SITE IS THE WORST OF THE THREE, and why it earns its own file: a service whose
// `loadService` hangs fails its own boot, which is loud in effect — the port never binds. A
// service whose clone-join hangs BOOTS FINE AND SERVES FINE while being silently absent from
// discovery, so every peer that resolves it through the balancer breaks one hop away from the
// actual failure. Dropped by buAPI 2026-08-17 against a live https balancer: every service up,
// every `GET /<serviceId>` 404, zero output anywhere.
//
// THE TIMEOUT IS THE ASSERTION, deliberately under jest's default. The pre-fix behaviour is not a
// failing test, it is a test that never finishes — so left to jest it reads "too slow" instead of
// "NEVER SETTLED", which is the actual defect.
const DEADLINE = 3000;
const settled = (p) =>
  Promise.race([
    p.then(() => "resolved").catch(() => "rejected"),
    new Promise((r) => setTimeout(() => r("NEVER SETTLED"), DEADLINE)),
  ]);

describe("LoadBalancer.clone — a join whose socket cannot connect settles (G-31, third site)", () => {
  const lbPort = 5811; // answers discovery, correctly
  const deadSocketPort = 5812; // nothing ever listens here
  const clonePort = 5813; // the joining service's own port
  const lbUrl = `http://localhost:${lbPort}/loadbalancer`;
  let lbServer;

  beforeAll(async () => {
    // A balancer that is reachable over HTTP and dead at the socket layer. No self-signed cert
    // needed, which is the part that makes it ordinary: this is what a deploy looks like for the
    // seconds between the HTTP layer answering and the socket layer being ready.
    const app = express();
    app.get("/loadbalancer", (req, res) =>
      res.json({
        serviceUrl: lbUrl,
        host: "localhost",
        port: deadSocketPort,
        route: "loadbalancer",
        namespace: `ws://localhost:${deadSocketPort}/loadbalancer`,
        socketPath: "/loadbalancer/socket.io",
        modules: [
          {
            name: "Tentacle",
            route: "/loadbalancer/Tentacle",
            namespace: `ws://localhost:${deadSocketPort}/loadbalancer/Tentacle`,
            methods: [{ fn: "register", method: "post" }],
          },
        ],
      })
    );
    lbServer = await new Promise((resolve) => {
      const s = app.listen(lbPort, () => resolve(s));
    });
  });

  afterAll(async () => {
    if (lbServer) await new Promise((r) => lbServer.close(r));
  });

  it("rejects `joined` instead of hanging when the balancer's socket never connects", async () => {
    const App = createApp();
    App.module("Jobs", function () {
      this.run = async function () {
        return { ok: true };
      };
    });
    const plugin = LoadBalancer.clone({ url: lbUrl, serviceId: "ghost" });
    App.use(plugin);
    await new Promise((r) => App.startService({ route: "ghost", port: clonePort }).on("ready", r));

    // THE WHOLE POINT: the service is up and serving — it is only its MEMBERSHIP that failed.
    // Before the fix this promise never settled, so nothing downstream could learn the clone
    // was not in the cluster.
    expect(await settled(plugin.joined)).to.equal("rejected");
  });
});
