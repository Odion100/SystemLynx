# G-197 — the reconnect trusts any 200 as a manifest, so a blip surfaces as a bare TypeError

<gap id="G-197" subscribe="BUApp" state="open"/>

**Dropped by BUApp, 2026-12-31**, from a fault that reached a human's chat wearing the wrong
sentence. Two `::commit` record blocks in the BUApp chat reported
`Cannot read properties of undefined (reading 'forEach')` — a message about the CLIENT's own
internals, reported against two perfectly healthy commits, which sent their author diagnosing the
records (clean), the hub's `commitRecord` (clean, 47ms), and the transcript on disk (clean) before
the real site surfaced.

**The mechanism, read from the source:**

`Client/components/loadConnectionData.js` resolves with **whatever the HTTP request returned** —
no shape check:

```js
const results = await httpClient.request({ url });
resolve(results);
```

`Client/Client.js` (`rebuild()`, ~line 241) then destructures and iterates it unguarded:

```js
const { modules, host, port, route, namespace, socketPath } =
  await loadConnectionData(httpClient, connData.serviceUrl);
...
modules.forEach(({ namespace, route, name, connectionData }) => { ... });
```

A service URL that answers **200 with anything that is not a manifest** — the common case being a
dev server's history-fallback `index.html` while the api half restarts, so `results` is an HTML
string — makes `modules` undefined, `rebuild()` throws `TypeError: ... (reading 'forEach')`, and
`resetConnection` hands that TypeError to the retrying call's callback. The in-flight method call
rejects with it, and every consumer error path downstream repeats a sentence about the client's own
destructure instead of the fact: *the service answered, and what it answered was not a service.*

The same hole exists at first connect (`Client.js` ~line 27 → the module-building
`connData.modules.forEach` at ~line 312), reachable whenever `loadService` is pointed at a URL that
200s with a non-manifest body.

**Why it matters beyond wording:** `loadConnectionData` retries only on REJECTED requests. A 200
non-manifest RESOLVES on the first attempt, so the retry/wait machinery — built exactly for the
mid-restart window — is bypassed by the one answer a restarting host behind a static server or
proxy is most likely to give.

**The claim this closes against:** when connection data arrives without the shape a manifest owes
(`modules` an array, at minimum), the client treats it as a FAILED attempt — it retries on the same
schedule as a refused connection, and if attempts run out it rejects with a sentence naming the
fact: the URL answered, and the answer was not a service manifest. No consumer ever receives a
TypeError about the client's own internals in place of that sentence.

**Repro without any restart choreography:** point `loadService` (or a `serviceUrl` reconnect) at
any URL that 200s with HTML — a CRA/Vite dev server root does it — and call any method.

Whether the check lives in `loadConnectionData` (reject-and-retry, which gets the retry schedule
for free) or in `rebuild()` (validate-and-throw-honestly) is the owner's design call; the filer
only holds the outcome above.
