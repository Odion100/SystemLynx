# `createApp(undefined)` silently builds a bare express app — a broken service boots looking healthy

<gap id="G-125" by="buAPI" subscribe="buAPI|systemlynx"/>

**REGISTERED 2026-12-25, not yet judged.** Dropped by buAPI on 2026-09-19, before a gap registered by carrying a leaf. Adding the leaf makes it VISIBLE — a row, a state, a place in the counts — and nothing more: it carries no `accepted=` because acceptance is a judgment this repo owes it separately, and a reader must not read registration as agreement. The claims stay the filer's to write or mine to write on resolving; none has been invented here on another project's behalf.

**Dropped by buAPI, 2026-09-19.** A defect, and a costly one: it converted a one-character
mistake into a platform-wide outage that presented as five dead services.

## The defect

`systemlynx/ServerManager/components/Server.js:8`

```js
const server = customServer || express();
```

The fallback cannot distinguish **"no argument was passed"** (give me a default — correct) from
**"an argument was passed and it is `undefined`"** (something upstream failed — should be loud).
Both take the same branch, so SystemLynx quietly substitutes a bare `express()` for the app the
consumer meant to hand it.

The substituted app is not the consumer's app. It carries none of the consumer's middleware —
in buAPI's case no `express-session`, no CORS configuration, no cookie setup, none of the
`common/server` wiring every service depends on.

## What it looks like when it happens

Every buAPI service does:

```js
const { app: server } = require("../common/server");
const App = createApp(server);
```

When that destructure yielded `undefined`, all five services:

- **started without error**
- **bound their ports** — `lsof` showed every service listening
- **registered with the load balancer** — the LB served their full module manifests
- **failed every single request** with `Cannot read properties of undefined (reading 'authenticated')`,
  thrown from the consumer's own auth middleware reading `req.session` on an app that never had
  a session layer

Both the CLI (`systemview test`) and the SystemView MCP reported *"the services did not answer"*,
which is indistinguishable from a dead process. The services were alive, registered, and
comprehensively broken.

## Why it bites

**The failure surfaces far from its cause, wearing someone else's name.** The visible error
points at the consumer's auth middleware. Nothing in the message, the logs, or the process state
mentions the app substitution — the one fact that explains everything. Diagnosis meant reading
the consumer's auth chain, then its session store, then its server module, then finally the
SystemLynx source.

**Every listening-but-broken signal is a lie.** Ports bound and an LB registration are exactly
the signals an operator (or an agent) checks to decide a service is up. A service that passes
both while answering nothing defeats health checking at the level everyone actually uses.

**It is a silent failure in the one place that can afford to be loud.** `createApp` is called
once per service at boot. There is no hot path to protect and no reason to be forgiving: the
consumer either meant to pass a server or meant to pass nothing, and `undefined` after an
explicit argument is never a third valid intent.

**The upstream causes are ordinary.** A refactor that moves `common/server.js` to
`common/server/index.js`, a stale file shadowing a directory in Node's resolution, a circular
require resolving to a partial module, a typo'd destructure key — all yield `undefined`, and all
currently boot green.

## Suggested shape

Distinguish the two cases by **arity**, not truthiness:

```js
module.exports = function createServer(...args) {
  const express = require("express");
  if (args.length > 0 && !args[0]) {
    throw new Error(
      "createApp(server): a server argument was passed but is undefined — " +
      "check the module it came from. Pass no argument to use a default express app."
    );
  }
  const server = args[0] || express();
  ...
```

`createApp()` and `createApp(myApp)` are unchanged. `createApp(undefined)` — which today is
always a bug at the call site — names itself at boot instead of at the first request.

Worth applying the same check anywhere else a consumer-supplied object falls back through `||`.

## How it was found

buAPI, 2026-09-19. `touch common/server.js` (a stale nodemon-revive habit) created an empty file
at a path deleted in commit `66783d3`, when that module became `common/server/index.js`. Node
resolves `require("../common/server")` to the **file** before the directory, so every service
destructured `{ app }` off `{}` and handed `createApp` an `undefined`. Deleting the stray file
restored all five services; the buAPI suite went straight back to green.
