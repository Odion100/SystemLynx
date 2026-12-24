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
- **`system tier` / `project tier`** — the two rungs SystemLynx's concepts are split across; §1.
- **`provenance`** — the two fields that ground a concept: `docs=` (what documents it) and `from=`
  (what decided it).

## The objective

SystemLynx's world in the grammar, as the standard for what a good ontology is — written by the
owner who built the framework, because that owner is the one author who cannot be fooled by his own
model. The reference ontology is the standard-setter, not the first customer.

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

**And the sharper cost is not ignorance of the client — it is two doors that look alike.** buAPI's
G-91 reads *"spec facilitators hand-roll the wire because a second client will not load."* That belief
is false: `createClient()` already returns a client with its own `cachedServices` map, so two calls
are already two independent clients — measured against live Profiles, two distinct session cookies,
both authenticated. What happened is that `forceReload` was reached for instead, which refreshes a
**stale surface** on a client you already have. The confusion cost buAPI an hour and a wrongly-filed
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

### §1 · Two tiers, not one

SystemLynx's concepts split across two rungs of the ladder.

- **`scope=system`** — Service, Module, Client, `loadService`, the wire envelope, version coupling,
  the two-package parity. What **every agent must know exists**. ~7 concepts.
- **`scope=project:systemlynx`** — ServerManager and its six components, the Router chain,
  LoadBalancer and the Tentacle, Dispatcher, MCPServer, HttpClient. What only a **maintainer** needs.
  ~8–10 concepts.

The evidence is where the facts already live, not an argument from first principles: every recorded
SystemLynx convention in the store sits at `system` scope today — the wire-envelope trap, `loadService`
hanging, the client cache, `window.systemlynx` — and `docs/how-we-work/systemlynx.md` is a chapter in
the **system's** handbook, beside `claims.md` and `rfcs.md`. Nobody filed those as project facts.

This is what makes the flagship edge reachable. The ladder defines UP and DOWN only; an agent in
another project referencing a `project:systemlynx` concept is a sibling hop the ladder never defines,
and nothing refuses an undefined direction. At `system`, every project references the concept
**upward**, legally.

### §2 · Location is provenance; scope is authority

The system-tier concepts are authored **in this repo**, carrying `scope=system`. The file's location
and the concept's scope disagree, and that is the design rather than a smell: location says where the
authority to write it lives, scope says who it is for. The store keys on `(id, scope)`, so a
system-scoped concept authored here and the same id authored in the system seed collide loudly — the
guard is mechanical, not a convention anyone has to remember.

### §3 · The root is a table of contents, and there are two of them

Each tier's root concept lists its majors and nothing deeper. The parts carry their own structure one
hop down. A cold agent lands on the **system** root (~7 edges) and meets the framework; a maintainer
lands on the project root. Neither needs an adjacency optimisation at this size.

### §4 · `concept:client` carries the two doors

The flagship concept, and its body is the §"problem" finding rather than the slogan:

> Loads a service by name and hands back every module, methods and events included. **Two doors look
> alike:** `createClient()` returns a NEW independent client — its own cache, its own session;
> `forceReload` refreshes a STALE surface on the client you already have.

`from="RFC-078|buapi:G-91"` — the measurement that priced the rule, and the false belief that proves
the distinction is the thing worth teaching.

### §5 · `concept:version-coupling`, in the words that are already true

> Starting with v2.0.0 SystemLynx delivers server-to-client WebSocket events using Socket.io named
> events and rooms. This is a wire-protocol change, so a service and its clients must be on matching
> major versions. Pairing a v2 service with a v1 client — or the reverse — connects successfully and
> **silently delivers no events**.

### §6 · The two-package parity is a mirror pair, not one concept

`concept:node-client` and `concept:browser-client`, both `is-a → concept:client`, joined by a
`mirrors` relation carrying *"parallel files, not a shared core — a fix in one is not a fix."* Two
concepts that share a name and an API surface and are genuinely distinct.

### §7 · Every deliberately-close pair carries its declared distinction

The framework's names collide on purpose, and four pairs in this ontology are close enough to read as
duplicates of each other. Each one carries an explicit relation saying the closeness is intended, and
the relation is the concept's own statement that a reader is not looking at one thing written twice.

| pair | why they converge | the declared edge |
|---|---|---|
| `node-client` / `browser-client` | same name, same API surface, two packages | `mirrors` — *"parallel files, not a shared core — a fix in one is not a fix"* |
| `server-module` / `client-module` | the hosted object and the client-side proxy of it; each has its own section in `API.md` | `proxied-by` — *"a client module is the local stand-in for a server module: same method names, the call crosses a wire"* |
| `client` / `http-client` | the shared stem is the whole problem — one loads services, one makes requests | `uses` — *"Client sends its calls through an HttpClient; replacing that transport is `createClient(myHttpClient)`, and it is the only supported way in"* |
| `dispatcher` / `socket-dispatcher` | same stem, different layers | `has-part` — *"the socket dispatcher is the Client's socket-facing half; the Dispatcher is the general event surface"* |

An authored edge between two converging concepts is the only thing that distinguishes a deliberate
near-twin from an accident, so a pair left unjoined reads as a duplicate suspect for as long as it
stands.

## Slices, in order

1. **The system tier** (~7 concepts) — the hub a cold agent lands on, and the only slice the flagship
   needs. It ships first because every other project's reference to SystemLynx resolves here.
2. **The project tier** — the maintainer's world. Nothing outside this repo waits on it.
3. **The doc debt `docs=` rests on** — the stale README compatibility table, and any concept whose
   `docs=` names a section that does not exist yet. Last, because the addresses are known once the
   concepts are written and not before.

## What this does NOT add

- **No reasoner.** The agent traverses; `relationship=` is the whole engine.
- **No lateral rule on the ladder.** The two-tier split exists so none is needed.
- **No projected instances.** Classes are authored here; enumeration is the projector's.
- **It does not close the delivery half.** This RFC makes the concepts exist, be correct and be
  findable. Nothing here makes one ARRIVE at an agent about to write HTTP against a service — that is
  the write gate, the built set, and the hook ARC-003 now names as unauthored. If hand-rolling
  continues after this ships, the finding is against delivery, not against these concepts.

<approval ask="Approve RFC-096 — SystemLynx's world as the reference ontology, split across two tiers?">
Approving commits to the two-tier split as the shape of the reference ontology: the consumer-facing
concepts authored in this repo at `scope=system`, the maintainer's world at `scope=project:systemlynx`,
and `concept:client` carrying the two-doors distinction as the flagship rather than the hand-roll
slogan.

The piece most worth rejecting is §1. If SystemLynx's concepts belong wholly at `project:systemlynx`,
then the flagship needs a lateral rule on the ladder that `o15` does not have, and §2's
location-versus-authority split stops being necessary — the whole document changes shape.

A dependency worth naming rather than discovering: this design assumes RFC-085's plural `docs=` and
its new `from=` field, which are that RFC's own most-worth-rejecting piece. If provenance stays
scalar, §4 and §5 lose the ability to cite what decided them and the concepts carry prose where they
should carry a pointer.
</approval>

## Claims

<approval ask="Is this the complete list of claims for RFC-096?">
Pressing this approves the set of claims as the contract — as agreed now, editable later in the open
when the design moves. A behaviour missing from it is one we agreed not to check, so read for what
is NOT here.
</approval>

<approval ask="Is RFC-096 in shape to be read — the document, not the design?">
The work manager's press, and it is on the DOCUMENT: the leaf and its attributes, the glance, the
Terms block, and the ABSENCES — no provenance stamps, no narration, no change log.

Nothing here is a judgement about the design or about the claims; those are the two blocks above.
Pressable from the moment this file exists, so it never sits in series behind either of them.
</approval>
