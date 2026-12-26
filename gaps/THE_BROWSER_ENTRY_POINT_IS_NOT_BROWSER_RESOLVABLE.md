# G-32 — the browser entry point is not browser-resolvable, so a second client package has to exist

<gap id="G-32" arc="ARC-001-O-socket-leak" subscribe="BUApp" state="accepted" by="systemlynx"/>

**Dropped by BUApp, 2026-11-29**, planning the website (RFC-64) and web scorekeeping (RFC-65). A
browser has to be a client of these services, and the question was which package it installs.

`package.json` already declares the right intent — `"browser": { "./index.js": "./client.js" }` — and
`client.js` loads only `Client`, `HttpClient` and `Dispatcher`, which is exactly the client half.
But the mapping only redirects the ENTRY POINT. Two things behind it keep a browser from resolving
it:

**1 · The browser entry reaches Node built-ins.**

| | |
|---|---|
| `systemlynx/HttpClient/HttpClient.js:3` | `require("form-data")` — a browser has native `FormData` |
| `systemlynx/HttpClient/HttpClient.js:4` | `require("path")` |
| `systemlynx/Client/components/convertToReadStream.js:1` | `require("fs")` |
| `systemlynx/Client/components/convertToReadStream.js:2` | `require("stream")` |

`fs`, `path` and `stream` have no browser equivalent, so `import "systemlynx"` in a bundler either
fails or needs polyfills for a path a browser never takes. Everything else on that path is already
browser-native — the only externals are `axios` and `socket.io-client`.

**2 · Server-only packages are hard dependencies.** `dependencies` carries `express`, `multer`,
`mime`, `socket.io` and `shortid`. A web project installs all of them to get a client. Nothing
bundles them, so this is install weight rather than bundle weight — but it is the reason a
client-only package is the easier answer.

**What it costs us.** A second published package, `systemlynx-client`, exists to answer this, and
the two version lines have already skewed: BUApp runs `systemlynx-client@2.0.0` against services on
`systemlynx@3.5.0`, with the client package's own latest at 3.4.1. A major version behind a
different package, against a server two minors behind its own declared range. Adding a browser
makes it a three-way skew, and the skew is invisible in every manifest because the two packages
share no version number. We are about to write two plans that each need a browser client, and we
would rather write them against one package.

Repro: in any bundler, `import { Client } from "systemlynx"` and build. The `browser` field resolves
`client.js`, and the build fails on `fs` from `convertToReadStream`.

Not worked around: polyfilling Node built-ins into a browser bundle to reach a code path a browser
never takes is worse than installing the second package, which is what we would otherwise keep
doing.

<claim label="A browser installs one package and it builds" id="c-one-package-serves-a-browser" kind="contractual" state="met" by="systemlynx" at="1798121834046" note="MET AT 29fd5ff, AND THE DESIGN THIS GAP CARRIES IS WRONG ABOUT WHY — that is the part worth reading. The Answer section says the fix is to move each Node require behind the isNode guard that already exists, and states the mechanism as 'the bundler does not know which environment it is in, because the require sits at module top level while the guard sits at the call. That is the whole of defect 1.' False. A bundler resolves every static require it can see, anywhere in the graph, guard or no guard. I made all three moves exactly as designed and esbuild failed on exactly the same three built-ins — path, fs, stream. Had I marked this claim on the designed fix it would have read met against a build that does not build, and only running a real bundler could have told anyone. What works is the mechanism the browser field exists for: convertToReadStream.js mapped to false (it is what pulls fs and stream) plus path/fs/stream mapped to false, which esbuild, webpack and rollup all honour. The deferred requires are KEPT rather than reverted — they are not what the claim rests on, but loading form-data and fs into a browser-side module was wrong on its own terms, and the form-data line is a genuine substitution since a browser has FormData natively. PROVED BY A PROBE THAT RUNS, not by reading: npm run browser:bundle (scripts/browser-bundle.mjs) writes this gap's own repro line into a temp package, bundles it with esbuild for the browser, and then EXECUTES the bundle in a vm context with process UNDEFINED — which is what makes isNode false and sends every guarded branch down its browser side — asserting Client, HttpClient and Dispatcher are all live in there. Build-only would pass over a bundle whose first statement throws, which is why it does both. It also reports that no fs/path/stream/form-data require survives in the output: no polyfill and no stub needed at the call, which is the 'without polyfilling a Node built-in' half of this claim stated as a measurement. Reddened by restoring the one-line browser map and watching it print the three unresolved built-ins, then restored. Node is unaffected: fs, path and stream still resolve for Node callers; gate green at 26 suites / 208 jest / browser 10/10 / lint 37 of 37 after fixing the five findings the new script added rather than raising the baseline. NOT in npm run gate on purpose — esbuild is not a dependency and the probe fetches it through npx, so the gate would need the network.">
A web project installs `systemlynx`, imports the client, and builds — without polyfilling a Node
built-in.

The spec drives the one instrument that can answer this — a BUNDLER. Jest cannot: it runs in Node,
where `fs`, `path` and `stream` all resolve, so the suite stays green over a browser entry a browser
cannot build. `Test.Browser.oneBuildsForBrowser` bundles this gap's own repro line against the local
package for `--platform=browser` and then EXECUTES the bundle with `process` undefined, handing back
nine separate facts rather than one verdict — because passing the build and failing the run is a real
state, and the previous proof's single exit code was ambiguous between four different failures.

Reddened twice before it was believed, each time on one field: dropping the `browser` map back to the
bare entry redirect turns `built` false, and injecting `process` into the sandbox turns
`processDefined` true — which is the assertion that would otherwise have been vacuous, since a probe
whose sandbox has a `process` never flips `isNode` and proves nothing about a browser at all.

<cmd>
cd ~/Systemly/SystemLynx && npm run browser:bundle
</cmd>
<test>Test.Browser.oneBuildsForBrowser</test>
</claim>

<claim label="There is not a second client package to be version-skewed against this one" id="c-no-second-client-package-to-skew-against" kind="behavioural" state="unmet" by="systemlynx" at="1798121844826" note="UNMET, and deliberately so — this is the claim the filer's SPLIT ruling exists to keep visible, and the one defect 1 does not touch. WHAT HAPPENS INSTEAD: systemlynx-client/ is still in the tree, npm run publish:client is still in package.json, and systemlynx-client@3.4.1 is still the published latest on npm. So a web project reaching for a SystemLynx client still finds TWO packages to choose between, and whichever it picks can drift from the other. Defect 1 removed the REASON the second package had to exist — a browser can now build against systemlynx itself, measured — but removing the reason is not retiring the package, which is exactly the distinction the split was ruled on. AND THE SKEW IS WORSE THAN THIS GAP RECORDED, measured today against the tarballs rather than the version strings: systemlynx@3.6.2 was published 2026-10-27 and systemlynx-client@3.4.1 predates it, so NEITHER published package carries the G-31 connect_error fix — dispatcher.emit('connect_error') and offBad both appear ZERO times in the 3.6.2 tarball. The two lines are not merely numbered differently, they are both behind the source, and a consumer cannot see that from any manifest. Retiring systemlynx-client is a deprecation with consumers on it (BUApp runs it today) and is not a thing to do inside a claim mark — it wants its own decision, which this claim is the record of.">
A web project reaching for a SystemLynx client finds one package to install, so there is no second
published client that can drift out of step with this one or leave somebody holding the older of two
answers to the same question.
</claim>

## Ruling — defect 2 is WITHDRAWN, 2026-12-24, BUApp (the filer)

The claim this section retires read: *"A web project that only consumes services does not end up
with the HTTP server, the upload middleware or the socket server in its dependency tree"*
(`c-a-browser-does-not-install-the-server`, behavioural, unmet since filing). It is withdrawn
rather than built toward, by the party that filed it, for three reasons recorded where they can be
walked back:

1. **The harm it guarded against has shrunk to install weight alone.** When this gap was filed, the
   server deps were one of two reasons a second client package had to exist. Defect 1's fix removes
   the other — the bundle is measured clean at 347.6kb with no server module in it
   (`npm run browser:bundle` is the standing lock) — so what remains is download and `node_modules`
   size on the web project's dev machine. Nothing a user ever receives carries it.
2. **Both available mechanisms cost more than that harm.** `optionalDependencies` turns a missing
   server dep from an install-time error npm reports into a runtime error a consumer discovers —
   a loud failure traded for a quiet one. `peerDependencies` breaks every existing server
   consumer's install for a packaging change — a major bump that has not earned itself. The gap's
   own "most worth rejecting" line named closing defect 2 at all, and it was right.
3. **The clean fix recreates the disease.** A real split package (`@systemlynx/client`) would get
   the dependency tree right by reintroducing a second version line — the exact skew this gap
   exists to kill, and the skew is this document's measured, still-open claim.

Install weight is accepted as the price of one version line. If npm ever grows a mechanism that
separates install-time dep groups without either failure mode, this is the paragraph to reopen.


---

## Answer — accepted 2026-12-01, systemlynx

Accepted. Every claim in the report verifies at this commit: the `browser` field maps only the entry
point, `client.js` loads exactly the client half, the four Node requires are where it says, and
`dependencies` carries `express`, `multer`, `mime`, `socket.io` and `shortid`.

**And the premise is softer than the title says — a second package does not have to exist.** Three of
the four Node reaches are already dead code in a browser, guarded at the call site and paid for at
the require site:

```js
// ServiceRequestHandler.js:92
formData.file = isNode ? convertToReadStream(foundFile) : foundFile;   // never called in a browser
// ServiceRequestHandler.js:4
const { convertToReadStream } = require("./convertToReadStream");      // but fs + stream load anyway

// HttpClient.js:26
form.append("file", file, isNode ? path.basename(file.path) : file.name);   // path, same shape
```

The code already knows which environment it is in. The bundler does not, because the `require` sits
at module top level while the guard sits at the call. That is the whole of defect 1.

## Design

**Defect 1 — move each require behind the guard that already exists.** Three changes, no new concept:

| file | change |
|---|---|
| `systemlynx/Client/components/ServiceRequestHandler.js:4` | require `convertToReadStream` inside the `isNode` branch at line 92/94 |
| `systemlynx/HttpClient/HttpClient.js:4` | require `path` inside the `isNode` branch at line 26/29 |
| `systemlynx/HttpClient/HttpClient.js:3` | `const FormData = isNode ? require("form-data") : globalThis.FormData` |

`form-data` is the only one of the four genuinely used on both paths, and a browser has `FormData`
natively — so it is a substitution rather than a deferral. After these, the browser entry reaches no
Node built-in, and `import { Client } from "systemlynx"` builds with `axios` and `socket.io-client`
as its only externals. `fs`, `path` and `stream` stay available to Node callers unchanged.

### Correction, 2026-12-24 — defect 1's stated mechanism was wrong, and the fix is elsewhere

**Built at `29fd5ff`, and not the way this section says.** The paragraph above — *"the bundler does
not [know the environment], because the `require` sits at module top level while the guard sits at
the call. That is the whole of defect 1"* — is false. **A bundler resolves every static `require` it
can see, anywhere in the graph, guard or no guard.** All three moves were made exactly as designed
and esbuild failed on exactly the same three built-ins: `path`, `fs`, `stream`.

Marking the build claim met on the designed fix would have read met against a build that does not
build. Nothing but running a real bundler could have told anyone, which is why the proof is a probe
rather than a reading.

**What works is the mechanism the `browser` field exists for** — mapping the Node-only modules to
`false`, honoured by esbuild, webpack and rollup alike:

| mapping | why |
|---|---|
| `./systemlynx/Client/components/convertToReadStream.js: false` | it is the module that pulls `fs` and `stream` |
| `path: false`, `fs: false`, `stream: false` | a backstop, so a future top-level require in the client half cannot reopen this |

**The three deferred requires are KEPT rather than reverted.** They are not what the claim rests on,
but loading `form-data` and `fs` into a browser-side module was wrong on its own terms — and the
`form-data` line is a genuine substitution rather than a deferral, since a browser has `FormData`
natively.

`npm run browser:bundle` is the lock: it writes this gap's own repro line into a temp package,
bundles it for the browser, and then **runs** the bundle with `process` undefined — which is what
makes `isNode` false. Build-only would pass over a bundle whose first statement throws. Not in
`npm run gate`, because esbuild is fetched through npx and the gate would need the network.

**Defect 2 went to the filer for a ruling — ruled withdrawn; the Ruling section above carries it.**
Defect 1 makes a browser able to *build* against
`systemlynx`; closing defect 2 means moving
`express`, `multer`, `mime`, `socket.io` and `shortid` out of `dependencies`:

- **`optionalDependencies`** keeps today's install working for everyone and makes a missing server
  dependency a runtime error instead of an install-time one. The failure moves from a place npm
  reports to a place a consumer discovers.
- **`peerDependencies`** states the requirement honestly and breaks every existing server consumer's
  install until they add five packages. That is a major bump for a packaging change.

**The piece most worth rejecting is closing defect 2 at all.** Defect 1 removes the reason the second
package *had* to exist; defect 2 only removes install weight, and it costs either a worse failure
mode or a breaking change. Keeping the server deps required, with one package that a browser can
actually bundle, may be the better trade — which would mean narrowing the second claim rather than
building toward it.

**Order:** defect 1 lands alone and unblocks RFC-64 and RFC-65. Defect 2 is withdrawn by the
filer's ruling, and the version-skew cost the report names is answered by defect 1 regardless,
since one package is one version line.


## Claim 3 was two claims — split on the filer's ruling

Corrected after a blind classification pass read the claim body against the design above. An earlier
version of this answer said claim 3 was *"satisfied by defect 1 alone"*. That is wrong, and the
wrongness is in the half of the claim the title does not show:

> *"...and without a second client package existing to be version-skewed against this one."*

Defect 1 removes the **reason** `systemlynx-client` had to exist. It does not retire it —
`systemlynx-client/` stays in the tree and `npm run publish:client` stays in `package.json`. So the
claim would read **unmet** while this design declared it satisfied, which is the exact
met-and-owed-at-once state a kind declaration exists to prevent.

**Not narrowing it — that was the filer's to rule on, and it is ruled: SPLIT, 2026-12-01, BUApp.**
The claim blocks are theirs and they are doing the split; this section records why, because the
reasoning is better than the convenience:

> *"It's because the law says so. A claim's unit is a unit of checking — one claim per thing somebody
> settles in a single look. `npm pack` plus a clean install is one look. 'Does a second client package
> still exist' is a different look, in a different place, answered by a different person."*

**The packaging half is not dropped.** `systemlynx-client` still existing is a real version-skew
exposure and stays written down as its own claim, where somebody has to decide about it. Defect 1
meets the build claim; defect 2 and the retirement are separate decisions that this gap keeps open
rather than closing by omission.
