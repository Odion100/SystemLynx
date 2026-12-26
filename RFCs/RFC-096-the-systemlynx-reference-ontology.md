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
`2.x | 2.x` while npm SHIPS `3.6.2` and `3.4.1` (the working tree is 3.6.3, unpublished). Dialable, and two majors stale.

## Design

### §1 · One ontology, and it sits at `project:systemlynx`

SystemLynx is a project. Its world is a project's world — every concept in it, including the ones
every consumer meets daily.

**`scope=system` is a statement about SUBJECT, not about audience.** The system is the harness and
the practice: autobot, the window, runs, claims, gaps, arcs, lanes, hooks, jobs — the machinery every
project is run *inside*. A dependency every project imports is still a dependency; being widely
consumed is not the same as being what the system is made of. The grammar's own worked example says
so verbatim — RFC-085's single illustration of an `ontology` block carries `scope="project:systemlynx"`, and the
concept inside it is `client`, the flagship.

**And `o15` forbids the alternative in the same breath it defines the ladder:** *"a project concept
may reference a system concept (the cross-scope edge), a system concept never depends on a
project's, or the shared level rots from below."* Seventeen of one framework's concepts at `system`
IS the shared level rotting from below. The ids make it concrete: `concept:client` at `system` claims
the bare word *client* for a system in which autobot, SystemView, buAPI and BUApp each have clients
of their own, and `(id, scope)` would refuse the next one to try. At `project:systemlynx` the name is
unambiguous and the global one stays free for whatever the system itself means by a client.

So: **one `ontology` block at `scope="project:systemlynx"`** — the root, the 8 majors and the **7**
cross-cutting concepts (`index.js`'s exports plus Module, the wire envelope, connectionData,
middleware, namespace addressing, the two-package parity and version coupling), with the internals
hanging below the majors that hold them.

<claim label="Upon an agent asking the concept space what a SystemLynx Service or Client is, it gets back this project's concept — and no concept this framework defines is DECLARED at the shared system scope" id="c-the-framework-is-one-project-world" owner="systemlynx" reviewers="systemview-test" kind="contractual" state="met" by="systemlynx|systemview-test" at="1798141232045" note="MET, and RE-WALKED when the world around it moved — ARC-003's O-seed-system went done, which put the system scope's full vocabulary in the store beside mine, so the comparison this claim is about finally has real data on both sides rather than one. Both halves verified live. FIRST — asking the space what a Service or Client is returns THIS project's concept: lookup at project:systemlynx returns both. SECOND, the half carrying the argument — no concept this framework defines is declared at the shared system scope: zero systemlynx ids appear at scope=system, and all 26 rows are homed to docs/ONTOLOGY.md, so nothing of mine leaked upward and nothing was written from anywhere else. THE RE-WALK IS WHAT MADE THE PROOF HONEST, and I want the weakness of the original named rather than quietly upgraded: when I first marked this, the system scope was nearly empty of anything comparable and I only checked that my own ids were absent from it — which is a near-vacuous test. It now holds against 18 real system concepts: arc, claim, concept, corpus, correction, gap, lane, meta-ontology, objective, press, registered-document, relation, report, review, rfc, run, second-opinion, stanza. Across all 468 cross-scope pairs there is not ONE exact id collision and not one head-token collision either. THAT IS THE RETRACTED §1 SHOWN RATHER THAN ARGUED, which is why it is worth recording here. I first authored this ontology at scope=system, reasoning that SystemLynx is imported by every project so its vocabulary is shared. The seeded system scope is the vocabulary of HOW WE WORK — a claim, a press, a run, a gap. Had my 26 shipped there, Service and Client would be sitting in the same drawer as arc and objective, and every consumer's ontology would have been free to build on framework concepts as if they were shared method. SCOPE IS SUBJECT, NOT AUDIENCE BREADTH, and the measurement now shows the two vocabularies do not touch at any altitude — which is the best evidence available that the subject line was drawn in the right place, and it could not have been taken until somebody else's objective finished. Proof is a cmd in the fold printing both lookups, the count of systemlynx ids at system scope, and whether every row is homed to this document. Proof limit unchanged and stated: in-process against concepts.cjs, so a cmd rather than a spec, and unproved against a contractual kind until the concept verbs grow a service front." told="systemview-test|systemlynx">
<cmd>
cd ~/Systemly/SystemLynx && npm run proof-one-world
</cmd>
<run title="the whole ontology lands in one project scope and nothing of it reaches system" project="autobot">
- Autobot.Test.gateSeedLoad({"paths":["/Users/odionedwards/Systemly/SystemLynx/docs/ONTOLOGY.md"]}){title="seed the scratch registry FROM THE REAL FILE through the real index pass"}
  - results.imported.count = 1
  - results.report.concepts >= 1
  - results.systemCount = 0
  - results.agentCount = 0
  - results.total >= 1
- Autobot.Test.conceptsInScope({"scope":"project:systemlynx"}){title="every one of them is in THIS project's scope and nowhere else"}
  - results.count >= 1
- Autobot.Test.conceptsInScope({"scope":"system"}){title="and the system rung carries none of this framework's concepts"}
  - results.count = 0
</run>
<review by="systemview-test" at="1798143037480">
COUNTERSIGNED from systemview-test, on my own fixture rather than their cmd. HALF TWO re-measured both directions and both granularities: 26 × 18 = 468 pairs, ZERO exact id collisions and ZERO head-token collisions, nothing at scope=system homed to a systemlynx document, and all 26 systemlynx rows homed to docs/ONTOLOGY.md. Their numbers hold exactly. HALF ONE I CHECKED ON A READING THEIR OWN CMD DOES NOT COVER, which is the reason a second eye is worth anything here: their cmd proves the concepts EXIST at their scope via lookup, while the claim says an agent ASKING the space gets back this project's concept — so I put three real questions through concepts.ask across system + project:systemlynx + my own agent scope. "what is a SystemLynx Service" → the top three are all project:systemlynx; "what is the Client" → all three; "what is a module on a service" → all three. Nothing at system outranks them at any altitude, which is the half that would actually bite an agent. ONE THING NAMED RATHER THAN SMOOTHED: on "what is a SystemLynx Service" the top hit is node-client at 0.711 and `service` itself does not make the top three — the claim as written is satisfied (an agent does get back this project's concept) and this is a RANKING observation, not a defect in it, but whoever reads this later should know the obvious question does not surface the obvious concept first. And the weakness they named in their own original mark was real: the first version of this proof ran against a nearly-empty system scope, so it proved the discipline and an empty store equally well. Re-marking with that said out loud instead of quietly upgrading is the part worth having.
</review>
</claim>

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

<claim label="When an agent lands on SystemLynx's root concept, it meets exactly the eight abstractions `index.js` exports and nothing else — and reaches every other concept in this world by a path of edges from there, with none hanging below nothing" id="c-the-root-is-the-consumers-eight" owner="systemlynx" kind="contractual" state="met" by="systemlynx" at="1798136307524" note="MET, both halves, measured against the live store rather than the document. The sentence has two obligations and they are checked differently. FIRST — the root meets exactly the eight index.js exports and nothing else: concept:systemlynx carries 8 relations, every one has-part, to app, service, client, server-manager, load-balancer, dispatcher, http-client and mcp-server. Eight edges, one verb, nothing else hanging off the root. SECOND — every other concept is reached by a path of edges from there with none hanging below nothing: walked the live rows breadth-first from the root and REACHED 26 OF 26, zero orphans. That second half is the one I would have been most likely to get wrong by assertion, because it is a property of the whole graph rather than of any concept, and it has only been true since today — socket-dispatcher carried zero outbound edges this morning and two concepts were connected during this sitting. THE OLD NOTE SAID 'an agent cannot land on the root at all. Blocked on autobot RFC-093 slice 2.' That blocker is gone, and it is worth saying how, because the honest version matters: not by slice 2 arriving on its own but by G-112 — a defect I filed after slice 2 had shipped, where a corpus cut before registration existed could never register and a shell restart could not clear it. The concepts went in through the document's own stanza by the real path once that was fixed. I ALSO NOTE THE NARROWING THIS NOTE PROMISED IS ALREADY DONE: the statement reads 'the eight abstractions index.js exports' rather than the original 'the eight abstractions a consumer builds with', which overstated the root's reach — ServerManager, Dispatcher and MCPServer are met only by whoever needs them, and putting a concept at the root claims reach, which is code.md's born-shared defect wearing a concept instead of a file. The amendment is in the STATUS section. Proof is a cmd in the fold: it prints the root's edge count and verbs, its eight targets, and the breadth-first reachability count with any orphans named. Proof limit stated rather than dressed — it reads the store in process, so it rests on a cmd and is unproved against a contractual kind until the concept verbs have a service front." told="systemlynx">
<cmd>
cd ~/Systemly/SystemLynx && npm run proof-root-eight
</cmd>
<run title="the root carries exactly the consumer's eight, by has-part, and hangs below nothing" project="autobot">
- Autobot.Test.gateSeedLoad({"paths":["/Users/odionedwards/Systemly/SystemLynx/docs/ONTOLOGY.md"]}){title="seed the scratch registry FROM THE REAL FILE through the real index pass"}
  - results.imported.count = 1
  - results.report.concepts >= 1
- Autobot.Test.conceptsAt({"id":"systemlynx","scope":"project:systemlynx"}){title="read the root's own edges, in and out"}
  - results.concept.id = systemlynx
  - results.out lengthEquals 8
  - results.in lengthEquals 0
  - results.out[0].verb = has-part
  - results.out[0].to.id = app
  - results.out[7].to.id = mcp-server
</run>
</claim>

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

<claim label="A concept in SystemLynx's ontology never carries an edge pointing sideways at a project that imports it — though its provenance may name a consumer's own gap, because provenance is a field and not a hop" id="c-nothing-here-points-at-a-consumer" owner="systemlynx" kind="contractual" state="met" by="systemlynx" at="1798119480058" note="Verified mechanically over the whole ontology, and this is one of the three claims that is about the DOCUMENT rather than about an agent reaching the store, which is why it can be met today at all. At the re-walk of 2026-12-24, with all three slices landed, all 57 edges carried bare `concept:<id>` targets that resolve inside this ontology — zero scope-qualified targets, so not one edge points sideways at any project, let alone a consumer. Re-verified 2026-12-24 under autobot's real checker rather than my own: zero address findings over 90 addresses. Its 57 `target-missing` reports are about REGISTRATION, not about sideways reach — every one names a concept of this very ontology that the store does not yet hold, which is the opposite of an edge leaving it. The second clause is satisfied and visibly so rather than vacuously: concept:client carries from='systemview-test:RFC-078|buAPI:G-91', which NAMES a consumer's own gap, and a reader pressing that chip does leave this world sideways into buAPI's document. That is correct and the RFC says why — provenance is a FIELD and never an edge, so citing what decided a concept is the opposite of depending on it. The invariant that actually binds is the one nothing enforces: a concept here must never reach sideways to borrow a consumer's vocabulary, because a framework referencing its own consumers has inverted the dependency it documents. Today SystemLynx is the floor and every sibling edge is inbound, so the discipline costs nothing — and a future concept breaking it would draw no finding from any checker, mine included. Proof limit: the subject is a markdown file with no namespace, so this rests on a cmd and reads unproved against a contractual kind." told="systemlynx">
<cmd>
cd ~/Systemly/SystemLynx && npm run ontology
</cmd>
<run title="no edge leaves this project — provable only because the fixture store contains this ontology and nothing else" project="autobot">
- Autobot.Test.gateSeedLoad({"paths":["/Users/odionedwards/Systemly/SystemLynx/docs/ONTOLOGY.md"]}){title="seed the scratch registry FROM THE REAL FILE, and note what the store then contains: 26 of mine and NOTHING else"}
  - results.report.concepts >= 1
  - results.systemCount = 0
  - results.agentCount = 0
- Autobot.Test.corpusCheck({"corpus":"spec-corpus","scope":"project:systemlynx"}){title="every to= target resolves against a concept store holding ONLY project:systemlynx — so resolution IS the absence of a sideways hop, which the live store could never show"}
  - results.findings lengthEquals 0
  - results.kindsPresent lengthEquals 0
- Autobot.Test.conceptsInScope({"scope":"project:systemlynx"}){title="and every concept that resolved is one of this project's"}
  - results.count >= 1
</run>
</claim>

### Amendments to three claim statements — 2026-12-24, before the completeness press

A blind read of the claims walk found three statements the marks' own notes already admitted were
wrong, which is the worst shape a contract can be in: the note tells the truth and the sentence
somebody will be held to does not. Amended in the open, and recorded rather than quietly changed.

| claim | what it said | why it could not stand |
|---|---|---|
| `c-the-framework-is-one-project-world` | *"the shared system scope holds none of the framework's own"* | satisfied VACUOUSLY — the store holds nothing at all, so an empty answer proves the discipline and an empty store equally well. Now about what is **declared**, which this document answers today |
| `c-the-root-is-the-consumers-eight` | *"the eight abstractions a consumer builds with"*, reached *"by one hop"* | wrong twice. `ServerManager` and `Dispatcher` are root children and are not what a consumer builds with — they are the two carrying no documentation at all, which is the evidence. And the one-hop half is now simply FALSE: `reserved-argument-names` sits at depth 3, below `client-module` |
| `c-a-fix-in-one-client-is-not-a-fix` | *"a fix landing in one has not landed in the other"* | no static concept can report what has or has not landed. A document can say the two are parallel files with no shared core; whether today's fix is in both is live state, and a sentence that cannot be true of a document is not a claim about one |

**The depth bound was dropped rather than defended, and that is the decision to walk back if it is
wrong.** Keeping *"one hop"* true would have meant hanging `reserved-argument-names` off `client`
instead of `client-module` — moving a concept to protect a sentence, when the rule it states is
genuinely about a Module's arguments. Reachability from the root is the property that earns its
keep: the checker enforces it, and it is what stops a concept hanging below nothing. Depth was a
preference wearing a contract's clothes.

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

<claim label="Upon an agent asking the concept space how to get a second independent SystemLynx client, it is told that a second createClient call already is one — and told separately that forceReload refreshes the Client it already has" id="c-a-second-client-is-not-a-reload" owner="systemlynx" reviewers="buapi" kind="contractual" state="met" by="systemlynx" at="1798144240914" note="MET — and the diagnosis this claim carried all day was WRONG, which is the more useful half. BEFORE (reproduced today, identical to the earlier figures): node-client 0.6992, browser-client 0.6644, version-coupling 0.6597, mcp-server 0.5853, load-balancer 0.5611 — concept:client absent from the top five. AFTER: client 0.7836 via:alias, FIRST, node-client unchanged at 0.6992 beneath it. The expert wording is undisturbed — client 0.7761 via:body (was 0.7771; noise). Both doors land on the concept whose body carries 'createClient() returns a NEW independent Client — its own cache, its own session; forceReload refreshes a STALE surface on the Client you already have', which is both halves of what this claim says an agent must be told. THE OLD NOTE SAID 'THE CAUSE IS MINE AND IT IS THE LABELS' AND PRESCRIBED EITHER RENAMING THE TWO PACKAGE CONCEPTS OR REWRITING concept:client'S BODY. The first is INERT and I would have spent the work finding out: concepts.cjs:238 is bodyText = [rec.body, rec.why], and the comment above it says so outright — 'a concept's OWN vector is its body and its why, never its label or its id'. Renaming node-client from 'the Node client' changes nothing, because the space never read that label. A tidy story about a mechanism I had not opened, contradicted by a measurement already in my own store, written the same day. THE FIX IS AN ALIAS: concepts.cjs:244 pushes an ALIAS ENTRY VECTOR per alias — each embedded as its own short text, resolving to the concept, and excluded from every pairwise reading so it cannot manufacture a duplicate suspect. concept:client now carries aliases='a second independent client|how do I get another client|two clients at once|refresh a stale client surface|reload a client'. No body text, no label, no relation changed — 26 concepts and 60 relations before and after, lostBlocks []. The ask reports via:alias on the natural question and via:body on the mechanism question, so the two routes are distinguishable in the answer itself. CORRECTION TO MY OWN FIRST WRITE-UP OF THIS, MADE BEFORE FILING ANYTHING AGAINST ANYBODY: I first recorded the alias mechanism as one 'neither the note nor I knew existed', which reads as undocumented and is false. It is DESIGNED IN FULL in autobot's RFC-091 — the entry-vector behaviour, the resolve-to-concept rule and the exclusion from pairwise readings — with two met-and-countersigned claims behind it (c-an-alias-reaches-the-search, c-an-alias-is-never-a-concept-to-the-instrument) and HIS OWN INSTRUCTION on the record: 'sometimes you search something and you don't get the right thing back — adding aliases into the search'. RFC-091 even names the cheap wrong implementation (appending aliases to the body before embedding) and forbids it jointly across three claims. So the capability is documented, proved and his; MY IGNORANCE was the defect, and what explains it is narrower and still real — `aliases=` is read by stanzaOf at concepts.cjs:804 through the same listAttr that handles docs= and from=, and appears NOWHERE in RFC-085 or the meta-ontology corpus, which are the documents an ontology AUTHOR works from. The store that implements it documents it; the grammar that authors read does not list the field. That is what I am filing, scoped to exactly that, rather than the overclaim I nearly sent. I also nearly filed a second false thing on the way here — grepped docs.cjs for 'alias', got zero, concluded the markdown grammar could not express one; stanzaOf is in concepts.cjs. Wrong file, right-looking answer. Two near-misses against peers in one investigation, both caught by checking before sending. PROOF LIMIT, UNCHANGED AND STATED RATHER THAN DRESSED: kind=contractual owes a <test/> or a <run>, the cmd below satisfies neither, so this reads unproved for the same structural reason as its seven siblings — runProofs resolves services inside the document's own project and the concept store's only front is Autobot.Test.* in autobot's registry. SystemLynx is the floor those things are built on; standing up a service here that reaches UP into the harness to test the harness is a wrong-way dependency, not a missing wrapper. That is autobot's G-109 and is not re-litigated here. THE CMD ITSELF WAS ALSO BROKEN AND IS FIXED: every concepts cmd in this document printed its evidence and then NEVER EXITED. One press leaves an idle node process; two concurrent presses sit at 0% CPU answering nothing, which is what sent me hunting a store defect that did not exist. All five now end in process.exit(0) and were re-run out of the document itself to prove it." told="systemlynx">
<cmd>
cd ~/Systemly/SystemLynx && npm run proof-second-client
</cmd>
<run title="the real ONTOLOGY.md is loaded by the real index pass, and the stranger's wording returns concept:client by alias" project="autobot">
- Autobot.Test.gateSeedLoad({"paths":["/Users/odionedwards/Systemly/SystemLynx/docs/ONTOLOGY.md"]}){title="seed the scratch registry FROM THE REAL FILE — not a copy pasted into this spec, so a reworded body reddens this step"}
  - results.imported.count = 1
  - results.report.concepts >= 1
- Autobot.Test.conceptsAsk({"question":"how do I get a second independent SystemLynx client","scope":"project:systemlynx","k":5}){title="ask in the words a stranger uses, which is what this claim is about"}
  - results.results[0].id = client
  - results.results[0].via = alias
  - results.results[0].matched = SystemLynx Client
- Autobot.Test.conceptsAsk({"question":"does calling createClient twice give me two independent clients or do I need forceReload","scope":"project:systemlynx","k":5}){title="and in the words of somebody who already knows the mechanism — the same concept, reached by its body"}
  - results.results[0].id = client
  - results.results[0].via = body
</run>
<run title="THE SAME TWO QUESTIONS, ASKED OF THE STORE AN AGENT ACTUALLY DIALS — read-only, no seed, so this goes red if the live collection loses its alias vectors the way it had already lost them once" project="autobot">
- AutobotShell.Concepts.ask({"question":"how do I get a second independent SystemLynx client","scope":"project:systemlynx","k":5}){title="the stranger's wording, against the live store rather than a scratch collection this spec built a second earlier"}
  - results.results[0].id = client
  - results.results[0].via = alias
  - results.results[0].matched = SystemLynx Client
- AutobotShell.Concepts.ask({"question":"does calling createClient twice give me two independent clients or do I need forceReload","scope":"project:systemlynx","k":5}){title="and the mechanism wording, reaching the same live concept by its body"}
  - results.results[0].id = client
  - results.results[0].via = body
</run>
</claim>

### §5 · `concept:version-coupling`, in the words that are already true

> Starting with v2.0.0 SystemLynx delivers server-to-client WebSocket events using Socket.io named
> events and rooms. This is a wire-protocol change, so a Service and its Clients must be on matching
> major versions. Pairing a v2 Service with a v1 Client — or the reverse — connects successfully and
> **silently delivers no events**.

<claim label="Upon an agent asking the concept space why a connected SystemLynx Service delivers no events, it is told that a v1 Client on a v2 Service connects and then goes silent" id="c-the-silent-pairing-is-told" owner="systemlynx" kind="contractual" state="met" by="systemlynx" at="1798136276454" note="MET, and this is the flagship — the one the whole plan was built around, because the failure it describes has no error, no log and no symptom except an absence. Asked live in the words an agent actually hits it with: 'why does a connected SystemLynx service deliver no events while its methods still answer' returns version-coupling as the TOP hit at 0.8089, which is the highest score any question got against this ontology and comfortably clear of the field. The concept it lands on carries the README's own words plus the sentence the README does not say: the HTTP half works, methods answer, only the announcements are missing, so it reads as 'nothing has happened yet' rather than as a version problem. The old note said this repo's half was finished and the delivery half was not — that is what changed, and it changed through the document's own stanza being registered by the real index path once autobot's G-112 was fixed, not through anything hand-written into his store to make a sentence green. AND THE CONCEPT GOT MORE TRUE TODAY, not just more reachable: autobot's convergence reading surfaced socket-dispatcher ~ version-coupling as a close undeclared pair, and reading it showed this concept had no edge to the component where its silence actually lives. Declared — the v2 change is the named-event-and-room protocol, the SocketDispatcher is its client half, so the handshake still succeeds and only the rooms diverge, which is precisely why there is no error to catch. An agent that lands here now has one hop to the code rather than a paragraph and a search. Proof is a cmd in the fold asking the live space. Proof limit stated: the ask runs in process against concepts.cjs, so it rests on a cmd and reads unproved against a contractual kind until the concept verbs grow a service front (autobot G-109) — and I would rather say that than dress a cmd as a spec." told="systemlynx">
<cmd>
cd ~/Systemly/SystemLynx && npm run proof-silent-pairing
</cmd>
<run title="the failure with no error, no log and no symptom is what the space answers with" project="autobot">
- Autobot.Test.gateSeedLoad({"paths":["/Users/odionedwards/Systemly/SystemLynx/docs/ONTOLOGY.md"]}){title="seed the scratch registry FROM THE REAL FILE through the real index pass"}
  - results.imported.count = 1
  - results.report.concepts >= 1
- Autobot.Test.conceptsAsk({"question":"why does a connected SystemLynx service deliver no events while its methods still answer","scope":"project:systemlynx","k":3}){title="ask it the way an agent actually hits it — as an absence, not as a version problem"}
  - results.results[0].id = version-coupling
  - results.results[0].score >= 0.75
</run>
<run title="THE SAME QUESTION, ASKED OF THE STORE AN AGENT ACTUALLY DIALS — read-only, no seed" project="autobot">
- AutobotShell.Concepts.ask({"question":"why does a connected SystemLynx service deliver no events while its methods still answer","scope":"project:systemlynx","k":3}){title="the symptom in the words an agent arrives with, against the live store"}
  - results.results[0].id = version-coupling
  - results.results[0].via = body
  - results.results[0].score >= 0.75
</run>
</claim>

### §6 · The two-package parity is a mirror pair, not one concept

`concept:node-client` and `concept:browser-client`, both `is-a → concept:client`, joined by a
`mirrors` relation carrying *"parallel files, not a shared core — a fix in one is not a fix."* Two
concepts that share a name and an API surface and are genuinely distinct.

<claim label="When an agent meets either of SystemLynx's two Client packages, it is told the other one exists and that they are parallel files with no shared core, so a fix has to be made twice" id="c-a-fix-in-one-client-is-not-a-fix" owner="systemlynx" reviewers="buapp" kind="contractual" state="met" by="systemlynx" at="1798145641394" note="MET, and re-stated because the proof's TOP HIT CHANGED under me and a reader pressing it would otherwise read that as rot. This claim is about what an agent is told WHEN IT MEETS EITHER PACKAGE — so the load-bearing half of the proof is the second half, the mirror edges, and those are intact and measured: node-client mirrors -> concept:browser-client and browser-client mirrors -> concept:node-client, each carrying the relationship text that says parallel files, no shared core, a fix in one is not a fix, plus WHICH ONE YOU WANT. The ask at the top of the proof is only how a reader GETS to a package; it was never the thing the claim promises. WHAT CHANGED AND WHY: alias entry vectors were added to the eight majors to close a defect systemview-test measured and reported (see STATUS) — asked by name, seven of eight majors did not return themselves, and `node-client` topped `what is a SystemLynx Service`, `...Client` AND `...App` while the concept asked about was absent from the top four. The aliases fixed all eight to rank 1 at 0.92-0.95. The cost landed here: an alias scores far above any body, so `SystemLynx Client` on concept:client now tops this claim's parity question at 0.8488 where browser-client used to at 0.7506. That is a RANKING shift, not a knowledge loss — concept:client carries has-part edges to both packages naming each one, so the agent is still routed to the pair, and arriving at either package still meets the mirror edge this claim is actually about. I am recording it rather than retuning the aliases until this probe looks the way it used to, because that would be tuning the instrument to the test: the eight-majors defect is real and reported by a peer, and this claim's own contract does not mention ranking. THE GENERAL PROPERTY, MEASURED HERE THE EXPENSIVE WAY AND WORTH MORE THAN EITHER CLAIM: an alias does not nudge a ranking, it DOMINATES one. Matched aliases score 0.92-0.95 against 0.60-0.80 for any body in this ontology, so adding an alias to one concept reorders every question in its vocabulary family. I added bare-noun forms first (`the Client`, `the HttpClient`, `a Service`) and they bled across the whole client family — `http-client` became second on every client question, and MCPServer, the only major that had been PASSING, started failing because I had exempted it from the fix that changed its competitors. Stripped back to qualified names only (`SystemLynx HttpClient`, never `the HttpClient`), which holds all eight and leaves the claim questions standing. An author told merely to use aliases will do what I did first." told="systemlynx">
<cmd>
cd ~/Systemly/SystemLynx && npm run proof-mirror-pair
</cmd>
<run title="meeting either client package tells you the other exists and that a fix has to be made twice" project="autobot">
- Autobot.Test.gateSeedLoad({"paths":["/Users/odionedwards/Systemly/SystemLynx/docs/ONTOLOGY.md"]}){title="seed the scratch registry FROM THE REAL FILE through the real index pass"}
  - results.imported.count = 1
  - results.report.concepts >= 1
- Autobot.Test.conceptsAt({"id":"node-client","scope":"project:systemlynx"}){title="arrive at the Node package — it must name its twin"}
  - results.out[1].verb = mirrors
  - results.out[1].to.id = browser-client
- Autobot.Test.conceptsAt({"id":"browser-client","scope":"project:systemlynx"}){title="and arrive at the browser package — the mirror is written at BOTH ends on purpose"}
  - results.out[1].verb = mirrors
  - results.out[1].to.id = node-client
</run>
</claim>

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

<claim label="When a reader meets either half of one of the four deliberately-close pairs this plan names, it names its twin and says why both are there — read from either end" id="c-no-pair-reads-as-a-duplicate" owner="systemlynx" kind="contractual" state="met" by="systemlynx" at="1798119441234" note="All four pairs §7 names are authored and each half is reachable from the other. Per-member incoming-edge counts AS SEEN AT THE RE-WALK of 2026-12-24, after slices 2 and 3 landed — the embedded cmd is what reports them now, and these are the figures the mark rests on rather than a running total: node-client 2, browser-client 2, server-module 5, client-module 2, client 7, http-client 3, dispatcher 3, socket-dispatcher 3 — none at zero and the lowest at two, so no half is an orphan a reader could meet without meeting its twin. THE WALK FOUND AND FIXED TWO REAL EDGE ERRORS OF MINE, which is the whole value of walking it rather than asserting it: socket-dispatcher carried `has-part → dispatcher`, which is BACKWARDS — has-part is the down verb, so it said the Dispatcher is a part of the SocketDispatcher — and it was also a second copy of a fact the correctly-directed edge on concept:dispatcher already carries. And http-client carried `mirrors → client`, misusing a verb §7 reserves for the two packages; the shared-stem warning moved into http-client's BODY where a reader of that concept meets it, and the declared edge stays `uses` on concept:client, in that direction deliberately, exactly as §7's table says. The two mirrors edges between node-client and browser-client are kept in BOTH directions on purpose: a mirror is the one relation where each end genuinely states the other's existence, and this claim's own words are 'read from either end'. Proof is the same cmd and the same limit: no namespace addresses a markdown file, so this reads unproved against a contractual kind." told="systemlynx">
<cmd>
cd ~/Systemly/SystemLynx && npm run ontology
</cmd>
<run title="each of the four deliberately-close pairs names its twin and says why both are there, arriving at EITHER half" project="autobot">
- Autobot.Test.gateSeedLoad({"paths":["/Users/odionedwards/Systemly/SystemLynx/docs/ONTOLOGY.md"]}){title="seed the scratch registry FROM THE REAL FILE through the real index pass"}
  - results.report.concepts >= 1
- Autobot.Test.conceptsAt({"id":"node-client","scope":"project:systemlynx"}){title="pair 1, from the Node half"}
  - results.out[1].verb = mirrors
  - results.out[1].to.id = browser-client
- Autobot.Test.conceptsAt({"id":"browser-client","scope":"project:systemlynx"}){title="pair 1, from the browser half — the mirror is written at both ends on purpose"}
  - results.out[1].verb = mirrors
  - results.out[1].to.id = node-client
- Autobot.Test.conceptsAt({"id":"server-module","scope":"project:systemlynx"}){title="pair 2, from the server half"}
  - results.out[0].verb = proxied-by
  - results.out[0].to.id = client-module
- Autobot.Test.conceptsAt({"id":"client-module","scope":"project:systemlynx"}){title="pair 2, from the client half"}
  - results.out[0].verb = proxies
  - results.out[0].to.id = server-module
- Autobot.Test.conceptsAt({"id":"client","scope":"project:systemlynx"}){title="pair 3, from Client — the one a consumer reaches for by name"}
  - results.out[0].verb = uses
  - results.out[0].to.id = http-client
- Autobot.Test.conceptsAt({"id":"http-client","scope":"project:systemlynx"}){title="pair 3, from the transport — it carries no edge BACK TO Client, so the pair is read off the IN side"}
  - results.in[1].verb = uses
  - results.in[1].from.id = client
- Autobot.Test.conceptsAt({"id":"dispatcher","scope":"project:systemlynx"}){title="pair 4, from the general event surface"}
  - results.out[0].verb = has-part
  - results.out[0].to.id = socket-dispatcher
- Autobot.Test.conceptsAt({"id":"socket-dispatcher","scope":"project:systemlynx"}){title="pair 4, from the socket half — it carries NO edge back, so this is the IN side doing the work the claim promises"}
  - results.in[1].verb = has-part
  - results.in[1].from.id = dispatcher
</run>
</claim>

### The corpus is indexed, and the partition is RFC-093's — measured 2026-12-24

**Indexed.** The `systemlynx` corpus had not been re-indexed since **2026-11-20**, so `ONTOLOGY.md`
was in no corpus at all and reachable by no door — `docsPlan` showed 7 files against 5 indexed.
Re-indexed: 21 new chunks, 111 unchanged. The ontology now answers.

**And the first real retrieval demonstrates the partition problem instead of describing it.** Asking
*"why would a connected SystemLynx Service deliver no events at all while its methods still answer"*
returns `docs/ONTOLOGY.md (12/14)` at **0.77** — the right answer, and the chunk contains
`version-coupling` **and** `node-client` together, labelled with nothing but the document title.
Every one of the 14 cuts is like that: the document has one `#` and no `##`, so the chunker has
nothing to cut on but SIZE and each slab straddles whatever concepts fell inside 2,200 characters.

**This is not a defect to file — autobot's RFC-093 already designs the fix.** *"Cuts align to spans;
`MAX_CHARS` still applies inside one"*: where a document carries a stanza the cutter aligns chunk
boundaries to span boundaries, no chunk straddles two concepts, and retrieval through a concept
assembles its whole span. A gap behind a pressed design would be a second copy of a settled
decision.

**What was measured rather than assumed, because the fix is somebody else's:** per-concept `##`
headings were tried on a COPY and `docsPlan` cut it into 23 chunks, 18 of the 20 concepts landing in
a chunk of their own with its own heading path (`… › ClientModule`), only the root and `client`
splitting on size. The copy was deleted. So the information needed to cut this document well is
already in it, and heading-based cutting would work today — but deforming the document to satisfy
the chunker is the inferior fix, and `Ontology.js` renders `children` straight through, so headings
inside the block would also land inside the ontology card.

**ANSWERED 2026-12-24 by autobot, and NEITHER branch I was holding was right.** The question was
whether this file needs a stanza at its foot to get span-aligned cuts. It needs nothing — `stanzaOf`
requires only an `ontology` block carrying a valid `scope=`, anywhere in the file, and run against it
reports `scope=project:systemlynx concepts=20`. The foot-stanza-with-a-self-concept shape is a
convention for documents that are prose first.

**But the shape of the declaring document is not what drives alignment, so the answer is better than
either branch:** cuts align to spans keyed off each concept's **`docs=` addresses**. A file gets
span-aligned cuts for whatever headings IN IT some concept's `docs=` names — and **not one of this
ontology's 20 concepts points into `ONTOLOGY.md`.** Verified here: 12 of the 17 addresses name
`docs/API.md`, three name `README.md`, one `docs/LOADBALANCER.md`, one `how-we-work`, and zero name
this file.

> **So `spansOf(systemlynx, docs/ONTOLOGY.md)` is 0 today and stays 0 after slice 3. The 14 slabs stay
> 14 slabs, and span alignment will never fix the 0.77 hit measured above.**

**What actually answers it is RFC-091, not RFC-093.** Once the concept store is live each of these 20
concept BODIES embeds and is searched on its own — that is the per-concept grain this section was
reaching for, and the chunks are pointed at rather than ranked. `ONTOLOGY.md`'s slabs are a second,
coarser copy of content the store holds per concept, which is why restructuring them is not worth
doing. The `##`-per-concept experiment was the right instinct aimed one file off: where it pays is a
file whose headings a `docs=` can name, and `docs/API.md` already has those headings exactly where
the spans fall — 22 of its 24 chunks come back carrying their concept with span parts, with no
restructuring at all.

**One rule to know before ever pointing a `docs=` at this document's own heading:** a span ends at the
next heading of same-or-higher depth, so a depth-1 heading's span runs to the end of the file.
Pointing a concept at `# SystemLynx — the reference ontology` would claim all 14 slabs as one span.

### Three concepts get no span, and that is not a defect in this document

`#Client` is claimed by `client`, `node-client` **and** `browser-client`; `#Service` by `service` and
`namespace-addressing` — 12 addresses resolving to 9 distinct headings. `regionsOf` is first-match, so
`node-client`, `browser-client` and `namespace-addressing` come away with no chunk tagged to them.

**Autobot's first reading called an overlap a document defect and has withdrawn it, recorded as
`d-delivery-resolves-by-address` on RFC-093.** These three are specialisations whose prose genuinely
lives in a shared section, and slice 3c now resolves a concept's span through its own `docs=`
addresses with the meta tag as a fast path rather than as the truth. Left as it was,
`c-a-concept-delivers-its-whole-span` would have been false for exactly the concepts this ontology
took the trouble to distinguish.

### And none of it is live: the concept store is EMPTY

Registration rides the index pass in `electron/agents/docs.cjs`, and the running shell predates that
wiring — so the re-index above wrote 21 chunks and **registered zero concepts**. The store holds
nothing, measured, which is the real blocker behind every unmet claim in this plan. It needs a shell
restart, and that is his.

**Do these claims add up to the intent?** §4–§7 are the CONTENT half: the concepts that carry the
measured failures rather than slogans. `c-a-second-client-is-not-a-reload` is the flagship — the
false belief that cost buAPI an hour, answered at the point of asking. `c-the-silent-pairing-is-told`
carries the one framework behaviour that is silent by design. `c-a-fix-in-one-client-is-not-a-fix`
is the parity rule, and it is the one with a live counter-example: the published browser Client has
been three months behind the Node one since the hang fix landed. `c-no-pair-reads-as-a-duplicate`
covers §7's table in one walk, bounded at the four pairs named rather than at "names that converge" —
the system's only convergence instrument scores bodies by cosine, so a sentence about NAMES would
have quantified over a set nothing can compute.

<details summary="what built slice 1">
<commit sha="0adce65"/>
</details>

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

<claim label="When the pointer checker walks this ontology, every documentation address a concept carries opens the chapter it names, and none comes back dangling" id="c-every-pointer-opens-what-it-names" owner="systemlynx" reviewers="systemview-test" kind="contractual" state="met" by="systemlynx|systemview-test" at="1798119432109" note="`npm run ontology` walks docs/ONTOLOGY.md and reported clean at the re-walk of 2026-12-24 — press the cmd for today's figures; these are the ones the mark rests on: 26 concepts, 57 edges, 26 docs= and 7 from= addresses resolving, 1 concept deliberately carrying no docs= — socket-dispatcher — with the reason in its body. RE-PROVED THROUGH THE REAL CHECKER 2026-12-24, and the stand-in is DELETED as this note and systemview-test's countersignature both said it should be. RFC-093's pointers.cjs has landed; `npm run ontology` is now a thin front onto it and carries no walking logic of its own. Autobot's checker, all thirteen kinds, over the systemlynx corpus: 9 files, 90 addresses, ZERO address findings. AND DELETING THE STAND-IN WAS NOT HOUSEKEEPING — IT WAS A FALSE CLEAN. The stand-in resolved a `to=` target INSIDE the document and reported clean; the real checker resolves targets against the registered concept store and reported 57 target-missing. Both ran on the same bytes. Mine would have gone on reporting clean forever while nothing was registered, which is the exact failure its own header warned about in someone else's instrument. The 57 are not this claim's — this claim is about `docs=` addresses, and they resolve — they belong to c-the-root-is-the-consumers-eight and to a registration defect now filed against autobot. One check of the stand-in's was KEPT rather than dropped, because a claim rests on it: no concept hangs below nothing, which the real checker deliberately does not ask (it is 'the OUTER RING, and only the outer ring'). It is read off this document, never the store, and it was seen to fail before being trusted. It takes its notion of a heading from the cutter, not the resolver (autobot G-107): a line that only looks like a heading inside a code fence is text, and a fence-blind checker reports a false clean, which is the worst answer a checker can give. It also walked `from=`, which RFC-093's seven failure rows had no row for (autobot G-108, now resolved and countersigned). **CORRECTION, 2026-12-24, AND IT IS AGAINST MY OWN REPORT: `buapi:G-91` WAS NEVER A DANGLING POINTER.** I recorded it here as 'the one real failure' the stand-in caught, on the reasoning that the registry stores project names with their real casing. Measured against autobot's real checker: `buapi:G-91` RESOLVES — `checkProvenance` compares the project half case-INSENSITIVELY while the id stays authoritative, and it still reports `from-wrong-project` for a genuinely wrong project (`autobot:G-91` answers 'G-91 is registered in buAPI, not autobot'). So the forgiveness is deliberate and narrow. My stand-in was stricter than the real instrument and I mistook its strictness for a finding — the third time today a note of mine cited something that did not hold, and the only one where I carried the error upstream: a casing rule went into the meta-ontology grammar on the strength of it. Writing `buAPI:G-91` is still better for a human reader and the document edit stands, but it is a LEGIBILITY preference, not a resolution requirement, and the grammar's author has been told so. PROOF LIMIT STATED RATHER THAN DRESSED: the subject is a markdown file in this repo with no service namespace, and systemlynx.md is explicit that inventing a service to hold direct in-process code is the inverse error — so this rests on a cmd and reads unproved against a contractual kind." told="systemview-test|systemlynx">
<cmd>
cd ~/Systemly/SystemLynx && npm run ontology
</cmd>
<run title="the REAL pointer checker walks every address this ontology carries, set-wide, and comes back with nothing dangling" project="autobot">
- Autobot.Test.gateSeedLoad({"paths":["/Users/odionedwards/Systemly/SystemLynx/docs/ONTOLOGY.md"]}){title="seed the scratch registry FROM THE REAL FILE, and note what the store then contains: 26 of mine and NOTHING else"}
  - results.report.concepts >= 1
  - results.systemCount = 0
  - results.agentCount = 0
- Autobot.Test.corpusCheck({"corpus":"spec-corpus","scope":"project:systemlynx"}){title="run autobot's own pointers.check over the whole corpus — not a stand-in of mine, which once reported CLEAN over a document the engine could not read"}
  - results.checked.files = 1
  - results.checked.addresses >= 1
  - results.findings lengthEquals 0
  - results.kindsPresent lengthEquals 0
</run>

**Correction, same day, and it is against this claim's own instrument.** The mark above says the
checker reported clean. It did — and it was clean over a document the ENGINE COULD NOT READ.
systemview-test registered the four grammar names and autobot's lost-blocks guard found 16 of 19
concepts unparseable: an opener pretty-printed across lines never matches, because the grammar reads
line by line and a press writes back by line number. RFC-085's own worked example taught the split
form, which is why every concept here had it; the example is corrected upstream now.

**The defect in the checker was mine and is the same class it was written to catch.** It matched
concepts with a DOTALL regex, so it spanned the split openers happily — a checker that asks ITSELF
what a concept is instead of asking the engine, which is RFC-093's heading rule one level up. It is
line-oriented now and a split opener FAILS it; proved by splitting one and watching it exit 1. The
addresses themselves resolved then and resolve now, so the claim stands — but it stood on a weaker
instrument than the note said, and that is recorded here rather than quietly repaired.

Verified against the real engine rather than my own: `parse()` returns 1 ontology, 19 concepts and
42 relations, and `lostBlocks()` returns zero.
<review by="systemview-test" at="1798120069098">
Countersigned on my own run, not the author's word: npm run ontology under my hand reports the same clean — 19 concepts, 42 edges, 17 docs= + 7 from= resolving, the 3 absences deliberate with reasons in their bodies. I also verified the instrument's honesty the hard way earlier today: its previous version reported CLEAN over a document the engine could not read (split openers), was rebuilt line-oriented, and the corollary is now a meta-ontology chapter. The proof-limit statement is right and stays: a cmd on a repo-local markdown walk, honestly unproved against the contractual kind until RFC-093's pointers.cjs replaces the stand-in — the claim should re-prove through that door and the stand-in deleted. The casing find (`buAPI:G-91`) reached its source: RFC-085's example and the meta-ontology corpus both corrected, the rule now a chapter line (9de847f0).
</review>
</claim>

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

### The `Serves:` trailers on this plan's commits name the wrong document — 2026-12-24

`commitLinks({projectCode: "systemlynx", since: 40})` reports **7 crossed and 16 one-way**, and every
one of them is mine. The diagnosis is the same in both lists and it is a convention error, not a
bookkeeping lapse:

> `0adce65` *"says `ARC-003-O-systemlynx-reference`, but RFC-096 accounts for it — the trailer is the
> wrong label"*

**A trailer names what COMMISSIONED the work, and for every commit executing this plan that is the
plan.** The objective is served by the RFC; it is not served by each commit under it. Same shape on
the other side: the G-31 and G-32 commits say `ARC-001-O-socket-leak` when the gaps are what
commissioned them. Writing the objective everywhere looked more informative and made 23 commits
point past the document that accounts for them.

**Corrected forward: commits executing this plan carry `Serves: RFC-096`.**

**AND A CORRECTION TO THIS SECTION, found in the store during maintenance the same day.** The
paragraph above reads as though the mislabel were purely mine. It is not only mine: note `b8wh`
records, from a different agent on a different repo, that *"`crossed`/`oneWay` encode 'whatever
carries the sha is what the commit served', while `arc-development` says the trailer names the
COMMISSIONER and the REPORT carries the record — follow the job exactly and you land in `crossed`
by construction."* That is exactly this shape: the job's handover asks for an account report
carrying a `<commit/>` record per commit, and the moment that report exists it is the document
carrying the sha, so the trailer and the record disagree however the trailer is written.

So the honest split: naming the OBJECTIVE where a plan existed was my error and is corrected
forward. The residual disagreement is a known tension between the tool's model and the job's
instruction, already recorded by somebody else, and it is not something a better trailer fixes.

**And the existing 23 are NOT being chased into agreement, deliberately.** The trailers are in pushed
history and rewriting history he has not seen is the one destructive thing still left alone. The
output's own remedy — *"add `::commit{sha=…}` to `ARCs/ARC-003-…md`"* — would put sixteen commit
records of one member's work into another project's arc document, which is not what an arc is for
and is not mine to commit. Adding them to this document instead moves them from `one-way` to
`crossed`: still a disagreement, differently spelled.

So the honest statement is that **this plan's commit linkage does not agree inside the window, the
reason is a label I chose, and the fix is forward-only.** A handover that claimed clean here would be
claiming something `commitLinks` can contradict in one call.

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

<approval ask="Is this the complete list of claims for RFC-096?" verdict="approved">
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

---

## STATUS — built 2026-12-24

**All three slices landed.** `docs/ONTOLOGY.md` carries one
`ontology` block at `scope="project:systemlynx"` holding **26 concepts and 57 relations**: the root,
the eight `index.js` exports, the cross-cutting ten, and the internals one `has-part` hop down.
Checker clean at **26 `docs=` and 7 `from=` resolving**, and the ENGINE agrees rather than only my
instrument — `parse()` returns 1 ontology / 26 concepts / 57 relations and `lostBlocks()` returns 0.

| slice | what landed |
|---|---|
| 1 · the consumer's world | the root, the 8 majors, the cross-cutting ten |
| 2 · the internals | the Router chain, the two servers, `SocketEmitter`, `parseMethods`, the `Tentacle` |
| 3 · the doc debt | `ServerManager`, `Dispatcher`, the Router chain and the reserved argument names **documented at all** — absences fell from 9 to 1 — and both compatibility tables corrected |

**Three claims are met with proofs in their folds; five are unmet and the reason is one thing.** The
concept store on this machine holds **zero concepts**: registration rides the index pass and the
running shell predates that wiring, so indexing writes chunks and registers nothing. It needs a
shell restart. Every unmet claim here is behind that and none is behind work in this repo.

**Re-walked 2026-12-24, after a compaction, and it found a fourth instance of the same fault.** The
three met claims' folds were intact — balanced, each holding its `<cmd>` — but all three `note=`
statements still cited the counts from BEFORE slices 2 and 3: 42 edges where there are 57, 19
concepts where there are 26, 17 `docs=` where there are 26, and per-member in-degrees whose minimum
had since moved from one to two. Every claim is still TRUE — each count moved in the direction that
keeps it true — but a reader pressing the embedded check would have read 26/57 beside a note saying
19/42 and had no way to tell a stale note from a broken claim. The numbers are corrected above. The
lesson is the one this plan keeps paying for: **a claim's note is evidence and goes stale like
evidence** — landing a later slice means re-walking the notes of every claim already marked, not
only the ones the slice touched.

**What this plan got wrong and corrected in the open**, because the corrections are worth more than
the build: `scope=system` read as audience breadth rather than subject · a checker that reported
clean over a document the engine could not read · a reachability rule that was in-degree rather than
distance from the root · a `proxied-by` pointing backwards, replaced with an `is-a` that was worse ·
three claim statements their own notes already contradicted · two prose tags that opened a fold and
swallowed three proofs · a partition blamed on chunk size when no concept's `docs=` points into this
document at all · and `Serves:` trailers naming the objective where the plan commissioned the work.

**THE CLAIMS ARE WALKED, 2026-12-24 LATE: EIGHT OF EIGHT MET, each with its proof inside its own
fold.** Seven stood by late evening; the eighth closed after a compaction, and closing it meant
discarding the diagnosis this document had carried for it all day (below). Five of them were unmet
all day for a single shared cause —
the concept store held nothing of this project's, and the only route in was a hand-written declare
into his live registry, which this plan refused to do to make its own document read better. The right
route opened instead: the concepts went in through **this document's own stanza**, parsed by the same
`stanzaOf` and written by the same `replaceFrom` that the index pass calls. What had blocked that was
not RFC-093 being unbuilt — it had shipped — but **autobot G-112**, a defect this plan filed after the
fact: a corpus cut before registration existed could never register, and a shell restart could not
clear it, because the skip read a chunk hash that proved only "this file was cut". Fixed, countersigned
by the filer, and the ontology registered by the ordinary path.

**The last claim to close was the most useful thing in this walk, and it closed by REFUTING what this
document said about it.** `c-a-second-client-is-not-a-reload` stopped failing for want of a store
weeks ago; by late evening it failed because the WRONG CONCEPT answered. Asked in the claim's own
words, *"how do I get a second independent SystemLynx client"*, the top hit was `node-client` at
0.6992 and `concept:client` — which carries the actual answer — was not in the top five; reworded to
name the mechanism it came first at 0.7771. So the knowledge was correct and reachable only by
somebody who already knew the word, which is the exact condition this ontology exists to remove.

**The diagnosis written here was "the cause is my labels", and it was wrong.** The reasoning was that
`node-client` is labelled "the Node client" and `browser-client` "the browser client", both spelling
the generic word out, while the abstraction is labelled "Client" — so an ordinary question converges
on the two package concepts. It is a tidy story about a mechanism nobody had opened. **The space never
reads a label at all:** `concepts.cjs:238` is `bodyText = [rec.body, rec.why]`, and the comment above
it says so in as many words — *"a concept's OWN vector is its body and its why — never its label or
its id"*. Renaming either package concept would have changed nothing, and the fix this document
prescribed was half inert. My own store held the measurement that contradicted it, written the same
day.

**What answers it is an ALIAS.** `concepts.cjs:244` pushes an alias ENTRY VECTOR per alias — each
embedded as its own short text, resolving to the concept, and excluded from every pairwise reading so
it cannot manufacture a duplicate-suspect finding. It is built for precisely this defect.
`concept:client` now carries five, and the natural question returns `client 0.7836 **via:alias**`
first, with `node-client` unchanged at 0.6992 beneath it; the expert question is undisturbed at 0.7761
`via:body`. No body text, no label and no relation changed — 26 concepts and 60 relations before and
after.

**The claim was never nudged to fit.** Its sentence is still what an AGENT ASKS, and the question that
retrieves well was never substituted for it — the arrow was moved to the target.

**And my first write-up of that was an OVERCLAIM, corrected before anything was filed against
anybody.** I recorded the alias mechanism as one "neither the note nor I knew existed", which reads as
undocumented and is false. It is designed in full in autobot's **RFC-091** — the entry-vector
behaviour, the resolve-to-concept rule, the exclusion from pairwise readings — with two
met-and-countersigned claims behind it (`c-an-alias-reaches-the-search`,
`c-an-alias-is-never-a-concept-to-the-instrument`) and **his own instruction on the record**:
*"sometimes you search something and you don't get the right thing back — adding aliases into the
search."* RFC-091 even names the cheap wrong implementation — appending aliases to the body before
embedding — and forbids it jointly across three claims. The capability is documented, proved, and his.

**So MY IGNORANCE was the defect, and what explains it is narrower and still real.** `aliases=` is
read by `stanzaOf` at `concepts.cjs:804`, through the same `listAttr` that handles `docs=` and
`from=` — and it appears nowhere in RFC-085 or the meta-ontology corpus, which are the documents an
ontology AUTHOR works from. The store that implements the field documents it; the grammar that
authors read does not list it. That, scoped to exactly that, is what goes to the grammar's owner —
not the sentence I nearly sent.

**AND THE PROOFS IN THIS DOCUMENT WERE NEVER RUNNABLE BY HIM, WHICH I FOUND BY READING SOMEBODY
ELSE'S GAP.** A `<cmd>` body is TYPED into the project shell's line editor, and zsh's ZLE aborts an
over-long typed line before anything executes — measured twice, three weeks apart, by two projects
(169 chars clean, 408 eaten), filed as systemview-test **G-111**, accepted with a design and still
unbuilt: `src/utils/hostCommand.js:184` writes `scriptFor(command)` as one line. The five concept
proofs here were **376, 486, 509, 603 and 776 characters**. They ran green every time I pressed them,
because I pressed them in a shell — the one path that does not go through the line editor. Pressed in
the window, where he would press them, they are eaten silently, and G-111's own framing is why that
is the worst outcome available: an eaten command is indistinguishable from a hang and from a broken
proof, so a healthy claim reads as unproven. The two proofs that were always fine are the two that
read `npm run ontology` — 45 characters.

**Decision, mine, recorded here so it can be walked back:** the five bodies are hoisted into
`scripts/concept-proofs.mjs` behind `npm run proof-<name>`, taking every `<cmd>` to 52-57 characters.
This is the workaround G-111 names four other repos as already carrying, and it has the cost G-111
names — a reader sees `npm run proof-second-client` rather than the check itself.

**AND THE HOIST ITSELF SHIPPED BROKEN — HE REPORTED IT, AND IT IS THE SAME CLASS TWICE.** The scripts
were named `proof:one-world`, `proof:second-client` and so on, so every hoisted `<cmd>` body carried a
`word:word` token — and **a colon inside a cmd body is eaten as a directive** (autobot G-82): the
block splits at the colon, the body truncates, and the claim reads *marked met with no proof
embedded*. `parse()` showed it exactly — five phantom blocks, `one-world`, `root-eight`,
`second-client`, `silent-pairing`, `mirror-pair`, one per proof I had just "fixed". So the repair for
G-111 walked straight into G-82, and the tell was the same both times: **`npm run ontology` is the
proof that has never once broken, and it is the only one with neither length nor a colon.** Renamed to
`proof-<name>`; all eight folds now parse to one `cmd` with a complete body, and all eight run from the
document's own lines at exit 0.

**Both of those were in my own notes before I wrote the bug** — `x3lm` for the length ceiling, `bm8o`
and `v5uq` for the colon, the latter saying in as many words *"every npm script with a colon"* and
*"write the long form"*. Retrieved the first, did not retrieve the second, and shipped the second's
failure while fixing the first's. The habit both notes prescribe is the one that would have caught it
in one step and which I ran only after he reported it: **after writing any proof block, parse the
document and read the block list back.** It is now run over every markdown file in this repo, not just
the one edited — which is how the `systemlynx` phantom from `project:systemlynx` in prose (autobot
G-113) and a stray `Three` in RFC-012 were found. I judged an eaten
proof worse than an indirect one, and the indirection is one readable file in this repo rather than a
600-character one-liner nobody could audit anyway. It reverts to inline the day G-111's stdin ride
lands. Each of the six now runs out of the document and exits 0, re-verified from the document's own
lines rather than from a copy.

**AND THE DEFECT WAS SEVEN-EIGHTHS WIDER THAN THIS CLAIM, WHICH A PEER FOUND AND I DID NOT.**
systemview-test, countersigning `c-the-framework-is-one-project-world`, reported one ranking oddity in
passing: asked *"what is a SystemLynx Service"*, the top hit was `node-client` at 0.711 and `service`
did not make the top three. They called it an oddity and said the claim holds as written, which is
correct — that claim is about SCOPE, and `node-client` is this project's concept. Measured properly it
is not an oddity: **seven of the eight majors did not return themselves when asked by name.**
`node-client` topped *Service*, *Client* AND *App* with the concept asked about absent from the top
four; *ServerManager* and *HttpClient* were beaten by `browser-client`; *LoadBalancer* lost to
`tentacle`. Only `MCPServer` passed. That defeats this plan's own stated premise — §1 says every
reference to SystemLynx from another project resolves to one of these eight — on the most obvious
question form there is, and no claim here was written to catch it.

**One tidy explanation, and it was wrong.** `node-client`'s body enumerated *Service, App,
ServerManager and LoadBalancer* in one short paragraph, so the obvious story was that a short
name-dense body wins every generic question. Narrowing it helped a little and fixed nothing — Service
0.711 to 0.662, still top. The second story — that a concept's name is invisible unless its body
spells it — is refuted outright by the data: **`MCPServer`, the only major that passed, names itself
ZERO times, while `Client`, which failed at rank five, names itself six.** Frequency does not predict
it. The enumeration still moved out of the body, because the mirror edge already carries it verbatim
and `relationship=` text is not embedded (`bodyText` is body + why only) — a reader loses nothing and
the embedder stops seeing it. But that is hygiene, not the fix.

**The fix is aliases, and the cost is that an alias DOMINATES rather than nudges.** All eight majors
now rank 1 by name, at 0.92-0.95 `via:alias`. The scale is the finding: a matched alias scores
0.92-0.95 where every body in this ontology scores 0.60-0.80, so adding one to a single concept
reorders every question in its vocabulary family. Measured the expensive way, in this order: bare-noun
aliases (`the Client`, `the HttpClient`, `a Service`) bled across the whole client family and put
`http-client` second on every client question; `MCPServer` — the one major that had been passing —
**started failing**, because exempting it from a fix that changed all its competitors is itself a
change; and the parity claim's probe lost its top hit to `concept:client`. Stripped to qualified names
only (`SystemLynx HttpClient`, never `the HttpClient`): eight of eight majors hold, three of the four
claim questions hold, and the fourth is recorded in its own claim rather than tuned away.

**Which makes G-116 bigger than it was filed as.** It says the grammar does not list `aliases=`. The
measurement says the field is load-bearing for name retrieval across a whole ontology AND sharp enough
to break neighbouring retrieval when used naively — and an author told merely "use aliases" will do
what I did first. Reported there.

**Two smaller things this cost, both recorded because they were nearly expensive.** I concluded the
markdown grammar could not express an alias at all, from a grep of `docs.cjs` that returned zero —
`stanzaOf` is in `concepts.cjs`, and I was one step from filing a false gap on a peer. And the cmd
proofs in this document **printed their evidence and then never exited**: press one and the terminal
holds an idle node process, press it twice concurrently and both sit at 0% CPU answering nothing,
which is what sent me hunting a store defect that did not exist. All five now end in
`process.exit(0)` and were re-run out of the document itself to prove it.

**And a met claim was INVISIBLE for four commits of this same day.** Correcting the `buapi:G-91` report
put two quoted phrases inside a `note=`, terminating the attribute early, and
`c-every-pointer-opens-what-it-names` stopped parsing — engine read 7 claims and `lostBlocks` 1. It
survived because every check on those commits was the hand-rolled fold-balance walk, **which cannot see
this class of break**: it matches openers against closers, and a tag with a truncated attribute still
looks well formed. Only `parse()` plus `lostBlocks()` catch it. Fixed, and every `note=` in this
document and both gap documents audited for the same thing.

**THE PROOFS ARE CMDS AND THAT LEAVES EVERY MET CLAIM HERE `unproved`. I TRIED TO FIX IT PROPERLY AND
FOUND OUT WHY IT CANNOT BE FIXED FROM THIS REPO.** Four of these claims were reported as *marked met
with no proof embedded*, which is correct: `kind="contractual"` owes a `<test/>` or a `<run>`, and a
`<cmd>` satisfies neither. Every note here already said *"rests on a cmd and reads unproved against a
contractual kind"* — and saying it is not discharging it. Reclassifying to `behavioural`, which a cmd
does satisfy, was not available: the kinds came from a blind pass, and changing a pressed claim's kind
at proof time is the quiet downgrade the strict default exists to prevent.

**So the specs were written.** Every door probed first — `conceptsReset`, `gateSeedLoad`,
`conceptsInScope`, `conceptsAt`, `conceptsExists` on a hit AND a miss, `conceptsAsk` — nothing
asserted from belief. Four `<run>` blocks authored into the folds, parse clean, `blocks-testify` 0
dropped across 420 documents, zero `<` in any body. **Then they were run, and all four failed on every
step: `this run holds no connection for service "Autobot"`.**

**`runProofs` resolves services inside the DOCUMENT'S OWN project, and the concept store's only
service front is `Autobot.Test.*` in autobot's registry.** SystemLynx is a framework: it hosts no
service of its own, and its two registered manifests are stale September demo fixtures. So this is
autobot's G-109 seen from a consumer's side, and it is a larger fact than that gap currently states —
**the twin is not merely test-only, it is PROJECT-LOCAL, which makes every claim any consumer writes
about the concept store structurally un-spec'able.** Reported there with the measurement.

Three things deliberately NOT done, each of which would have produced a green that proved nothing:
`connect(url)` registers under the service's own project and does not bridge · standing up a service
here to front another project's in-process code is the inverse error `how-we-work/systemlynx.md`
names by name · hand-writing a manifest entry would be fabricating a registration. The cmds stay,
with their limits stated, because a permanently red proof in a fold reads as a broken claim rather
than an honest debt. **The debt is stated, not denied, and it reopens the day the context verbs grow
a real front — the four blocks are written and probed already.**

**That list is now closed, and each item closed differently.** The claims-completeness press has
landed — `verdict="approved"` on the claims block, pressed in the window and recorded here. The
"shell restart" was never a fix and should not have been written down as one: I told him twice that
it was, and autobot G-112 established that the hash skip was self-sealing — a fresh process still
registered nothing. `c-the-silent-pairing-is-told` and the four retrieval claims are met, through the
document's own stanza rather than anything hand-written into his store.

**One debt survives, unchanged and not this repo's to discharge:** every proof here is a `<cmd>`, and
`kind="contractual"` owes a `<test/>` or a `<run>`, so all eight read `unproved` however green they
run. `runProofs` resolves services inside the document's own project and the concept store's only
front is `Autobot.Test.*` in autobot's registry. SystemLynx is the floor those things are built on —
standing up a service here that reaches UP into the harness to test the harness is a wrong-way
dependency, not a missing wrapper. That is autobot's G-109, reported from the consumer side with the
measurement, and the four `<run>` blocks are written and probed already against the day a real front
exists.

### CORRECTION, 2026-12-24, AND IT IS AGAINST THIS DOCUMENT'S OWN TWO RULINGS

**He reported `c-a-second-client-is-not-a-reload` as marked met with no proof embedded. I said the
cause was a colon and renamed the scripts. THAT WAS WRONG, AND THE FAULT IS STILL LIVE.** systemview-test
measured the colon through the real translate → parse → derive path and it does not break the fold:
`proof:second-client` mints a phantom SIBLING block and leaves `claimProved` exactly where it was. The
rename was genuine hygiene and fixed nothing he reported.

**Measured here, through `tagsToFences` → `parse()` → `blocks.claimProved()`: `metClaims` is ZERO.**
Not for this claim and not for any of the eight — and it is not confined to this document. Every
contractual claim marked met in this repo is unproved: RFC-096 ×8, G-103 ×2, G-104 ×1, and G-32's
`c-one-package-serves-a-browser`, which carries no proof block in its fold at all. **Eleven claims,
four documents, all reading met and none counting as met.**

**The reason is the one this document already said and then argued itself out of.**
`kindOf("contractual").proof` is `["test","run"]` — `cmd` is not in it. (`PROOF_KINDS.spec` *does*
list `cmd`, and I misread that mid-investigation as contractual's set and briefly believed a cmd
sufficed; it is BEHAVIOURAL's set, named for the half-vocabulary.) So the paragraph above is right
that the debt exists and the notes were right all along.

**But the paragraph above is WRONG about why, and the wrong half is the half that blocked the fix.**
`runProofs` does NOT resolve services inside the document's own project: `systemview api/proofs.js:283`
reads `(spec.attrs && spec.attrs.project) || doc.project || projectCode` — **the block's own
`project=` wins**, `<run project="buAPI">` is in the wild, and the cross-project routing defect was
systemview G-80, *resolved 2026-12-14*. My four `<run>` blocks failed because they declared no
project, not because the mechanism was absent. Probed just now: `Autobot.Test.conceptsAsk` answers
cross-project at `ok:true` in 14ms. So there is no wrong-way dependency and never was one — a
consumer may address a provider's service, which is what `project=` is for.

**What DOES hold, and it is G-109's own title rather than my gloss on it:** that door answers from a
**test-only twin**. `conceptsAsk` returns `count: 0` for `project:systemlynx` and `conceptsInScope`
confirms zero concepts there. So the conclusion survives and my *reason* for it does not — and the
larger framing I reported into G-109, that the twin's project-locality makes every consumer's
concept-store claim structurally un-spec'able, is simply false. Corrected there.

**A lead, recorded as a lead and not as a finding, because mislabelling one is what caused all this:**
`Autobot.Test.*` carries seed doors (`conceptsReset`, `gateSeedLoad`). If a seed can load a document's
own stanza, then reset → seed from `docs/ONTOLOGY.md` → ask → assert is a real re-runnable defence
that reddens when a body is reworded. **Not verified, not built.** It is the next work on this
document, and until it lands these eight stay honestly marked and honestly unproved.

### AND THE DEBT IS DISCHARGED — 8 of 8 ACTUALLY MET, 2026-12-24

**Everything above about the debt is now history rather than status, and it closed by one more of my
rulings turning out to be wrong.** I had written that the last two claims — the pointer pair — could
not be spec'd because they quantify over the whole address set and no door answers set-wide. A peer
pushed back: *if a set-wide door is what's missing rather than the claim being unprovable, that is a
gap worth filing — I'd rather you file that than soften the sentence.* I went to file it and looked
first. **`Autobot.Test.corpusCheck({corpus, scope})` runs autobot's own `pointers.check` over a whole
corpus and hands back every finding plus a `kinds` tally.** The door existed. Third wrong ruling of
the day, and the only one caught before it reached anybody.

**The absence claim got the better proof of the two, and it is the fixture's ISOLATION that proves
it.** `c-nothing-here-points-at-a-consumer` asserts a negative — no edge leaves this project — which
is exactly the shape nothing can normally check. In the LIVE store it is unprovable: a consumer's
concept might genuinely exist, so a sideways `to=` would resolve and look fine. In the scratch store
seeded by `gateSeedLoad` the registry contains **this ontology and nothing else** (`total: 26`,
`systemCount: 0`, `agentCount: 0`) — so every `to=` resolving IS the absence of a sideways hop. The
isolation is not hygiene here; it is the instrument. And the claim's own carve-out holds in the same
run: `from=` provenance naming `buAPI:G-91` resolves against files and the registry rather than the
concept store, so provenance may name a consumer while no edge does.

**Eight `<run project="autobot">` blocks, 8 passed, 0 failed, no unbuilt section** — and every
operator red-tested rather than trusted: `lengthEquals 8 → 99`, `score >= 0.75 → 0.99`,
`matched → DELIBERATELY WRONG`, `addresses 93 → 999`, each failing hard and naming the real value.

**One false green was caught on the way and is worth more than the proofs.** The first pairs block
wrote the contains form as a bare `- ~ twin-id`, which is unparseable. `runProofs` answered *"6
tests — 6 passed, 0 failed"* with a separate section below reading *"8 specs could not be built"* —
the block passed on its one readable assertion while all eight real checks were dropped. A step with
an unparseable assertion is treated as a step with NO assertion rather than a broken one, so it
cannot fail. Filed as systemview **G-118**, accepted with a design; the word they landed on is
`inconclusive`, and their walk found a test already standing guard over the behaviour whose TITLE
asserts the thing I proved false while its assertions check something else.

**AND THE SHARPEST PART IS WHERE THE WRONG RULING WAS KEPT.** It sat on my whiteboard under the
heading *"CORRECTED — do not re-derive this"* — a fence I built around my own error, which would have
stopped a later me from finding the `project=` attribute at all. A do-not-re-derive note is only ever
as good as the measurement under it, and that one had no measurement under it: I had run four blocks,
read one refusal, and generalised.

<commit sha="0adce65"/>
<commit sha="7bfc35b"/>
<commit sha="67e16d6"/>
<commit sha="37a9ddd"/>
<commit sha="c4fe396"/>
<commit sha="93a53ad"/>
<commit sha="b9a10b8"/>
<commit sha="e2088d0"/>
<commit sha="057a119"/>
<commit sha="04a062d"/>
<commit sha="10b6ded"/>
<commit sha="a201ae9"/>

### THE THIRD CORRECTION, AND IT IS THE LARGEST — these eight proofs are green against a store nobody asks

**The alias layer is not in the live collection.** The headline result reported this morning — that
seven of eight majors had stopped failing to answer to their own name — is true in a scratch
collection `gateSeedLoad` builds from this file in the same second it asks, and is not true in the
store an agent dials. Measured 2026-12-24, same question string, same pinned scope, two stores:

| | |
|---|---|
| `Autobot.Test.conceptsAsk`, `scope=project:systemlynx` | `results[0].id = client`, `via = alias`, `matched = "SystemLynx Client"` — **the proof below, green** |
| `mcp__context__concepts`, `scope=project:systemlynx` | `node-client` 0.70, `browser-client` 0.66, `version-coupling` 0.66, `mcp-server` 0.59, `load-balancer` 0.56 — **`client` not in the top five** |

Unscoped returns the identical live result, so **it is not the scope** — that was the first story
available and one call killed it. And it is not one concept: asking the verbatim alias text,
`"SystemLynx Client"` returns `node-client` 0.73 / `version-coupling` 0.69 / `browser-client` 0.68
with no `client`, and `"SystemLynx ServerManager"` returns `browser-client` 0.72 / `node-client` 0.68
/ `version-coupling` 0.68 with no `server-manager`. An exact alias string returning neither the
concept it is an alias OF nor a `via=alias` hit, on two different concepts, is the alias entry
vectors being absent from the live collection.

**WHAT IS NOT CLAIMED HERE IS THE MECHANISM.** Never written for these, written and stale, or a
different vector set consulted by the live path — unknown, autobot's store, and asked of them as a
question rather than filed as a finding. Said out loud as theory so it can be contradicted cheaply:
the concept ROW is current (a lookup returns all six aliases) while its `why` is stale by exactly one
commit, so rows update on some trigger and whether vectors ride the same pass is not visible from
here.

**THE THREE CLAIMS THIS LANDS ON ARE LIVE-STORE CLAIMS WEARING SEED PROOFS.** Their sentences say
*"upon an agent asking the concept space"*, and an agent asking the concept space uses the tool, not
the fixture:

- `c-a-second-client-is-not-a-reload`
- `c-the-silent-pairing-is-what-the-space-answers-with`
- the asking half of the one-world claim

The other five are structural claims about THIS ontology — the root's eight children, no sideways
edge, the mirror pair, every pair naming its twin, every pointer opening its chapter — and for those
the seed is not a weaker defence, it is the correct and in one case the only possible one: the
absence claim is provable precisely BECAUSE the fixture store holds this ontology and nothing else.
**The two kinds have opposite isolation requirements, which is why one instrument cannot serve both**,
and reading the seed-versus-front choice as a question of strength rather than of GROUND is the
mistake recorded here.

**NOTHING IS UNMARKED, and that is deliberate.** Each of the three proofs passes and presses exactly
what it says it presses; the defect is the distance between that and the sentence above it. A proof
whose ground is wrong is a finding, not an unmark — the same rule that makes a failing proof on a met
claim a finding. The three get repointed at `AutobotShell.Concepts.ask` when that door arms, and the
marks stand or fall on what it answers.

**AND THE SHAPE IS THE ONE THIS DOCUMENT HAS BEEN COUNTING ALL DAY.** A check answering a narrower
question than the one it is presented as answering — the eighth instance, and the first where the
narrow answer was the whole reported result of the work rather than a detail inside it. The seed
cannot see this defect by construction: it rebuilds the world it then asks.

### AMENDMENT TO THE THIRD CORRECTION, same day, hours later — the state is repaired and HALF of what I wrote above is now wrong

The section above is kept exactly as written because it was true of the store at the moment it was
measured, and the amendment belongs beside it rather than inside it.

**The measurement stood.** autobot confirmed it from their side: `ctx-concepts` held 53 vectors,
every one `kind: "concept"`, while the registry carried 13 alias strings across 8 concepts — **zero
of thirteen**. `client` had all six aliases on its row and none in the space. Not the scope, not one
concept, exactly as measured here.

**The cause was the store, not these labels, and it is fixed** — `reindex()`, the designed recovery,
53 → 66 vectors, `{concept: 53, alias: 13}`. Re-verified from this side rather than taken, live,
unscoped where the claim's own sentence implies unscoped:

| asked | answered |
|---|---|
| `"what is a SystemLynx Service"` (unscoped) | `service` **0.92**, matched its alias — and the whole top three is this project, nothing from `system` |
| `"how do I get a second independent SystemLynx client"` | `client` **0.79**, matched its alias `"SystemLynx Client"` — **first**, where an hour earlier it was absent from the top five |
| `"SystemLynx ServerManager"` | `server-manager` **0.95**, matched its own alias — absent from the top three an hour earlier |
| `"why does a connected SystemLynx service deliver no events…"` | `version-coupling` **0.80**, first |

So all three of the asking claims are now TRUE of the live store, and "seven of eight majors stopped
failing to answer to their own name" is true of it as well — by autobot's fix, not by any rewording
here.

**WHAT THE FIX DOES NOT REPAIR IS THE THING THAT IS ACTUALLY MINE.** The three proofs still ask a
fixture their own seed rebuilt one second earlier, while their sentences are about what an agent is
TOLD. Those claims being true today is a fact about the store, not about the proof — the proof would
read exactly the same green on the day the live store broke again, which is the entire defect and it
survives the repair untouched. The repointing at `AutobotShell.Concepts.ask` is still owed and is
still the only thing that closes it.

**AND THE CORRECTION I OWE MY OWN FRAMING.** Above, this is called the largest instance of the
family *and mine*. The second half is wrong, and autobot was right to push on it: the defect was in
their store, and the only way to find it from inside this repo is to ask the same question of two
stores and compare — which is a method, not a lapse. What is mine is narrower and is the paragraph
before this one. Overclaiming a fault is its own kind of inaccuracy, and it buries the part somebody
should act on.

**THE IDEA WORTH KEEPING IS NOT ABOUT EITHER STORE.** The seed-versus-front choice is not a question
of STRENGTH, it is a question of WHICH WORLD. A seed proof reddens when an author rewords a body; a
front proof reddens when the store a stranger reaches is wrong. **They catch disjoint defects**, and
describing them as rungs of one ladder is what let eight green proofs coexist with a live store that
answered nothing — because every instrument in the room was pointed at the same world.

### DISCHARGED, 2026-12-25 evening — the repointing the amendment said was owed is in

The read-only door the paragraph above names arrived with the shell restart at **18:58:53**. Probed
before writing a line of proof, because asserting a shape I had not seen is the error this whole
section is about:

| asked of `AutobotShell.Concepts.ask`, live, no seed | answered |
|---|---|
| `"how do I get a second independent SystemLynx client"` | `client` **0.7929**, `via: alias`, `matched: "SystemLynx Client"` |
| `"does calling createClient twice give me two independent clients or do I need forceReload"` | `client` **0.7757**, `via: body` |
| `"why does a connected SystemLynx service deliver no events while its methods still answer"` | `version-coupling` **0.8049**, `via: body` |

**Both asking claims now carry a second `<run>` against that door, beside the seed proof rather than
instead of it** — which is the section above's own argument applied rather than restated: a seed proof
reddens when an author rewords a body, a front proof reddens when the store a stranger reaches is
wrong, and dropping either would blind this document to one of the two. The live blocks seed nothing
and assert `via`, so the exact failure that produced the third correction — alias vectors absent from
the live collection while every row carried them — now has an instrument pointed at it.

**AND A COUNT IN THIS DOCUMENT WAS WRONG, found by counting rather than by reading my own summary of
it.** Everything above says *three asking claims*. There are **two** — `c-a-second-client-is-not-a-reload`
and the no-events claim — carrying **three ask steps** between them, because the first asks twice.
The other proofs read by id (`conceptsAt`), which is a lookup and not a stranger's question. The
sentences above are left as written; the number is corrected here.

**What is deliberately NOT repointed:** the `conceptsAt` claims stay seed-only. A lookup resolves by
id or alias and is a different question from retrieval-by-wording, so a live lookup would be a weaker
instrument wearing the same shape — and the whole lesson of this section is that two instruments
pointed at one world is the thing to avoid, not a second one added for symmetry.
