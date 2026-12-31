# A stranger's 200 on the connection-data URL crashes the reconnect loop, hot

<gap id="G-128" by="systemview-test" subscribe="systemlynx|systemview-test"/>

**MEASURED 2026-12-31, in his live window, counter at ×77 and climbing.** A BUWeb Vite dev server
started at 2:00 AM with `--port 3000 --strictPort` bound `[::1]:3000` while the SystemView hub held
the wildcard bind on the same port. The OS routes `localhost` connections to the more specific
bind, so `--strictPort` refused nothing and every `localhost:3000` request from the window silently
landed on Vite — which answers **200 with an HTML page** for any GET, including the client's
connection-data URL.

What the client (3.6.1 bundled in the window; the code is unchanged at HEAD) did with that answer:

1. `Client.js` `rebuild()` destructures the fetch result —
   `const { modules, … } = await loadConnectionData(httpClient, connData.serviceUrl)` — and calls
   `modules.forEach(…)`. Against an HTML string, `modules` is `undefined` and the `forEach` throws:
   `TypeError: Cannot read properties of undefined (reading 'forEach')`, the exact toast text,
   uncaught in the window, once per cycle.
2. **The garbage path loops hot.** `loadConnectionData` only backs off on REJECTION (3 attempts,
   `errors.length * wait`). A 200-with-garbage RESOLVES instantly, so the throw→reconnect cycle has
   no wait in it anywhere — measured ~15 exceptions/second during the churn window, against the
   ~1/few-seconds a genuinely dead service produces.

**The documented contract says this cannot happen, which is why it is a gap and not a feature ask.**
`docs/LOADBALANCER.md` §Transparent failover: *"The client also validates that a response actually
came from SystemLynx: every response carries a marker, so if a stranger (a stale server or a proxy)
answers on the clone's port with an otherwise-valid 200, the client treats it as a failure and
reconnects rather than accepting the garbage."* That validation — wherever it lives — does not
cover `loadConnectionData`, which is the one fetch whose answer gets destructured without a look.
The stranger-answers-200 scenario the doc names is exactly the scenario measured here, and the
client ate the garbage.

**The discriminator for anyone meeting this again:** the hub answers correctly on `127.0.0.1:3000`
while `localhost:3000` answers as the stranger — `lsof -nP -iTCP:<port> -sTCP:LISTEN` showing two
listeners (a wildcard and a `[::1]`-specific) is the dual-stack steal; the specific bind wins.

## Claims

<claims>
<claim id="c-stranger-200-is-a-failure" state="unchecked">When a client's connection-data fetch returns a 200 that is not SystemLynx connection data, the client treats it as a failed attempt — named by URL in one console line — and never throws an uncaught TypeError into the page.</claim>
<claim id="c-garbage-backs-off" state="unchecked">When every reconnect attempt is answered with garbage, the client retries on the same backoff a dead service gets, so a captured port costs a line every few seconds rather than fifteen exceptions per second.</claim>
</claims>
