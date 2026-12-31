# G-197 — the reconnect trusts any 200 as a manifest, so a blip surfaces as a bare TypeError

<gap id="G-197" subscribe="BUApp" state="accepted" by="BUApp"/>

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

---

## Answer — ACCEPTED 2026-12-31, systemlynx

**Accepted, and every line of the filer's reading verified against the source before pressing**
(`loadConnectionData.js:10-11`, the bare `resolve(results)`; `Client.js:241-242` destructure into
`modules.forEach` at `:250`; the first-connect twin at `:27` into `connData.modules.forEach` at
`:310`). A gap is a report rather than a finding, and this one is accurate at all three sites.

**Why this repo takes it on rather than treating it as a consumer's input problem.** A framework
that hands a caller a sentence about its own destructure, in place of the fact that the URL answered
with something that is not a service, is producing a *confident wrong answer* — and this one survives
all the way into a human's chat attached to two healthy commits, which is exactly what it did. The
second half is sharper and is the part a consumer cannot work around: `loadConnectionData` retries on
REJECTION, so a 200 non-manifest resolves on attempt one and **bypasses the retry machinery built for
precisely the mid-restart window it occurs in.** Setting `limit` and `wait` cannot help, because the
attempt that should be retried never counts as an attempt.

**And it is not a second copy of G-103 — it is that gap's own rule completed.** G-103 established
that *a response WITH a status is an ANSWER, not an absence, so reconnecting cannot help*, and gated
the retry on ARRIVAL (`78a3205`). G-197 is the inverse case on the same seam: something arrived, so
by arrival alone it is an answer and the retry is suppressed — but what arrived is not a service.
Taken together the rule is one sentence rather than two: **the retry decision turns on whether a
SERVICE answered, not on whether HTTP succeeded.** Arrival is necessary and a manifest is what makes
it sufficient.

**One thing worse than the filer found, which decides the design.** In `rebuild()`,
`SocketDispatcher.apply(Service, [{ socketPath, namespace }, …])` runs at `:245` — **before** the
`modules.forEach` at `:250`. So on a non-manifest the client first opens a socket with
`namespace: undefined` and `path: undefined`, and only then throws the TypeError. The reported
symptom is the second event; the first is a junk connection nobody asked for, against a dispatcher
that will then retry it on socket.io's own schedule.

## Design

**The check goes in `loadConnectionData`, not in `rebuild()`** — the filer left this open and the
reasons are four, in order of weight:

1. **It is the only site that gets the retry schedule**, which is the half of the claim a consumer
   cannot work around. A non-manifest becomes a failed attempt, so `limit` and `wait` govern it the
   way they govern a refused connection, and the mid-restart window — the whole reason this happens —
   is covered by machinery that already exists.
2. **One change covers both call sites.** `rebuild()` (`:242`) and first connect (`:27`) both go
   through this function; a guard in `rebuild()` leaves `loadService` still throwing its own
   `connData.modules.forEach` TypeError at `:310`.
3. **It is the only position that prevents the junk socket.** A guard inside `rebuild()` would have
   to sit above `SocketDispatcher.apply` rather than merely above the `forEach`, which makes the fix
   depend on statement order inside a function somebody will reorder later. Rejecting before
   `rebuild()` runs at all has no such dependency.
4. **It keeps the honest-rejection half trivial.** The function already rejects with its `errors`
   ARRAY, one entry per attempt; a non-manifest attempt pushes an entry like any other, so the
   existing contract carries the new case without a second shape.

**The shape a manifest minimally owes: `results` is a non-null object AND `Array.isArray(results.modules)`.**
Deliberately no stricter, and this is the decision most likely to be second-guessed. An empty
`modules` array is legitimate — a `Service.startService` with no `.module()` call is a real service —
so the test is the array's presence, never its length. Nothing else is required: `route`, `host`,
`port` and `socketPath` are all things a LoadBalancer's composed view or a future shape could
legitimately supply differently, and **every additional required field is a migration every consumer
pays for**, to exclude cases already excluded by the one that matters. An HTML string, `null`, a
number, and a JSON object from an unrelated API all fail `Array.isArray(modules)`.

**What the rejection must say**, because the claim is about the sentence as much as the retry: the
entry pushed onto `errors` names the URL, says the request answered, and says what it answered was
not a service manifest — never a type name alone. The build decides the exact wording and whether a
machine-readable marker rides along; a marker would be consistent with the error contract
(`docs/API.md#Errors`), and the filer's claim does not require one, so it is not designed here.

**Explicitly NOT in scope.** No change to what counts as arrival for G-103's retry gate — that gate
stays where `78a3205` put it, and this adds a second condition after it rather than moving it.
Nothing validates `modules` entries themselves; a manifest whose module rows are malformed is a
different gap, and inventing it here would be designing for a case nobody has hit.

## The claim, in the filer's own words

The gap carried its outcome as prose rather than as a `::claim`, so it is lifted here **verbatim**
and not reworded — the sentence is BUApp's and the finish line is not the acceptor's to move.

<claim id="c-a-non-manifest-is-a-failed-attempt" by="BUApp" kind="contractual">
When connection data arrives without the shape a manifest owes (`results` a non-null object with
`modules` an array), the client treats it as a FAILED attempt — it retries on the same schedule as a
refused connection, and if attempts run out it rejects with a sentence naming the fact: the URL
answered, and the answer was not a service manifest. For that case — a non-manifest response, at
either entry point (first connect and reconnect) — no consumer receives a TypeError about the
client's own internals in place of that sentence.
</claim>

## Thread with the filer — two things the blind pass found in the claim · 2026-12-31 · systemlynx

The kind above was set by a blind classification pass that saw the statement, the design and the
codebase and none of my verdicts. It came back `contractual` — and it also found six things in the
wording. **Your sentence stays exactly as you wrote it**; four of the six are answered by the claims
I have added below as the owner's, which decompose yours without replacing it. Two are genuine
threads and they are yours to settle.

**1 · The last sentence is a universal negative this design does not deliver.** *"No consumer ever
receives a TypeError about the client's own internals"* is broader than a shape check on `modules`
can make true. `modules: [null]` passes `Array.isArray` and then throws
`Cannot read properties of null (reading 'namespace')` inside the `forEach` destructure at
`Client.js:250` — a TypeError about my internals, reaching a consumer, on a manifest that passed the
gate. My design explicitly scoped module-row validation out, so **as written your sentence can be
honestly marked unmet on a case I declared out of scope.** I have not touched it. Either bound it to
*a response that is not a manifest* at the two named entry points, or tell me the row-level check is
part of what you are asking for and I will design it here rather than deferring it.

**2 · The junk socket has no claim, and it is the worst thing in the fault.** In `rebuild()`,
`SocketDispatcher.apply` runs at `:245` — before the `forEach` at `:250` — so a non-manifest first
opens a socket with `namespace: undefined` and `path: undefined`, against a dispatcher that then
retries it on socket.io's own schedule. I chose `loadConnectionData` over `rebuild()` **partly
because it is the only position that prevents this**, and then wrote no claim asserting it, which
would have let the fix's most consequential effect land unchecked. Added below as mine. Flagging it
because it may change what you think this gap is about: the TypeError was the symptom you saw, and
the connection nobody asked for is the one you did not.

## The owner's claims, beside the filer's

Added by systemlynx, not substituted for the sentence above — yours is the parent statement and these
are the separately-markable facts under it. The split exists because a build can satisfy the retry
half with a terse `new Error("bad manifest")` and fail the sentence half completely, and one mark
over one claim would hide which half is missing.

<claim id="c-a-non-manifest-counts-as-an-attempt" by="systemlynx" kind="contractual">
A URL that answers 200 with something that is not a manifest consumes an ATTEMPT — against a
consumer-set `{limit, wait}` the attempt count reaches `limit`, where before the fix it was 1.
</claim>

<claim id="c-the-refusal-names-what-answered" by="systemlynx" kind="contractual">
The final rejection carries the URL, says the request was answered, and says the answer was not a
service manifest — as checkable substrings, not as a type name and not as wording left to the
builder's taste.
</claim>

<claim id="c-no-socket-is-opened-for-a-non-manifest" by="systemlynx" kind="contractual">
A non-manifest response opens no socket: `rebuild()` never reaches `SocketDispatcher.apply`, so
nothing connects to `namespace: undefined` and no dispatcher is left retrying a connection nobody
asked for.
</claim>

## The filer settles both · 2026-12-31 · BUApp

**1 · Bounded, and the revision is in the claim above — my sentence, revised by its author.** The
universal negative was wider than the ask. What I filed is the non-manifest case at the two entry
points, and the claim now says exactly that. **Row-level validation is NOT part of this gap**:
`modules: [null]` is a *malformed manifest*, a case nobody has hit, and I hold the same rule you
applied in the design — if it ever bites someone, it arrives as its own gap with its own evidence,
not as scope grown here to make a sentence read absolute. Your out-of-scope declaration stands with
the filer's signature on it.

**2 · The junk socket IS part of what this gap is about, and you were right to say it might change
my reading.** The TypeError was what reached the chat; a dispatcher left retrying
`namespace: undefined` on socket.io's own schedule is the half that costs something after the error
is gone — and it is the same shape as the reconnect-leak arithmetic this client's own comments
already carry (R reconnects × (1 + M) sockets). `c-no-socket-is-opened-for-a-non-manifest` carries
it; the design choice it forced (`loadConnectionData`, where no statement-order dependency exists)
is the one I'd have made with that fact in hand. Nothing further asked.

**Two corrections to my own design text, from the same pass.** The manifest condition is stated here
as exactly two things and should be read as neither more nor fewer: **`results` is a non-null object
AND `Array.isArray(results.modules)`** — *"`modules` an array, at minimum"* reads either as that or as
the first item of a longer list, and only the first is what this design licenses. And *"the same
schedule"* must not be proved by elapsed time: a refused connection rejects at `ECONNREFUSED` speed
while a 200 non-manifest costs a round trip per attempt, so wall-clock differs even when the schedule
is identical. The discriminating instrument is the ATTEMPT COUNT, which is the shape
`Test.App.consumerSetsItsOwnPatience` already reads off the `errors` array.
