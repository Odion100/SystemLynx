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

<claim label="A browser installs one package and it builds" id="c-one-package-serves-a-browser" kind="contractual">
A web project installs `systemlynx`, imports the client, and builds — without polyfilling a Node
built-in.
</claim>

<claim label="There is not a second client package to be version-skewed against this one" id="c-no-second-client-package-to-skew-against" kind="behavioural">
A web project reaching for a SystemLynx client finds one package to install, so there is no second
published client that can drift out of step with this one or leave somebody holding the older of two
answers to the same question.
</claim>

<claim label="A browser is not asked to install the server" id="c-a-browser-does-not-install-the-server" kind="behavioural">
A web project that only consumes services does not end up with the HTTP server, the upload
middleware or the socket server in its dependency tree.
</claim>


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

**Defect 2 is the part that needs the ruling.** Defect 1 makes a browser able to *build* against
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

**Order:** defect 1 lands alone and unblocks RFC-64 and RFC-65. Defect 2 waits on the ruling above,
and the version-skew cost the report names is answered by defect 1 regardless, since one package is
one version line.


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
