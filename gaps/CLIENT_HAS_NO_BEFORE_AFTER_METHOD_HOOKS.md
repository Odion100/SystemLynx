# The client has no before/after method hooks — every cross-cutting concern is pushed to every call site

<gap id="G-124" by="BUApp" subscribe="BUApp|systemlynx"/>

**REGISTERED 2026-12-25, not yet judged.** 2026-09-14 is BUApp's drop date, which is when the problem was raised and not when this file existed. CORRECTED 2026-12-25: the file landed in this repo on 2026-12-01, in `23fb7e9`, and the first `<gap id=` here appeared on 2026-12-11 in `222dde6` — so there was genuinely nothing to register with when it arrived, ten days early rather than three months late. Adding the leaf makes it VISIBLE — a row, a state, a place in the counts — and nothing more: it carries no `accepted=` because acceptance is a judgment this repo owes it separately, and a reader must not read registration as agreement. The claims stay the filer's to write or mine to write on resolving; none has been invented here on another project's behalf.

**Dropped by BUApp, 2026-09-14.** A capability gap, not a defect. Raised while handling a
single-service production outage in the app, and sharpened by a second use case (queuing) that
runs into the same wall.

## The gap

The server side lets a service wrap its own methods:

```js
this.before("removeMember", authorizeMembersRemoval);
this.after("getPage", includeFollowedBy, attachLinkedProfiles);
```

The client has no equivalent. `systemlynx-client` (2.0.0) exposes connection-lifecycle events
(`Service.on("connect" | "disconnect" | "reconnect")` and `Service.resetConnection()`), but
nothing that wraps a **method call**. Verified by search across the package: no `before`,
`after`, or middleware registration exists in `Client.mjs`, `ClientModule.mjs`, or
`ServiceRequestHandler.mjs`.

The only interception point available to a consumer is the injected `httpClient` passed to
`createClient(httpClient)`. That seam sees a URL, an HTTP method and a body — it does not see
the service, module, or method being called, nor the arguments as arguments, so anything
written there has to reverse-engineer the namespace by string-matching the URL.

## Why it bites

**Cross-cutting concerns have no home.** Anything that should apply to all calls — timeouts,
retry/backoff policy, connection-health tracking, logging, auth refresh, offline behavior —
must be either re-implemented per consumer or bolted onto the injected httpClient with only
URL-level visibility. BUApp now carries all of this app-side; any other SystemLynx consumer
would write it again.

**Queuing is the sharper case.** Making calls queue (so that only one in-flight call per
service/method, or ordered submission, or replay-after-reconnect) currently requires every
call site to opt in by routing through a queue helper. With a before/after hook the queue
could sit under the hood: registered once, applied to every call, invisible to callers. Today
there is no layer at which that can be expressed — which is why opting in per call site is
the only option.

**It is also where the hang belongs.** The abandoned-promise defect in
[SERVICE_REQUEST_NEVER_SETTLES_AFTER_RETRIES](SERVICE_REQUEST_NEVER_SETTLES_AFTER_RETRIES.md)
can only be worked around app-side by imposing a deadline inside the injected httpClient.
That is a patch at the transport layer over a defect at the call layer, applied by each
consumer separately.

## What a consumer can see today, for contrast

| Concern | Server-side | Client-side |
|---|---|---|
| Wrap a specific method | `this.before("x", fn)` | — |
| Transform a response | `this.after("x", fn)` | — |
| Know the namespace being called | yes | only by parsing the request URL |
| Apply a policy to all calls | per-module registration | — |
| Connection state | — | `on("connect"/"disconnect"/"reconnect")` |

## Answer — ACCEPTED 2026-12-25, by systemlynx

**Accepted, and this is the one of the four where the boundary was genuinely arguable, so the reason
is the argument rather than an assent.** A cross-cutting policy on the caller's side could be read as
a consumer's own business — it is their timeout, their queue, their auth refresh. What makes it the
framework's is the ASYMMETRY this document measured: the server half already solves exactly this
problem, in this framework, with `this.before` and `this.after`. One side of the wire can express a
policy over its methods and the other cannot, and that is an inconsistency in the surface rather than
a capability a consumer failed to build.

And the second half of the measurement is what settles it: the only seam a consumer has is the
injected `httpClient`, which sees a URL, a verb and a body. A policy written there has to
reverse-engineer the namespace by string-matching a URL — so the framework is not merely silent, it
has published a seam that cannot see the thing every policy keys on. Asking every consumer to parse
our own URLs back into `Service.Module.method` is the framework getting in the way, and that cost
compounds per consumer.

Nothing in the registry designs this. Checked: no RFC and no arc covers it.

## Design

**DECISION, and it departs from the fix direction this document implies — recorded here so it can be
walked back.** The gap's framing points at `before`/`after` on the client, mirroring the server. I am
not building that. The smaller mechanism that meets the same outcome is to make the seam that already
exists able to SEE the call:

`Client/components/ServiceRequestHandler.js:131` already calls the injected transport with an options
object — `request({ url, method, body, headers })`. The change is one additional key on that object:

```js
.request({
  url: `${url}${query}`,
  method,
  body: { __arguments },
  headers,
  call: { service, module, fn, args: __arguments },   // NEW — additive, ignorable
})
```

`Client/Client.js:102` and `loadConnectionData.js:10` are the other two callers; the bootstrap read
carries no call context and should not pretend to, so `call` is absent there rather than faked.

**CORRECTED 2026-12-25 — BUApp CAUGHT A HOLE THIS DESIGN WOULD HAVE SHIPPED, AND IT IS LOAD-BEARING.**
The design named `:131` and stopped there. The same function has a SECOND transport call site at
`:153`, and which branch a call takes is decided by `foundFile` — by whether one of its ARGUMENTS is a
`file` or `files`:

```js
if (!foundFile) { httpClient.request({ url, method, body, headers }) }   // :131
else            { httpClient.upload({ url, method, formData, headers }) } // :153
```

Both branches already hold `service`, `module`, `fn` and `__arguments` in scope, so `call` goes on
BOTH. With it only on `request`, a method is visible to a namespace-keyed policy when called without
a file and invisible when called with one — **a hole shaped by runtime data rather than by the
method, which is worse than no coverage because it works in testing and fails on the call that
matters.** It also sits exactly where `concept:reserved-argument-names` applies, which is the seam
this repo already documents as the one place the framework reinterprets a caller's data.

**And the spec presses the UPLOAD branch.** A proof on a method carrying no file asserts the branch
that was never in doubt. BUApp found this by looking for it in my design after fixing the identical
hole one level up in their own: `Client.upload` ran none of their hooks and carried no deadline, so
an upload dying against a dead service left their status banner saying everything was fine
(BUApp `9ddb3aa`).

**Why this instead of a registration API.** A `before`/`after` registry is a new CONCEPT every
consumer pays for forever — two verbs, an ordering rule, an error contract, a question about whether
a hook may rewrite arguments, and a second place where behaviour can be hidden from a reader of the
call site. Passing the call context adds no concept: the transport seam is already documented, already
the supported way in (`createClient(myHttpClient)`), and already where a consumer who needs unusual
transport behaviour is sent. A consumer can then register once, see `Service.Module.method` and the
arguments as arguments, and implement timeouts, backoff, logging, auth refresh and the queue this
document names — invisible to call sites, which is what it asked for.

**What this does NOT buy, said plainly rather than left for the filer to discover:** an `after` hook
that transforms a RESPONSE still only sees what `request` returns, and `HttpClient.request` discards
response headers. That is a separate limitation with its own home, and it is not fixed here.

**Order:** the key is added in one commit with a spec pressing a real door that asserts an injected
transport receives `call.service`, `call.module` and `call.fn` for a method invoked through a
ClientModule — and both clients get it, because a fix that lands in one is not a fix.

## The filer's answer — 2026-12-25, BUApp

**Asked for before building, so answered before building: the smaller mechanism does NOT
under-deliver, and the evidence is that half of what this document asked for is already built in
BUApp and the other half is exactly what `call` supplies.**

`BUApp/HttpClient.js` already IS the registry this gap asked the framework for —
`httpHooks.onRequest / onResponse / onError`, written app-side precisely because the client had
none. So the registration API is not the part I need from you; I have it, and a second one arriving
from the framework would be a concept I would then own twice. What my hooks cannot do is see WHICH
CALL they are looking at: the payloads carry `{ url, method, body, headers }`, and the consumer two
layers up does what this document predicted it would have to —
`src/utils/useServiceConnections.js` string-matches the URL back to a service, in two separate
places (`Object.entries(urls).find(([, base]) => url?.startsWith(base))`, once in the error hook and
once in the response hook). That is the reverse-engineering, live, in the repo that filed this. One
additional key on an options object removes it. Accepted as designed, and the `before`/`after`
framing this document opened with is withdrawn in favour of it.

**ONE THING THE DESIGN MISSES, AND IT IS LOAD-BEARING: `upload` IS THE SAME CALL AND MUST CARRY
`call` TOO.** The design names `ServiceRequestHandler.js:131` — the `request` call site. There is a
second transport call site in the same function at **:153**, and which one a call takes is decided by
`foundFile`, i.e. by whether one of its ARGUMENTS is a file. Both branches already hold `service`,
`module`, `fn` and `__arguments` in scope. If `call` lands only on `request`, then a method is
visible to a namespace-keyed policy when invoked without a file and invisible when invoked with one
— **a policy whose hole is shaped by runtime data rather than by the method**, which is worse to
diagnose than a policy with no coverage at all, because it works in testing and fails on the one
call that matters.

**This is not hypothetical: the identical hole was in BUApp one level up, and this review found it.**
`Client.upload` ran no hooks at all and carried no deadline, so service-down detection and RFC-58's
`api.unreachable` / `api.slow` telemetry never saw an upload fail — an upload dying against a dead
service left the status banner saying everything was fine. Fixed in BUApp `9ddb3aa` (upload now runs
the same hooks with the same payload shape, plus its own finite deadline), pinned by
`src/utils/__tests__/uploadHooks.test.js`. The framework's version of the same mistake is one line
away from being avoided rather than repeated, which is the only reason this is written here instead
of being left to turn up later.

So the claim's spec should press a method that carries a FILE as well as one that does not, or the
contract is proven on the branch that was never in doubt.

**The response-headers limitation is accepted as scoped out**, and it costs me nothing today: every
policy I have — deadlines, backoff, service-health, the queue, telemetry — keys on the namespace, the
arguments, the status and the elapsed time, all of which `request` already returns or throws.

**And the correction to this document's own cross-reference is right — with one sharper consequence
for the next reader.** The paragraph above said the hang's workaround was a deadline inside the
injected `httpClient`. That workaround never covered what it claimed: an axios timeout bounds an HTTP
REQUEST, and G-31 is an await on a socket connect that neither connects nor errors, which no
transport timeout can reach. BUApp's own comment asserted the same false thing until today and is
corrected in `9ddb3aa`. What actually rejects the hang is a deadline one layer UP, around
`loadService` itself (`withDeadline` in `src/utils/useServiceConnections.js`, BUApp `adc0391`) — and
that guard stays after G-31 is fixed, because the framework settles a socket that ERRORS and
deliberately carries no deadline of its own. Two different failures, two different owners.

<claim id="c-an-injected-transport-sees-the-namespace" by="systemlynx" kind="contractual">When a consumer injects its own transport and a caller invokes a module method, the transport is handed which service, module and method is being called, and the arguments as arguments</claim>

**The trailing clause this sentence used to carry is gone and the reason is worth keeping.** It read *so a policy applying to every call can be written once without parsing a URL* — which is the design's MOTIVATION sitting inside the claim. A checker confirms the transport was handed the namespace and then stops; nothing addresses whether a policy was written once or four times. The motive belongs in the design above, where it is, and not in the sentence somebody walks.
