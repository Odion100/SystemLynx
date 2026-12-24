# RFC-096: all three slices built, and the doc debt was never about stale addresses

<report id="RFC-096: all three slices built, and the doc debt was never about stale addresses" as="account" retain="7d"/>

The plan is executed. `docs/ONTOLOGY.md` carries one ontology block at
`scope="project:systemlynx"` — **26 concepts, 57 relations** — and the engine agrees with my own
checker rather than only my checker agreeing with itself.

| | |
|---|---|
| slice 1 | the root, the 8 `index.js` exports, the cross-cutting ten |
| slice 2 | the Router chain, the two servers, `SocketEmitter`, `parseMethods`, the `Tentacle` |
| slice 3 | the documentation those concepts had nothing to point at |
| `docs=` absences | **9 → 1** |
| checker | 26 `docs=` and 7 `from=` resolving, clean |
| engine | `lostBlocks` 0 · `parse()` 1 ontology / 26 concepts / 57 relations |
| gate | 27 suites · 212 jest · browser 11/11 · lint 37 of 37 |

## Slice 3 was the opposite of what the plan said it was

It was written as *"the stale README table, and any concept whose `docs=` names a section that does
not exist."* The stale table was five minutes. **The real content was that `ServerManager`,
`Dispatcher` and the whole Router chain were documented nowhere in this repo**, so nine concepts had
nothing to point at — and the honest alternative to an absent pointer was one that resolves to a
chapter about something else, which this plan measures as the worse failure.

Written into `docs/API.md` from the code: the Router's six ordered stages and the line that explains
`this.req` existing over RPC and not in process; the Express and WebSocket servers as **separate
servers** (and `WebSocket` not existing until `startService` runs — the G-104 trap, now stated where
a consumer reads); `SocketEmitter`'s `$emit`/`emit` split; `parseMethods` including the `useREST`
surprise where naming a method `delete` changes its HTTP verb; `Dispatcher`; and the reserved
argument names with the top-level-only depth and why that depth is load-bearing against `MCPServer`'s
refusal.

Both compatibility tables corrected, in Title Case. They said `2.x | 2.x` while the tree ships
3.7.0 — and the **story** changed, not the number: a browser now installs `systemlynx` itself, so the
client README opens with the notice that it is frozen at 3.4.1 and being retired.

## Two defects I introduced and caught, both in this sitting

- **I reopened the fold I had just fixed.** At `93a53ad` I fixed three swallowed proofs caused by a
  grammar tag in angle brackets inside backticks, wrote the rule into the store, and **two commits
  later, in the paragraph explaining that very mechanism**, typed `<ontology scope="…">` into a
  sentence. Second instance in one day, same file, note already written.
- **A colon-name in prose became an empty block.** `parse()` returned a top-level block named
  `G-91`, `kind: "inline"`, resolving to nothing. `lostBlocks` was **0** and the document looked
  perfect — nothing was lost, something extra was *created*, and only enumerating what the parser
  returns showed it. It sat inside systemview-test's countersignature, so the fix is one pair of
  backticks with every character of their text unchanged.

## What is not done, and none of it is in this repo's hands

- **Five claims are unmet behind one thing:** the concept store holds **zero concepts**. Registration
  rides the index pass and the running shell predates that wiring, so indexing writes chunks and
  registers nothing. It needs a shell restart.
- **The claims-completeness press** has not been made.
- **`commitLinks` does not agree** — 7 crossed, 16 one-way, all mine, from naming the objective where
  the plan commissioned the work. Corrected forward only; the trailers are in pushed history.
- **One concept still carries no `docs=`** — `socket-dispatcher`, the Client's socket half, and it
  says why.
- **I did not look at the render.** The window was pulled up and photographed; the shot showed another
  app in front. Everything I can testify to about this document is parser-level.
