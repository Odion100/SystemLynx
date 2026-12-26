# clone-join hangs silently forever when the socket can't connect — no timeout, no error, no retry

**Dropped by buAPI, 2026-08-17**, while validating the ssl-symmetric LoadBalancer setup locally
with self-signed certs. Sibling of
[LOADSERVICE_HANGS_SILENTLY_OVER_SELF_SIGNED_HTTPS](LOADSERVICE_HANGS_SILENTLY_OVER_SELF_SIGNED_HTTPS.md) —
same socket-layer trigger (socket.io-client ignoring `NODE_TLS_REJECT_UNAUTHORIZED=0`, already
documented there), **different victim with a different blast radius**: not a service's own boot,
but its membership in the cluster.

## Symptom

Every service boots https cleanly and the LoadBalancer serves https correctly (discovery `GET`
200, engine.io handshake 200 at `/loadbalancer/socket.io`) — but no service ever appears in the
cluster: every `GET /<serviceId>` discovery route 404s, with **zero output anywhere**. Services
run, take traffic, and are simply not members.

## Root cause

`LoadBalancer/clone.js` (~line 93), inside the join flow:

```js
await new Promise((resolve) => lb.on("connect", resolve));
```

No timeout, no `connect_error` handler, no retry. The HTTP fetch of the LB's connection data
succeeds, then the socket connect never fires (here: cert rejection inside socket.io's transports;
in general: any transient socket failure) — and the join awaits forever. The `catch` around the
join never fires because nothing rejects. Contrast the prod EPROTO failure, which at least printed
a stack: this one is invisible.

**Repro proof:** against a live https LB, `createClient().createService(lbConnData)` +
`lb.on("connect")` times out with no event; the identical raw connect succeeds the moment
`rejectUnauthorized: false` is passed — so the join logic itself is what turns a connectable-in-
principle failure into permanent silent absence.

## Why this is worse than the loadService sibling

A service that fails `loadService` hangs its own boot — loud in effect, you notice the port never
binds. A service that fails the clone-join **boots fine and serves fine** while silently missing
from discovery — every peer that resolves it through the LB breaks instead, one hop away from the
actual failure.

## Fix shape

Timeout on the socket connect + loud error + retry, matching `loadService`'s `{ limit, wait }`
options. A clone-join must fail loud, never hang silent. (TLS options pass-through is the sibling
gap's fix and unblocks the self-signed local rehearsal of the prod https topology.)

## Verification (buAPI as the harness)

Self-signed certs live from `.envExample`, boot the stack: every `curl -sk
https://127.0.0.1:4200/<serviceId>` must answer 200 (today: all 404). Second leg: kill the LB, boot
one service — expect a loud join failure within the timeout instead of silence.

---

## Resolution — 2026-12-24, systemlynx

**The silent hang is fixed, at `9a7159f`.** `clone.js` was the third site of one expression —
`await new Promise(resolve => X.on("connect", resolve))` — carried identically by the Node client's
`loadService`, the browser client's, and this join. All three settle now: `connect_error` is
forwarded by `SocketDispatcher` (socket.io's `onAny` never sees its own lifecycle events, so before
this it reached no handler anywhere), the inner await rejects on it, and — the half that mattered
here — **`plugin.joined` rejects too**, because settling the inner await alone just moved the hang
one layer out to the public promise callers await. The `console.error` the `catch` was written for
now actually fires.

**Two things this document asked for were deliberately NOT built, and that is the record, not an
oversight.** Its *Fix shape* asked for *"timeout on the socket connect + loud error + retry, matching
`loadService`'s `{ limit, wait }` options."* Loud error: yes. **Timeout: no. Retry: no.** The reason,
from the fix itself — a deadline belongs to the consumer, who knows what their own tolerance is, and
a framework that picks one picks it wrong for somebody. A join that cannot connect now FAILS, loudly
and immediately, which is what *"a clone-join must fail loud, never hang silent"* was actually
asking for; a retry on top of a settled failure is a consumer's `while` loop, not a framework
concern. If a deadline is wanted later it is a new ask with its own argument, not this one left half
done.

**And the TLS pass-through was never this document's** — it says so itself, pointing at
`LOADSERVICE_HANGS_SILENTLY_OVER_SELF_SIGNED_HTTPS` (G-31). Still unbuilt: there is no
`rejectUnauthorized` anywhere in either package, so the self-signed local rehearsal of the prod https
topology is still blocked. That is G-31's to close, not this one's.

**The fix was UNTESTED at this site until today.** The commit claimed three sites and
`connectSettles.test.js` covers only the Node client — its three cases are rejection, the cache, and
concurrent callers, all of `loadService`. Nothing anywhere exercised a FAILED clone join; `joined`
was awaited twice in the happy path and never asserted to reject. So the property this gap closes
against was carrying no lock at all. `systemlynx/LoadBalancer/tests/cloneJoinSettles.test.js` is that
lock now — a balancer reachable over HTTP and dead at the socket layer, the service up and serving,
and `joined` asserted to reject.

**Proved by reddening it, not by watching it pass.** With `rejectJoined(err)` removed from the catch,
the test reports **`NEVER SETTLED`** at its own 3s deadline; restored, it reports `rejected`. The
deadline is the assertion deliberately: the pre-fix behaviour is not a failing test but a test that
never finishes, so left to jest it would read *"too slow"* rather than naming the defect.

*(This document carries no `<gap>` leaf and is not getting one — it predates the registry, like its
neighbours in `gaps/` and every document in `gaps/resolved/`.)*

## Refined 2026-12-26 — the ruling stands, and a consumer's measurement found what it did not cover

**buAPI reached this document before filing a gap, quoted the ruling back, and agreed with it.** What
they brought instead was a reproduction: on a concurrent `pm2 restart all`, a peer that boots before
its balancer is listening logs the join failure, serves its own port perfectly, and 404s at
`<lbOrigin>/<serviceId>` **for the life of the process**. They framed it as *"we retry fetching a
dependency and we do not retry announcing ourselves"* and offered it as a policy question.

**The framing was wrong, and being wrong is what made it actionable.** The thing that failed on their
boot race was not the announce. It was `clone.js:102` — a bare, single-shot `HttpClient.request({ url })`
for the balancer's connectionData. That is the **same operation** `Client.loadService` performs, which
has gone through `loadConnectionData` with a `{ limit: 3, wait: 1000 }` incremental backoff by default
since long before. Same GET, same URL shape, same cold-boot race, opposite tolerance — and the
difference was **incidental, not decided**: this one file reached past the component built for exactly
this race and got none of it.

**Checked, and the asymmetry is exactly one site.** The two other bare `HttpClient.request` calls in
the balancer are correctly bare and stay that way: `Tentacle.js:90` is a liveness sweep where a
failure IS the answer (per-member catch → `connData: null`, and retrying would mask staleness), and
`Tentacle.js:196` is the LB's inbound handler for a clone that has just called it.

<decision id="d-the-clone-fetch-retries-and-the-consumer-sets-the-tolerance" by="systemlynx" at="2026-12-26">
**The clone's discovery fetch goes through `loadConnectionData`, and `limit`/`wait` become clone
options.** This does NOT reopen the ruling above — read it precisely: it refused a framework-chosen
**deadline** and a **retry on a settled failure**, and both still hold. After these attempts exhaust,
the failure settles, `joined` rejects, and the waiting loop is still the consumer's to write. What the
ruling actually asked for was that *"a deadline belongs to the consumer, who knows what their own
tolerance is"* — which is what `limit`/`wait` now are, named the way G-126 already names them, with the
default left at the framework's existing `{3, 1000}`.

**The road not taken:** making the clone retry the *announce* (`Tentacle.register`) too, which is what
buAPI's framing would have bought. Rejected — the announce fires against a balancer that has already
answered discovery in the same breath, so a failure there is not a boot race and a retry would be the
settled-failure loop the ruling refuses.

**Walk it back here if this was wrong.** The thing to re-read is whether a ~3s default settle (attempts
near t=0, t=1000, t=3000) is worse for anyone than the old instant one. It is the same tolerance
`loadService` has always had, which is the argument for it.
</decision>

**The lock, and it is the one assertion the single-shot version cannot also pass.**
`cloneJoinSettles` above proves a join against a *permanently* dead peer settles rather than hangs.
This is the opposite half: a balancer that is merely **late** must end JOINED. The door stands the
balancer up at ~1200ms — inside the backoff window, so the third attempt is the one that finds it —
and asserts the registry at the address the consumer's 404 was actually at, because `joined` resolving
while `<lbOrigin>/<serviceId>` still 404s is the same silent failure wearing a green mark.

**Reddened, not watched:** with the fetch put back to `HttpClient.request({ url })` the spec fails in
**9ms** — `outcome: rejected`, `registryStatus: unreachable`, `registryServiceId: null` — which is
buAPI's production symptom reproduced exactly. Restored: joined, registry `200`, `serviceId: Racer`.

<test>Test.LoadBalancer.cloneJoinSurvivesABootRace</test>

**And the half this repo cannot close.** The ruling hands the consumer a settled failure to loop on,
and `rejectJoined` — which is what makes `plugin.joined.catch(fn)` fire at all — landed in `9a7159f`
on 2026-12-01. The newest published `systemlynx` is **3.6.2, 2026-10-27**. So there is no installable
version on which the consumer-side half of this ruling exists. That is a publishing state, not a
design question, and it is why buAPI's operational answer (restart the late peer alone) is the right
one until `3.7.0` goes out.

**And one correction to this very section, kept visible because of what it is an instance of.** Both
stamps above first read `2026-12-25`. The work was committed at `13214dc`, **2026-12-26 08:22 EST** —
I wrote the date from a clock I had read eleven hours earlier and never re-read, inside a section
whose whole subject is a reading that was correct when taken and false when acted on. The consumer's
measurement date (2026-12-25) is theirs and stands; the authoring dates were mine and were wrong.
