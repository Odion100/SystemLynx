# ARC-003-O-systemlynx-reference: the ontology answers, and three claim statements stop lying

<report id="ARC-003-O-systemlynx-reference: the ontology answers, and three claim statements stop lying" as="account" retain="7d"/>

A job firing with no arc named, so §2's state read: one arc, ARC-003 in systemview-test, objective
`O-systemlynx-reference` already at `doing` with a plan. §3.4 hands a planned objective to
`rfc-execution`, which was open at 11/18 carrying a blind read's findings. This is what came of
driving it.

## Where it stands now

| | |
|---|---|
| `O-systemlynx-reference` | **still `doing`, unmoved on purpose** — slices 2 and 3 are unbuilt and there is no divergence to record, so the block is already true |
| slice 1 | built, 20 concepts / 45 relations, parser-clean |
| the corpus | **indexed** — it was five weeks stale and the ontology was in no corpus at all |
| the claims | three statements amended, one note replaced, three met claims' proofs recovered |
| `commitLinks` | **does not agree, and the reason is a label I chose** — below |

## The fault he reported, and it was one break

Three claims read *"marked met with no proof embedded."* Each had its `<cmd>` correctly inside its
own fold, so reading the claims said nothing. **Two sentences of prose named the grammar's ontology
tag in angle brackets inside backticks**, and the parser read them as block openers that never close
— so every proof after line 79 was swallowed and everything before it was untouched. De-bracketed;
the document is now tag-balanced, checked by walking every open and close outside fenced regions.

<commit sha="93a53ad"/>

## Three claim statements the notes already knew were wrong

The worst shape a contract can be in: the mark's note tells the truth and the sentence somebody is
held to does not.

- `c-the-framework-is-one-project-world` was satisfied **vacuously** — *"the shared system scope holds
  none of the framework's own"* is equally true of a disciplined ladder and an empty store, and the
  store is empty.
- `c-the-root-is-the-consumers-eight` was wrong twice. `ServerManager` and `Dispatcher` are root
  children and are not what a consumer builds with — they are the two with no documentation at all.
  And its *"one hop"* half is now simply **false**: `reserved-argument-names` sits at depth 3,
  measured by walking the graph. **My own addition this sitting broke it.**
- `c-a-fix-in-one-client-is-not-a-fix` asked a static document to report live state.

**The depth bound was dropped rather than defended** — keeping *"one hop"* true meant hanging a
Module-level rule off `client` to protect a sentence. That is the call to walk back if it is wrong.

<commit sha="b9a10b8"/>

## The ontology answers now, and the first query exposes the next problem

The `systemlynx` corpus had not been indexed since **2026-11-20**. Re-indexed: 21 new chunks.

> *"Why would a connected SystemLynx Service deliver no events at all while its methods still answer?"*
> → `docs/ONTOLOGY.md (12/14)` at **0.77**

The right answer — in a chunk holding `version-coupling` **and** `node-client` together, labelled with
nothing but the document title. **Not filed as a gap:** autobot's RFC-093 already designs span-aligned
cutting, and a gap behind a pressed design is a second copy of a settled decision. The open question
went to its owner: this file *is* an ontology rather than a document carrying a stanza at its foot,
and RFC-093's alignment is written as reading a stanza.

<commit sha="e2088d0"/>

## What I could not verify, and one thing that does not agree

- **`commitLinks` reports 7 crossed and 16 one-way, all mine.** A trailer names what *commissioned*
  the work; for a commit executing this plan that is **RFC-096**, not the objective. Corrected
  forward; **not chased backward** — the trailers are in pushed history, and the output's own remedy
  would put sixteen records of one member's work into another project's arc document. Claiming a
  clean handover here would be claiming something one tool call contradicts.
- **I did not look at the render.** My countersignature on RFC-085's `c-the-conformance-case` took the
  rung *upstream* of drawing — `lostBlocks` = 0, `parse()` = 1 ontology / 20 concepts / 45 relations,
  agreeing with my own checker's independent count. That claim was certified when the document had
  **19** concepts and **44** relations; two blocks landed after, and nothing of mine rendered them.
- **The conformance question is not a settled yes.** The meta-ontology ships five lateral verbs; this
  ontology coins three it does not — `mirrors`, `proxies`, `proxied-by` — and they were never added
  there.

<commit sha="057a119"/>

## Next

Slices 2 and 3 — the internals one hop down, and the doc debt, whose real content is that
`ServerManager`, `Dispatcher` and now `reserved-argument-names` have **no documentation at all**.
