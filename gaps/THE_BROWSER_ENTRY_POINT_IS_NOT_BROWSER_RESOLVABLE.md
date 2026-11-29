# G-32 — the browser entry point is not browser-resolvable, so a second client package has to exist

::gap{id=G-32 arc=ARC-001-O-socket-leak subscribe=BUApp}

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

::::claim[A browser installs one package]{id=c-one-package-serves-a-browser}
A web project installs `systemlynx`, imports the client, and builds — without polyfilling a Node
built-in and without a second client package existing to be version-skewed against this one.
::::

::::claim[A browser is not asked to install the server]{id=c-a-browser-does-not-install-the-server}
A web project that only consumes services does not end up with the HTTP server, the upload
middleware or the socket server in its dependency tree.
::::
