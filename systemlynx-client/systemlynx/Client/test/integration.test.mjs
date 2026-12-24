// Integration test for the systemlynx-client (ESM) package.
//
// The client's Client / HttpClient / Dispatcher only mean anything against a real service, so
// this boots an actual `systemlynx` service (the CJS parent) and drives it entirely through the
// shipped `.mjs` client over the wire — the only way to exercise the published client for real.
//
// Not a jest test on purpose: the client is pure ESM and this repo's jest (v24) doesn't run ESM
// cleanly. It's a self-contained script — launch a service, test the client against it, exit.
//
//   node systemlynx-client/systemlynx/Client/test/integration.test.mjs
//   (or, from inside systemlynx-client/:  npm test  — once wired)

import assert from "node:assert/strict";
import http from "node:http";
import systemlynx from "../../../../index.js"; // the CJS parent — spins up a real service
import { createClient, createHttpClient } from "../../../index.mjs"; // the ESM client under test

const { createService } = systemlynx;

const PORT = 8730; // free port, not used by the jest suite
const ROUTE = "client-it";
const URL = `http://localhost:${PORT}/${ROUTE}`;
const EVENT = "pinged";

const results = [];
const test = async (name, fn) => {
  try {
    await fn();
    results.push(true);
    console.log(`  ✅ ${name}`);
  } catch (e) {
    results.push(false);
    console.log(`  ❌ ${name}\n     ${e && e.message}`);
  }
};

async function main() {
  // --- a real service (the parent), one module with a value method, an error, and an emit ---
  const Service = createService();
  const Api = Service.module("Api", function () {
    this.echo = (data) => ({ ok: true, ...data });
    this.boom = () => {
      throw Error("kaboom");
    };
  });
  await Service.startService({ route: ROUTE, port: PORT });

  console.log(`\nsystemlynx-client integration → service @ ${URL}\n`);

  // --- Client + HttpClient: bootstrap the service and call a method over the wire ---
  const Client = createClient();
  const service = await Client.loadService(URL);

  await test("Client.loadService connects and exposes the module", async () => {
    assert.ok(service.Api, "service.Api should exist");
    assert.equal(typeof service.Api.echo, "function");
  });

  await test("Client → module method returns its value (HttpClient path)", async () => {
    const res = await service.Api.echo({ n: 7 });
    assert.deepEqual(res, { ok: true, n: 7 });
  });

  // the 3.0.0 contract: every response is marked, so the client can trust/reconnect correctly
  await test("errors come back marked SystemLynxService (reconnect contract)", async () => {
    try {
      await service.Api.boom();
      assert.fail("boom() should have thrown");
    } catch (err) {
      assert.equal(err.SystemLynxService, true);
      assert.equal(err.message, "kaboom");
      assert.equal(err.module_name, "Api");
    }
  });

  // --- Dispatcher / SocketDispatcher: server emits, client receives over the websocket ---
  await test("Dispatcher: client receives a server-emitted event", async () => {
    const received = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error("event not received in time")), 3000);
      service.Api.on(EVENT, (data, event) => {
        clearTimeout(timer);
        try {
          assert.deepEqual(data, { pinged: true });
          assert.equal(event.name, EVENT);
          assert.equal(event.type, "WebSocket");
          resolve();
        } catch (e) {
          reject(e);
        }
      });
    });
    setTimeout(() => Api.emit(EVENT, { pinged: true }), 300); // fire from the server side
    await received;
  });

  // --- HttpClient directly: the raw connectionData fetch the bootstrap is built on ---
  await test("HttpClient.request fetches raw connectionData", async () => {
    const HttpClient = createHttpClient();
    const connData = await HttpClient.request({ url: URL });
    assert.equal(connData.SystemLynxService, true);
    assert.ok(Array.isArray(connData.modules));
  });

  // --- RFC 005: client-side before/after middleware (Hooker) around an outbound call ---
  await test("client middleware: before sets a header + modifies payload, after sees the result", async () => {
    const S = createService();
    S.module("Hooked", function () {
      this.echo = function (data) {
        return { got: data, trace: this.req.headers["x-trace"] || null };
      };
    });
    await S.startService({ route: "hooked", port: 8731 });

    const svc = await createClient().loadService("http://localhost:8731/hooked");
    let afterSaw = null;
    svc.Hooked.before("echo", function (payload, next) {
      this.setHeaders({ "x-trace": "T-1" }); // `this` is the module — setHeaders composed on it
      payload[0].tagged = true; // modify the outgoing payload
      next();
    });
    svc.Hooked.after("echo", function (result, next) {
      afterSaw = result;
      next();
    });

    const res = await svc.Hooked.echo({ n: 1 });
    assert.deepEqual(res.got, { n: 1, tagged: true }); // payload change reached the server
    assert.equal(res.trace, "T-1"); // header set by the before hook reached the server
    assert.ok(afterSaw && afterSaw.trace === "T-1"); // after hook saw the response

    if (svc.disconnect) svc.disconnect();
    await new Promise((r) => S.close(r));
  });

  await test("client middleware: an ARRAY of methods at the module level fires for each", async () => {
    const S = createService();
    S.module("Multi", function () {
      this.a = () => ({ ok: "a" });
      this.b = () => ({ ok: "b" });
    });
    await S.startService({ route: "multi", port: 8732 });

    const svc = await createClient().loadService("http://localhost:8732/multi");
    const hits = [];
    svc.Multi.before(["a", "b"], function (p, next) {
      hits.push("hit");
      next();
    });

    await svc.Multi.a();
    await svc.Multi.b();
    assert.deepEqual(hits, ["hit", "hit"]);

    if (svc.disconnect) svc.disconnect();
    await new Promise((r) => S.close(r));
  });

  // --- RFC 006: the client honors PER-MODULE locations in a composed (LoadBalancer) connData,
  // routing each module to its own physical service. Two real services, one composed view. ---
  await test("module attachment: each module routes to its own location from a composed connData", async () => {
    const core = createService();
    core.module("Cart", { total: () => ({ from: "core", total: 42 }) });
    await core.startService({ route: "orders-core", port: 8733 });

    const reprice = createService();
    reprice.module("Reprice", { run: () => ({ from: "reprice", ok: true }) });
    await reprice.startService({ route: "reprice-svc", port: 8734 });

    // compose a logical service exactly as the LoadBalancer's Tentacle would: union of modules,
    // each stamped with its own physical location.
    const HttpClient = createHttpClient();
    const cd1 = await HttpClient.request({ url: "http://localhost:8733/orders-core" });
    const cd2 = await HttpClient.request({ url: "http://localhost:8734/reprice-svc" });
    const composed = {
      ...cd1, // primary member supplies the service-level fallback + socket
      modules: [
        {
          ...cd1.modules[0],
          connectionData: { host: cd1.host, port: cd1.port, socketPath: cd1.socketPath },
        },
        {
          ...cd2.modules[0],
          connectionData: { host: cd2.host, port: cd2.port, socketPath: cd2.socketPath },
        },
      ],
      serviceId: "shop",
      discovery: true,
    };

    const shop = createClient().createService(composed);
    await new Promise((res) => shop.on("connect", res));

    // Cart lives ONLY on :8733, Reprice ONLY on :8734 — a successful call to each proves the
    // client pointed that module at its own location (a wrong route would 404).
    assert.deepEqual(await shop.Cart.total(), { from: "core", total: 42 });
    assert.deepEqual(await shop.Reprice.run(), { from: "reprice", ok: true });

    if (shop.disconnect) shop.disconnect();
    await new Promise((r) => core.close(r));
    await new Promise((r) => reprice.close(r));
  });

  // --- `file`/`files` are reserved, and the BROWSER was the worse half ---
  //
  // On Node a misused `files` at least threw. In a browser a plain object reached
  // `FormData.append`, which stringifies it — so the upload left as "[object Object]" and the call
  // SUCCEEDED carrying garbage. An error a consumer can catch; a confident wrong answer they cannot,
  // which is why this half is locked here and not only in the jest suite.
  await test("`files` carrying ordinary data is refused by name, not stringified (browser)", async () => {
    let err = null;
    try {
      await service.Api.echo({ files: 3 });
    } catch (e) {
      err = e;
    }
    assert.ok(err, "the call should have been refused");
    const message = String(err.message || err);
    assert.ok(
      message.includes("`files` is a RESERVED top-level argument name"),
      `message did not name the reserved word: ${message}`
    );
    assert.ok(!message.includes("is not a function"), "the message should not be a transport crash");
  });

  // --- G-31: A SOCKET THAT CANNOT CONNECT MUST SETTLE, in the BROWSER client too ---
  //
  // The gap's claim names three sites — this client's `loadService`, the Node client's, and the
  // balancer's clone join. The other two have carried locks since the fix landed; this one had the
  // fix and no test, which is the same "a fix in one is not a fix" failure one level up, in the
  // suite instead of the source.
  //
  // Discovery answers correctly and points the socket at a port with nothing behind it. That needs
  // no self-signed cert, which is the part that makes it ordinary — it is what any deploy looks
  // like for the seconds between the HTTP layer answering and the socket layer being ready.
  //
  // THE DEADLINE IS THE ASSERTION, and it is ours rather than the script's: with nothing racing the
  // promise, a regression here does not fail — it HANGS, and a hung script reads as stuck CI rather
  // than as this defect. Three seconds, so the failure prints NEVER SETTLED.
  const DEADLINE = 3000;
  const settled = (p) =>
    Promise.race([
      p.then(() => "resolved").catch(() => "rejected"),
      new Promise((r) => setTimeout(() => r("NEVER SETTLED"), DEADLINE)),
    ]);

  const discoveryPort = 8735;
  const deadSocketPort = 8736; // nothing ever listens here
  const deadUrl = `http://localhost:${discoveryPort}/dead`;
  const deadService = http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        SystemLynxService: true,
        serviceUrl: deadUrl,
        host: "localhost",
        port: deadSocketPort,
        route: "dead",
        namespace: `ws://localhost:${deadSocketPort}/dead`,
        socketPath: "/dead/socket.io",
        modules: [
          {
            name: "M",
            route: "/dead/M",
            namespace: `ws://localhost:${deadSocketPort}/dead/M`,
            methods: [{ fn: "ping", method: "post" }],
          },
        ],
      })
    );
  });
  await new Promise((r) => deadService.listen(discoveryPort, r));

  await test("loadService rejects instead of hanging when the socket never connects (G-31)", async () => {
    assert.equal(await settled(createClient().loadService(deadUrl)), "rejected");
  });

  await test("a failed load leaves nothing cached that a later caller resolves against (G-31)", async () => {
    const client = createClient();
    assert.equal(await settled(client.loadService(deadUrl)), "rejected");
    // The dead handle was the expensive half: a hang shows a spinner, but a cached handle that
    // RESOLVES shows success to every later caller, forever, with nothing in the UI able to tell.
    assert.deepEqual(Object.keys(client.cachedServices), []);
    assert.equal(await settled(client.loadService(deadUrl)), "rejected");
  });

  await new Promise((r) => deadService.close(r));

  // --- teardown so the script exits cleanly ---
  if (service.disconnect) service.disconnect();
  await new Promise((resolve) => Service.close(resolve));

  const passed = results.filter(Boolean).length;
  console.log(`\n${passed}/${results.length} passed\n`);
  process.exit(results.every(Boolean) ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
