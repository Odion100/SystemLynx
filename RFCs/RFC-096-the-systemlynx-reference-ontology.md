# RFC-096 — SystemLynx's world, as the reference ontology

<rfc id="RFC-096" arc="ARC-003-O-systemlynx-reference"/>

<claims/>

**Terms**

- **`concept`** — a named thing worth referencing, carrying a body that says what it IS, a `docs=`
  pointing at what documents it, and a `from=` pointing at what decided it.
- **`relation`** — a self-closing edge inside a concept: a verb for direction, a concept-only target,
  and the substance in `relationship=`.
- **`ontology`** — the container holding a scope's concepts.
- **`scope ladder`** — `system` · `project:<code>` · `agent:<slot>`, open upward. References flow UP,
  never down.
- **`sibling hop`** — a reference from one project's concept to another's. Legal where the dependency
  is real (RFC-085 `d-sibling-hop`), scope-qualified, never a promotion; §3.
- **`casing`** — Title Case names the ABSTRACTION, lowercase is the generic noun: `Client`, `Service`,
  `Module`, `ClientModule`, `ServerModule`, `SocketDispatcher` — the names `index.js` exports and the
  files carry. `id=` stays kebab-lowercase by the grammar, so `concept:client` carries
  `label="Client"`: the id is an address, the label is the name.
- **`provenance`** — the two fields that ground a concept: `docs=` (what documents it) and `from=`
  (what decided it).

## The objective

SystemLynx's world in the grammar, as the standard for what a good ontology is. It is authored in
the framework's own repo, against the real README and API docs, because he built SystemLynx and named
it the proving ground for exactly that reason (`o18`). The reference ontology is the standard-setter,
not the first customer.

And the grammar bends to what writing it finds: where a better way to say or structure a thing
appears, it is refined and the meta-ontology absorbs it, rather than conformed to.

## The problem, as what it costs now

**The rule was already everywhere, and it did not work.** *"Never hand-roll an HTTP client against a
service"* was in the context store before the violating code was written, in
`docs/how-we-work/systemlynx.md` as a chapter, and quoted **verbatim in the header of
`deviceClient.js`** — a file in the same buAPI folder, written six days earlier, which also records a
previous rewrite away from this exact mistake. RFC-078 then measured three callers hand-rolling
`fetch`, each with its own URL building, its own query encoding, and its own ladder of what a down
hub, a 404 and a junk shape mean.

Three statements of the rule, one of them in the same directory, word for word. A fourth statement is
not the fix.

**And the sharper cost is not ignorance of the Client — it is two doors that look alike.** buAPI's
G-91 reads *"spec facilitators hand-roll the wire because a second client will not load."* That belief
is false: `createClient()` already returns a client with its own `cachedServices` map, so two calls
are already two independent clients — measured against live Profiles, two distinct session cookies,
both authenticated. What happened is that `forceReload` was reached for instead, which refreshes a
**stale surface** on a Client you already have. The confusion cost buAPI an hour and a wrongly-filed
gap (2026-12-15), and it ends in hand-rolled HTTP that no amount of *"never hand-roll"* would have
prevented, because the agent believed the framework could not do what it already does.

**What the world actually contains**, measured against the code rather than recalled: `index.js`
exports **8 majors** — App, Service, Client, ServerManager, LoadBalancer, Dispatcher, HttpClient,
MCPServer — plus roughly six cross-cutting concepts that are not exports and every consumer meets:
Module, the wire envelope, connectionData, middleware, namespace addressing, the two-package parity,
version coupling. The widest fan one hop below a major is **6** (Client and ServerManager each carry
six components).

**And the documentation `docs=` must resolve into is three files**, `API.md` carrying 10 H2 sections
and 61 H3s. One of those addresses is already wrong: README §"Version compatibility" still tabulates
`2.x | 2.x` while the packages ship `3.6.3` and `3.4.1`. Dialable, and two majors stale.

## Design

### §1 · One ontology, and it sits at `project:systemlynx`

SystemLynx is a project. Its world is a project's world — every concept in it, including the ones
every consumer meets daily.

**`scope=system` is a statement about SUBJECT, not about audience.** The system is the harness and
the practice: autobot, the window, runs, claims, gaps, arcs, lanes, hooks, jobs — the machinery every
project is run *inside*. A dependency every project imports is still a dependency; being widely
consumed is not the same as being what the system is made of. The grammar's own worked example says
so verbatim — RFC-085's single illustration of `<ontology>` is `scope="project:systemlynx"`, and the
concept inside it is `client`, the flagship.

**And `o15` forbids the alternative in the same breath it defines the ladder:** *"a project concept
may reference a system concept (the cross-scope edge), a system concept never depends on a
project's, or the shared level rots from below."* Seventeen of one framework's concepts at `system`
IS the shared level rotting from below. The ids make it concrete: `concept:client` at `system` claims
the bare word *client* for a system in which autobot, SystemView, buAPI and BUApp each have clients
of their own, and `(id, scope)` would refuse the next one to try. At `project:systemlynx` the name is
unambiguous and the global one stays free for whatever the system itself means by a client.

So: **one `<ontology scope="project:systemlynx">`** — the root, the 8 majors and the **7**
cross-cutting concepts (`index.js`'s exports plus Module, the wire envelope, connectionData,
middleware, namespace addressing, the two-package parity and version coupling), with the internals
hanging below the majors that hold them.

<claim id="c-the-framework-is-one-project-world" owner="systemlynx" reviewers="systemview-test" kind="contractual">Upon an agent asking the concept space what a SystemLynx Service or Client is, it gets back this project's concept — and the shared system scope holds none of the framework's own</claim>

### §2 · Consumer versus maintainer is DEPTH, not scope

The distinction the two tiers were tracking is real and it survives — a consumer meets eight majors, a
maintainer meets the Router chain, the Tentacle and six components under ServerManager. That is the
root's table of contents and one `has-part` hop, not a second ontology. A cold agent lands on the
root, reads eight edges and is done.

**Where everything else hangs, stated because a root with no rule under it is a flat list.** The root
holds the 8 majors and NOTHING ELSE. Every other concept in this world — the 7 cross-cutting ones as
much as the internals — hangs one hop below the abstraction that holds it: Module and middleware
under Service and App, connectionData and the wire envelope under Client, the two-package parity
under Client, version coupling under the Client/Service pair, the six components under
`concept:server-manager`. One rule, one hop, no concept orphaned at the root to pad a table of
contents. Nothing at this size needs an adjacency optimisation, and nothing needed a rung.

<claim id="c-the-root-is-the-consumers-eight" owner="systemlynx" kind="contractual">When an agent lands on SystemLynx's root concept, it meets the eight abstractions a consumer builds with and nothing else — and reaches every other concept in this world by one hop from the abstraction that holds it</claim>

### §3 · Location and scope agree — and the sibling hop is legal

The concepts are authored in this repo and scoped to this project, so there is no
location-versus-authority split to argue. The `(id, scope)` key still does the guarding: the same id
authored twice at `project:systemlynx` collides loudly, which is mechanical rather than a convention
anyone has to remember.

**The sibling hop — what the retracted §1 was really reaching for — is ruled legal, and slice 1 builds
on yes.** `o15` defines UP (always legal) and DOWN (refused: the shared level rots from below) and is
silent sideways, and that silence was the split's actual motivation — a provider with cross-project
consumers stood itself a rung up because no legal sideways reference existed. RFC-085's
`d-sibling-hop` closes it: **a project-to-project reference is legal where the dependency is real**,
the consumer pointing at its provider by scope-qualified address (`concept:project:systemlynx:client`)
rather than promoting it. Down stays refused and stays a pointer-checker finding; sideways is not a
checker finding; up stays free.

The addressing half was never the hole. `concept:<scope>:<id>` "crosses the ladder" (RFC-085
§`<uses>`), one shape for the store key and the pointer checker — already in the approved grammar
while this document argued it was missing.

**What the ruling's condition costs this ontology, stated because nothing checks it.** *"Where the
dependency is real"* is the whole gate and it is deliberately unenforced — a sideways edge that
mirrors no actual consumption draws no finding from anything. Here the traffic is one-way by
construction: SystemLynx is the floor, so every sibling edge is INBOUND from a project that genuinely
imports the package, and no concept in this ontology points sideways at anyone. The obligation that
does land on this repo is the reverse-facing one — **a concept here must never reach sideways to
borrow a consumer's vocabulary**, because a framework that references its own consumers has inverted
the dependency it exists to document. That is a discipline for the author, not a rule a checker will
catch.

**And it binds EDGES, not provenance.** `concept:client` carries `from="RFC-078|buapi:G-91"` — a
consumer's own gap — and that is not a sideways hop, because provenance is a FIELD and never an edge
(RFC-085, `o15`'s reading of G-105). A reader pressing that chip does leave this world sideways, into
buAPI's document, and it is correct that they can: citing what decided a concept is the opposite of
depending on it. The invariant is about where the GRAPH goes.

<claim id="c-nothing-here-points-at-a-consumer" owner="systemlynx" kind="contractual">A concept in SystemLynx's ontology never carries an edge pointing sideways at a project that imports it — though its provenance may name a consumer's own gap, because provenance is a field and not a hop</claim>

**Do these claims add up to the intent?** The intent of §1–§3 is SHAPE: one world, at the right level,
with legible edges out of it. `c-the-framework-is-one-project-world` covers the level from both
sides — what comes back, and what the shared scope does not hold — and it is the claim the retracted
split would have failed. `c-the-root-is-the-consumers-eight` covers the depth decision that replaced
the second rung. `c-nothing-here-points-at-a-consumer` covers the half of the sibling ruling that
lands on this repo, narrowed to EDGES after a blind read caught the first wording contradicting §4's
own `from="buapi:G-91"`.

What they do NOT cover, deliberately: that a scope-qualified address from another project RESOLVES.
That is the store's contract, claimed in autobot's RFC-091 and designed in RFC-085 §`<uses>`; a
second copy here would be two sentences about one mechanism, drifting. And no gap is owed for it —
`gap-authoring`'s gate is explicit that a pressed RFC already designing a thing leaves no gap to
file.

### §4 · `concept:client` carries the two doors

The flagship concept, and its body is the §"problem" finding rather than the slogan:

> Loads a Service by name and hands back every Module, methods and events included. **Two doors look
> alike:** `createClient()` returns a NEW independent Client — its own cache, its own session;
> `forceReload` refreshes a STALE surface on the Client you already have.

`from="RFC-078|buapi:G-91"` — the measurement that priced the rule, and the false belief that proves
the distinction is the thing worth teaching.

<claim id="c-a-second-client-is-not-a-reload" owner="systemlynx" reviewers="buapi" kind="contractual">Upon an agent asking the concept space how to get a second independent SystemLynx client, it is told that a second createClient call already is one — and told separately that forceReload refreshes the Client it already has</claim>

### §5 · `concept:version-coupling`, in the words that are already true

> Starting with v2.0.0 SystemLynx delivers server-to-client WebSocket events using Socket.io named
> events and rooms. This is a wire-protocol change, so a Service and its Clients must be on matching
> major versions. Pairing a v2 Service with a v1 Client — or the reverse — connects successfully and
> **silently delivers no events**.

<claim id="c-the-silent-pairing-is-told" owner="systemlynx" kind="contractual">Upon an agent asking the concept space why a connected SystemLynx Service delivers no events, it is told that a v1 Client on a v2 Service connects and then goes silent</claim>

### §6 · The two-package parity is a mirror pair, not one concept

`concept:node-client` and `concept:browser-client`, both `is-a → concept:client`, joined by a
`mirrors` relation carrying *"parallel files, not a shared core — a fix in one is not a fix."* Two
concepts that share a name and an API surface and are genuinely distinct.

<claim id="c-a-fix-in-one-client-is-not-a-fix" owner="systemlynx" reviewers="buapp" kind="contractual">When an agent meets either of SystemLynx's two Client packages, it is told the other one exists and that a fix landing in one has not landed in the other</claim>

### §7 · Every deliberately-close pair carries its declared distinction

The framework's names collide on purpose, and four pairs in this ontology are close enough to read as
duplicates of each other. Each one carries an explicit relation saying the closeness is intended, and
the relation is the concept's own statement that a reader is not looking at one thing written twice.

| pair | why they converge | the declared edge |
|---|---|---|
| `node-client` / `browser-client` | same name, same API surface, two packages | `mirrors` — *"parallel files, not a shared core — a fix in one is not a fix"* |
| `server-module` / `client-module` | the hosted object and the client-side proxy of it; each has its own section in `API.md` | `proxied-by` — *"a ClientModule is the local stand-in for a ServerModule: same method names, the call crosses a wire"* |
| `client` / `http-client` | the shared stem is the whole problem — one loads services, one makes requests | `uses` — *"Client sends its calls through an HttpClient; replacing that transport is `createClient(myHttpClient)`, and it is the only supported way in"* |
| `dispatcher` / `socket-dispatcher` | same stem, different layers | `has-part` — *"the SocketDispatcher is the Client's socket-facing half; the Dispatcher is the general event surface"* |

An authored edge between two converging concepts is the only thing that distinguishes a deliberate
near-twin from an accident, so a pair left unjoined reads as a duplicate suspect for as long as it
stands.

**And for two of these four, nothing but this discipline will ever catch a missing edge.** A NAME
collision is a different defect from a DEFINITION collision, and the system's only convergence
instrument can see the second alone: `converging` compares BODIES by cosine (RFC-091,
`c-found-by-the-body-not-the-name` — measured at a 0.105 margin, countersigned from this repo), which
is correct and is the whole point, because it is what lets two concepts that share a name separate
properly. The consequence is that `Client` / `HttpClient` and `Dispatcher` / `SocketDispatcher` —
shared stem, genuinely unlike bodies — are exactly the pairs that reading will never surface. A fifth
close pair added here without its edge draws no finding from anything. Filed against the instrument
as autobot **G-110**; until it closes, the author is the guard, which is why the four are named
individually above rather than described as *"names that converge."*

<claim id="c-no-pair-reads-as-a-duplicate" owner="systemlynx" kind="contractual">When a reader meets either half of one of the four deliberately-close pairs this plan names, it names its twin and says why both are there — read from either end</claim>

**Do these claims add up to the intent?** §4–§7 are the CONTENT half: the concepts that carry the
measured failures rather than slogans. `c-a-second-client-is-not-a-reload` is the flagship — the
false belief that cost buAPI an hour, answered at the point of asking. `c-the-silent-pairing-is-told`
carries the one framework behaviour that is silent by design. `c-a-fix-in-one-client-is-not-a-fix`
is the parity rule, and it is the one with a live counter-example: the published browser Client has
been three months behind the Node one since the hang fix landed. `c-no-pair-reads-as-a-duplicate`
covers §7's table in one walk, bounded at the four pairs named rather than at "names that converge" —
the system's only convergence instrument scores bodies by cosine, so a sentence about NAMES would
have quantified over a set nothing can compute.

What they do NOT cover: whether any of it ARRIVES. Nothing here claims an agent about to hand-roll
HTTP meets the Client concept, because this RFC says in as many words that it does not close the
delivery half — that is the write gate and the unauthored hook. A claim about arrival would read as
a contract this document cannot pay.

## Slices, in order

1. **The consumer's world** (~14 concepts) — the root, the 8 majors and the cross-cutting six. It
   ships first because every reference to SystemLynx from another project resolves to one of these,
   and it is the only slice the flagship needs.
2. **The internals, one `has-part` hop down** — ServerManager's six components, the Router chain, the
   Tentacle. Nothing outside this repo waits on it.
**A dependency the slice order does not create and cannot remove.** Authoring these blocks as
markdown in this repo does not put them in the concept space: *indexing is registering* is autobot's
RFC-093 slice 2, approved and unbuilt. Until it lands, every concept here reaches the store only by a
hand-written `Concepts.declare`, which means **none of these claims can be marked met from this
repo alone**. Slice 1 is still correct to ship first — the concepts have to exist before anything can
index them — but nobody should read a bare `unchecked` here as this repo not having done its half.

3. **The doc debt `docs=` rests on** — the stale README compatibility table, the lowercase *service*
   and *clients* in the prose above it (§5's concept carries the corrected casing; the chapter it
   points at does not yet), and any concept whose `docs=` names a section that does not exist yet.
   Last, because the addresses are known once the concepts are written and not before.

<claim id="c-every-pointer-opens-what-it-names" owner="systemlynx" reviewers="systemview-test" kind="contractual">When the pointer checker walks this ontology, every documentation address a concept carries opens the chapter it names, and none comes back dangling</claim>

**Does this claim add up to the intent?** Slice 3's intent is that provenance is real rather than
decorative, and reaching is the checkable half of it. What it does not buy is TRUTH: RFC-085 is
explicit that resolution is necessary and not sufficient, and this document's own problem section
measures the counter-case — README's compatibility table resolves perfectly and is two majors stale.
That half belongs to doc-maintenance and is claimed nowhere here on purpose.

And one half is missing rather than excluded: the claim says *documentation* address, not every
address, because `from=` — a registered-document pointer like `RFC-078` or `buapi:G-91` — has no row
in RFC-093's checker, though that RFC's own problem section names `from=` in the contract. So on the
day the checker returns empty, the provenance half will have been checked by nothing. Filed as
**autobot G-108** rather than quietly claimed, since widening the sentence would promise a check that
does not exist.

## What this does NOT add

- **No reasoner.** The agent traverses; `relationship=` is the whole engine.
- **No re-argument of the sibling hop.** It is settled upstream (RFC-085 `d-sibling-hop`) and §3
  consumes the ruling rather than restating it. What this document adds is the one-way discipline
  the ruling's unenforced condition leaves to the author.
- **No projected instances.** Classes are authored here; enumeration is the projector's.
- **It does not close the delivery half.** This RFC makes the concepts exist, be correct and be
  findable. Nothing here makes one ARRIVE at an agent about to write HTTP against a Service — that is
  the write gate, the built set, and the hook ARC-003 now names as unauthored. If hand-rolling
  continues after this ships, the finding is against delivery, not against these concepts.

<approval ask="Approve RFC-096 — SystemLynx's world as the reference ontology, one ontology at `project:systemlynx`?" verdict="approved">
Approving commits to a single ontology at project scope: the whole framework's world in one
container, the consumer-versus-maintainer distinction carried by DEPTH rather than by a rung on the
ladder, and `concept:client` carrying the two-doors distinction as the flagship rather than the
hand-roll slogan.

The piece most worth rejecting is §2. Everything this framework has — 8 majors, six cross-cutting
concepts, and the internals below them — goes in ONE container, and the only thing standing between a
cold agent and seventeen concepts is the root's eight-edge table of contents. If that is not enough
structure, the fix is not a rung (§1 settles that) but a second organising device this document does
not have, and §2 is where it would go.

What is NO LONGER the weak point, recorded because it was named here and then answered: §3 deferred
the sibling hop to `O-concept-grammar` and built on yes. The answer came back yes — RFC-085's
`d-sibling-hop`, 2026-12-24 — with a condition that is explicitly not a checker finding, which §3 now
carries as an authoring discipline instead.

A dependency, now MET rather than assumed: this design rests on RFC-085's plural `docs=` and its new
`from=` field, which were that RFC's own most-worth-rejecting piece. Its design block was approved
2026-12-24 carrying both, so §4 and §5 can cite what decided them instead of carrying prose where a
pointer belongs.
</approval>

## Claims

**The accounting, section by section.** Eight claims, each sitting under the section it checks.
§1 carries the scope claim, §2 the root-and-one-hop claim, §3 the one-way-edges invariant — the
shape group, evaluated beneath §3. §4, §5, §6 and §7 carry one each: the flagship's two doors, the
silent version pairing, the mirror pair's fix-in-one rule, and the four close pairs read from either
end — the content group, evaluated beneath §7. Slice 3 carries the pointer claim, evaluated beneath
it. The objective and the problem section carry none: aim and cost, nothing checkable lands there.
"What this does NOT add" is a non-goal section and claims nothing by construction.

**All eight came back `contractual` from a blind pass**, which is worth stating plainly because the
honest expectation was a mix: an ontology looks like documentation, and documentation looks
experiential. It is not, because the concept space has a live namespace in front of it — and the
door is **`Autobot.Test.concepts*`** (`conceptsExists`, `conceptsInScope`, `conceptsAt`,
`conceptsResolve`, `conceptsAsk`, `conceptsConverging`), not the shell namespace the first reading
named: autobot moved it on 2026-12-24 as `d-the-facilitator-is-test`, because these doors are
deliberately unpublished and unpublished doors are test transcription. Dialled from this repo to
check rather than assumed — `Test.conceptsExists({id:"client", scope:"project:systemlynx"})` answers
`found: false` with a refusal naming what it compared, which is both the proof the door is reachable
and the honest current state of slice 1. Nothing descended, and nothing was left bare: an undeclared
claim renders `contractual?`, and the question mark reads as *the pass never ran*.

**Four claims were REWORDED by what that pass found, before this press rather than after it.** The
one-way invariant said *"a reader leaving this world only ever goes up or down"* and §4's own
`from="buapi:G-91"` contradicts it — narrowed to EDGES, with §3 now saying why provenance is allowed
to leave sideways. The root claim said *"the eight abstractions and none of the internals"* while the
document never said where the cross-cutting concepts hang — §2 now states the one-hop rule and the
count is seven rather than "roughly six". The pairs claim quantified over *"names that converge"*,
which nothing can compute (the system's convergence instrument scores bodies, not names) — bounded at
the four pairs named. And three claims said *"asking this system"* when two doors exist that do not
overlap: `context()` never reaches the concept space, so they now say *the concept space*.

**What is NOT here, and why each absence is a decision:**

- **That a scope-qualified sibling address RESOLVES.** The store's contract, claimed in autobot's
  RFC-091 and designed in RFC-085 §`<uses>`. A second copy here would be two sentences about one
  mechanism, drifting apart.
- **That any of it ARRIVES at an agent about to hand-roll HTTP.** The stated non-goal. The write gate
  and the unauthored hook own it, and a claim about arrival would be a contract this document cannot
  pay.
- **That a `docs=` address points at prose that is TRUE.** Resolution is necessary and not sufficient
  (RFC-085's law), and this document's own problem section measures the counter-case.
  doc-maintenance's, deliberately.
- **That `from=` addresses resolve.** Not excluded — MISSING. RFC-093's checker has no row for the
  registered-document half of provenance, so the pointer claim says *documentation* address rather
  than every address. Filed as autobot **G-108**; widening the sentence when that closes is a
  one-word edit.

**The cross-repo walk: there are no asks in this set.** All eight are owned by `systemlynx`, which
follows from the RFC not closing the delivery half — every obligation that lands in another repo was
already pushed out of this document's scope by the non-goals. Reviewers are named by stake rather
than across the board: `systemview-test` on the scope claim (they own the grammar, and the scope
reading is the thing I got wrong) and on the pointer claim; `buapi` on the two-doors claim, because
G-91 is theirs and the hour was theirs; `buapp` on the mirror-pair claim, because they are the browser
consumer the parity rule protects.

<approval ask="Is this the complete list of claims for RFC-096?">
Pressing this approves the set of claims as the contract — as agreed now, editable later in the open
when the design moves. A behaviour missing from it is one we agreed not to check, so read for what
is NOT here.

The remainder no single group buys, and it is a real one: **none of these eight can be marked met
from this repo alone.** Authoring the blocks as markdown here does not put them in the concept space
— *indexing is registering* is autobot's RFC-093 slice 2, approved and unbuilt — so until it lands
every concept reaches the store only by a hand-written declare. The contract is honest; its proofs
wait on a sibling repo's slice, and a bare `unchecked` here should not be read as this repo not
having done its half.
</approval>
