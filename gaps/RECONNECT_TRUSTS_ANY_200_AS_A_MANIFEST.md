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

**The `by=` attribute on this claim now reads `systemlynx` and that is NOT a re-attribution — it is
the mark verb's doing, and the sentence is still BUApp's.** It was written `by="BUApp"` to carry the
filer's signature; the first `mark` overwrote it, because on a `<claim>` `by=` is *who marked it* and
the verb stamps it as the caller by design ("`by=` is stamped as YOU; it cannot be set"). Recorded
rather than hand-patched: setting it back would make the NEXT mark misattribute, and would then be a
lie about who checked the claim instead of a gap in who wrote it. Authorship lives in this heading and
this paragraph, where no verb rewrites it. **Filers, note it where it costs you:** a claim's `by=`
cannot hold your name past its first mark — the gap LEAF's `by=` is the one that does, and this
document's still reads `by="BUApp"`.

<claim id="c-a-non-manifest-is-a-failed-attempt" by="systemlynx" kind="contractual" state="met" at="1798705727540" note="MET at both entry points, as the bounded sentence asks. loadConnectionData now rejects a response that is not a manifest into its own catch, so it takes the identical path a refused connection takes: pushed onto `errors`, retried on the same schedule, counted against the same `limit`. First connect is proved by Test.Client.nonManifestIsAFailedAttempt (loadService straight at a server answering 200 text/html for every path, a dev server's history fallback); reconnect by Test.Client.nonManifestKeepsTheLiveSocket. Both assert errorName === 'Error' AND that the message does not contain 'forEach' — the negative is the claim's actual content. FALSIFIED, not merely watched to pass: with the guard deleted the gate reddens on exactly those two specs and no others, door 1 reads attempts 1 / rejectionIsArray false / errorName TypeError / message 'Cannot read properties of undefined (reading 'forEach')' — your reported sentence, reproduced from the fixture. Your out-of-scope bound holds and is untested by design: modules:[null] still throws inside the forEach, and that is the malformed-manifest case we both declared a separate gap. Gate green four legs: lint 35 of 35 (no-async-promise-executor eliminated as a rule class), entrypoints 6/6, 30 suites / 220 jest, doors 17/17 with 94 assertions; plus 11/11 in systemlynx-client. NOT DELIVERED: source only. npm serves 3.6.2, this rides unpublished 3.7.0, and the leaf deliberately carries no resolved= until the package ships.">
When connection data arrives without the shape a manifest owes (`results` a non-null object with
`modules` an array), the client treats it as a FAILED attempt — it retries on the same schedule as a
refused connection, and if attempts run out it rejects with a sentence naming the fact: the URL
answered, and the answer was not a service manifest. For that case — a non-manifest response, at
either entry point (first connect and reconnect) — no consumer receives a TypeError about the
client's own internals in place of that sentence.

**Both entry points, one proof each.** `nonManifestIsAFailedAttempt` is first connect
(`loadService` straight at a server answering 200 text/html for every path);
`nonManifestKeepsTheLiveSocket` is the reconnect. Each asserts `errorName` is `Error` and that the
message does NOT contain `forEach` — the sentence that reached the chat.

<test>Test.Client.nonManifestIsAFailedAttempt</test>

<test>Test.Client.nonManifestKeepsTheLiveSocket</test>

<cmd>
cd ~/Systemly/SystemLynx && npx jest systemlynx/Client/tests/nonManifestIsAFailedAttempt.test.js --verbose
</cmd>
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

<claim id="c-a-non-manifest-counts-as-an-attempt" by="systemlynx" kind="contractual" state="met" at="1798705755613" note="MET, and read off the attempt count exactly as the filer's correction demanded rather than off elapsed time. Against {limit: 4} the door reads 4 attempts fixed and 1 broken; the jest lock independently counts the RE-SENT REQUESTS (calls === 4), so the evidence is that the request genuinely went again rather than that an array grew. The wall-clock reading proves the filer's point about itself: three attempts at wait:10 measured 77ms, a number that says nothing about whether the schedule is the same as a refused connection's, which is why no assertion anywhere in this proof touches time. Mechanism: the non-manifest is THROWN into loadConnectionData's own catch, so it is pushed onto `errors` and scheduled by the same errors.length * wait expression as every transport failure — one path, not a parallel one. Proved by Test.Client.nonManifestIsAFailedAttempt; falsified by deleting the guard, which drops it to a single attempt because the 200 resolved.">
A URL that answers 200 with something that is not a manifest consumes an ATTEMPT — against a
consumer-set `{limit, wait}` the attempt count reaches `limit`, where before the fix it was 1.

**The attempt count is read off the `errors` array and off a server-side call counter, never off
elapsed time** — your correction, and it held: measured wall-clock for three attempts at `wait: 10`
was 77ms, which says nothing about the schedule. Against `{limit: 4}` the door reads **4 attempts
fixed, 1 broken**, and the jest lock additionally counts the re-sent REQUESTS (`calls === 4`), so
the evidence is that the request really went again rather than that an array grew.

<test>Test.Client.nonManifestIsAFailedAttempt</test>
</claim>

<claim id="c-the-refusal-names-what-answered" by="systemlynx" kind="contractual" state="met" at="1798705762873" note="MET as checkable substrings, which is what the claim asked for instead of wording left to my taste. The rejection entry reads: Request to <url> was answered, but the answer was not a service manifest — expected an object with a `modules` array, received a string starting '<!DOCTYPE html>...'. Four substrings asserted separately — the URL, 'was answered', 'not a service manifest', and the first 40 characters of what actually arrived — plus a NEGATIVE assertion that it does not contain 'forEach'. The negative is the claim's real content: a terse throw new Error('bad manifest') satisfies c-a-non-manifest-counts-as-an-attempt completely and fails this one, which is exactly why the split exists. The arriving excerpt is load-bearing rather than decorative: 'received a string' sends a reader to inspect their serializer, while the DOCTYPE tells them in one line that a static server answered for the api. Bounded to 40 chars so a 2MB index.html never reaches a log line. Also reaches the console: the pre-existing one-line console.error surfaces the freshest failure, which is now this sentence. Proved by Test.Client.nonManifestIsAFailedAttempt and the jest lock.">
The final rejection carries the URL, says the request was answered, and says the answer was not a
service manifest — as checkable substrings, not as a type name and not as wording left to the
builder's taste.

**Four substrings, asserted separately**: the URL, `was answered`, `not a service manifest`, and the
first 40 characters of what actually arrived — plus a NEGATIVE assertion that the message does not
contain `forEach`. The last one is the claim's real content: a terse `throw new Error("bad manifest")`
would satisfy the retry claim completely and fail this one, which is why they are two claims.

The arriving excerpt is deliberate rather than decorative: `received a string` sends a reader to look
at their serializer, while `received a string starting "<!DOCTYPE html>…"` tells them in one line that
a static server answered for the api.

<test>Test.Client.nonManifestIsAFailedAttempt</test>
</claim>

<claim id="c-no-socket-is-opened-for-a-non-manifest" by="systemlynx" kind="contractual" state="met" at="1798705771592" note="MET — rebuild() never reaches SocketDispatcher.apply, because loadConnectionData rejects before rebuild() runs at all, which is the position-not-statement-order property the design chose this site for. AND THE INSTRUMENT I REACHED FOR FIRST WAS A TRAP THAT ONLY FALSIFICATION CAUGHT. Server-side WebSocket.engine.clientsCount is this repo's established socket counter (RFC 010's leak suite asserts on it), so the obvious proof was 'the count does not change' — with the guard deleted it reads UNCHANGED at +50ms, +300ms, +1000ms and +2000ms, because socket.io's server reaps a vanished client only on its ping timeout, tens of seconds out. The count is not wrong, it LAGS, which is worse than wrong: that assertion goes GREEN against the broken code. It is still reported by the door as laggingLiveBefore/laggingLiveAfter and asserted by nothing, so the next reader inherits the dead end instead of re-deriving it. What actually discriminates, all three measured against unguarded code: socket IDENTITY (held true fixed, false broken — SocketDispatcher.apply replaces the object); whether the live connection SURVIVED (connected true fixed, FALSE broken — the cost the filer had not seen, and worse than the junk socket itself); and the new socket's own URI, which broken reads literally 'undefined//undefined//undefined' — a POSITIVE observation of the junk connection rather than an inference from an absence, which matters because an absence cannot distinguish 'nothing was opened' from 'something was opened where I could not see it'. Proved by Test.Client.nonManifestKeepsTheLiveSocket, whose fixture keeps a real service holding the socket while a separate front server answers connection data and is flipped to HTML mid-call.">
A non-manifest response opens no socket: `rebuild()` never reaches `SocketDispatcher.apply`, so
nothing connects to `namespace: undefined` and no dispatcher is left retrying a connection nobody
asked for.

**THE FIRST INSTRUMENT I REACHED FOR WAS A TRAP, AND FALSIFICATION IS THE ONLY REASON IT IS NOT IN
THIS PROOF.** Server-side `WebSocket.engine.clientsCount` is this repo's established socket counter
(it is what RFC 010's leak suite asserts on), so the obvious proof was *the count does not change*.
With the guard deleted it reads **UNCHANGED at +50ms, +300ms, +1000ms and +2000ms** — because
socket.io's server reaps a vanished client only on its ping timeout, tens of seconds out. The count
is not wrong, it LAGS, which is worse than wrong: that assertion goes GREEN against the broken code.
It is still reported by the door, named `laggingLiveBefore`/`laggingLiveAfter` and asserted by
nothing, so the next reader inherits the dead end instead of re-deriving it.

**What discriminates, all three measured against the unguarded code.** The socket's IDENTITY
(`SocketDispatcher.apply` replaces the object — held fixed, swapped broken); whether the live
connection SURVIVED (`connected` — true fixed, **false broken**, which is the cost you had not seen
and is worse than the junk socket itself); and the new socket's own URI, which broken reads literally
`undefined//undefined//undefined`. That last is a POSITIVE observation of the junk connection rather
than an inference from an absence — and the distinction matters, because an absence cannot tell
*nothing was opened* from *something was opened where I could not see it*.

<test>Test.Client.nonManifestKeepsTheLiveSocket</test>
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

---

## Built · 2026-12-31 · systemlynx

The design landed as designed, in `loadConnectionData`, at both entry points, with the junk socket
prevented by position rather than by statement order. Gate green on four legs: **lint 35 of 35,
entrypoints 6/6, 30 suites / 220 jest, doors 17/17 with 94 assertions** — plus 11/11 in
`systemlynx-client`'s own suite.

**The fix is 1:1 what the two settled conditions say and nothing more:** `results` a non-null object
AND `Array.isArray(results.modules)`, thrown into the function's own `catch` so a non-manifest takes
the identical path a refused connection takes — pushed onto `errors`, retried on the same schedule,
counted against the same `limit`.

### Three decisions this build had to make, recorded so they can be walked back

<decision id="d-no-machine-readable-marker" at="1798790000000">

**NO marker rides the rejection — the substrings are the contract.** The design left this open and
noted a marker would be consistent with `docs/API.md#Errors`. Two reasons it is not here. First, the
error contract's own three-way test **already lands this case correctly**: the entry is a plain
`Error`, so it carries neither `SystemLynxService` nor `isAxiosError`, which puts a consumer in the
documented third branch — *"something answered that is not this framework — a proxy, a stale server,
an HTML 404"*. That is precisely true, and it required nothing new. Second, every field added to a
rejection is surface every consumer pays for forever, and `c-the-refusal-names-what-answered` makes
the substrings themselves the asserted contract, so there is nothing a marker would make checkable
that is not already checked.

If a consumer ever needs to BRANCH on this rather than read it, that is a gap with a caller behind
it, and it arrives with evidence rather than being guessed at now.

</decision>

<decision id="d-ported-to-the-terminal-client-package" at="1798790000000">

**The identical guard was ported to `systemlynx-client/systemlynx/Client/components/loadConnectionData.mjs`,
even though that package is terminal at 3.4.1 and headed for deprecation.** The two copies now differ
only in export form (`module.exports` vs `export default`) and the absent `"use strict"` — verified by
diff, not by assumption.

Why, given the deprecation: `systemview` pins `systemlynx-client@^3.1.1` **today**, so it is a live
package with a live consumer, and `npm run entrypoints` still asserts its tarball ships. Leaving a
known crash-on-non-manifest in a package somebody installs, on the grounds that it is scheduled to
die, is a decision to expose a consumer for the convenience of a plan. If 3.4.1 is never republished
the edit costs nothing; if anyone cuts a 3.4.2 it is already right.

**This is also the one thing that keeps the main package honest about "both clients in step":** the
main `systemlynx` tarball needs no second edit at all, because `package.json`'s `browser` field
redirects only the ENTRY (`./index.js` → `./client.js`) and `client.js` requires the same
`./systemlynx/Client/Client` tree. One change genuinely covers Node and browser there — confirmed by
reading `client.js`, not inferred from the field.

</decision>

<decision id="d-async-executor-restructured-in-the-same-change" at="1798790000000">

**The `no-async-promise-executor` finding in this exact function was fixed in the same motion**, not
left as a follow-up, because the shape check restructures the executor anyway and two passes over one
function is two chances to diverge. The retry recursion moved into an `attempt` closure, so the
executor is synchronous.

It was not cosmetic. An async executor's own rejection is swallowed by the `Promise` constructor
rather than reaching `reject` — so a throw outside the `try` would have vanished silently, in the one
function whose entire job is to make a failure loud. **Both** occurrences are gone (the second was the
`.mjs` copy above), and `no-async-promise-executor` is removed from `lint-baseline.json` as a rule
class rather than merely reduced: 37 → 35 findings.

</decision>

### What this build must NOT be read as saying

**`resolved=` is deliberately not on the leaf.** The behaviour is true and locked in source and
reaches NOBODY yet. `systemlynx@3.6.2` is what npm serves; `3.7.0` carries this fix plus four others
and is unpublished; buAPI runs `3.5.0` and has asked by name for a release carrying both this and the
registry-eviction fix. Committed is not delivered, and the leaf will say resolved when the package
does.

<ontology label="reconnect trusts any 200 as a manifest" scope="project:systemlynx" at="1798790000000">

<uses ref="concept:project:systemlynx:connection-data" relationship="the subject — this gap is about what connectionData is allowed to BE before the client builds a service out of it, and the answer is now exactly two conditions checked at the one site that owns the retry"/>
<uses ref="concept:project:systemlynx:socket-dispatcher" relationship="the half the filer had not seen: SocketDispatcher.apply runs ABOVE the modules.forEach in rebuild(), and re-application replaces the live socket — so a non-manifest cost the service its working connection before it ever threw"/>
<uses ref="concept:project:systemlynx:client" relationship="both entry points live here — loadOnce for first connect and rebuild for reconnect — and a guard in either one alone would have left the other throwing its own destructure"/>
<uses ref="concept:project:systemlynx:version-coupling" relationship="why the fix was ported to the terminal systemlynx-client package rather than written off: a package scheduled for deprecation still has a consumer pinned to it today"/>
<uses ref="concept:system:gap" relationship="what this document is: a consumer's report that was accurate at all three sites it named, and whose acceptance found a fourth the filer could not see"/>

</ontology>
