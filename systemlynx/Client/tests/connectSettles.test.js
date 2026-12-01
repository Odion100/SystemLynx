const { expect } = require("chai");
const express = require("express");
const createClient = require("../../Client/Client");

// G-31 — A SOCKET THAT CANNOT CONNECT MUST SETTLE.
//
// `loadService` awaited `Service.on("connect", resolve)` with no timeout and no reject path, so a
// peer that answered discovery and then failed at the socket layer hung it FOREVER. Three sites
// carried the same expression: this client, the browser client, and the balancer's clone join.
//
// The trigger needs no self-signed cert, which is the part that makes it ordinary: any HTTP layer
// answering connectionData before its socket layer is ready produces it — i.e. a deploy.
//
// And nothing could listen for the failure even if it wanted to. `SocketDispatcher` forwarded only
// `connect` and `disconnect`, and socket.io's `onAny` never sees its own lifecycle events, so
// `connect_error` reached no handler in either client.
//
// THE TIMEOUT IS THE ASSERTION — and it is OURS, deliberately under jest's 5s. Left to jest the
// failure reads "test too slow"; this way it reads "NEVER SETTLED", which is the actual defect.
const DEADLINE = 3000;
const settled = (p) =>
  Promise.race([
    p.then(() => "resolved").catch(() => "rejected"),
    new Promise((r) => setTimeout(() => r("NEVER SETTLED"), DEADLINE)),
  ]);

describe("Client — a socket that cannot connect settles (G-31)", () => {
  const port = 5801;
  const deadSocketPort = 5802; // nothing ever listens here
  const url = `http://localhost:${port}/api`;
  let server;

  beforeAll(async () => {
    // Answers discovery correctly, points the socket at a port with nothing behind it.
    const app = express();
    app.get("/api", (req, res) =>
      res.json({
        serviceUrl: url,
        host: "localhost",
        port: deadSocketPort,
        route: "api",
        namespace: `ws://localhost:${deadSocketPort}/api`,
        socketPath: "/api/socket.io",
        modules: [
          {
            name: "M",
            route: "/api/M",
            namespace: `ws://localhost:${deadSocketPort}/api/M`,
            methods: [{ fn: "ping", method: "post" }],
          },
        ],
      })
    );
    server = await new Promise((resolve) => {
      const s = app.listen(port, () => resolve(s));
    });
  });

  afterAll(async () => {
    if (server) await new Promise((r) => server.close(r));
  });

  it("rejects instead of hanging when the socket never connects", async () => {
    const client = createClient();
    expect(await settled(client.loadService(url))).to.equal("rejected");
  });

  it("leaves nothing cached that a later caller can resolve against", async () => {
    const client = createClient();
    // First caller fails.
    expect(await settled(client.loadService(url))).to.equal("rejected");
    // The dead handle was the expensive half: a hang shows a spinner, but a cached handle that
    // resolves shows SUCCESS to every later caller, forever, with nothing in the UI able to tell.
    expect(Object.keys(client.cachedServices)).to.deep.equal([]);
    expect(await settled(client.loadService(url))).to.equal("rejected");
  });

  it("gives concurrent callers for one URL the same answer", async () => {
    const client = createClient();
    // Both start before either finishes — single-flight means one load, one outcome. Before the
    // fix the second call hit a cache entry written ahead of the connect wait and resolved
    // immediately, handing back a service whose socket was dead.
    const [a, b] = await Promise.all([
      settled(client.loadService(url)),
      settled(client.loadService(url)),
    ]);
    expect([a, b]).to.deep.equal(["rejected", "rejected"]);
  });
});
