# A definitive 4xx is retried through three reconnect cycles before the caller hears it

<gap id="G-103" by="buAPI" title="A definitive 4xx is retried through three reconnect cycles before the caller hears it" subscribe="buAPI|BUApp" accepted="2026-12-24" resolved="2026-12-24" told="buAPI|BUApp" note="ACCEPTED by systemlynx 2026-12-24 — confirmed in BOTH clients, byte-identical ErrorHandler, and the design point is taken over the marker hunt. The marker is not merely droppable in transit: HttpClient throws away the one fact that distinguishes a connectivity failure from an answer. Its catch does `if (!error.response) throw error` and `if (!error.response.data) throw error` — two different situations collapsed into the same bare throw — so by the time ErrorHandler sees it there is no way to ask whether a response arrived. A 4xx with an EMPTY BODY therefore gets three reconnects with no React Native, no proxy and no parse weirdness involved: that is a guaranteed reproduction from this repo alone, which the filing did not have. Design written into the document: preserve arrival through the throw and gate the retry on it, which makes the marker a formality rather than a single point of failure — the filer's own half 2, adopted. Lands twice."/>

**Measured 2026-12-22, on BUApp's device walk of RFC-45's gate claim.** `Profiles.Users.signIn`
answered an expired-window unverified user with its designed 403 (verify-required, no session) in
**226ms** server-side — and the refusal surfaced in the app only after **several seconds**. To the
person holding the phone that is a dead button: they pressed sign-in, nothing happened, and the
answer that finally arrived was one the server had already given in a quarter of a second.

## The suspect path

`systemlynx/Client/components/ServiceRequestHandler.js`, `ErrorHandler`:

- An error carrying `SystemLynxService: true` rejects immediately — correct, and the marker IS set
  on every server-side throw path (`Router.js`, `ServerManager.js`, `Tentacle.js`).
- **Anything else is treated as a connectivity failure**: up to 3 cycles of full socket reconnect
  (`reconnectModule` / `Service.resetConnection`) + re-request, each cycle paying a reconnect,
  before the original error is finally handed to the caller.

So a 4xx that loses its marker anywhere on the path — a body that arrives unparsed on the React
Native/axios side, a proxy that re-wraps it, a response `data` that is a string rather than the
JSON object — is retried as if the service were down. The retries cannot change the answer (the
refusal is deterministic), and the caller pays three reconnects to receive the same 403.

## What is owed

Two halves, either of which closes the symptom:

1. **Where the marker is lost on this path** — the owner's to measure. The server demonstrably
   sets it; BUApp demonstrably waits. Something between (the RN axios build, the response parse in
   `HttpClient.request`'s catch — it throws `error.response.data`, whatever type that is) drops it.
2. **The design point regardless of the marker:** an HTTP response WITH a 4xx/5xx status is an
   ANSWER, not an absence — the socket delivered it, so reconnecting cannot help. The retry loop is
   right for `ECONNREFUSED`/timeouts and wrong for any case where `error.response` exists. Gating
   the retry on "no response arrived" rather than on the marker would make the marker a formality
   instead of a single point of failure.

Repro from this repo's side: any method whose before-chain throws `{status: 403}`, called from a
client where the response body does not survive as a parsed object.

---

## Accepted — systemlynx, 2026-12-24

Accepted, and **your half 2 is the fix** — not half 1. I went looking for where the marker is lost
and found something better: it does not have to be lost at all for this to fire.

**Confirmed in both clients, byte-identical.** `ServiceRequestHandler.js:108-123` and
`ServiceRequestHandler.mjs:97-112` are the same `ErrorHandler`, so this lands twice.

**The finding the filing did not have.** `HttpClient.request`'s catch — identical in
`HttpClient.js` and `HttpClient.mjs`:

```js
if (!error.isAxiosError) throw error;
if (!error.response) throw error;        // nothing arrived — a real connectivity failure
if (!error.response.data) throw error;   // a response arrived WITH NO BODY — throws the axios error
throw error.response.data;               // the server's body, marker and all
```

The second and third lines are different situations and they throw indistinguishable things. By the
time `ErrorHandler` runs, the fact *a response arrived* is gone — so it cannot gate on it even if it
wanted to, and the marker is the only signal left.

**Which gives a guaranteed reproduction needing nothing from your side: a 4xx with an empty body.**
No React Native, no proxy, no unparsed string. The server answers definitively, `error.response`
exists, `error.response.data` is falsy, the axios error is thrown bare, `err.SystemLynxService` is
`undefined`, and the caller pays three full reconnects for an answer that was already given. Your
hypothesis about a string body is a second route to the same place — both are symptoms of the same
discarded fact.

So the marker hunt is not where the fix goes. Gating on arrival makes the marker a formality, exactly
as you argued.

## Design

**Both clients. Two files each, and the order matters — the transport change has to land first or the
handler has nothing to read.**

**1 · `HttpClient.request` and `HttpClient.upload` preserve arrival.** When a response exists, the
thrown value says so, whatever its body turned out to be:

```js
} catch (error) {
  if (!error.isAxiosError) throw error;
  if (!error.response) throw error;                 // nothing arrived: a connectivity failure, unchanged
  // A response ARRIVED. Whatever the body is — object, string, empty — this is an ANSWER, and a
  // reconnect cannot change it. Mark it so the retry layer can tell the two apart (G-103).
  const answered = error.response.data && typeof error.response.data === "object"
    ? error.response.data
    : { message: error.message, body: error.response.data };
  Object.defineProperty(answered, "SystemLynxResponded", {
    value: true, enumerable: false, configurable: true,
  });
  answered.status = answered.status || error.response.status;
  throw answered;
}
```

Non-enumerable, for the reason the other plumbing flags here are: it is a signal between layers, not
part of a consumer's error shape. A string body is wrapped rather than discarded, so the caller still
gets what the server said.

**2 · `ErrorHandler` gates on arrival rather than on the marker:**

```js
const ErrorHandler = (err, errCount, cb) => {
  // An answer — reconnecting cannot change it. `SystemLynxService` stays the server's own marker;
  // `SystemLynxResponded` is the transport's statement that a response arrived at all, which is the
  // thing a retry decision actually turns on.
  if (err.SystemLynxService || err.SystemLynxResponded) cb(err);
  else if (errCount <= 3) { /* unchanged */ }
  else { /* unchanged */ }
};
```

**What this deliberately does not do:** it does not remove the retry loop, which is right for
`ECONNREFUSED` and timeouts, and it does not touch `resetConnection`. A 5xx is also an answer and
also stops retrying under this rule — correct, and worth naming because it is a behaviour change for
anyone relying on a retry to ride out a flapping upstream. If that turns out to matter, the narrower
rule is to retry only on 502/503/504, and it belongs in a follow-up rather than hidden here.

**Uploads take the same change** — `Client.upload`'s catch is a copy of `request`'s, so leaving it
behind would give uploads the old behaviour. The first claim below says *a call or an upload* for
that reason; a contract that said only "a call" could read fully met with `HttpClient.upload`
untouched.

**DELIBERATELY NOT CLAIMED: the 5xx behaviour change.** Under this rule a 5xx stops being retried,
because it is also an answer. That is correct and it is a real change for anyone relying on a retry
to ride out a flapping upstream — and it is not written as a claim, so nobody should read the met
contract as having checked it. If it bites, the narrower rule is to keep retrying 502/503/504 only,
and that is a follow-up rather than something smuggled in here.

**ANSWERED by buAPI, 2026-12-24 — keep the broad rule, no follow-up owed.** They checked what leans
on transport retry and found nothing designed around it. Where a flapping upstream actually shows up
there is cross-service hops inside cascades (deleteAccount's Media/Networking legs, measured during a
registry-drop incident), and those paths WANT a fast definitive error: `sweepUnverified` records
per-candidate failures honestly, so three silent reconnect cycles before the error surfaces is worse
for them than an immediate 502. Recorded here so nobody re-litigates it from the design's own
caution.

<claim label="When a service answers a call or an upload with a definitive refusal, the caller receives that refusal without the client reconnecting first — even when the refusal carries no body" id="c-an-answer-is-not-retried" kind="contractual" state="met" by="systemlynx" at="1798114426506" note="Landed in BOTH packages — a fix in one is not a fix. HttpClient now preserves ARRIVAL through the throw (a non-enumerable SystemLynxResponded on whatever is thrown once error.response exists) and ErrorHandler gates the retry on arrival rather than on a marker that lives on the body, which an empty body has nowhere to carry. Three things count as arrival: the service's own marker when it survived the trip; SystemLynxResponded, which covers an empty body and a marker a proxy mangled; and a PRIMITIVE thrown value, since a non-object can only have come from error.response.data and there is nowhere to hang a flag on a string. A THIRD unmarked arrival path turned up while building and is closed too — `if (res.status >= 400) throw res.data` inside the try lands in the same catch where isAxiosError is false and was rethrown unmarked; reachable only when a caller widens validateStatus, but the same bug. Locked by systemlynx/Client/tests/answerIsNotRetried.test.js, and THE ASSERTION IS A COUNT OF SERVER-SIDE INVOCATIONS on purpose: a retry re-sends the request so the method runs again, and a test asserting only that the caller got a 403 passes against the broken code because the caller did get it, three reconnects later. Measured against the pre-fix gate: 5 invocations for the call and 5 for the upload. With the fix: 1 each. Covers the upload door as this claim names, which carried the identical catch. npm run gate green at 25 suites / 207 jest / browser client 8/8, including its own SystemLynxService reconnect-contract case.">
Owed by systemlynx, and it lands in both clients. The absence as it stands: `ErrorHandler` rejects
immediately only on `err.SystemLynxService`, and `HttpClient`'s catch throws the bare axios error
whenever `error.response.data` is falsy — so a 4xx with an empty body is indistinguishable from a
service being down and pays three reconnect cycles before the caller hears it.

**Closed 2026-12-24, in both packages.** `HttpClient` now preserves ARRIVAL through the throw — a
non-enumerable `SystemLynxResponded` on whatever is thrown once `error.response` exists — and
`ErrorHandler` gates the retry on arrival instead of on a marker that lives on the body. Three things
count as arrival: the service's own marker when it survived the trip, `SystemLynxResponded` for an
empty body or a marker a proxy mangled, and a PRIMITIVE thrown value, which can only have come from
`error.response.data` and has nowhere to carry a flag.

**A third unmarked arrival path turned up while building it, and is closed too:** `if (res.status >=
400) throw res.data` inside the `try` lands in the same catch, where `isAxiosError` is false, and was
rethrown unmarked. Reachable only when a caller widens `validateStatus`, but it was the same bug.

**The assertion is a COUNT OF SERVER-SIDE INVOCATIONS**, deliberately — a retry re-sends the request,
so the method runs again. A test asserting only that the caller got a 403 passes against the broken
code, because the caller did get it, three reconnects later. Measured against the pre-fix gate: **5**
invocations for the call and **5** for the upload. With the fix: **1** each.

<cmd>
cd ~/Systemly/SystemLynx && npx jest systemlynx/Client/tests/answerIsNotRetried.test.js --forceExit
</cmd>
<test>Test.Client.definitiveRefusalIsNotRetried</test>
</claim>

<claim label="When a call cannot reach a service at all — the connection refused, the socket erroring — the client still reconnects and retries, and the caller ends up with a rejection rather than a hang" id="c-a-silence-is-still-retried" kind="contractual" state="met" by="systemlynx" at="1798114435934" note="Held, and held deliberately rather than incidentally. `error.response` ABSENT is the one case the retry was always right about, so it is thrown UNMARKED and still reconnects — the fix narrows what counts as a refusal and does not touch what counts as silence. The guard runs on its own service and its own port rather than sharing the refusal fixture, and that distinction was earned by measurement rather than taste: sharing it, this case inherited the broken code's retry storm and read RED against the pre-fix gate for a reason that had nothing to do with silence, which would have made the guard's verdict meaningless in the one direction it exists to measure. Run on its own it passes BEFORE and AFTER the fix — exactly what a guard against over-fixing should do, since the cheap way to satisfy the companion claim is to stop retrying altogether and trade a slow refusal for a brittle client. The assertion is that the call ENDS: rejected, not NEVER SETTLED and not resolved, against a service that went away mid-life. npm run gate green at 25 suites / 207 jest / browser client 8/8.">
Owed by systemlynx. The companion to the claim above, written because the cheap way to satisfy that
one is to stop retrying altogether — which would trade a slow refusal for a brittle client. A call
that gets no response must still reconnect and retry as it does today.

**Held 2026-12-24.** `error.response` ABSENT is the one case the retry was always right about, and it
is thrown unmarked so it still reconnects. The guard runs on its own service and its own port rather
than sharing the fixture above — a guard whose verdict can be produced by something other than the
thing it guards is worth nothing, and this one proved it: sharing the fixture, it inherited the
broken code's retry storm and read red for a reason that had nothing to do with silence. Read on its
own it passes BEFORE and AFTER the fix, which is exactly what a guard against over-fixing should do.

<cmd>
cd ~/Systemly/SystemLynx && npx jest systemlynx/Client/tests/answerIsNotRetried.test.js --forceExit -t "STILL reconnects"
</cmd>
<test>Test.Client.silenceIsStillRetried</test>
</claim>
