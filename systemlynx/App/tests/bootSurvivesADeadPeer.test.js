const { expect } = require("chai");
const express = require("express");
const http = require("http");
const createApp = require("../App");

// G-31, claim `c-boot-survives-a-dead-peer` — A HOST WHOSE PEER DIES AT THE SOCKET LAYER STILL BOOTS.
//
// `initializeApp` AWAITS `loadServices()` before the modules are wired and the port is bound. Every
// entry in there funnels through `Client.loadService`, and while that call could hang forever, one
// unconnectable peer did not merely fail to load — it stopped the host BINDING ITS PORT. So a
// service that depends on a peer went down because the PEER's socket layer was unreachable, which
// is a failure that spreads sideways through a cluster instead of staying where it started.
//
// The asymmetry this closes is the one BUApp's report named: the HTTP stage retries three times and
// rejects loudly, so a peer that is simply DOWN fails fast and boot continues; a peer that is UP and
// answers discovery, then cannot be reached over the socket, hung silently. Same outcome owed, two
// very different paths to it, and only one of them worked.
//
// THE DEADLINE IS THE ASSERTION. Before the fix there is no failure to assert on — `startService`
// never resolves and `ready` never fires — so a test without its own clock reads "jest timed out"
// rather than "the host never bound". Ours is under jest's, so the message is the defect.
//
// NODE ONLY, and that is the exception rather than an omission: `client.js` exports no App, so
// there is no browser half of a host boot to keep in step.
const DEADLINE = 4000;
const settled = (p) =>
  Promise.race([
    p.then((v) => v).catch((e) => ({ threw: e })),
    new Promise((r) => setTimeout(() => r("NEVER SETTLED"), DEADLINE)),
  ]);

describe("A host boots and listens even when a peer dies at the socket layer (G-31)", () => {
  const appPort = 5841;
  const peerPort = 5842; // answers discovery correctly
  const deadSocketPort = 5843; // nothing ever listens here
  const peerUrl = `http://localhost:${peerPort}/peer`;
  let App;
  let peer;

  beforeAll(async () => {
    // The peer every real deploy produces for a few seconds: its HTTP layer is up and answering
    // connectionData, and its socket layer is not there at all.
    const stub = express();
    stub.get("/peer", (req, res) =>
      res.json({
        SystemLynxService: true,
        serviceUrl: peerUrl,
        host: "localhost",
        port: deadSocketPort,
        route: "peer",
        namespace: `ws://localhost:${deadSocketPort}/peer`,
        socketPath: "/peer/socket.io",
        modules: [
          {
            name: "M",
            route: "/peer/M",
            namespace: `ws://localhost:${deadSocketPort}/peer/M`,
            methods: [{ fn: "ping", method: "post" }],
          },
        ],
      })
    );
    peer = await new Promise((resolve) => {
      const s = stub.listen(peerPort, () => resolve(s));
    });
  });

  afterAll(async () => {
    if (App && App.close) await new Promise((r) => App.close(r));
    if (peer) await new Promise((r) => peer.close(r));
  });

  it("emits failed_connection and still binds its own port", async () => {
    App = createApp();
    App.module("Own", function () {
      this.ping = async () => ({ ok: true });
    });
    App.loadService("DeadPeer", peerUrl);

    const failures = [];
    App.on("failed_connection", (payload) => failures.push(payload));

    const ready = new Promise((resolve) =>
      App.startService({ route: "host", port: appPort }).on("ready", resolve)
    );

    // THE ASSERTION THE HANG FAILED: that boot finishes at all.
    expect(await settled(ready)).to.not.equal("NEVER SETTLED");

    // It reports the peer rather than swallowing it — the same announcement a peer that is simply
    // down already produced, which is the whole point of closing the asymmetry.
    expect(failures).to.have.lengthOf(1);
    expect(failures[0].name).to.equal("DeadPeer");
    expect(failures[0].url).to.equal(peerUrl);
    expect(failures[0].err).to.not.equal(undefined);

    // And LISTENS — asserted by a real request over the wire, not by the ready event, because
    // "ready fired" and "the port is bound and answering" are two different facts and the claim
    // says the second one.
    const answered = await new Promise((resolve, reject) => {
      http
        .get(`http://localhost:${appPort}/host`, (res) => {
          let body = "";
          res.on("data", (d) => (body += d));
          res.on("end", () => resolve(JSON.parse(body)));
        })
        .on("error", reject);
    });
    expect(answered.SystemLynxService).to.equal(true);
    expect(answered.modules.map((m) => m.name)).to.include("Own");
  });
});
