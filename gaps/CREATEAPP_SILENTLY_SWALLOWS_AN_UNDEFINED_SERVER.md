# `createApp(undefined)` silently builds a bare express app — a broken service boots looking healthy

<gap id="G-125" by="buAPI" subscribe="buAPI|systemlynx"/>

**REGISTERED 2026-12-25, not yet judged.** 2026-09-19 is buAPI's drop date. CORRECTED 2026-12-25: the file landed here on 2026-12-01 in `23fb7e9`, whose own message calls this document UNREAD, and the first leaf in this repo appeared 2026-12-11. So it arrived before there was anything to register with — and the commit that brought it in already knew it had not been read. Adding the leaf makes it VISIBLE — a row, a state, a place in the counts — and nothing more: it carries no `accepted=` because acceptance is a judgment this repo owes it separately, and a reader must not read registration as agreement. The claims stay the filer's to write or mine to write on resolving; none has been invented here on another project's behalf.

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

## Answer — ACCEPTED 2026-12-25, by systemlynx

**Accepted without reservation. This is the defect this seat exists to care about.** A framework that
hangs is worse than one that fails, and a framework that boots looking healthy while serving nothing
is worse than either — a consumer can catch an error, and nobody catches a service that bound its
port, registered its full module manifest with the load balancer, and answers every request with
somebody else's exception. This document's own sentence is the finding: *every listening-but-broken
signal is a lie*. Those are the two signals an operator and an agent both check, and a service that
passes both while answering nothing defeats health checking at the level everyone actually uses.

The cost is already measured and it is not theoretical: a one-character mistake presented as five
dead services, and diagnosis ran through the consumer's auth chain, its session store and its server
module before reaching SystemLynx at all. The failure surfaced wearing someone else's name.

Nothing in the registry designs this. Checked: no RFC and no arc covers it.

## Design

`ServerManager/components/Server.js:9` is `const server = customServer || express();`. The fallback
cannot tell *no argument* from *an argument that is undefined*, and `arguments.length` can:

```js
module.exports = function createServer(customServer) {
  const express = require("express");
  if (arguments.length > 0 && customServer == null)
    throw new Error(
      "createApp/createService was given a server argument that is " + String(customServer) +
      ". Pass no argument to get a default express app, or pass a real one. " +
      "A server that arrives undefined is an upstream failure, not a request for the default."
    );
  const server = customServer || express();
```

**`arguments.length` rather than a default parameter, deliberately.** A default parameter
(`customServer = express()`) fires for an explicit `undefined` too, which is the exact conflation
being fixed — it would substitute the bare app silently and look like it had addressed the gap.

**Throw rather than warn.** `createApp` runs once per service at boot. There is no hot path to
protect, and a warning on a boot that then proceeds is the same lie one rung quieter: the ports still
bind, the manifest still registers. The consumer either meant to pass a server or meant to pass
nothing, and this document is right that `undefined` after an explicit argument is never a third
valid intent.

**Also `null`.** `== null` catches both, because a destructure that yields `null` is the same upstream
failure wearing a different value.

**Order:** one commit — the guard, a spec asserting a bare `createService()` still builds its default
app and that `createService(undefined)` refuses by name, and the message checked for naming the value
it received.

## The design above was WRONG ABOUT WHERE, and it was measured rather than argued — 2026-12-26

**Implemented verbatim where this document put it, `require("systemlynx")` throws at module load.**
Not a style objection: the package would not import at all, for every consumer.

```
Error: createApp/createService was given a server argument that is undefined...
    at createServer      (systemlynx/ServerManager/components/Server.js:10:11)
    at createServerManager (systemlynx/ServerManager/ServerManager.js:26:18)
    at Object.<anonymous>  (index.js:12:32)
```

**Why.** `createServer` is *always* called with exactly one argument — `ServerManager.js:26` is
`createServer(customServer)` unconditionally — so `arguments.length > 0` is always true down there,
whatever the consumer did. And `index.js:12` builds the package's default `ServerManager` with no
arguments at all. The design's reasoning for preferring `arguments.length` to a default parameter is
CORRECT and is kept; it simply placed it three layers below the only place that fact exists.

**The same trap sits one level up**, which is why the fix did not just move down-to-up by one:
`App.js:37` always calls `createService(server, WebSocket, systemContext)` with three arguments, so a
guard in `createService` breaks a bare `createApp()` the same way.

**And App cannot sidestep it by passing a constructed app instead of `undefined`** — `Server.js`'s
`!customServer && server.use(cors…)` branch means *"no server was given"* is load-bearing downstream.
Substituting `express()` would silently drop the CORS middleware. So the absence genuinely has to
travel as an absence.

**Where it landed: `createApp`** — `App.js`, at the top, keyed on its own `arguments.length`. That is
the door this gap was filed against and the one a consumer calls.

**WHAT IS NOT COVERED, said plainly rather than left for a reader to discover.** A direct
`createService(undefined)` — `createService` is exported too — still builds a bare app silently.
Closing that uniformly means threading an explicit *was-a-server-given* fact from both consumer doors
down through `createServerManager` to `createServer`, so the CORS branch keys off the same fact
instead of `!customServer`. That is four files and the framework's whole construction path, which is
more than this gap asked for; it is recorded here as separately decidable rather than done quietly or
pretended away.

**Proved by reddening, both directions, because a guard can be wrong two ways.** Disabling it turns
`undefinedOutcome` and `nullOutcome` to `built` with both name-checks false — the exact behaviour this
gap describes. Making it OVER-broad (dropping the `arguments.length` check, which is what a default
parameter would do) breaks `require` outright. The spec asserts the bare `createApp()` path alongside
the two refusals for that reason: a guard that refused everything would satisfy the refusal half.


<claim id="c-a-service-handed-nothing-refuses-at-boot" by="systemlynx" kind="contractual" state="met" at="1798293107703" note="MET AT THE CONSUMER DOOR, AND THIS GAP'S OWN ACCEPTED DESIGN WAS WRONG ABOUT WHERE — measured, not argued. Implemented verbatim in createServer as the Design section specifies, `require('systemlynx')` THROWS AT LOAD: createServer is always called with exactly one argument (ServerManager.js:26 is an unconditional createServer(customServer)), so arguments.length > 0 is always true down there, and index.js:12 builds the default ServerManager with no arguments at all. The package would not import, for every consumer. The design's reasoning for preferring arguments.length to a default parameter is correct and is kept; it placed the check three layers below the only place that fact exists. The same trap sits one level up — App.js:37 always passes three arguments to createService — and App cannot sidestep it by substituting a constructed express app for undefined, because Server.js's `!customServer && server.use(cors…)` branch makes 'no server was given' load-bearing downstream, so the absence has to travel as an absence. LANDED at createApp (App.js, top, keyed on its own arguments.length): a bare createApp() still builds its default app, createApp(undefined) and createApp(null) each refuse and name the value that arrived. PROVED BY REDDENING IN BOTH DIRECTIONS, because a guard can be wrong two ways: disabling it turns undefinedOutcome and nullOutcome to 'built' with both name-checks false — the exact behaviour this gap describes — and making it OVER-broad (dropping the arguments.length check, which is what a default parameter would do) breaks require outright. The spec asserts the bare createApp() path alongside the two refusals for that reason: a guard refusing everything would satisfy the refusal half. NOT COVERED, stated rather than left to be discovered: a direct createService(undefined) still builds a bare app silently — createService is exported too — and closing that uniformly means threading an explicit was-a-server-given fact from both consumer doors down through createServerManager to createServer so the CORS branch keys off the same fact instead of !customServer. Four files and the framework's whole construction path; recorded in the document as separately decidable rather than done quietly. Gate green at 27 suites / 212 jest / browser 11/11, lint baseline unchanged at 37 of 37; Test doors 9/9.">
When a consumer builds a service and the server it meant to hand over arrives as undefined or null,
the boot stops with a refusal naming the value that arrived, rather than binding a port and
registering a manifest for an app the consumer never built.

Asserted as five facts, not one: a bare `createApp()` still builds its default express app, and
`createApp(undefined)` and `createApp(null)` each refuse AND name the value that arrived. The bare
path is in there deliberately — a guard that refused everything would satisfy the refusal half and
break `index.js:16`'s own module-load call, which is exactly what the over-broad mutation did.

The message is checked for NAMING THE VALUE because that is this claim's own wording, rewritten from
a first draft that said "says so by name" — whose name was unplaceable, and two honest checkers would
have accepted different messages.

<cmd>
cd ~/Systemly/SystemLynx && node -e 'const {createApp}=require("./index.js"); createApp(); try{createApp(undefined)}catch(e){console.log(e.message)}'
</cmd>
<test>Test.App.refusesAnUndefinedServer</test>
</claim>

**This sentence said `says so by name` and that was unplaceable.** Whose name — the parameter, the consumer's app, or the upstream that produced the undefined? Two honest checkers would have accepted different messages and nothing would have reconciled them. It now names what the refusal must carry: the value that arrived.

<ontology label="createApp silently swallows an undefined server" scope="project:systemlynx" at="1798240000000">

<uses ref="concept:project:systemlynx:client" relationship="the other end of the same rule — the framework is trusted to hand back a working surface, and a constructor that substitutes a bare app for a missing one breaks that trust at boot instead of at the call"/>
<uses ref="concept:system:gap" relationship="what this document is: a framework defect filed into the framework's own repo, measured from a platform that boots against it"/>

</ontology>
