// testbed/test-service.js — THE DOOR THE FRAMEWORK'S OWN BEHAVIOUR HAD NONE OF.
//
//   node testbed/test-service.js            # or it comes up with `npm run testbed`
//
// WHY THIS EXISTS. Six gap claims (G-31 ×3, G-103 ×2, G-104 ×1) declare `kind="contractual"`,
// which owes a `<test/>` or a `<run>` — a check at a dialable namespace that the change loop
// re-runs. Every one of them was marked met on a `<cmd>` pointing at a jest file instead: the
// check existed and the ADDRESS did not, so each read `met` and `no spec` at the same time.
//
// The subjects are in-process library code — a Client that must settle, an App that must boot past
// a dead peer, a WebSocket handle that must read live. Nothing hosts them, so nothing could dial
// them. This file hosts them.
//
// WHY A SERVICE AND NOT THE PLUGIN MODULE. The systemview-plugin's `module:` option mounts helpers
// on `<Service>.Plugin`, and that is the right seam for FACILITATORS — seeding a world, clearing a
// scope. It is the wrong seam for these, because here the probe IS the subject: a facilitator that
// performs the thing under test is the failed shape ("the facilitator is never the PROBE"). So
// these are real doors on a real service, named `Test` so the pile stays countable.
//
// WHAT A METHOD HERE MAY DO: call, read, count, and hand back what it saw. NOTHING HERE DECIDES
// WHETHER THE ANSWER IS GOOD — no method returns a boolean meaning "passed". The moment a door
// judges, the judgment has moved inside the thing being judged, and a red stops telling you which
// half broke. The assertions live in the specs under `testbed/specs/tests/`.
//
// Each method stands up its own throwaway fixture and tears it down inside the call, so the doors
// are order-independent and leave nothing behind for the next caller to trip on.

const express = require("express");
const { createApp, createClient, LoadBalancer, createLoadBalancer } = require("../index.js");
const systemview = require("systemview-plugin");
const path = require("path");
const HttpClientForDoors = require("../systemlynx/HttpClient/HttpClient")();
const fs = require("fs");
const https = require("https");
const { Server: SocketServer } = require("socket.io");
const SocketDispatcherForDoors = require("../systemlynx/Client/components/SocketDispatcher");

const SERVICE_ID = "Test";
const PORT = Number(process.env.PORT) || 6320;
const HUB = process.env.SYSTEMVIEW_HOST || "http://localhost:3000/systemview/api";

// A PORT BAND OF ITS OWN. The jest suites use 58xx; these use 59xx, so a saved spec and
// `npm test` can run at the same time without fighting over a listener.
let nextPort = 5901;
const takePort = () => nextPort++;

// THE TIMEOUT IS THE ASSERTION, and it is deliberately OURS. Left to a runner's own deadline a
// never-settling promise reads "slow"; measured here it reads NEVER SETTLED, which is the actual
// defect G-31 was filed for. A door reports the word — the spec is what calls it a failure.
const DEADLINE = 3000;
const settled = (p, deadline = DEADLINE) =>
  Promise.race([
    p.then(
      () => "resolved",
      () => "rejected",
    ),
    new Promise((r) => setTimeout(() => r("NEVER SETTLED"), deadline)),
  ]);

// Stands up an HTTP peer that answers DISCOVERY correctly and points its socket at a port nothing
// is listening on. No certificate and no TLS needed: any host whose HTTP layer answers before its
// socket layer is ready produces this, which is to say any deploy.
async function deadSocketPeer() {
  const port = takePort();
  const deadSocketPort = takePort(); // nothing ever listens here
  const url = `http://localhost:${port}/api`;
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
    }),
  );
  const server = await new Promise((resolve) => {
    const s = app.listen(port, () => resolve(s));
  });
  return { url, port, deadSocketPort, close: () => new Promise((r) => server.close(r)) };
}

// Stands up a socket server behind a certificate NOTHING TRUSTS. The cert is a committed fixture
// (CN=localhost, self-signed, 100-year expiry) kept under testbed/ — which `files` does not ship —
// because generating one per call would make the
// door's own setup the slowest and least reliable thing in it. This is what G-31 defect 1 needs
// and what the dead-socket peer above deliberately does not have: there, the socket port is
// silent; here it answers and the HANDSHAKE is what fails.
async function selfSignedSocketPeer() {
  const port = takePort();
  const route = "/events";
  const socketPath = "/tls-namespace";
  const dir = path.join(__dirname, "fixtures/tls");
  const server = https.createServer({
    key: fs.readFileSync(path.join(dir, "self-signed.key.pem")),
    cert: fs.readFileSync(path.join(dir, "self-signed.cert.pem")),
  });
  const io = new SocketServer(server, { path: socketPath });
  io.of(route).on("connection", () => {});
  await new Promise((resolve) => server.listen(port, resolve));
  return {
    namespace: `https://localhost:${port}${route}`,
    socketPath,
    port,
    close: async () => {
      io.close();
      await new Promise((r) => server.close(r));
    },
  };
}

// ── Test.Client ──────────────────────────────────────────────────────────────────────────────
function Client() {
  // G-31 · c-connect-settles. Reports the WORD, not a verdict.
  this.settlesAgainstDeadSocket = async function () {
    const peer = await deadSocketPeer();
    const started = Date.now();
    try {
      const outcome = await settled(createClient().loadService(peer.url));
      return { outcome, ms: Date.now() - started, deadSocketPort: peer.deadSocketPort };
    } finally {
      await peer.close();
    }
  };

  // G-31 · c-no-cached-dead-handle. A failed load must leave NO entry a later caller resolves
  // against — so the observation is the SECOND caller's outcome, taken against the same url.
  // CORRECTED after falsification: the first version used a FRESH createClient() per load, and the
  // cache is per-client — so no second client could ever observe the first one's entry. It stayed
  // GREEN with the eviction guard deleted, which is an assertion proving nothing. ONE client, and
  // the cache itself is the observation: a hang shows a spinner, but a cached handle that RESOLVES
  // shows success to every later caller forever with nothing able to tell.
  this.noCachedDeadHandle = async function () {
    const peer = await deadSocketPeer();
    const client = createClient();
    try {
      const first = await settled(client.loadService(peer.url));
      const cachedKeys = Object.keys(client.cachedServices || {});
      const second = await settled(client.loadService(peer.url));
      return { first, cachedKeys, cachedCount: cachedKeys.length, second };
    } finally {
      await peer.close();
    }
  };

  // G-103 · c-an-answer-is-not-retried. THE OBSERVATION IS A COUNT OF SERVER-SIDE INVOCATIONS,
  // which is the only unambiguous one: a retry re-sends the request, so the method runs again.
  // Broken this reads 4 (the call plus three reconnect-and-retry cycles); fixed it reads 1. A
  // check that only read "the caller got a 403" passes against the broken code, because it did.
  this.definitiveRefusalIsNotRetried = async function () {
    const port = takePort();
    const url = `http://localhost:${port}/refuser`;
    const calls = { refuse: 0, refuseUpload: 0, fine: 0 };
    const App = createApp();
    App.module("Door", function () {
      // A refusal with NO BODY — the shape that has nowhere to carry the service marker.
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
    try {
      const svc = await createClient().loadService(url);
      const fine = await settled(Promise.resolve(svc.Door.fine()), 8000);
      const refuse = await settled(Promise.resolve(svc.Door.refuse()), 8000);
      const refuseUpload = await settled(Promise.resolve(svc.Door.refuseUpload()), 8000);
      return {
        fine,
        refuse,
        refuseUpload,
        fineCalls: calls.fine,
        refuseCalls: calls.refuse,
        refuseUploadCalls: calls.refuseUpload,
      };
    } finally {
      if (App && App.close) await new Promise((r) => App.close(r));
    }
  };

  // G-103 · c-a-silence-is-still-retried. The INVERSE of the one above, and it is why that fix is
  // not "stop retrying": a peer that answered and then went away must STILL be reconnected for,
  // and must still end in a rejection rather than hanging.
  this.silenceIsStillRetried = async function () {
    const port = takePort();
    const url = `http://localhost:${port}/vanisher`;
    const App = createApp();
    App.module("Door", function () {
      this.fine = async function () {
        return { ok: true };
      };
    });
    await new Promise((r) => App.startService({ route: "vanisher", port }).on("ready", r));
    const svc = await createClient().loadService(url);
    const reachable = await settled(Promise.resolve(svc.Door.fine()), 8000);
    if (App && App.close) await new Promise((r) => App.close(r)); // the peer goes silent
    const afterSilence = await settled(Promise.resolve(svc.Door.fine()), 8000);
    return { reachable, afterSilence };
  };

  // G-31 Fix 1 · c-insecure-tls-is-mirrored. Opens the SAME server, with the SAME certificate,
  // twice — once with NODE_TLS_REJECT_UNAUTHORIZED=0 and once without. Reports both words and
  // decides neither: a door that returned "mirrored: true" would have moved the judgment inside
  // the thing being judged, and the pair is the only thing here that discriminates, because a
  // failed handshake is reported by engine.io as `xhr poll error` — byte-identical to a server
  // that is simply down.
  this.insecureTlsIsMirrored = async function () {
    const peer = await selfSignedSocketPeer();
    const open = (insecure) => {
      const previous = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
      if (insecure) process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
      else delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
      try {
        return new SocketDispatcherForDoors({
          namespace: peer.namespace,
          socketPath: peer.socketPath,
        });
      } finally {
        if (previous === undefined) delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
        else process.env.NODE_TLS_REJECT_UNAUTHORIZED = previous;
      }
    };
    const outcomeOf = (dispatcher) =>
      new Promise((resolve) => {
        const timer = setTimeout(() => resolve({ outcome: "NEVER SETTLED" }), DEADLINE);
        dispatcher.on("connect", () => {
          clearTimeout(timer);
          resolve({ outcome: "connected" });
        });
        dispatcher.on("connect_error", (err) => {
          clearTimeout(timer);
          resolve({ outcome: "connect_error", message: (err && err.message) || String(err) });
        });
      });
    const dispatchers = [];
    try {
      const withFlag = open(true);
      dispatchers.push(withFlag);
      const set = await outcomeOf(withFlag);
      const withoutFlag = open(false);
      dispatchers.push(withoutFlag);
      const unset = await outcomeOf(withoutFlag);
      return {
        certificate: "self-signed, CN=localhost, trusted by nothing",
        withFlagSet: set.outcome,
        withFlagUnset: unset.outcome,
        // The masked reason, reported so a reader can see WHY the pair is the instrument.
        unsetMessage: unset.message || null,
        port: peer.port,
      };
    } finally {
      dispatchers.forEach((d) => {
        try {
          d.disconnect();
          d.destroy();
        } catch {
          /* a socket that never connected still has to be let go */
        }
      });
      await peer.close();
    }
  };

  // G-197 · c-a-non-manifest-is-a-failed-attempt, c-a-non-manifest-counts-as-an-attempt,
  // c-the-refusal-names-what-answered — the FIRST-CONNECT entry point.
  //
  // THE ATTEMPT COUNT IS THE DISCRIMINATING INSTRUMENT AND ELAPSED TIME IS NOT, which the filer
  // caught in their own claim before anyone built this: a refused connection rejects at
  // ECONNREFUSED speed while a 200 costs a full round trip per attempt, so wall-clock differs even
  // when the schedule is identical. Broken this reads 1 attempt — the non-manifest RESOLVED, so the
  // retry machinery never ran at all — and the caller is handed a TypeError about `modules.forEach`.
  // Fixed it reads `limit`, and the sentence names what answered instead of naming our destructure.
  this.nonManifestIsAFailedAttempt = async function () {
    const port = takePort();
    const url = `http://localhost:${port}/profiles`;
    // A dev server's history fallback: 200 text/html for every path — the exact answer a restarting
    // api behind a static server gives, and the one answer that used to resolve as connection data.
    const html =
      '<!DOCTYPE html>\n<html lang="en"><head><title>App</title></head><body><div id="root"></div></body></html>';
    const server = await new Promise((r) => {
      const s = express()
        .use((req, res) => res.status(200).type("html").send(html))
        .listen(port, () => r(s));
    });
    const quiet = console.error;
    console.error = () => {};
    try {
      let outcome = "resolved";
      let attempts = null;
      let rejectionIsArray = null;
      let errorName = null;
      let message = "";
      try {
        await createClient().loadService(url, { limit: 4, wait: 10 });
      } catch (err) {
        outcome = "rejected";
        rejectionIsArray = Array.isArray(err);
        const last = rejectionIsArray ? err[err.length - 1] : err;
        attempts = rejectionIsArray ? err.length : 1;
        errorName = (last && last.name) || typeof last;
        message = (last && last.message) || String(last);
      }
      return {
        outcome,
        attempts,
        rejectionIsArray,
        errorName,
        message,
        // READS of the sentence, not verdicts on it — the door does not know which value is good.
        urlInMessage: message.includes(url),
        saysAnswered: message.includes("was answered"),
        saysNotAServiceManifest: message.includes("not a service manifest"),
        saysWhatArrived: message.includes("<!DOCTYPE html>"),
        mentionsForEach: message.includes("forEach"),
      };
    } finally {
      console.error = quiet;
      await new Promise((r) => server.close(r));
    }
  };

  // G-197 · c-no-socket-is-opened-for-a-non-manifest — the RECONNECT entry point, and the half the
  // filer had not seen when they filed. In `rebuild()`, `SocketDispatcher.apply` runs ABOVE the
  // `modules.forEach`, and re-application REPLACES the connection: the live socket is
  // `removeAllListeners()`'d and disconnected, then a new one is opened against
  // `namespace: undefined`. So a non-manifest did not merely open a junk socket — IT COST THE
  // SERVICE ITS WORKING ONE, and the reported TypeError was the second event rather than the first.
  //
  // THE INSTRUMENT IS THE CLIENT-SIDE SOCKET, AND `clientsCount` IS A TRAP I FELL IN FIRST.
  // Falsification is what caught it: with the guard deleted, server-side `clientsCount` reads
  // UNCHANGED at +50ms, +300ms, +1000ms and +2000ms, because socket.io's server only reaps a
  // vanished client on its ping timeout — tens of seconds, far outside any test window. So the
  // count is not wrong, it LAGS, which is worse than wrong: resting the claim on it produces a
  // green against the broken code. It is still reported below, labelled, so the next reader
  // inherits the dead end instead of re-deriving it. DO NOT ASSERT ON IT.
  //
  // What discriminates, all three measured against the unguarded code: the socket's IDENTITY
  // (`SocketDispatcher.apply` replaces the object — held fixed, swapped broken), whether the live
  // connection SURVIVED (`connected` — true fixed, false broken, the cost the filer had not seen),
  // and the new socket's own URI, which broken reads literally `undefined//undefined//undefined`.
  // That last one is a POSITIVE observation of the junk socket rather than an inference from an
  // absence, which is why it is here: an absence cannot tell "nothing was opened" from
  // "something was opened and I could not see it".
  //
  // THE REAL SERVICE HOLDS THE SOCKET; A SEPARATE FRONT SERVER ANSWERS CONNECTION DATA and is
  // flipped to HTML mid-call. That is the live shape of the fault — a static server answering the
  // discovery URL while the api half restarts — and it is also what keeps the socket alive to be
  // observed at all: closing the real service would destroy the instrument along with the
  // connection, leaving a green that proves only that a dead service has no sockets.
  this.nonManifestKeepsTheLiveSocket = async function () {
    const realPort = takePort();
    const frontPort = takePort();
    const realUrl = `http://localhost:${realPort}/real`;
    const frontUrl = `http://localhost:${frontPort}/front`;
    const App = createApp();
    App.module("Thing", function () {
      this.ping = function () {
        return { pong: true };
      };
    });
    let front;
    let serveManifest = true;
    const quiet = console.error;
    try {
      await new Promise((r) => App.startService({ route: "real", port: realPort }).on("ready", r));

      // The front hands back the REAL manifest with `serviceUrl` rewritten to itself, so the
      // client's socket points at the real service while its reconnect comes back here to be flipped.
      const manifest = await HttpClientForDoors.request({ url: realUrl });
      front = await new Promise((r) => {
        const s = express()
          .use((req, res) =>
            serveManifest
              ? res.json({ ...manifest, serviceUrl: frontUrl })
              : res
                  .status(200)
                  .type("html")
                  .send('<!DOCTYPE html>\n<html lang="en"><body><div id="root"></div></body></html>')
          )
          .listen(frontPort, () => r(s));
      });

      const client = createClient();
      const Service = await client.loadService(frontUrl);
      await new Promise((r) => setTimeout(r, 400));

      const liveBefore = App.WebSocket.engine.clientsCount;
      const socketBefore = Service.__socketState && Service.__socketState.socket;
      const connectedBefore = !!(socketBefore && socketBefore.connected);
      const uriBefore = (socketBefore && socketBefore.io && socketBefore.io.uri) || "";

      // The api half "restarts": the discovery URL starts answering with the static shell instead.
      serveManifest = false;
      console.error = () => {};
      const reconnect = await new Promise((r) =>
        Service.resetConnection((err) => r(err === undefined ? null : err))
      );
      await new Promise((r) => setTimeout(r, 400));

      const socketAfter = Service.__socketState && Service.__socketState.socket;
      const last = Array.isArray(reconnect) ? reconnect[reconnect.length - 1] : reconnect;
      const message = (last && last.message) || (last === null ? "" : String(last));

      const uriAfter = (socketAfter && socketAfter.io && socketAfter.io.uri) || "";
      const observed = {
        // LAGGING, NOT AN INSTRUMENT — see the note above. Reported, never asserted.
        laggingLiveBefore: liveBefore,
        laggingLiveAfter: App.WebSocket.engine.clientsCount,
        uriAfter,
        uriAfterNamesUndefined: String(uriAfter).includes("undefined"),
        uriAfterIsUnchanged: uriAfter === uriBefore,
        connectedBefore,
        connectedAfter: !!(socketAfter && socketAfter.connected),
        socketIdentityHeld: socketBefore === socketAfter,
        reconnectErrored: reconnect !== null,
        errorName: (last && last.name) || (last === null ? "none" : typeof last),
        saysNotAServiceManifest: message.includes("not a service manifest"),
        mentionsForEach: message.includes("forEach"),
      };
      try {
        client.unloadService(frontUrl);
      } catch {
        /* the handle is being discarded either way */
      }
      return observed;
    } finally {
      console.error = quiet;
      if (front) await new Promise((r) => front.close(r));
      if (App && App.close) await new Promise((r) => App.close(r));
    }
  };
}

// ── Test.App ─────────────────────────────────────────────────────────────────────────────────
function App_() {
  // G-31 · c-boot-survives-a-dead-peer. Two separable observations: `ready` settles, and the host
  // still BINDS ITS OWN PORT — reported separately because a fix that settled `ready` while
  // leaving the port unbound would satisfy one and not the other.
  // G-125 · AN UNDEFINED SERVER IS AN UPSTREAM FAILURE, NOT A REQUEST FOR THE DEFAULT.
  // Three facts, because "it refuses" and "it still builds the default" are both required and a
  // check that only asserts the refusal would pass over a guard that refuses EVERYTHING — including
  // the bare `createApp()` that `index.js` itself makes at module load.
  //
  // The message is asserted to NAME THE VALUE THAT ARRIVED, which is the claim's own wording and the
  // reason its first draft ("says so by name") was rewritten: whose name was unplaceable, and two
  // honest checkers would have accepted different messages.
  // G-126 half one · THE VALUES A CONSUMER SETS ARE THE ONES USED — and "accepted" is not the
  // claim. A door that took `{limit, wait}` and dropped them would pass any check that only asserted
  // the call succeeded, so this counts ATTEMPTS and compares a set value against the default in one
  // call. The bare version returns 3 for both; only the fixed one separates them.
  //
  // The count is readable without instrumenting anything: `loadConnectionData` rejects with its full
  // `errors` ARRAY (one entry per attempt), and `loadServices.js` spreads the entry onto the
  // `failed_connection` event — so the event carries both the attempt count and the stored options.
  // Nothing listens on either port; ECONNREFUSED is a transport failure, which is the case
  // loadConnectionData retries (a definitive refusal is G-103's and is deliberately NOT retried).
  this.consumerSetsItsOwnPatience = async function () {
    const attemptsFor = async (options) => {
      const deadPort = takePort(); // nothing ever listens here
      const ownPort = takePort();
      const App = createApp();
      App.module("Own", function () {
        this.ping = function () {
          return { pong: true };
        };
      });
      const url = `http://localhost:${deadPort}/dead`;
      if (options) App.loadService("Dead", url, options);
      else App.loadService("Dead", url);

      const failure = new Promise((r) => App.on("failed_connection", r));
      try {
        await new Promise((r) => App.startService({ route: "patience", port: ownPort }).on("ready", r));
        const f = await Promise.race([
          failure,
          new Promise((r) => setTimeout(() => r({ timedOut: true }), 12000)),
        ]);
        return {
          attempts: Array.isArray(f && f.err) ? f.err.length : null,
          limitSeen: f && f.limit === undefined ? null : f.limit,
          waitSeen: f && f.wait === undefined ? null : f.wait,
          timedOut: !!(f && f.timedOut),
        };
      } finally {
        if (App && App.close) await new Promise((r) => App.close(r));
      }
    };

    // Quiet the expected reconnect warnings — the assertions are the return value, not the log.
    const warn = console.warn;
    const error = console.error;
    console.warn = console.error = () => {};
    try {
      const set = await attemptsFor({ limit: 5, wait: 10 });
      const dflt = await attemptsFor(null);
      return {
        setAttempts: set.attempts,
        setLimitSeen: set.limitSeen,
        setWaitSeen: set.waitSeen,
        setTimedOut: set.timedOut,
        defaultAttempts: dflt.attempts,
        defaultLimitSeen: dflt.limitSeen,
        defaultTimedOut: dflt.timedOut,
      };
    } finally {
      console.warn = warn;
      console.error = error;
    }
  };

  this.refusesAnUndefinedServer = function () {
    const bare = createApp();
    const read = (fn) => {
      try {
        fn();
        return { outcome: "built", message: null };
      } catch (e) {
        return { outcome: "refused", message: String((e && e.message) || e) };
      }
    };
    const undef = read(() => createApp(undefined));
    const nul = read(() => createApp(null));
    return {
      // The default path must survive the guard — index.js:16 calls createApp() at module load.
      bareBuiltAServer: typeof (bare && bare.server) === "function",
      undefinedOutcome: undef.outcome,
      undefinedNamesTheValue: /undefined/.test(undef.message || ""),
      nullOutcome: nul.outcome,
      nullNamesTheValue: /null/.test(nul.message || ""),
    };
  };

  this.bootSurvivesADeadPeer = async function () {
    const peer = await deadSocketPeer();
    const ownPort = takePort();
    const failures = [];
    const App = createApp();
    App.module("Own", function () {
      this.ping = function () {
        return { pong: true };
      };
    });
    App.loadService("DeadPeer", peer.url);
    App.on("failed_connection", (f) => failures.push(f));
    const ready = new Promise((r) => App.startService({ route: "own", port: ownPort }).on("ready", r));
    try {
      const readyOutcome = await settled(ready, 8000);
      let answered = null;
      try {
        const res = await fetch(`http://localhost:${ownPort}/own`);
        answered = await res.json();
      } catch (e) {
        answered = { fetchFailed: String(e && e.message) };
      }
      return {
        readyOutcome,
        failureCount: failures.length,
        failureNames: failures.map((f) => f.name),
        failureUrls: failures.map((f) => f.url),
        failuresCarryAnError: failures.every((f) => f.err !== undefined),
        answeredSystemLynxService: answered && answered.SystemLynxService,
        answeredModuleNames: (answered && answered.modules ? answered.modules : []).map((m) => m.name),
      };
    } finally {
      if (App && App.close) await new Promise((r) => App.close(r));
      await peer.close();
    }
  };

  // G-104 · c-app-hands-out-the-live-socket-server. The defect was a VALUE COPIED before
  // startService, so the handle read `null` forever. The observation is the handle before and
  // after, plus whether two reads answer with the same object.
  this.webSocketIsLive = async function () {
    const port = takePort();
    const App = createApp();
    App.module("Own", function () {
      this.ping = function () {
        return { pong: true };
      };
    });
    const before = App.WebSocket;
    await new Promise((r) => App.startService({ route: "live", port }).on("ready", r));
    try {
      const a = App.WebSocket;
      const b = App.WebSocket;
      return {
        beforeIsUndefined: before === undefined,
        beforeIsNull: before === null,
        afterType: a === null ? "null" : typeof a,
        hasEmit: !!(a && typeof a.emit === "function"),
        hasSockets: !!(a && a.sockets !== undefined),
        httpServerListening: !!(a && a.httpServer && a.httpServer.listening),
        stableAcrossReads: a === b,
      };
    } finally {
      if (App && App.close) await new Promise((r) => App.close(r));
    }
  };
  // G-126 half two · c-a-dead-handle-recovers-without-a-restart. Probes THROUGH A MODULE, because
  // that is the only place `useService` lives — it is on the systemContext a module is applied with,
  // never on the App object, and reaching for `App.useService` is the wrong door. Reports three
  // readings of the same surface and decides none of them: dead at boot, dead on the triggering
  // access (by design — useService is synchronous and published), alive on the next one.
  this.aDeadHandleRecovers = async function () {
    const peerPort = takePort();
    const consumerPort = takePort();
    const Consumer = createApp();
    Consumer.loadService("Peer", `http://localhost:${peerPort}/peer`, { limit: 1, wait: 50 });
    Consumer.module("Probe", function () {
      this.reach = () => {
        const svc = this.useService("Peer");
        return { keys: Object.keys(svc), hasThing: Boolean(svc && svc.Thing) };
      };
    });
    let Peer = null;
    let consumerSystem = null;
    try {
      const failed = new Promise((r) => Consumer.on("failed_connection", () => r("emitted")));
      const system = await new Promise((r) =>
        Consumer.startService({ route: "consumer", port: consumerPort }).on("ready", r),
      );
      consumerSystem = system;
      const bootOutcome = await settled(failed, 8000);
      const probe = system.modules.find((m) => m.name === "Probe").module;

      const atBoot = probe.reach();

      // The peer arrives late — the whole point of the gap.
      Peer = createApp();
      Peer.module("Thing", function () {
        this.value = async () => ({ ok: true });
      });
      await new Promise((r) => Peer.startService({ route: "peer", port: peerPort }).on("ready", r));

      const landed = new Promise((r) => Consumer.on("service_loaded:Peer", () => r("emitted")));
      const onTrigger = probe.reach(); // the access that TRIGGERS; still bare by design
      const landedOutcome = await settled(landed, 8000);
      const afterTrigger = probe.reach();

      // A real remote call, not a shape that merely looks right.
      let callAnswer = null;
      try {
        const svc = probe.useService("Peer");
        callAnswer = svc && svc.Thing ? JSON.stringify(await svc.Thing.value()) : null;
      } catch (e) {
        callAnswer = `threw: ${(e && e.message) || e}`;
      }

      return {
        bootOutcome,
        deadAtBoot: atBoot.hasThing === false && atBoot.keys.length === 0,
        deadOnTriggeringAccess: onTrigger.hasThing === false,
        landedOutcome,
        aliveAfter: afterTrigger.hasThing === true,
        callAnswer,
        restarted: false,
      };
    } finally {
      // A RECOVERED CLIENT HOLDS A SOCKET and closing the App does not close it — the socket belongs
      // to the client the consumer LOADED, not to the server it runs. Left open it keeps this door's
      // process alive, which is a hang rather than a failure.
      for (const svc of (consumerSystem && consumerSystem.services) || []) {
        try {
          if (svc.client && typeof svc.client.disconnect === "function") svc.client.disconnect();
        } catch {
          /* a client that never loaded has nothing to let go of */
        }
      }
      if (Peer && Peer.close) await new Promise((r) => Peer.close(r));
      if (Consumer && Consumer.close) await new Promise((r) => Consumer.close(r));
    }
  };
}

// ── Test.HttpClient ──────────────────────────────────────────────────────────────────────────
function Http() {
  // THE REJECTION CONTRACT, LOCKED — because `docs/API.md` now documents it and NOTHING tested it.
  // A refactor could drop the mark and only the documentation would be wrong, which is the exact
  // shape of documentation, spec and functionality quietly disagreeing.
  //
  // On failure HttpClient rejects with the SERVER'S BODY, not an Error wrapping it — no `status`,
  // no `response`. So "the service answered and said no" versus "nothing came back" is answered by
  // the NON-ENUMERABLE `SystemLynxResponded` mark and by nothing else. Non-enumerable is the trap:
  // Object.keys, JSON.stringify and logging the object all hide it, so every casual inspection says
  // the mark is absent. I read it as absent myself and relayed that to a consumer before checking.
  //
  // It is the same mark the client's own retry decides on — an answer is not retried, a silence is —
  // so dropping it would silently turn every refusal back into a retried request.
  // A door that fails the way a real method fails, so the error-body contract below is read off
  // the Router rather than off a hand-built express 404. Deliberate, and the only door here whose
  // job is to be wrong.
  this.alwaysThrows = function () {
    throw { status: 418, message: "deliberate — the error-body contract's fixture" };
  };

  // THE CONTRACT EVERY PUBLISHED CONSUMER ACTUALLY HAS, and it is not the one above. Measured
  // against the npm tarball 2026-12-26: `SystemLynxResponded` is ABSENT from 3.6.2 (npm latest) and
  // from 3.5.0 — it landed at 3.6.3, which was never published, so it ships first in 3.7.0. What a
  // consumer on npm has instead is TWO enumerable discriminators, and they survive Object.keys and
  // JSON.stringify, which is exactly what defeated me on the non-enumerable one:
  //   · `isAxiosError` — present when NOTHING answered (the axios error passes through), gone when
  //     a service answered (the bare body is thrown).
  //   · `SystemLynxService: true` on the body, with `status` and `message` beside it — stamped by
  //     the Router on every error response, so a stranger on the port is distinguishable from the
  //     service itself.
  // Found because a consumer checked their VERSION before believing either of us.
  // STANDS ITS OWN SERVICE UP, like every other door here. It used to dial THIS process's own
  // `Test.HttpClient.alwaysThrows` at `PORT`, which made it the one door that could not run unless
  // the testbed was already serving — order-dependent, and broken outright the moment the port moved
  // or the hand-started process was down. Found by `scripts/doors-gate.js`, which calls these doors
  // in process and got `ECONNREFUSED ::1:6320` from this one alone.
  //
  // AND THE FIXTURE HAS TO BE A REAL SYSTEMLYNX SERVICE, not an express route: the thing under test
  // is the shape the ROUTER produces from a thrown `{status, message}`, and a hand-built express 404
  // is a different shape — asserting against one is how I reported "no status anywhere" and had to
  // retract it. The sibling door above uses express deliberately, because ITS subject is what
  // HttpClient does with any responding server; this one's subject is the framework's own body.
  this.errorBodyCarriesTheServiceMark = async function () {
    const ownPort = takePort();
    const App = createApp();
    App.module("Thrower", function () {
      this.alwaysThrows = function () {
        throw { status: 418, message: "deliberate — the error-body contract's fixture" };
      };
    });
    await new Promise((r) => App.startService({ route: "fixture", port: ownPort }).on("ready", r));
    const url = `http://localhost:${ownPort}/fixture/Thrower/alwaysThrows`;
    try {
      await HttpClientForDoors.request({ method: "post", url, body: { __arguments: [] } });
      return { outcome: "resolved" };
    } catch (e) {
      return {
        outcome: "rejected",
        serviceMark: e && e.SystemLynxService === true,
        // NOT named `status`. The Router reads a `status` field ON A RETURN VALUE as the HTTP
        // status (Router.js:133-151), so a door that transcribes a status under that name turns
        // its own report into an error response — measured the hard way one minute ago, when this
        // door answered 418 with its own fixture's message instead of returning what it saw.
        bodyStatus: e && e.status,
        bodyMessage: (e && e.message) || null,
        // The published discriminator is ENUMERABLE — the whole difference from the 3.7.0 mark.
        markIsVisible: e ? Object.keys(e).includes("SystemLynxService") : false,
        // Gone, because a body was thrown rather than the axios error.
        isAxiosErrorGone: !(e && e.isAxiosError),
      };
    } finally {
      if (App && App.close) await new Promise((r) => App.close(r));
    }
  };

  this.rejectionCarriesTheRespondedMark = async function () {
    const port = takePort();
    const deadPort = takePort(); // nothing ever listens here
    const app = express();
    app.get("/refuse", (req, res) =>
      res.status(404).json({ message: "No live members for /X", route: "/X" })
    );
    const server = await new Promise((resolve) => {
      const sv = app.listen(port, () => resolve(sv));
    });

    const read = async (url) => {
      try {
        await HttpClientForDoors.request({ url });
        return { outcome: "resolved" };
      } catch (e) {
        return {
          outcome: "rejected",
          responded: e && e.SystemLynxResponded,
          // The body's own fields come through — this is the body, not a wrapper around it.
          bodyMessage: (e && e.message) || null,
          // What a caller would WRONGLY branch on, recorded so the doc's warning is checkable.
          status: (e && e.status) === undefined ? "absent" : e.status,
          // And the proof that the mark is invisible to every casual inspection.
          visibleKeys: e ? Object.keys(e).join(",") : "",
        };
      }
    };

    try {
      const answered = await read(`http://localhost:${port}/refuse`);
      const silent = await read(`http://localhost:${deadPort}/nothing`);
      return {
        answeredOutcome: answered.outcome,
        answeredResponded: answered.responded === true,
        answeredBodyMessage: answered.bodyMessage,
        answeredStatus: answered.status,
        answeredVisibleKeys: answered.visibleKeys,
        silentOutcome: silent.outcome,
        silentResponded: silent.responded === undefined,
      };
    } finally {
      await new Promise((r) => server.close(r));
    }
  };
}

// ── Test.LoadBalancer ────────────────────────────────────────────────────────────────────────
function Balancer() {
  // G-31 · the THIRD site of one expression. The same `on("connect", resolve)` with no reject path
  // lived in this client, the browser client, and the balancer's clone join — so a fix proved on
  // one says nothing about the others, which is exactly why this is its own door.
  // THE BOOT RACE, and it is the one assertion the single-shot version cannot also pass.
  // `cloneJoinSettles` above proves a join against a PERMANENTLY dead peer settles instead of
  // hanging. This proves the opposite half: a balancer that is merely LATE — down when the clone
  // starts, listening a moment later — must end JOINED rather than permanently unregistered.
  //
  // Measured by buAPI on a concurrent `pm2 restart all`: a peer booting ahead of its balancer
  // logged the join failure, served its own port perfectly, and 404'd at `<lb>/<serviceId>` for
  // the whole life of the process. The discovery fetch was a bare single shot while the client
  // path retried the SAME GET three times by default.
  //
  // The LB is stood up INSIDE the retry window on purpose — the backoff is `errors.length * wait`,
  // so attempts land near t=0, t=1000 and t=3000, and coming up at ~1200ms means the third
  // attempt is the one that finds it. A fresh balancer per call, so this door stays
  // order-independent like the rest of the file.
  // RELAYED BY buAPI 2026-12-26 — the registry host lost its OWN row when a PEER restarted, while
  // the host never restarted, answered its own door throughout, and the other four peers kept their
  // rows. Their handbook records the OPPOSITE race (a peer booting before the host) with the
  // identical tell, and they asked whether it is one mechanism. It is, and the direction is
  // irrelevant — this door is the proof.
  //
  // EVICTION IS PERMANENT AND THERE IS NO RE-ADMISSION. `gatherMembers` drops a member on ONE
  // failed connectionData fetch (or a stale heartbeat) with
  // `service.members = service.members.filter(...)`. The only path back in is `Tentacle.register`,
  // and its only caller is clone.js's boot IIFE — a boot that already happened. The 10s heartbeat
  // keeps arriving and writes `Tentacle.loads` ({load, seen}), which is NOT membership, so the LB
  // can hold a live, freshly-heartbeating, reachable member out of its own registry forever.
  //
  // That is why the only remedy anyone finds is "restart it", and why a remedy phrased as "restart
  // that peer" is incomplete: whoever's fetch blips is evicted, host or peer alike.
  this.anEvictedMemberReturns = async function () {
    const lbPort = takePort();
    const memberPort = takePort();
    const serviceId = "Evicted";
    const memberUrl = `http://localhost:${memberPort}/member`;

    const LB = createLoadBalancer();
    let member = null;
    const standMemberUp = async () => {
      const App = createApp();
      App.module("Own", function () {
        this.ping = function () {
          return { pong: true };
        };
      });
      await new Promise((r) => App.startService({ route: "member", port: memberPort }).on("ready", r));
      return App;
    };
    // HttpClient REJECTS A 404-WITH-BODY AS THE BODY ITSELF — `{message, route}`, with no status
    // anywhere on it (measured). So "the LB refused by name" and "the connection failed" are told
    // apart by the body's shape, not by a code, and the door must say WHICH it saw rather than
    // flattening both to "unreachable".
    const readRoute = async () => {
      try {
        const d = await HttpClientForDoors.request({ url: `http://localhost:${lbPort}/${serviceId}` });
        return d && d.discovery ? "composed" : "answered-but-not-discovery";
      } catch (e) {
        if (e && typeof e.message === "string" && /No live members for/.test(e.message))
          return "no-live-members";
        return `failed: ${(e && e.message) || e}`;
      }
    };

    const warn = console.warn;
    console.warn = () => {};
    try {
      await LB.startService({ route: "evlb", port: lbPort });
      member = await standMemberUp();
      await LB.Tentacle.register({ url: memberUrl, serviceId });

      const whileUp = await readRoute();

      // ONE blip — the member goes away just long enough for a single gatherMembers fetch to fail.
      await new Promise((r) => member.close(r));
      member = null;
      const whileDown = await readRoute();

      // It comes back on the SAME url, and heartbeats, exactly as a restarted peer does.
      member = await standMemberUp();
      LB.Tentacle.report({ location: memberUrl, load: 0 });
      const ownDoorAnswers = await (async () => {
        try {
          await HttpClientForDoors.request({ url: memberUrl });
          return true;
        } catch {
          return false;
        }
      })();
      const afterItReturns = await readRoute();

      const svc = LB.Tentacle.services.find((x) => x.serviceId === serviceId);
      const heard = LB.Tentacle.loads.get(memberUrl);

      return {
        whileUp,
        whileDown,
        afterItReturns,
        // The member is demonstrably alive and the LB has demonstrably heard from it...
        ownDoorAnswers,
        heartbeatRecorded: !!(heard && heard.seen),
        // ...and it is still not a member.
        membersAfterReturn: svc ? svc.members.length : null,
      };
    } finally {
      console.warn = warn;
      if (member && member.close) await new Promise((r) => member.close(r));
      if (LB && LB.close) await new Promise((r) => LB.close(r));
    }
  };

  this.cloneJoinSurvivesABootRace = async function () {
    const lbPort = takePort();
    const ownPort = takePort();
    const lbRoute = "racelb";
    const lbUrl = `http://localhost:${lbPort}/${lbRoute}`;
    const serviceId = "Racer";

    const LB = createLoadBalancer();
    const App = createApp();
    App.module("Own", function () {
      this.ping = function () {
        return { pong: true };
      };
    });
    const plugin = LoadBalancer.clone({ url: lbUrl, serviceId });
    App.use(plugin);

    let lbUp = false;
    let lbBootError = null;
    // `LoadBalancer.startService` RETURNS A PROMISE — it is not the App's ready-emitter, and the
    // difference is not cosmetic here: this runs inside a timer, where a synchronous throw has no
    // caller to catch it and takes the whole service down with it. Measured the hard way — the
    // first version called `.on("ready")` on the promise and killed the testbed mid-probe, which
    // surfaced to the caller as ECONNREFUSED rather than as a failing door. Hence the try/catch:
    // a door may report a broken fixture, never kill the process the other doors live in.
    const bringTheBalancerUpLate = setTimeout(() => {
      (async () => {
        try {
          await LB.startService({ route: lbRoute, port: lbPort });
          lbUp = true;
        } catch (e) {
          lbBootError = String(e && e.message);
        }
      })();
    }, 1200);

    try {
      await new Promise((r) => App.startService({ route: "racer", port: ownPort }).on("ready", r));
      const outcome = await settled(plugin.joined, 9000);

      // The registry is the fact the consumer actually cared about — `joined` resolving while
      // `<lb>/<serviceId>` still 404s would be the same silent failure wearing a green mark.
      let registryStatus = null;
      let registryServiceId = null;
      try {
        // THE REGISTRY SITS AT THE LB ORIGIN + serviceId, not under the balancer's own route —
        // read off LoadBalancer.test.js rather than guessed, after the first version guessed
        // `${lbUrl}/${serviceId}` and the door honestly reported it unreachable. Asserting only
        // the join outcome would have hidden that; this is the address the consumer's 404 was at.
        const reg = await HttpClientForDoors.request({ url: `http://localhost:${lbPort}/${serviceId}` });
        registryStatus = 200;
        registryServiceId = (reg && (reg.serviceId || reg.name)) || null;
      } catch (e) {
        registryStatus = (e && e.status) || (e && e.response && e.response.status) || "unreachable";
      }

      return { outcome, lbCameUpLate: lbUp, lbBootError, registryStatus, registryServiceId };
    } catch (e) {
      return { outcome: "rejected", duringBoot: String(e && e.message), lbCameUpLate: lbUp, lbBootError };
    } finally {
      clearTimeout(bringTheBalancerUpLate);
      if (App && App.close) await new Promise((r) => App.close(r));
      if (LB && LB.close) await new Promise((r) => LB.close(r));
    }
  };

  this.cloneJoinSettles = async function () {
    const peer = await deadSocketPeer();
    const ownPort = takePort();
    const App = createApp();
    App.module("Own", function () {
      this.ping = function () {
        return { pong: true };
      };
    });
    const plugin = LoadBalancer.clone({ url: peer.url, serviceId: "Joiner" });
    App.use(plugin);
    try {
      await new Promise((r) => App.startService({ route: "joiner", port: ownPort }).on("ready", r));
      const outcome = await settled(plugin.joined, 8000);
      return { outcome };
    } catch (e) {
      return { outcome: "rejected", duringBoot: String(e && e.message) };
    } finally {
      if (App && App.close) await new Promise((r) => App.close(r));
      await peer.close();
    }
  };
}

// ── Test.Browser ─────────────────────────────────────────────────────────────────────────────
function Browser() {
  // G-32 · THE ONLY DOOR HERE THAT IS NOT IN-PROCESS LIBRARY CODE — it drives a BUNDLER, which is
  // the one instrument that can answer the claim. Jest cannot: it runs in Node, where `fs`, `path`
  // and `stream` all resolve, so the suite stays green over a browser entry a browser cannot build.
  //
  // The proof already existed as `npm run browser:bundle` and was reddened honestly — but the claim
  // is `kind="contractual"`, and a `<cmd>` leaves one of those un-spec'd however good the command
  // is. So the script was split: `probeBrowserBundle()` transcribes, this door hands the
  // transcription back, and the spec does the judging. The script's CLI still prints and exits the
  // way it always did.
  //
  // THE AMBIGUITY THIS REMOVES is why the split was worth it. The CLI exits 1 for four different
  // reasons — the build failed, the bundle did not run, `process` leaked into the sandbox, an export
  // went missing — and a red that could mean any of those tells a reader in three months nothing.
  // Here each is its own field.
  this.oneBuildsForBrowser = async function () {
    // ESM from CJS: dynamic import is the only door. Importing it runs no CLI — the script's
    // `invokedDirectly` guard is false whenever argv[1] is not the script itself.
    const { probeBrowserBundle } = await import("../scripts/browser-bundle.mjs");
    const r = probeBrowserBundle();
    return {
      built: r.built,
      ran: r.ran,
      // TRUE would mean the probe is not browser-shaped, i.e. it proved nothing — the sandbox's
      // missing `process` is the whole switch that sends `isNode` down its browser branch.
      processDefined: r.processDefined,
      // The "without polyfilling a Node built-in" half of the claim, as a count rather than a mood.
      leakedCount: r.leaked.length,
      leaked: r.leaked,
      missingCount: r.missing.length,
      missing: r.missing,
      exposed: r.exposed,
      bytes: r.bytes,
      buildError: r.buildError ? String(r.buildError).slice(0, 400) : null,
      runError: r.runError || null,
    };
  };
}

async function main() {
  const App = createApp();
  App.startService({ route: "test", port: PORT })
    .module("Client", Client)
    .module("App", App_)
    .module("LoadBalancer", Balancer)
    .module("Browser", Browser)
    .module("HttpClient", Http);

  // `specs` is what makes this service TESTABLE rather than merely callable — it names the store a
  // saved spec is collected from, and its absence is why this repo's `specs/tests` sat empty with
  // nowhere for a `<test/>` chip to point. The testbed's other services pass no `specs` either;
  // that is the open half buAPI asked to be pointed at and it is answered here by example.
  App.use(
    systemview({
      connection: HUB,
      projectCode: "systemlynx",
      serviceId: SERVICE_ID,
      specs: path.join(__dirname, "specs"),
    }),
  );

  console.log(`[${SERVICE_ID}] :${PORT} — doors for the framework's own behaviour (dev only)`);
}

// TWO CONSUMERS, ONE SET OF DOORS — the same split `scripts/browser-bundle.mjs` uses, and for the
// same reason. Required, this file hands over the module constructors and starts nothing; run, it
// boots the service and registers with the hub.
//
// WHY IT MATTERS RATHER THAN BEING TIDY: a `<test/>` chip resolves only while this process is up,
// and this process is started by hand. So every proof on a systemlynx claim read green from the
// seat that started it and unresolvable from everybody else's — the failure BUApp's RFC-74 measured
// and `rfc-execution` gained a section for. `scripts/doors-gate.mjs` calls these same constructors
// IN PROCESS and evaluates the same saved spec files, so the gate proves what the chips prove with
// nothing standing. The door stays, for probing a live system; the gate is what survives the author.
module.exports = { Client, App: App_, LoadBalancer: Balancer, Browser, HttpClient: Http, SERVICE_ID };

if (require.main === module) main();
