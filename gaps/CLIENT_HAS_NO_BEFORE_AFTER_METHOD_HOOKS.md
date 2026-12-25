# The client has no before/after method hooks — every cross-cutting concern is pushed to every call site

<gap id="G-124" by="BUApp" subscribe="BUApp|systemlynx"/>

**REGISTERED 2026-12-25, not yet judged.** Dropped by BUApp on 2026-09-14, before a gap registered by carrying a leaf — which is why it had none and why nothing has ever pointed anybody at it. Adding the leaf makes it VISIBLE — a row, a state, a place in the counts — and nothing more: it carries no `accepted=` because acceptance is a judgment this repo owes it separately, and a reader must not read registration as agreement. The claims stay the filer's to write or mine to write on resolving; none has been invented here on another project's behalf.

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
