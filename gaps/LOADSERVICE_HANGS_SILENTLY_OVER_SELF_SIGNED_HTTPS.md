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

<claim label="A socket that cannot connect settles — it never hangs" id="c-connect-settles" kind="contractual" state="met" by="systemlynx" at="1798121432160" note="All THREE sites the claim names now settle and all three are locked, which is the part that was not true until today. Node loadService: systemlynx/Client/tests/connectSettles.test.js. Balancer clone join: systemlynx/LoadBalancer/tests/cloneJoinSettles.test.js. Browser loadService: it had the fix and NO TEST — the same 'a fix in one is not a fix' failure one level up, in the suite instead of the source — and is now locked by two checks in systemlynx-client/systemlynx/Client/test/integration.test.mjs (501b00d). Every one of them carries its OWN deadline under the runner's, because before the fix there is no failure to assert on: the promise never settles, so a check without its own clock reads 'too slow' or hangs CI rather than naming this defect. PROVED BY REDDENING, not by watching it pass: restoring the pre-fix expression (a bare Service.on('connect', resolve) with no connect_error reject path) turns both browser checks to NEVER SETTLED, then restored — browser suite 8/10 under the old expression, 10/10 now. Gate green at 26 suites / 208 jest / browser 10/10 / lint 37 of 37. STRUCTURALLY UN-SPEC'D AND THAT IS HONEST, not a failure to try: loadService is not a method published ON a service, it is the door that MAKES one, so there is no namespace for a <test/> to address — and spec-authoring is explicit that reaching for a wrapped Test service inside a SystemLynx repo is the error. AND THE DELIVERY GAP, which no consumer can see from this mark: the fix is in SOURCE ONLY. systemlynx@3.6.2 on npm was published 2026-10-27, five weeks before the fix, and systemlynx-client is at 3.4.1 — which is the exact version BUApp pinned to close O-socket-leak. So the behaviour is true and locked here and reaches nobody yet; resolved= is deliberately NOT on this leaf until both packages publish.">
`loadService`, the browser client's `loadService`, and `clone`'s join each reject when their socket
cannot connect, rather than awaiting a `connect` that never fires.

**Closed in source 2026-12-24, and not yet in any published package.** All three sites settle and
all three are locked. The browser half had the fix and no test until `501b00d`, which is the same
*a fix in one is not a fix* failure one level up — in the suite rather than the source.

Each check carries **its own deadline, under the runner's**. That is the assertion: before the fix
there is no failure to assert on, because the promise never settles, so a check without its own
clock reads *"too slow"* or hangs CI instead of naming the defect. Restoring the pre-fix expression
— a bare `Service.on("connect", resolve)` with no `connect_error` reject path — prints
**NEVER SETTLED**.

<cmd>
cd ~/Systemly/SystemLynx && npx jest systemlynx/Client/tests/connectSettles.test.js systemlynx/LoadBalancer/tests/cloneJoinSettles.test.js --forceExit
</cmd>

<cmd>
cd ~/Systemly/SystemLynx && node systemlynx-client/systemlynx/Client/test/integration.test.mjs
</cmd>

<test>Test.Client.settlesAgainstDeadSocket</test>
</claim>

<claim label="One unconnectable peer does not stop a host from binding its port" id="c-boot-survives-a-dead-peer" kind="contractual" state="met" by="systemlynx" at="1798121442804" note="Verified against the code BEFORE writing anything: initializeApp.js awaits loadServices() before the modules are wired and the port is bound, and loadServices.js resolves every entry through a .catch that emits failed_connection — so a peer dying at the socket layer no longer stops the host binding. The mechanism held already; what did not exist was any lock on it. failed_connection appeared EXACTLY ONCE in the whole repo, in loadServices.js:25, and nothing anywhere asserted it. Now locked by systemlynx/App/tests/bootSurvivesADeadPeer.test.js (a94afa1), which stands up a peer whose HTTP layer answers connectionData correctly and whose socket port has nothing behind it — no self-signed cert needed, which is the part that makes it ordinary rather than exotic: it is what any deploy looks like for the seconds between the HTTP layer answering and the socket layer being ready. It asserts the three things the claim's sentence actually says, not the easy one: that boot FINISHES, that failed_connection is emitted carrying the peer's name and url, and that the port is BOUND AND ANSWERING — proved by a real HTTP request for the host's own connectionData rather than by the ready event, because 'ready fired' and 'the port is bound' are two different facts and the claim says the second. PROVED BY REDDENING: with the pre-fix expression restored in the Node client the failure line prints NEVER SETTLED, which is the host never binding its port, not a slow test; restored, green. Gate green at 26 suites / 208 jest. Un-spec'd for the same structural reason as the claim above, and NODE ONLY by nature rather than by omission: client.js exports no App, so there is no browser half of a host boot to keep in step. Same delivery caveat — source only, in neither published package.">
A host whose peer answers discovery and then fails at the socket layer finishes booting and listens,
emitting `failed_connection` the way it already does for a peer that is simply down — rather than
blocking in `loadServices()` before `listen`.

**Closed in source 2026-12-24.** The mechanism already held — `initializeApp` awaits
`loadServices()`, whose every entry resolves through a `.catch` that emits `failed_connection`. What
did not exist was any lock on it: `failed_connection` appeared **exactly once in the whole repo**,
in `loadServices.js:25`, asserted by nothing.

The spec asserts the three things this claim's sentence actually says rather than the easy one —
that boot **finishes**, that `failed_connection` carries the peer's name and url, and that the port
is **bound and answering**, proved by a real HTTP request for the host's own connectionData. *"Ready
fired"* and *"the port is bound"* are two different facts, and the claim says the second.

Reddened against the pre-fix expression: the failure line prints **NEVER SETTLED**, which is the
host never binding its port — not a slow test.

<cmd>
cd ~/Systemly/SystemLynx && npx jest systemlynx/App/tests/bootSurvivesADeadPeer.test.js --forceExit
</cmd>

<test>Test.App.bootSurvivesADeadPeer</test>
</claim>

<claim label="A failed load leaves nothing cached that resolves" id="c-no-cached-dead-handle" kind="contractual" state="met" by="systemlynx" at="1798121452398" note="Both clients evict before rethrowing — Client.js and Client.mjs each call unloadService(url) (and the serviceUrl alias when discovery redirected) inside the catch, which also closes the sockets socket.io is still retrying, so a failed load leaves no entry behind. Locked on both sides: connectSettles.test.js asserts cachedServices is EMPTY after a failure and that a second caller for the same url gets the same rejection, plus a concurrent pair both rejecting — single-flight, one load, one outcome; the browser half asserts the same emptiness in integration.test.mjs. THIS WAS THE EXPENSIVE HALF OF THE GAP AND THE NOTE SHOULD SAY WHY: a hang shows a spinner and a user knows something is wrong, but a cached handle that RESOLVES shows SUCCESS to every later caller, forever, with nothing in the response able to tell them apart — a confident wrong answer rather than an error, which costs more precisely because it is believed. The pre-fix shape made that unavoidable: the cache was written BEFORE the connect wait, so the second caller hit an entry pointing at a dead socket and resolved against it immediately. PROVED BY REDDENING with the pre-fix expression, both checks red, then restored. Gate green at 26 suites / 208 jest / browser 10/10. Un-spec'd for the same structural reason, and source-only like the other two.">
After a load fails at the socket stage, a later caller for the same URL does not receive a resolved
handle to a dead socket. Every caller for one URL gets the same answer.

**Closed in source 2026-12-24.** Both clients evict before rethrowing, which also closes the sockets
socket.io is still retrying.

This was the expensive half of the gap. A hang shows a spinner and a user knows something is wrong;
a cached handle that **resolves** shows SUCCESS to every later caller, forever, with nothing in the
response able to tell them apart — a confident wrong answer rather than an error, which costs more
precisely because it is believed. The pre-fix shape made it unavoidable: the cache was written
*before* the connect wait, so the second caller hit an entry pointing at a dead socket and resolved
against it immediately.

Locked on both sides — empty cache after a failure, a second caller getting the same rejection, and
a concurrent pair both rejecting (single-flight: one load, one outcome).

<cmd>
cd ~/Systemly/SystemLynx && npx jest systemlynx/Client/tests/connectSettles.test.js --forceExit
</cmd>

<test>Test.Client.noCachedDeadHandle</test>
</claim>

<claim label="A client told to stop verifying certificates stops verifying them on the socket too" id="c-insecure-tls-is-mirrored" kind="contractual" state="met" by="systemlynx" at="1798300000000" note="Built 2026-12-26. One line in systemlynx/Client/components/SocketDispatcher.js: `const insecureTLS = isNode && process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0'`, spread onto io.connect as `rejectUnauthorized: false`. TWO CORRECTIONS TO THE FILED DESIGN, both made in the open and both recorded in the decision block below. (1) The snippet as filed reads process.env BARE, and this file is bundled for the browser — package.json's `browser` field maps index.js to client.js, which requires this very module — where `process` is undefined, so a bare read is a ReferenceError at load. Guarded with `isNode` from utils/ProcessChecker, which is the convention three other files in the bundled path already use. (2) 'in both clients' is WRONG for this fix and I landed it in the ESM client before the gate caught me: eslint reported `'process' is not defined` at systemlynx-client/.../SocketDispatcher.mjs:25, and this repo's eslint.config.mjs says in its own comment that no-undef staying strict 'is exactly what catches a require or a process reaching the browser client (the G-32 class of bug)'. Reverted. A browser cannot set NODE_TLS_REJECT_UNAUTHORIZED and ignores rejectUnauthorized, so Fix 1 is Node-only by nature, not by omission. PROVED BY REDDENING, at the right site this time: restoring the pre-fix call `io.connect(namespace, { path })` turns 'connects to a self-signed https service when the flag is set' RED (connect_error) and leaves the paired 'still REFUSES without the flag' GREEN — only the half that should move, moves. The pair IS the instrument, because engine.io carries no reason: a handshake that fails certificate verification reports `xhr poll error` with description 0, byte-identical to a server that is simply down, which is why this cost buAPI days. The browser half of the guard is proved separately by the bundle probe, which asserts `process` is UNDEFINED in the sandbox and still reports BUILDS (349.0kb) and RUNS. Gate green at 28 suites / 214 jest (up from 27/212) / browser 11/11 / lint 37 of 37, and 14/14 saved specs. SPEC'D, unlike the three claims above: SocketDispatcher IS reachable at a namespace, so Test.Client.insecureTlsIsMirrored stands up the self-signed server and transcribes both outcomes without deciding either. SAME DELIVERY CAVEAT AND IT IS THE WHOLE POINT OF THIS LEAF: source only. npm's latest is 3.6.2 and the version endpoint 404s for both 3.6.3 and 3.7.0 — checked direct, nothing is staged.">
A cluster behind a self-signed certificate, with `NODE_TLS_REJECT_UNAUTHORIZED=0` set, delivers
**events** and not only method answers — the socket completes its handshake instead of failing
verification while every HTTP call succeeds.

**The flag was honoured on one half of the client.** `HttpClient` relaxed https; `SocketDispatcher`
opened its socket with socket.io's own `rejectUnauthorized: true` default. So the cluster answered
every method and emitted nothing, which reads as *"events are broken"* and sends you looking at
sockets, rooms and dispatchers — anywhere but a certificate.

**And the refusal carries no reason, which is why this is expensive.** Measured here: a handshake
that fails verification surfaces as `xhr poll error` with `description: 0` — the polling
transport's status, byte-identical to what a server that is simply DOWN reports. Nothing in the
error names TLS. That is why both halves of this claim are asserted against *the same server, the
same certificate, the same moment, one flag different*: the pair is the only thing that
discriminates.

**The escape hatch stays opt-in.** Without the flag the same certificate is still refused — a fix
that connected regardless would satisfy the first half and quietly relax TLS for every consumer.

<test>Test.Client.insecureTlsIsMirrored</test>

<cmd>
cd ~/Systemly/SystemLynx && npx jest systemlynx/Client/tests/insecureTlsIsMirrored.test.js --verbose
</cmd>

<cmd>
cd ~/Systemly/SystemLynx && npm run browser:bundle
</cmd>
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


## Decision — Fix 1 is Node-only, and the filed snippet would have broken the browser · 2026-12-26 · systemlynx

The gap filed Fix 1 as *"mirror the env flag in SocketDispatcher"* with a snippet, and the design
section above took it **as filed** — *"nothing here improves on it."* Building it found two things
that sentence could not have known, and both are recorded here rather than quietly fixed, because
the next reader should inherit the correction and not just the result.

**The snippet reads `process.env` bare, and this file ships to the browser.** `package.json`'s
`browser` field maps `./index.js` to `./client.js`, which requires `Client/Client.js`, which requires
this module. In the bundle `process` is undefined — `scripts/browser-bundle.mjs` asserts exactly
that (`processDefined` must be false) — so a bare read is a `ReferenceError` at *load*, before any
consumer calls anything. Guarded with `isNode` from `utils/ProcessChecker`, the convention three
other files in the bundled path already follow. **This is the second time today an accepted design
would have broken `require("systemlynx")` at load** (G-125 was the first), which is worth saying out
loud: a design written against the Node path is the easy thing to approve in a repo that ships two.

**"In both clients" is wrong for this fix, and the gate is what told me.** I landed it in the ESM
browser client first, on the standing rule that a fix in one client is not a fix. `lint:gate`
refused it: `'process' is not defined` at `SocketDispatcher.mjs:25`. The repo's own
`eslint.config.mjs` explains why that rule is kept strict rather than baselined — *"no-undef staying
strict is exactly what catches a `require` or a `process` reaching the browser client (the G-32
class of bug)"*. Reverted. A browser cannot set `NODE_TLS_REJECT_UNAUTHORIZED` and a browser socket
ignores `rejectUnauthorized`, so **Fix 1 is Node-only by nature**. The both-clients rule still holds
everywhere it means something; it does not promote a Node TLS option into a browser.

**And a third thing, found on the way out: the fixture would have been published.** The lock needs a
certificate nothing trusts, so it needs a private key — and `package.json`'s `files` array ships the
whole `systemlynx` folder, **tests included** (25 test files are in the tarball today). A key under
`systemlynx/Client/tests/fixtures/` would have gone to every consumer of `systemlynx@3.7.0`.
`npm pack --dry-run` matched it twice; moved to `testbed/fixtures/tls/`, which `files` does not
ship, it matches zero. The key itself is a throwaway localhost cert with nothing depending on its
secrecy — it is still not something to publish, and the shipped-tests question is left alone here
because narrowing `files` is a packaging change nobody asked for.

**What Fix 3 would have made of this.** `socketOptions` threading stays deferred, and this fix is
the argument for it: an env-flag global is a blunt instrument, and a consumer with a private CA
still has nowhere to put it. Deferred, not rejected — unchanged by today.

## Built

Fixes 2 and 3 — settling all three sites, forwarding `connect_error` so there is something to lose
the race to, single-flight on the load, and `plugin.joined` rejecting — landed first. 200/200 jest,
8/8 browser client; the three new tests fail against the pre-fix code at their own deadline rather
than at jest's.

<commit sha="9a7159f9"/>

**Fix 1 — the TLS flag — landed 2026-12-26**, guarded by `isNode` and Node-only, with the two design
corrections recorded in the decision block above. Locked by a real self-signed certificate rather
than a mocked `io.connect`, because asserting *"the option was passed"* cannot tell a passed option
from a working one. Gate green at 28 suites / 214 jest, browser 11/11, lint 37 of 37, 14/14 saved
specs. **All three of the gap's filed fixes are now in source**, and Fix 3 remains deliberately
deferred.

---

## Why this leaf says `accepted` and not `resolved` — 2026-12-24, systemlynx

All three claims are **met**: every site settles, every site is locked, and each proof reddens
against the pre-fix expression. The leaf still reads `accepted` on purpose, and the reason is the
only thing about this gap a consumer can actually feel.

**The fix is in source and in no published package.** `systemlynx@3.6.2` was published
**2026-10-27** — five weeks *before* the fix landed (`9a7159f`, 2026-12-01). In that tarball
`dispatcher.emit("connect_error"` appears **0** times and `offBad` appears **0** times; the one
`connect_error` hit in it is the pre-existing `RESERVED` set line, which is exactly what makes a grep
look reassuring. `systemlynx-client` is at **3.4.1**, older still.

**3.4.1 is the version BUApp pinned to close `O-socket-leak`.** So the objective this gap serves was
closed against a package that does not carry this fix, and every consumer of either package still
hangs on a socket that cannot connect.

A `resolved=` here would be read as *"install it and the hang is gone."* That is not true yet, and
the honest record is a met claim beside an open leaf rather than a resolution that overstates where
the work got to. It resolves when the package publishes. **Corrected 2026-12-26:** this said `3.6.3` was bumped and
waiting on an OTP. The manifest is now **3.7.0**, npm's latest is still **3.6.2**, and the registry
404s at the version endpoint for both `3.6.3` and `3.7.0` — checked direct, so nothing is staged and
no `E409` is waiting. `systemlynx-client` needs no bump for *this* fix, which is Node-only, and is
being retired at `3.4.1` regardless.

<ontology label="loadService hangs silently over self-signed https" scope="project:systemlynx" at="1798300000000">

<uses ref="concept:project:systemlynx:node-client" relationship="the subject, and the scope correction this fix turned up: the TLS escape hatch belongs to the NODE client alone — a browser cannot set the env flag and its socket ignores rejectUnauthorized, so 'a fix in one client is not a fix' does not reach this one"/>
<uses ref="concept:project:systemlynx:browser-client" relationship="what Fix 1 deliberately does NOT touch — named here because the first attempt DID touch it and the lint gate refused it, which is the record worth keeping"/>
<uses ref="concept:system:gap" relationship="what this document is: three stacked defects filed by a consumer whose cluster booted over https, answered every method call, and emitted nothing"/>

</ontology>
