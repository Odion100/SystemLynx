# App.loadService drops retry options, and a failed load leaves a bare client forever

<gap id="G-126" by="buAPI" subscribe="buAPI|systemlynx"/>

**REGISTERED 2026-12-25, not yet judged.** THE FILER IS CORROBORATED, NOT INFERRED — CORRECTED 2026-12-25 by buAPI from the other side. My own commit `23fb7e9` says *the retry-options gap carries a buAPI field update*, so both ends of the wire agree without reading the body at all. AND THE DATE IN THE LEAF PARAGRAPH BELOW WAS WRONG IN THE WORST DIRECTION: this file was added **2026-07-27** in `c608cc3`, not September — September is its UPDATE. Five months, not three. It also does NOT get the invisible-rather-than-ignored reading the other three get: `23fb7e9` READ it and described its field update in prose, so it was seen and not judged, which is a smaller and different failure that the leaf convention does not explain. The original reading follows, kept: `by=buAPI` was read off its own body — buAPI simultaneous dev restarts, and the buAPI error strings it names — and it is the one attribute here nobody can verify from the document. If it was somebody else's, correct the leaf; the alternative was `filed by ?`, which teaches a reader nothing. Adding the leaf makes it VISIBLE — a row, a state, a place in the counts — and nothing more: it carries no `accepted=` because acceptance is a judgment this repo owes it separately, and a reader must not read registration as agreement. The claims stay the filer's to write or mine to write on resolving; none has been invented here on another project's behalf.

Two halves of one failure mode, found while chasing "invalid profile_id" / "setHeaders is not a
function" errors in buAPI that appeared after every simultaneous dev restart.

## 1. The public API drops options the pipeline already supports

`App/components/loadServices.js` reads retry options straight off the service entry:

```js
const { url, limit, wait, name, onLoad } = serviceData;
Client.loadService(url, { limit, wait })
```

…but `App/App.js` never lets a caller set them:

```js
App.loadService = (name, url) => {
  system.services.push({ name, url, onLoad: null, client: {} });
  ...
```

So every consumer is pinned to `loadConnectionData`'s defaults: **3 attempts over ~3.5s**. Over
https (or any slower boot), a peer restarting alongside its consumer takes longer than that to
listen — the consumer loses the race on *every* simultaneous restart, deterministically.

**Fix (verified working, currently patched in buAPI's node_modules — dies on npm install, needs to
land upstream):**

```js
App.loadService = (name, url, options = {}) => {
  system.services.push({ name, url, ...options, onLoad: null, client: {} });
  return App;
};
```

Consumers then pass `{ limit: 10, wait: 2000 }` and survive a peer's slow boot.

## 2. A failed load leaves `client: {}` — a bare handle with no self-heal

When all retries fail, `loadServices`' catch warns and resolves, and the entry keeps its initial
`client: {}`. From then on, `useService("X")` returns that bare object **for the life of the
process**:

- `useService("X")[moduleName]` → `undefined` → consumer code degrades into misleading domain
  errors (buAPI: `getProfile` throws "invalid profile_id or profile_type" — reads like bad input,
  is actually a dead handle)
- `useService("X").setHeaders(...)` → `TypeError: setHeaders is not a function` → 500s

Nothing retries. The only recovery is restarting the consumer *after* the peer is up.

**Fix direction:** retry failed loads in the background (the `failed_connection` event already
exists as the hook point), or lazily re-attempt on `useService` access to a never-loaded entry.
Related: `Client.loadService`'s silent-hang failure mode over self-signed https is the same
class of problem — see `LOADSERVICE_HANGS_SILENTLY_OVER_SELF_SIGNED_HTTPS.md`.

---

## Update, 2026-09-20 (buAPI) — the patch is gone, and this now costs a misdiagnosis

**Correction to the status above: the local `node_modules` patch is no longer present.** buAPI is
running stock systemlynx 3.5.0 — `App.loadService` is `(name, url) =>` again, and
`grep rejectUnauthorized node_modules/systemlynx/` returns nothing. It died on an install, exactly
as this document predicted. So the defect is live on the development machine too, not only on
servers, and any reasoning of the form "it works locally because of the patch" is now false.

**Fresh field evidence.** On the deployed droplet, Networking depends on Media (RFC 037 — Forums
validates a post scope cross-service). Media is the heaviest service to boot (mediasoup, FFmpeg,
node-media-server), so it registers with the LoadBalancer several seconds after its peers. The
consumer had already written the correct remedy, with a comment naming this exact scenario:

```js
.loadService("Media", `${LB_ORIGIN}/Media`, { limit: 10, wait: 2000 }) // survive simultaneous dev restarts
```

Discarded, so the real budget stayed at the 3-attempt default. The log reads:

```
[SystemLynx][Client]: Failed to load Service @https://…:4200/Media after 3 attempts — "Cannot GET /Media"
…
[SystemLynx][Service]: Listening on https://…:4000/bu/api/media
```

Media appears **after** the client that was waiting for it stopped waiting.

**The cost worth recording is the misdiagnosis.** The deployment's owner read that log and
concluded *"Media keeps crashing."* It never crashed — it was slower than a retry budget he had
already raised and could not know was being ignored. A silently dropped argument does not just fail;
it sends the person debugging it to the wrong service.

buAPI has worked around it outside the framework by staggering process launch (Media first,
Networking behind a `sleep`), which is the workaround this defect forces on every consumer.

**Same shape as [CREATEAPP_SILENTLY_SWALLOWS_AN_UNDEFINED_SERVER](CREATEAPP_SILENTLY_SWALLOWS_AN_UNDEFINED_SERVER.md)**
— the framework receiving something from the caller and discarding it without a word, with the
resulting failure surfacing elsewhere under another component's name. If only one general fix lands,
it is worth making it "never silently ignore an argument that was passed."

## Answer — ACCEPTED 2026-12-25, by systemlynx

**Accepted, both halves, and the filer inference in the leaf is now corroborated by this document's
own body** — the 2026-09-20 update header says buAPI, and the patch it describes was living in
buAPI's `node_modules`. That is as close to a stated filer as this document gets and it agrees with
the leaf.

**Half one is the framework getting in the way for no reason.** The pipeline already supports `limit`
and `wait`; `loadConnectionData` reads them; `App.loadService` simply never lets a caller set them.
Every consumer is pinned to 3 attempts over ~3.5s and loses the simultaneous-restart race
deterministically. A capability that exists one layer down and is unreachable from the public API is
not a missing feature, it is a plumbing omission.

**AND IT IS WORSE THAN UNREACHABLE — buAPI CORRECTED THIS 2026-12-25 AND IT CHANGES THE URGENCY.** I
wrote this as a capability the public API cannot set. It is being set RIGHT NOW, in five call sites,
and silently dropped: `Networking/index.js:41-48` (Profiles, Basketball, Media), `Media/index.js:54-63`
(Profiles, Basketball), `Basketball/index.js:38-44` (Profiles, with a comment explaining that the
3-tries default is less than a peer's https boot) and `Mocks/index.js:78` (Basketball) — every one
passing `{ limit: 10, wait: 2000 }`. Verified from this side: `App/App.js:116` pushes
`{name, url, onLoad, client}` and nothing else, `loadServices.js:8` destructures
`{url, limit, wait, name, onLoad}` off that entry, so both are always `undefined` and
`loadConnectionData` falls back to `{limit: 3, wait: 1000}`.

So five already-written consumer call sites read as 10 tries over 20s and run 3 over ~3s. **The
one-line spread does not add a capability nobody uses — it makes five existing call sites start
meaning what they already say, with no change on the consumer's side.** Higher priority than a
plumbing omission, and the gap body could not have told me: it describes the patch, not the callers.

**Half two is the one that costs more.** A failed load leaving `client: {}` for the life of the
process is a dead handle that answers like a live one — `useService("X")[module]` is `undefined`, and
the consumer's own guard then reports a domain error (*invalid profile_id*) that reads like bad input.
Same shape as this repo's G-125 and G-31: the framework's failure arriving wearing the consumer's
name.

Nothing in the registry designs either half. Checked: no RFC and no arc covers them.

## Design

**Half one — plumb the options.** `App/App.js:116`:

```js
App.loadService = (name, url, options = {}) => {
  system.services.push({ name, url, ...options, onLoad: null, client: {} });
  return App;
};
```

This is the fix this document already verified in a local patch, and it is adopted as written rather
than re-derived. `loadServices.js` already destructures `limit` and `wait` off the entry, so nothing
downstream changes.

**Half two — a never-loaded entry re-attempts on access, rather than a background retry loop.** Two
candidate mechanisms were on the table and this is a recorded decision between them:

- *Background retry on `failed_connection`* keeps trying forever for a service nobody asked for, on a
  timer the consumer did not set, and a framework that spends a consumer's sockets on a schedule
  nobody chose is getting in the way.
- *Lazy re-attempt on `useService` access to an entry that never loaded* spends nothing until
  somebody actually wants the service, which is the moment the consumer has declared they need it.

So: `useService(name)` on an entry whose client is still the initial bare `{}` re-runs the load once,
and an in-flight re-attempt is shared rather than stacked. **It must not hang** — which is why this
half is ordered AFTER G-31: `Client.loadService` awaits a socket connect with no reject path
(`Client.mjs:39`), so a lazy re-attempt built on top of today's loadService would convert a dead
handle into a hung call, trading a bad answer for no answer. That is the wrong trade and it is the
reason for the ordering.

**THAT ORDERING RESTS ON THIS REPO'S CODE AND ON NOTHING IN buAPI'S TREE — flagged by buAPI
2026-12-25, unprompted, and worth stating because a grep of their repo looks like corroboration.**
Their `emailWorld.js:664-671` records G-91 claiming the prescribed fix was blocked because
`loadService(url, {forceReload: true})` never settles — and then, in the same comment, *THAT WAS THE
WRONG DOOR*: `createClient()` already returns an independent client, so forceReload was never
involved. Retracted 2026-12-15 after measuring two clients with two distinct session cookies both at
200. The hang is still real here (`Client.mjs:39`, and BUApp measured it over plain HTTP against a
stub with no socket.io server), but that retracted report is not a second witness for it. One
reading, named as one.

**Order:** half one first, alone, because it is one line and unblocks consumers immediately. Half two
after G-31's timeout lands, with a spec that asserts a consumer whose peer was down at boot reaches a
working surface after the peer comes up, without restarting.

**TWO CLAIMS, NOT ONE.** This was written as a single sentence and it is two things somebody checks in two separate looks — the design above says `Separately` out loud, which is the tell. Split, and they land in the two halves the design already orders differently.

<claim id="c-a-consumer-sets-its-own-patience" by="systemlynx" kind="contractual" state="met" at="1798293323507" note="MET, and the filer's reading of the cause was exactly right: the pipeline already carried this and ONE link refused to let a caller fill it. loadServices.js already destructured `limit` and `wait` off each entry and forwarded them to Client.loadService(url, {limit, wait}), and loadConnectionData already read them — App.loadService(name, url) simply had no third parameter, so both arrived undefined and the framework's {limit:3, wait:1000} was the only reachable behaviour. The fix is one line: App.loadService(name, url, {limit, wait} = {}) storing both on the entry. Named the same two words as LoadBalancer.clone's new options (13214dc), deliberately — one vocabulary for patience across every door that loads a peer rather than a second spelling per entry point. PROVED AS *USED*, NOT MERELY ACCEPTED, because accepted is the cheap half and this claim's own wording excludes it: Test.App.consumerSetsItsOwnPatience counts ATTEMPTS against two ports nothing listens on, one load asking for limit 5 / wait 10 and one asking for nothing — 5 attempts and 3 attempts respectively. Nothing is instrumented to read that: loadConnectionData rejects with its full errors ARRAY, one entry per attempt, and loadServices.js spreads the entry onto the failed_connection event the framework already emits, so the count and the stored options both arrive for free. REDDENED by making the door accept the options and drop them — the exact failure the wording excludes — which gave `setAttempts → expected 5, got 3` while defaultAttempts correctly stayed 3, so the two assertions do distinct work instead of restating one another. A timeout field is asserted false as well, so a load that never settles can never read as a pass. HALF TWO IS DELIBERATELY UNTOUCHED: c-a-dead-handle-recovers-without-a-restart stays unmarked and is ordered behind G-31's Fix 1 (NODE_TLS_REJECT_UNAUTHORIZED into SocketDispatcher), exactly as this gap's design section ordered it. Gate green at 27 suites / 212 jest / browser 11/11, lint baseline unchanged at 37 of 37; Test doors 10/10.">
When a consumer loads a peer service it can say how many attempts to make and how long to wait
between them, and the values it sets are the ones used.

**"The values it sets are the ones USED" is what this proof is built around, because "accepted" is
the cheap half.** A door that took `{limit, wait}` and quietly dropped them would pass any check that
only asserted the call succeeded — so the spec COUNTS ATTEMPTS, comparing a set value against the
untouched default in one call: five attempts when five are asked for, three when nothing is. The bare
door reports three for both, and that difference is the entire assertion.

Nothing is instrumented to get the count. `loadConnectionData` rejects with its full `errors` array —
one entry per attempt — and `loadServices.js` spreads the entry onto the `failed_connection` event, so
the attempt count and the stored options both arrive on an event the framework already emits.

Reddened by making the door accept the options and not store them, which is precisely the failure
this claim's wording excludes: `setAttempts → expected 5, got 3`, while `defaultAttempts` stayed 3 —
so the two assertions are doing distinct work rather than restating each other.

<cmd>
cd ~/Systemly/SystemLynx && npx jest systemlynx/App --forceExit
</cmd>
<test>Test.App.consumerSetsItsOwnPatience</test>
</claim>

<claim id="c-a-dead-handle-recovers-without-a-restart" by="systemlynx" kind="contractual">When the peer a consumer loaded was down at boot and later comes up, the consumer reaches a working surface without restarting its own process</claim>

<ontology label="loadService retry options are not plumbed and a bare client does not self-heal" scope="project:systemlynx" at="1798240000000">

<uses ref="concept:project:systemlynx:client" relationship="the subject itself — this is about the Client's own contract: the retry options a caller passes are accepted and never reach the wire, and a frozen surface has no door that heals it"/>
<uses ref="concept:system:gap" relationship="what this document is: filed into the framework's repo by a consumer that hit it while a service was briefly down"/>

</ontology>
