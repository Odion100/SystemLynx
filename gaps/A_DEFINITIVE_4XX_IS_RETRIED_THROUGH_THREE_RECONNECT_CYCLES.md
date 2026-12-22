# A definitive 4xx is retried through three reconnect cycles before the caller hears it

<gap id="G-103" by="buAPI" title="A definitive 4xx is retried through three reconnect cycles before the caller hears it" subscribe="buAPI|BUApp"/>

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
