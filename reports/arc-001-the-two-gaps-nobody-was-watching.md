# ARC-001's two gaps, and the design that was wrong

<report id="ARC-001's two gaps, and the design that was wrong" as="account" retain="7d"/>

An idle nudge on a `job:arc-development` run that had stood at 0/9 for three weeks. What it found
was the opposite of what the run's own framing said.

## The run was aimed at the wrong thing, and sat open for a reason worth knowing

The hook pointed this job at **ARC-001**, which is BUApp's arc. Its members are `BUApp|buAPI|BUStudio`;
systemlynx is not on it and owns no objective in it. `O-socket-leak` has read `state="done"` since
**2026-12-06**. So the arc half was never mine and is closed.

**Why it kept being chased with a report already attached:** the run carried
`attachments: [{kind: "report", ...}]` and **no `status`**. Abandonment needs the word *and* the
account — the report alone never stops the nudge. My own whiteboard said this run "was abandoned with
an account", which was half true, and the missing half was the half that does the work.

## And the gaps under it were mine, open, and unmarked

`registry({arc: "ARC-001"})` matched **nothing** — both gaps serve the *objective* address, not the
bare arc, and the filter is exact. Asking for systemlynx's gaps instead:

| | | |
|---|---|---|
| **G-31** | `state=accepted`, unresolved | 3 claims, none marked |
| **G-32** | `state=accepted`, unresolved | 3 claims, none marked |

Six claims serving an objective somebody else had already closed.

## G-31 — one of three sites had the fix and no lock

The claim names three sites. Two carried locks; the **browser** half had the fix and no test — the
same *a fix in one is not a fix* failure one level up, in the suite rather than the source. And
`c-boot-survives-a-dead-peer` had no coverage at all: `failed_connection` appeared **exactly once in
the whole repo**, in `loadServices.js:25`, asserted by nothing.

Both locked. Each check carries **its own deadline, under the runner's**, because before the fix
there is no failure to assert on — the promise never settles, so a check without its own clock reads
*"too slow"* or hangs CI instead of naming the defect. Reddened against the pre-fix expression: the
browser suite goes 10/10 → 8/10 and the boot spec prints **NEVER SETTLED**, which is the host never
binding its port.

<commit sha="501b00d"/>
<commit sha="a94afa1"/>
<commit sha="656fbd8"/>

**The leaf stays `accepted` with every claim met**, and that is the finding a consumer can feel: the
fix is in **no published package**. `systemlynx@3.6.2` shipped 2026-10-27, five weeks before the fix
— zero forwards, zero settles in the tarball — and the client is at **3.4.1**, which is the exact
version BUApp pinned to close `O-socket-leak`. The objective was closed against a package that does
not carry the fix.

<commit sha="ccf93ce"/>

## G-32 — the accepted design was wrong, and only a bundler could say so

The design — mine, accepted 2026-12-01 — said to move each Node `require` behind the `isNode` guard
that already exists, and stated the mechanism as *"the bundler does not know which environment it is
in, because the require sits at module top level while the guard sits at the call."*

**False.** A bundler resolves every static `require` it can see, anywhere in the graph, guard or no
guard. I made all three moves exactly as designed and esbuild failed on exactly the same three
built-ins. **A claim marked met on the designed fix would have been met against a build that does not
build.**

What works is the mechanism the `browser` field exists for — the Node-only modules mapped to `false`.
`npm run browser:bundle` is the lock: it writes the gap's own repro line into a temp package, bundles
it for the browser, and then **runs** the bundle with `process` undefined, which is what makes
`isNode` false. Build-only would pass over a bundle whose first statement throws.

<commit sha="29fd5ff"/>
<commit sha="a9973db"/>

Claims 2 and 3 are **unmet and say what happens instead** — `systemlynx-client` still exists and is
still published, and `dependencies` still carries the server. Defect 2 awaits BUApp's ruling; my read
is that it should be narrowed rather than built toward, since both routes out are worse than the
status quo in a way a consumer feels.

## What this did not verify

- **No browser ran it.** The bundle is executed in a `vm` context shaped like a browser. That proves
  `process`-undefined behaviour and nothing about a real engine.
- **`npm run browser:bundle` is not in `npm run gate`** — esbuild is fetched through npx, so the gate
  would need the network. It can rot without anything noticing.
- **Nothing here is delivered.** Every commit is source-only.
- `retain=7d` sits inside the handbook's `1d–7d` for a sitting's account; a note in the store says
  30d once commits land. Two sources disagree and I took the handbook's range.

## What the next person picks up

1. **Two publishes.** `systemlynx@3.6.3` is bumped and needs an OTP. **`systemlynx-client` is still
   3.4.1 locally — the same as published — so it needs a version bump first.** That one is mine, not
   his, and until it happens G-31 reaches nobody.
2. **BUApp owes a ruling** on G-32's defect 2, and should know their 3.4.1 pin does not carry G-31.
3. **`file` and `files` are reserved top-level argument names** — reported by autobot-92 and verified
   here: `extractFilesFromArguments` hijacks any top-level argument carrying either and swaps the
   value for `"__files__"`, so an ordinary `{ files }` payload dies in transport naming nothing the
   caller did. Not in this run; mine to fix.
