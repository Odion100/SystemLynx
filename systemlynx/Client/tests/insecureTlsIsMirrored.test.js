// G-31 Fix 1 — the TLS flag reaches the SOCKET, not just the HTTP half.
//
// The defect this locks: `NODE_TLS_REJECT_UNAUTHORIZED=0` relaxed https for `HttpClient`, so a
// self-signed cluster answered every method call — and then `SocketDispatcher` opened its socket
// with socket.io's own `rejectUnauthorized: true` default, the handshake failed verification, and
// `connect` never fired. Methods worked; events did not; nothing said why. buAPI lost days to it
// and carried a hand-patch in `node_modules` that died on every `npm install`.
//
// WHY A REAL CERT AND NOT A MOCKED `io.connect`: asserting "the option was passed" cannot tell the
// difference between an option that is passed and an option that WORKS. The thing under test is
// whether a socket completes a handshake against a certificate nothing trusts, so the specimen has
// to be a certificate nothing trusts.
"use strict";
const fs = require("fs");
const path = require("path");
const https = require("https");
const { Server } = require("socket.io");
const { expect } = require("chai");

const SocketDispatcher = require("../components/SocketDispatcher");

const PORT = 5861;
const ROUTE = "/events";
const SOCKET_PATH = "/tls-namespace";
const NAMESPACE = `https://localhost:${PORT}${ROUTE}`;
// Outside `systemlynx/` on purpose: package.json `files` ships that whole folder, tests
// included, so a private key under it would be published to every consumer. See the
// README beside the cert.
const FIXTURES = path.join(__dirname, "../../../testbed/fixtures/tls");

// Each case gets its own deadline so a failure reads as "it never connected" rather than as jest
// timing the whole file out — the distinction the original defect needed and did not have.
const DEADLINE = 4000;

let httpsServer;
let io;
const dispatchers = [];

const settle = (dispatcher) =>
  new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ outcome: "never settled" }), DEADLINE);
    dispatcher.on("connect", () => {
      clearTimeout(timer);
      resolve({ outcome: "connected" });
    });
    dispatcher.on("connect_error", (err) => {
      clearTimeout(timer);
      resolve({ outcome: "connect_error", message: (err && err.message) || String(err) });
    });
  });

const dispatcherFor = (insecure) => {
  const previous = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
  if (insecure) process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
  else delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
  try {
    const d = new SocketDispatcher({ namespace: NAMESPACE, socketPath: SOCKET_PATH });
    dispatchers.push(d);
    return d;
  } finally {
    if (previous === undefined) delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
    else process.env.NODE_TLS_REJECT_UNAUTHORIZED = previous;
  }
};

beforeAll((done) => {
  httpsServer = https.createServer({
    key: fs.readFileSync(path.join(FIXTURES, "self-signed.key.pem")),
    cert: fs.readFileSync(path.join(FIXTURES, "self-signed.cert.pem")),
  });
  io = new Server(httpsServer, { path: SOCKET_PATH });
  io.of(ROUTE).on("connection", (socket) => {
    socket.on("subscribe", (name) => socket.join(name));
    socket.on("unsubscribe", (name) => socket.leave(name));
  });
  httpsServer.listen(PORT, done);
});

afterAll(async () => {
  dispatchers.forEach((d) => {
    try {
      d.disconnect();
      d.destroy();
    } catch {
      /* a socket that never connected still has to be let go */
    }
  });
  if (io) io.close();
  await new Promise((resolve) => httpsServer.close(resolve));
});

describe("G-31 Fix 1 — SocketDispatcher mirrors NODE_TLS_REJECT_UNAUTHORIZED", () => {
  it(
    "connects to a self-signed https service when the flag is set",
    async () => {
      const result = await settle(dispatcherFor(true));
      expect(result.outcome).to.equal("connected");
    },
    DEADLINE + 2000
  );

  it(
    "still REFUSES the same certificate when the flag is not set — the escape hatch is opt-in",
    async () => {
      const result = await settle(dispatcherFor(false));
      expect(result.outcome).to.equal("connect_error");
      // NOT asserted on the message, because engine.io does not carry one. Measured here:
      // a handshake that fails certificate verification surfaces as `xhr poll error` with
      // `description: 0` — the polling transport's status, byte-identical to what a server
      // that is simply DOWN reports. That masking is why the original defect read as "events
      // are broken" for days. The discrimination in this file comes from the PAIR: the same
      // server, the same certificate, the same moment, one flag different.
      expect(result.message).to.be.a("string");
    },
    DEADLINE + 2000
  );
});
