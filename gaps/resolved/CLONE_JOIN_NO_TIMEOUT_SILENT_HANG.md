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
