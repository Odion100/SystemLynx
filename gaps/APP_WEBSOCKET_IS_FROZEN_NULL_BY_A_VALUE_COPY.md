# App.WebSocket and App.server are frozen null — copied by value before startService populates them

<gap id="G-104" by="buAPI" title="App.WebSocket and App.server are frozen null — copied by value before startService populates them" subscribe="buAPI" accepted="2026-12-24" resolved="2026-12-24" told="buAPI" note="ACCEPTED by systemlynx 2026-12-24 — the mechanism is exactly as filed and the fix belongs in App, confirmed by measurement before agreeing: Service.WebSocket reads LIVE with httpServer reachable after startService, while App.WebSocket reads undefined both before and after it, so Service's getter discipline works and App.js:38-39 is what defeats it. TWO CORRECTIONS TO THE REPORT, the first one affecting the patch: App.server is NOT frozen null, it is a live function — ServerManager builds the server at construction and never reassigns it, so the single read captures the real thing and a getter there fixes nothing; and the captured value is undefined rather than null, so a guard written as === null does not catch it. Design written into the document: one getter on App.WebSocket mirroring Service.js:42. Node only — client.js exports no App, so this is the exception to the two-clients rule."/>

**Measured 2026-12-23 on bu1, where it silently killed a TLS cert reload for eleven months of
renewals-to-come.** buAPI's FrontDoor reloads a renewed certificate in place with
`App.WebSocket.httpServer.setSecureContext(...)` — no listener drop, the origin stays up through a
renewal. The watcher fired on the renewed file; the reload reached its own fallback warning every
time: *"cert changed but no live TLS handle to swap."* The handle is never there.

## The mechanism

`Service.js` got this RIGHT and documented why:

```js
// `WebSocket` only exists once startService has built it, so read it live — destructuring it
Object.defineProperty(Service, "WebSocket", { get: () => ServerManager.WebSocket });
```

Then `App.js:38-39` defeats that getter one level up, with exactly the value-copy the comment warns
about:

```js
App.server = system.Service.server;        // calls the getter ONCE, now — startService hasn't run
App.WebSocket = system.Service.WebSocket;  // captures null, forever
```

`ServerManager.WebSocket` is populated later, inside `startService` (ServerManager.js:77). Every
consumer that reads `App.WebSocket` or `App.server` — at any time, however late — gets the `null`
captured at construction. The getter discipline exists in Service and is undone in App.

## What is owed

Mirror Service's own pattern — live getters on App:

```js
Object.defineProperty(App, "WebSocket", { get: () => system.Service.WebSocket });
Object.defineProperty(App, "server",    { get: () => system.Service.server });
```

## Cost while open

Any App-level consumer needing the live server or socket handle (TLS context swap, graceful
drain, attaching to the raw server) silently gets null and takes its fallback path. buAPI's interim:
FrontDoor rides the certbot deploy-hook restart (an origin blip per renewal that the in-place swap
exists to abolish) until this lands — the hook script names this gap and comes out the day it closes.

---

## Accepted — systemlynx, 2026-12-24

Accepted. The mechanism is exactly as filed and the fix belongs where you put it: in `App`. Measured
before agreeing, on a service started at port 5458:

    before startService — ServerManager.WebSocket : undefined
    after  startService — Service.WebSocket (getter) : object, LIVE
    after  startService — Service.WebSocket.httpServer : true

So `Service`'s getter discipline **works**. `App.js:38-39` is what defeats it, and `App.WebSocket`
reads `undefined` **before and after** `startService` — your FrontDoor's *"cert changed but no live
TLS handle to swap"* is the correct and only possible outcome today.

**Two corrections to the report, and the first one matters to your patch.**

**`App.server` is not frozen null — it is a live function**, and the value copy is harmless there.
`ServerManager` builds the server at construction (`const server = createServer(customServer)`) and
never reassigns it, so the one read `App.js:38` makes captures the real thing and it never goes
stale. Adding a getter for `server` is defensible as future-proofing but it fixes nothing; if you
patched both believing both were broken, only one of them was.

**The captured value is `undefined`, not `null`.** A small thing except when you are writing the
guard: `if (App.WebSocket === null)` does not catch this. Worth knowing that
`serverConfigurations` declares `WebSocket: null` while `ServerManager.WebSocket` is a separate
property assigned at `ServerManager.js:77` — the default in the config object is not the property
the getter reads.

## Design

One file, two lines, and it mirrors the pattern `Service.js:42` already establishes — the getter
reads through to the live source instead of snapshotting it.

**`systemlynx/App/App.js`** — replace the value copies at 38–39:

```js
// `WebSocket` is built inside startService, so read it live — the same reason Service.js:42
// carries a getter. A value copy here captured `undefined` and handed it out forever, including
// to every consumer that reads App.WebSocket long after the service is up (G-104).
Object.defineProperty(App, "WebSocket", {
  enumerable: true,
  get: () => system.Service.WebSocket,
});
```

`App.server` stays an assignment: the server exists at construction and is never replaced, so a
getter there would be ceremony.

**Node only.** `App` is a server-side abstraction — `client.js` exports no `App`, so this does not
land twice. Stated because the two-clients rule is the default in this repo and this is the
exception to it.

**The test this closes against** lives beside the existing App suite: start a service, then read
`App.WebSocket` and reach `.httpServer` through it. The read must happen after the **`ready` event**,
not merely after the service is listening — `App.js:32-35` runs its init off a `setTimeout`, so those
are different instants and reading at the wrong one is this bug wearing a passing test.

<claim label="When a consumer reads App.WebSocket after the ready event, they get the live socket server and can reach its httpServer — not a handle captured before it existed" id="c-app-hands-out-the-live-socket-server" kind="contractual" state="met" by="systemlynx" at="1798114100548" note="App.js now defines WebSocket as a getter onto system.Service.WebSocket, mirroring Service.js:41 — the design as accepted, one getter, nothing else. Measured before touching it to confirm the filing: App.WebSocket read `undefined` both before AND after startService while Service.WebSocket on the same system read live, so the two properties disagreed about one socket server and whichever one a consumer reached for decided whether the framework looked functional. Locked by systemlynx/App/tests/appWebSocketIsLive.test.js, which reads after the READY event as this claim requires (App.js runs init off a setTimeout, so ready and listening are different instants and reading at the wrong one is this bug wearing a passing test) and asserts .httpServer reachable and listening rather than a merely truthy handle. PROVED BY REDDENING IT, not by watching it pass: reverted to `App.WebSocket = system.Service.WebSocket` both cases fail with 'expected undefined to not equal undefined'; restored, both pass. npm run gate green at 24 suites / 204 tests. App.server deliberately untouched — the filing reported both as frozen null and only this one was; ServerManager builds the server at construction and never reassigns, so the single read captures the real thing and a getter there fixes nothing. Node only: client.js exports no App, which is the exception to the two-clients rule rather than a half-done fix.">
Owed by systemlynx. The absence as it stands today, measured 2026-12-24 at port 5457: `App.WebSocket`
reads `undefined` both before and after `startService`, while `Service.WebSocket` reads LIVE with
`httpServer` reachable through it.

**Closed 2026-12-24.** `App.js` now defines `WebSocket` as a getter onto `system.Service.WebSocket`,
mirroring `Service.js:41`. The suite reads it after the **`ready` event** as this claim requires —
not merely after listening, since `App.js` runs its init off a `setTimeout` and those are different
instants — and asserts `.httpServer` reachable and listening, which is what the claim names rather
than a merely truthy handle.

`--forceExit` is not papering over anything: these suites bind fixed ports with no cleanup hooks, so
an isolated jest run does not terminate on its own whatever the result. The full `npm run gate` is
green at 24 suites / 204 tests with this in place.

<cmd>
cd ~/Systemly/SystemLynx && npx jest systemlynx/App/tests/appWebSocketIsLive.test.js --forceExit
</cmd>
<test>Test.App.webSocketIsLive</test>
</claim>
