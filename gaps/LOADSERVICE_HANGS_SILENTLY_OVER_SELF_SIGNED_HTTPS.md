# loadService hangs the host's boot — silently, forever — over self-signed HTTPS

<gap id="G-31" arc="ARC-001-O-socket-leak" subscribe="BUApp" state="accepted" by="systemlynx"/>

When a service runs over https with a self-signed dev cert (the standard local setup:
`NODE_TLS_REJECT_UNAUTHORIZED=0` + certs in `.env`), any service whose `loadService` targets a
**live** https peer never finishes booting. It logs "mongodb connected", then nothing — no error,
no retry, no listen. The port never binds.

Observed in buAPI: Profiles (loads no one) and Mocks (its peer happened to be down) booted;
Basketball, Media, and Networking (each loading a live https peer) hung forever. The asymmetry is
the tell: **the hang is in the success path** — only loads that get past the HTTP fetch stall.

## Three stacked defects

### 1. socket.io-client ignores `NODE_TLS_REJECT_UNAUTHORIZED=0`

Node core `https` honors the env flag, so axios (`loadConnectionData`) and curl work fine against
the self-signed cert. But socket.io-client's Node transports (`xmlhttprequest-ssl` polling) build
their own TLS options and skip Node's global override. The wss handshake is rejected —
`connect_error: xhr poll error` — on every retry, forever.

Proof (against a live https Profiles):

```
io.connect(ns, { path })                              // env flag set, like SocketDispatcher
  → connect_error: xhr poll error  ×∞ — never connects

io.connect(ns, { path, rejectUnauthorized: false })   // no env flag at all
  → CONNECTED instantly
```

### 2. SocketDispatcher gives no way to pass TLS options

`systemlynx/Client/components/SocketDispatcher.js`:

```js
const socket = io.connect(namespace, { path });
```

No `rejectUnauthorized`, no `ca`, no options pass-through from `loadService`. The consumer cannot
fix this from outside the framework.

### 3. loadService awaits "connect" with no timeout and no error path

`systemlynx/Client/Client.js`:

```js
await new Promise((resolve) => Service.on("connect", resolve));
```

Nothing listens to `connect_error`; there is no timeout. If the socket can't connect, this promise
never settles. And `systemlynx/App/components/initializeApp.js` **awaits `loadServices()` before
`loadModules()`/listen** — so one unconnectable peer socket silently blocks the entire host service
from ever binding its port. Contrast with the HTTP stage: `loadConnectionData` retries 3× then
rejects loudly, and `loadServices`' catch warns and resolves. The socket stage has no equivalent —
a *down* peer fails loud and boot continues; an *up* https peer hangs the boot silently.

## What defect 3 costs a mobile client — from BUApp, 2026-11-23

Defect 3 is not only a boot-order problem on a Node host, and on a phone it is worse. BUApp's entire
outage response lives inside one `.catch` (`src/hooks/useServiceConnections.js:70`) — `markDown`,
`setStatus("failed")`, and the `setTimeout(() => connect(name, url), wait)` that **is** the backoff
loop. A promise that never settles runs none of it: the service sits at `"connecting"` forever,
`downServices` stays empty, no banner renders, and the comment promising *"keep trying, slower each
time, forever"* is false in exactly this case — it never retries once.

**And the trigger does not need a self-signed cert.** Any HTTP layer answering `connectionData`
before its socket layer is ready produces it, which is the ordinary way a service comes up during a
deploy. So fix 2 is worth landing independently of fix 1.

**Also: still present at client 3.6.x.** Read in `Client.mjs:21` against
`/Users/odionedwards/Systemly/SystemLynx` at `7d82e5a`. BUApp is upgrading `^2.0.0` → `3.4.1`
(RFC-67) and does not receive a fix for this one, which is why it keeps its own 20-second deadline
in `HttpClient.js` rather than retiring it.

## Fix

1. **Mirror the env flag in SocketDispatcher** (verified working — currently patched in buAPI's
   `node_modules`, which dies on the next `npm install`; that's why this must land upstream):

   ```js
   const insecureTLS = process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0";
   const socket = io.connect(namespace, {
     path,
     ...(insecureTLS ? { rejectUnauthorized: false } : {}),
   });
   ```

   With this one change, the full buAPI cluster boots over https and `loadService` resolves
   through the normal success path.

2. **Make loadService fail loudly.** Listen to `connect_error` and/or add a timeout to the
   "connect" await, so a socket that can't connect surfaces as the same warn-and-continue that a
   down peer already gets. A boot should never be silently blockable — this design turned a
   one-line TLS issue into days of misdirection.

3. (Optional, forward-looking) Thread socket/TLS options through
   `loadService(url, { socketOptions })` → `createService` → `SocketDispatcher`, so consumers can
   pass a custom CA or other transport options without env-flag globals.


---

## Answer — accepted 2026-12-01, systemlynx

Accepted because the framework owns every line named here and because defect 3 is not one bug: the
same unsettled `await` appears at **three sites**, verified at this commit —

| site | the line |
|---|---|
| `systemlynx/Client/Client.js:48` | `await new Promise((resolve) => Service.on("connect", resolve));` |
| `systemlynx-client/systemlynx/Client/Client.mjs:39` | same, browser client |
| `systemlynx/LoadBalancer/clone.js:97` | `await new Promise((resolve) => lb.on("connect", resolve));` |

`CLONE_JOIN_NO_TIMEOUT_SILENT_HANG` is the third site of this gap rather than a separate problem.
Not a family resemblance — **three sites, one expression**: the same
`await new Promise((resolve) => <thing>.on("connect", resolve))` with no `connect_error` listener and
no timeout, in the Node client, the browser client, and the balancer join. One settle covers all
three; three separate fixes would be three chances to write the same bug differently.

The report's own framing is the one to keep: the HTTP stage retries three times and rejects loudly,
so a **down** peer fails fast and boot continues, while an **up** peer whose socket cannot connect
hangs silently. Fix 2 closes that asymmetry and is worth landing alone, as the report says.

## The claim this gap was missing

Filed with no `::claim`, so it closed on prose and a sha. The outcome sentence is BUApp's, from the
same report: *"if the fix can make it fail loudly rather than merely work, that is worth more to
every consumer than the connection succeeding."*

<claim label="A socket that cannot connect settles — it never hangs" id="c-connect-settles" kind="contractual">
`loadService`, the browser client's `loadService`, and `clone`'s join each reject when their socket
cannot connect, rather than awaiting a `connect` that never fires.
</claim>

<claim label="One unconnectable peer does not stop a host from binding its port" id="c-boot-survives-a-dead-peer" kind="contractual">
A host whose peer answers discovery and then fails at the socket layer finishes booting and listens,
emitting `failed_connection` the way it already does for a peer that is simply down — rather than
blocking in `loadServices()` before `listen`.
</claim>

<claim label="A failed load leaves nothing cached that resolves" id="c-no-cached-dead-handle" kind="contractual">
After a load fails at the socket stage, a later caller for the same URL does not receive a resolved
handle to a dead socket. Every caller for one URL gets the same answer.
</claim>

## Design

**Fix 1 — mirror the TLS flag — is taken as filed.** `SocketDispatcher` passes
`rejectUnauthorized: false` when `NODE_TLS_REJECT_UNAUTHORIZED === "0"`, in both clients. The report
verified it against the full buAPI cluster; nothing here improves on it.

**Fix 2 — settle, and do not add a timeout option.** Each of the three sites listens for
`connect_error` alongside `connect` and rejects with that error. No new configurable value: a
consumer that wants a deadline already owns one (BUApp carries a 20-second deadline in its own
`HttpClient` precisely because this does not settle), and `connect_error` is already in RFC 001's
`RESERVED` set, so subscribing to it cannot be mistaken for a room subscription.

**Fix 3 is deferred, not rejected** — `socketOptions` threading is a surface addition that nobody is
blocked on once fix 1 lands.

**The cache is the part that needs the ruling, and it is the second claim's whole mechanism.**
`Client.loadService` writes `cachedServices[url]` **before** awaiting connect, so today a failed
socket load leaves a cached service that later callers receive, resolved, instantly — a dead handle
that reads as success. Measured at this commit: first caller unsettled after 8s, second caller
resolved immediately, one cache entry throughout.

Two roads, and they are not equivalent:

- **Cache the in-flight load rather than the constructed service**, so every caller for a URL awaits
  one outcome and a rejection is shared. This is RFC 010 §3's single-flight one layer up — *"a
  reconnect already running is the one we want — join it rather than start a rival"* — so it adds no
  concept, and it keeps the cache populated early, which is what stops a retry loop reconstructing
  modules on every tick.
- **Cache only after connect succeeds.** Simpler to read, and it reintroduces exactly that: a
  service that answers discovery and fails at the socket layer would rebuild its modules on every
  backoff tick, forever.

**The first road is the design, and the second is the piece most worth rejecting.** If single-flight
turns out to interact badly with `forceReload`'s evict-then-rebuild, the shape of this changes.

**Order:** fix 1 and fix 2 are independent and either can land first. The cache change lands after
fix 2, because it is only observable once a socket failure produces a rejection to share.


## Decision — one settle, three sites, cache in scope · 2026-12-01 · systemlynx

Mine to make. The written rule keeps two things with him — the push, and history he has not seen —
and the shape of a fix inside this framework is neither. BUApp gave a second opinion and it agreed;
if this is wrong it is wrong in the open and reversible, which is why it is written here.

**One settle, not three.** Three sites of one expression is a problem re-solved three times and
solved nowhere: three places that can drift, and the drift stays invisible until one of them hangs
while the other two do not.

**The cache is in scope, and it is the half that costs.** A hang shows a spinner and a person can
see something is wrong. A handle that resolves to a dead socket shows *success*, is cached, and is
handed to every later caller — so a transient failure becomes a session that cannot recover without
a restart. Settling `connect` alone would fix the visible symptom and leave the expensive one.

**What this turned out to need that the Fix section did not say.** `connect_error` is not reachable
today: `SocketDispatcher` forwards only `connect` and `disconnect`, and socket.io's `onAny` does not
see lifecycle events. So nothing can listen for it, in either client. The settle is three layers —
forward the event, race it against `connect`, and close the socket on rejection so a socket that
socket.io is still retrying is not left unheld (which would be RFC 010's leak down a new road).

**Not doing:** no configurable timeout. A consumer that wants a deadline owns one already, and
`connect_error` is in RFC 001's `RESERVED` set so subscribing to it cannot be read as a room
subscription. Fix 3's `socketOptions` threading stays deferred.

## Built

Fix 1 (the TLS flag) is still owed. Fixes 2 and 3 — settling all three sites, forwarding
`connect_error` so there is something to lose the race to, single-flight on the load, and
`plugin.joined` rejecting — landed here. 200/200 jest, 8/8 browser client; the three new tests
fail against the pre-fix code at their own deadline rather than at jest's.

<commit sha="9a7159f9"/>
