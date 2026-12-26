# SystemLynx — the reference ontology

<ontology scope="project:systemlynx" label="SystemLynx" at="1798120000000">

<concept id="systemlynx" label="SystemLynx" docs="corpus:systemlynx:README.md#Service.module(name, constructor [,options])">
The framework every project here is built on: one way for a browser, an app, or another service to
reach a module's methods and hear its events, over HTTP and a socket, with the connection, the
reconnect, the retry and the message framing already written. A module is a plain object whose
methods are assigned to `this` — nothing is a handler, nothing takes a request — which is what lets
the same object be hosted, called in process, or wrapped for a test without changing a line.

`index.js` exports eight abstractions and this concept's parts are exactly those eight. That is a
statement about what the package EXPORTS, not a claim that every consumer meets all eight: a
consumer building a service meets App or Service, a consumer calling one meets Client, and
ServerManager, Dispatcher and MCPServer are met only by whoever needs them.

**Why:** so client-to-server communication is the framework's problem, solved once, rather than
every caller's problem solved again locally.

<relation verb="has-part" to="concept:app" relationship="App is the everyday entry point — a Service with the client attached, so one process both serves and calls" />
<relation verb="has-part" to="concept:service" relationship="Service is the server half on its own: it hosts modules and publishes them" />
<relation verb="has-part" to="concept:client" relationship="Client is the consuming half: it loads a service by name and hands back every module" />
<relation verb="has-part" to="concept:server-manager" relationship="ServerManager is the HTTP and socket machinery Service is built on — it builds the server, the routes and the socket layer" />
<relation verb="has-part" to="concept:load-balancer" relationship="LoadBalancer turns many identical instances of a service into one cluster, and does discovery, connect-time balancing and cluster delegation at once" />
<relation verb="has-part" to="concept:dispatcher" relationship="Dispatcher is the plain event surface the other abstractions are built on — on, emit and their local-only twin" />
<relation verb="has-part" to="concept:http-client" relationship="HttpClient is the transport underneath Client, and the seam a consumer replaces when it needs cookies, credentials or multipart" />
<relation verb="has-part" to="concept:mcp-server" relationship="MCPServer serves a running service's own methods as MCP tools, so an agent reaches them as tools rather than as HTTP" />
</concept>

<concept id="client" label="Client" docs="corpus:systemlynx:docs/API.md#Client" from="systemview-test:RFC-078|buAPI:G-91" aliases="a second independent client|how do I get another client|two clients at once|refresh a stale client surface|reload a client|SystemLynx Client">
Loads a Service by name and hands back every Module, methods and events included. **Two doors look
alike:** `createClient()` returns a NEW independent Client — its own cache, its own session;
`forceReload` refreshes a STALE surface on the Client you already have. Reach for a second
`createClient` when you want a second session; reach for `forceReload` when a long-lived process is
holding a client whose method map was frozen before the service grew.

A Client caches a service by `serviceUrl` and freezes its module and method map when first built, so
in a process that never restarts a service that gains a method later leaves the caller holding a
surface that cannot see it.

**Why:** NEVER hand-roll an HTTP client against a service. `Client.loadService(url)` hands you every
module before any code of yours touches the wire — and the question is asked on BOTH sides.
Publishing at a namespace while a caller still hand-rolls HTTP has moved the problem rather than
solved it, and the tell is in the caller, which is a different file nobody opens.

<relation verb="uses" to="concept:http-client" relationship="Client sends its calls through an HttpClient; replacing that transport is createClient(myHttpClient), and it is the only supported way in" />
<relation verb="uses" to="concept:wire-envelope" relationship="the Client builds the envelope every call travels in, which is the main reason never to build one by hand" />
<relation verb="has-part" to="concept:node-client" relationship="the Node package's Client, which is also the package carrying Service, App, ServerManager and LoadBalancer" />
<relation verb="has-part" to="concept:browser-client" relationship="the browser package's Client, which carries the consuming half ONLY — no App, no Service, no ServerManager" />
<relation verb="has-part" to="concept:client-module" relationship="loadService hands back one ClientModule per module the service published" />
<relation verb="has-part" to="concept:socket-dispatcher" relationship="the SocketDispatcher is the Client's socket-facing half, which is what makes module.on work" />
<relation verb="has-part" to="concept:connection-data" relationship="a Client bootstraps by fetching connectionData from a URL, and everything it builds comes out of that one answer" />
</concept>

<concept id="service" label="Service" docs="corpus:systemlynx:docs/API.md#Service" aliases="SystemLynx Service">
The server half: it hosts Modules, publishes them at `GET /<route>`, and answers a client's
bootstrap with its own connectionData. `Service.module(name, constructor)` wires a plain object in;
`Service.startService({ route, port })` binds the port and builds the socket layer.

**The published surface has TWO halves** — methods answer, events announce — and a module that only
answers is half a surface. Which half a thing belongs in is decided by who starts the conversation: a
caller that wants an answer calls a method, a caller that wants to know when something CHANGED
subscribes. Polling a method on a timer to find out whether something happened is the tell that an
event was owed and never published.

**Why:** a service is what something becomes when it CROSSES A WIRE — browser to hub, shell to hub,
process to process. Code called directly, in process, with no wire, is not a candidate. Inventing a
service to hold it is the inverse error, and it reads as diligence.

<relation verb="has-part" to="concept:server-module" relationship="a Service hosts ServerModules — the plain objects whose methods it publishes" />
<relation verb="has-part" to="concept:middleware" relationship="a Service declares its before and after chains per method, beside the wiring" />
<relation verb="has-part" to="concept:namespace-addressing" relationship="everything a Service publishes is reached at Service.Module.method, which is also the address a spec points at" />
<relation verb="has-part" to="concept:connection-data" relationship="a Service answers GET /<route> with the connectionData that describes it" />
<relation verb="is-a" to="concept:dispatcher" relationship="a Service is an event surface as well as an answering one — it carries on, emit and $emit" />
</concept>

<concept id="app" label="App" docs="corpus:systemlynx:docs/API.md#App" from="G-104" aliases="SystemLynx App">
A Service with the client attached: one process that both serves its own modules and calls other
services, which is what most consumers actually want. `App.startService` is `Service.startService`
plus `useService`/`useModule` reaching outward, and `App.use(plugin)` is how a capability mounts
onto it.

`App.WebSocket` reads the live socket server once `startService` has built it — it was a value
copied at construction until 2026-12-24, so it read `undefined` forever, before and after start,
while `Service.WebSocket` on the same system read the real thing.

**Why:** so a service that also consumes services is one object rather than two wired together by
hand.

<relation verb="is-a" to="concept:service" relationship="an App is a Service — everything Service publishes, an App publishes" />
<relation verb="has-part" to="concept:server-module" relationship="App.module wires in the same plain objects a Service hosts" />
<relation verb="uses" to="concept:client" relationship="the attached Client is what App.useService and App.useModule reach other services through" />
</concept>

<concept id="server-manager" label="ServerManager" docs="corpus:systemlynx:docs/API.md#ServerManager" aliases="SystemLynx ServerManager">
The HTTP and socket machinery a Service is built on: it creates the express app, mounts the routes, binds
the port, and builds the socket.io server that `WebSocket` then answers with. A consumer passing
their own express app — `createApp(myExpressApp)` — is opting out of the middleware the framework
would otherwise install, which is the one reason to reach for it directly.

**NOTHING DOCUMENTS THIS CONCEPT.** `docs=` is absent rather than pointed at an invented heading:
`ServerManager` appears exactly once across `docs/` and the README, in passing inside API.md's App
section as `createServerManager(myServer)`. That absence is this concept's honest state and is
slice 3's work, not a gap in the ontology.

**Why:** it is named here because it is EXPORTED and a reader of `index.js` will meet it — not
because a consumer should reach for it.

<relation verb="has-part" to="concept:namespace-addressing" relationship="ServerManager is what turns a module name and a method name into the route that answers them" />
<relation verb="has-part" to="concept:router" relationship="the chain every request walks to become a method call — ServerManager mounts it per module method" />
<relation verb="has-part" to="concept:express-server" relationship="the Express app ServerManager builds, or the one a consumer passed in, plus the upload middleware" />
<relation verb="has-part" to="concept:web-socket-server" relationship="the socket.io instance ServerManager attaches to the SAME http server as the Express app — one listener, one port; a separate handle, never a separate server" />
<relation verb="has-part" to="concept:socket-emitter" relationship="one emitter per module namespace, which is what module.emit reaches" />
<relation verb="has-part" to="concept:parse-methods" relationship="what turns a plain object into the list of addresses to mount" />
</concept>

<concept id="dispatcher" label="Dispatcher" docs="corpus:systemlynx:docs/API.md#Dispatcher" aliases="SystemLynx Dispatcher">
**`emit` and `$emit` are NOT the same verb, and the difference is silent.** `emit` goes out over the
socket to every subscribed client AND locally; `$emit` stays in process and is never broadcast. A
local observer written with `emit` leaks to every client; a client-facing announcement written with
`$emit` reaches nobody. The failure mode of each is to look like it worked.

The plain event surface the other abstractions are built on: `on`, `once`, `emit`, `$emit` and
`$clearEvent`, with no wire of its own. Service, App and a loaded module each carry this surface,
which is why the same two verbs work whether the listener is in the same process or across a socket.

**NOTHING DOCUMENTS THIS CONCEPT EITHER, and it is the worse of the two:** `Dispatcher` appears
ZERO times in `docs/` and in the README, while the verbs it provides are documented all over API.md
as methods on other things. `docs=` is therefore absent rather than fabricated.

**Why:** so an announcement is a first-class part of a published surface rather than something bolted
on, and so the choice between broadcasting and staying local is a choice somebody makes on purpose.

<relation verb="has-part" to="concept:socket-dispatcher" relationship="the SocketDispatcher is the Client's socket-facing half of this surface; the Dispatcher is the general one" />
</concept>

<concept id="http-client" label="HttpClient" docs="corpus:systemlynx:docs/API.md#HttpClient" from="G-103" aliases="SystemLynx HttpClient">
Client LOADS SERVICES; HttpClient MAKES REQUESTS — it is the transport underneath Client, and a
transport with special needs (cookies, credentials, multipart) does NOT mean bypassing the Client.
**The violation is bypassing the Client entirely, never customizing its transport**, and reading
`__arguments` in a diff is not a finding by itself; reading it beside a bare `fetch` is.

`request` and `upload` return `res.data` and nothing else — it DISCARDS the response headers, so
anything that needs `Set-Cookie` has to call axios or fetch itself, which is exactly what
`createClient(myHttpClient)` is for.

It preserves ARRIVAL through a failure, which is what lets a caller's retry tell a definitive refusal
from a service being down: a response that came back carries a marker through the throw even when its
body is empty, and only a call that got nothing at all is worth reconnecting for.

**The shared stem with `Client` is the whole problem.** Client LOADS SERVICES; HttpClient MAKES
REQUESTS. Only one of them is a thing a consumer reaches for by name, and the other is what the first
one sends through — so a reader who conflates them reaches for the transport when they wanted the
service, or hand-rolls a request when the Client was the answer. The declared edge is on
`concept:client` and reads `uses`, in that direction deliberately.

**Not one of the two client PACKAGES.** `-client` here names the TRANSPORT underneath Client — the
seam a consumer replaces with `createClient(myHttpClient)` — not a thing anybody installs. It shares
its name-ending with `node-client` and `browser-client`, which are the two published packages, and
nothing else; the pair that genuinely confuses is `client` / `http-client`, which §7 declares.
Flagged by autobot's convergence reading as a same-head pair with both packages and ruled a spurious
collision here, where a reader meets it, rather than left to be re-derived.

**Why:** so a consumer with an unusual transport has a seam to use instead of a reason to leave the
framework.

<relation verb="applies-to" to="concept:reserved-argument-names" relationship="its `upload` is the method that actually performs the re-route, so the reserved names are a contract this transport executes rather than one it merely passes through" />

</concept>

<concept id="load-balancer" label="LoadBalancer" docs="corpus:systemlynx:docs/API.md#LoadBalancer|corpus:systemlynx:docs/LOADBALANCER.md#Joining the cluster — the `clone` plugin" from="G-31" aliases="SystemLynx LoadBalancer">
Turns many identical instances of a service into one cluster, and does three jobs at once: service
discovery, connect-time load balancing, and cluster delegation. **Discovery IS the balancing** — a
client bootstraps by fetching connectionData from a URL, so the LoadBalancer is just "a URL that
returns connectionData", round-robined across the live clones. The choice is made ONCE, at connect
time, and stays sticky, which is what a socket-stateful system wants.

Two halves: `LoadBalancer.clone(...)` is the plugin a service installs to join, and
`LoadBalancer.Tentacle` is the central module it routes to. `serviceId` is required with no fallback
that guesses one.

**Why:** so a hot service is extracted and scaled without any client noticing — build separated,
deploy together, split on demand.

<relation verb="uses" to="concept:connection-data" relationship="the balancer answers with a clone's connectionData whose serviceUrl points back at the balancer, which is what makes reconnect fail over for free" />
<relation verb="applies-to" to="concept:service" relationship="any Service joins a cluster with one App.use(LoadBalancer.clone({url, serviceId}))" />
<relation verb="has-part" to="concept:tentacle" relationship="the LoadBalancer's own central module — the shared remote every clone routes to" />
</concept>

<concept id="mcp-server" label="MCPServer" docs="corpus:systemlynx:docs/API.md#MCPServer" aliases="SystemLynx MCPServer">
Serves a running service's own methods as MCP tools, so an agent reaches them as tools rather than as
HTTP, and `client.loadMCP` consumes any MCP server from the other side. A service becoming an MCP
surface is the framework's own feature, not something a consumer builds.

**Not one of the two servers.** `-server` here names a PROTOCOL surface, not a listener
ServerManager stands up: the MCP server serves a Service's methods as tools to an MCP client
and binds no port of SystemLynx's own. It shares a name-ending with `express-server` and
`web-socket-server` and nothing else - flagged by autobot's convergence reading as a same-head
pair, and ruled a spurious collision here rather than left for the next reader to re-derive.

**Why:** so the same module that answers a browser answers an agent, without a second surface written
for the agent's benefit.

<relation verb="applies-to" to="concept:server-module" relationship="it publishes the methods a module already has — curated by route, never re-declared" />
<relation verb="applies-to" to="concept:reserved-argument-names" relationship="MCPServer.dispatch refuses a remote caller's file argument at exactly the top-level-only depth the client extracts at, which is why that depth is load-bearing rather than incidental" />

</concept>

<concept id="server-module" label="ServerModule" docs="corpus:systemlynx:docs/API.md#ServerModule">
The hosted object: a plain object whose methods are assigned to `this`, living beside its own
`methods.js` so the module file only wires them up. Nothing is a handler and nothing takes a request
— they are functions, which is what lets the same object be hosted, called in process, or wrapped for
a test without changing a line.

A method's `this` is a spread copy of the module, so `emit` survives the spread because it is an own
enumerable closure. Over RPC a method also gets `this.req` and `this.res`; called locally it does
not, and the method is expected to handle that.

**Why:** so the thing being published is an ordinary object and the publishing is somebody else's
job.

<relation verb="proxied-by" to="concept:client-module" relationship="a ClientModule is the local stand-in for a ServerModule: same method names, the call crosses a wire" />
<relation verb="has-part" to="concept:middleware" relationship="a module declares its own before and after chains per method, beside the wiring" />
</concept>

<concept id="client-module" label="ClientModule" docs="corpus:systemlynx:docs/API.md#ClientModule">
The client-side stand-in for a ServerModule: the same method names, each call crossing a wire, plus
the event half — `on`, `once`, `emit`, `$clearEvent`. A consumer writes `Basketball.Games.on(...)`
and never writes transport code.

Subscriptions are socket.io ROOM joins on ONE socket and the client reference-counts them, so N
channels is not N connections. Only the first subscriber to a name emits `subscribe`, and only the
last emits `unsubscribe`.

**Why:** so calling a remote module reads exactly like calling a local object, which is what makes
"write every cross-service call as if it were already remote" cost nothing.

<relation verb="proxies" to="concept:server-module" relationship="it stands in for one ServerModule the Service hosts, method name for method name, and the pair is deliberate — each half has its own section in API.md" />
<relation verb="uses" to="concept:socket-dispatcher" relationship="its event half is the Client's SocketDispatcher, which is what joins and leaves the rooms" />
<relation verb="applies-to" to="concept:reserved-argument-names" relationship="a top-level file or files property is taken out of the arguments and re-routes the whole call as an upload, so the two words are a wire contract rather than argument names" />
</concept>

<concept id="socket-dispatcher" label="SocketDispatcher" docs="corpus:systemlynx:docs/API.md#SocketDispatcher">
The Client's socket-facing half: it opens the module's socket, forwards subscribed events, and
reference-counts rooms. **It forwards socket.io's own lifecycle events too — `connect`, `disconnect`, `error`, `connect_error` — which is what lets a failed connection be
HEARD. Before that, `onAny` never saw them and a socket that could not connect left its caller
waiting forever with nothing thrown.**

It is reference-counted per ROOM, not per listener: `subscribe` goes out on 0 → 1 and `unsubscribe`
on 1 → 0, so dropping the function `on` returned is not the same as leaving a room — the count never
falls and the server keeps publishing to a room nobody reads. Re-application REPLACES the socket
rather than stacking one; when it stacked, every reconnect left a live socket nobody could close
(34,418 of them, measured by a consumer — RFC 010).

**Why:** so a connection that fails is an event somebody can hear, rather than a promise that never
settles.

<relation verb="applies-to" to="concept:socket-emitter" relationship="the two ends of ONE wire protocol and they have to agree: this end emits `subscribe`/`unsubscribe` with an event NAME (SocketDispatcher.js:84,91), the SocketEmitter end turns those into socket.io room join/leave, and it publishes with `socket.to(name).emit(name, …)` — so THE ROOM NAME IS THE EVENT NAME. Disagree on a name and nothing errors; the subscriber simply never hears anything" />
</concept>

<concept id="middleware" label="Middleware" docs="corpus:systemlynx:docs/API.md#Middleware">
The `before` and `after` chains, DECLARED next to the wiring, per method — so one file answers what
this module can do and what runs around each thing, and authorisation is readable without tracing a
router. A chain registers against `$all`, a module, or one `module.method`.

**Both halves are symmetric and they hold different things.** A `before` runs ahead of the call and
is where a thing is guarded, resolved or rejected. An `after` runs with the RETURN VALUE in hand,
which makes it the place for what follows from a result — an emit, a projection, a cache write —
without the method itself knowing who cares. Writing that work into the method instead is how a
method acquires consumers it cannot see.

**Why:** the natural home for an emit is the `after` chain, because the result is announced from the
same place it becomes true.

<relation verb="applies-to" to="concept:server-module" relationship="a module's chains are declared in its own wiring file, per method" />
<relation verb="applies-to" to="concept:client" relationship="the client composes the same chains — RFC 005 — so a hook can set headers or modify the payload before a call leaves" />
</concept>

<concept id="connection-data" label="connectionData" docs="corpus:systemlynx:README.md#Client.loadService(url, [options])">
The one answer a Service gives at `GET /<route>` that a Client builds everything from: the
serviceUrl, the host and port, the socket namespace and path, and one entry per module listing its
route, its namespace and its methods. A client bootstraps by fetching it and connecting directly,
which is why a balancer is just "a URL that returns connectionData".

`serviceUrl` is the field reconnect re-reads, so pointing it back through a LoadBalancer is what
makes transparent failover fall out of the seam rather than being built.

**Why:** so discovery is one HTTP GET returning a plain object, and anything that can serve that
object can stand in for a service.

<relation verb="applies-to" to="concept:client" relationship="everything a Client builds — modules, methods, sockets — comes out of this one answer" />
</concept>

<concept id="wire-envelope" label="the wire envelope" docs="corpus:how-we-work:systemlynx.md#Call it through the client — never rebuild the envelope">
How a method's arguments travel: `{"__arguments": [ … ]}` — an **ARRAY**, so a method taking one
object takes an array of one.

**The trap bites in the direction nobody checks.** A wrong-shaped body does not error. It arrives as
`undefined`, and the method's own guard then blames the caller for the one argument they got right.

**Why:** this is documented so that nobody rebuilds it. A consumer who reaches a service through the
Client never sees this shape; a consumer hand-rolling a request meets it, gets it wrong, and spends
an afternoon on the wrapping.

<relation verb="applies-to" to="concept:http-client" relationship="form-encoding the envelope is a custom HttpClient's own job, which is why touching __arguments there is legitimate" />
</concept>

<concept id="namespace-addressing" label="namespace addressing" docs="corpus:systemlynx:docs/API.md#Service">
Everything a service publishes is reached at `Service.Module.method` — one address for a method,
whether a browser, an app or another service is asking.

**The address is the payoff, not the notation.** Because the method has a namespace, a spec has
somewhere to point; because a spec has an address, a claim in a document can name it and re-run
forever. A method behind a hand-rolled request cannot be named, so it cannot be pointed at, so the
claim above it falls back to prose — which is how a wire crossed outside the framework quietly costs
a claim its proof, one rung at a time.

**Why:** so what a service can do is a readable list rather than a router to trace.

<relation verb="applies-to" to="concept:service" relationship="the Service is what owns the namespace; a module name and a method name are the whole address" />
</concept>

<concept id="version-coupling" label="version coupling" docs="corpus:systemlynx:README.md#⚠️ Version compatibility">
Starting with v2.0.0 SystemLynx delivers server-to-client WebSocket events using Socket.io named
events and rooms. This is a wire-protocol change, so a Service and its Clients must be on matching
major versions. Pairing a v2 Service with a v1 Client — or the reverse — connects successfully and
**silently delivers no events**.

The failure has no error and no log. The HTTP half works, the socket connects, methods answer, and
only the announcements are missing — which reads as "nothing has happened yet" rather than as a
version problem.

**Why:** so the one failure in this framework that produces no error at all is a thing an agent can
be told about before it spends a day on it.

<relation verb="applies-to" to="concept:client" relationship="a Client on the wrong major connects and hears nothing" />
<relation verb="applies-to" to="concept:socket-dispatcher" relationship="this is WHERE the silence lives. The v2 change is the named-event-and-room protocol, and the SocketDispatcher is its client half — it emits `subscribe` with an event name and joins the room the SocketEmitter publishes to. A mismatched pair still CONNECTS, because nothing about the handshake changed; only the room protocol did, so there is no error to catch and the first symptom is an event that never arrives" />
<relation verb="applies-to" to="concept:service" relationship="the Service is the other half of the pair, and it reports nothing either" />
</concept>

<concept id="node-client" label="the Node client" docs="corpus:systemlynx:docs/API.md#Client" from="G-31">
The `systemlynx` package's own Client — CommonJS, `require("systemlynx")`. A Node consumer installs
this one package and nothing else.

**Why:** named separately from `concept:client` because the two packages version independently, and
"which Client" is the question a hang or a missing event turns into.

<relation verb="is-a" to="concept:client" relationship="it IS the Client concept, in the Node package" />
<relation verb="mirrors" to="concept:browser-client" relationship="parallel files, not a shared core — a fix in one is not a fix. WHICH ONE YOU WANT: this is `systemlynx`, CommonJS, and it carries the whole framework — Service, App, ServerManager, LoadBalancer — so a Node consumer installs this and nothing else. The twin carries the consuming half only" />
</concept>

<concept id="browser-client" label="the browser client" docs="corpus:systemlynx:docs/API.md#Client" from="G-32">
The `systemlynx-client` package — ESM, `.mjs`, for a browser or a bundler, and it exports the
consuming half ONLY: Client, HttpClient, Dispatcher. There is no App, no Service and no
ServerManager in it, which is why a fix to any of those has no browser half to keep in step.

**Why:** named separately because its version is not the Node package's, and a consumer reading a
fix's commit cannot tell from the source tree whether the half they install has it.

<relation verb="is-a" to="concept:client" relationship="it IS the Client concept, in the browser package" />
<relation verb="mirrors" to="concept:node-client" relationship="parallel files, not a shared core — a fix in one is not a fix. WHICH ONE YOU WANT: this is `systemlynx-client`, ESM, and it exports Client, HttpClient and Dispatcher ONLY — no Service, no App, no ServerManager. The twin is the whole framework, and in a browser the `systemlynx` package resolves to the same client code through its `browser` field, which is why this package is being retired rather than kept in step" />
</concept>

<concept id="reserved-argument-names" label="reserved argument names" docs="corpus:systemlynx:docs/API.md#Reserved argument names — `file` and `files`">
`file` and `files` are RESERVED as top-level argument names. A ClientModule call carrying either one
does not send JSON: the client lifts the value out of the arguments, replaces it with a marker, and
re-routes the whole call as a multipart upload. Extraction is TOP-LEVEL ONLY — a nested `file` is
ordinary data, and that depth is load-bearing, because `MCPServer.dispatch`'s refusal of a remote
caller's `file` argument is written to exactly the same depth.

So a method whose payload happens to carry `files` as ordinary data — a list of ids, a count — is
hijacked. Until 2026-12-24 that failed as `foundFile.map is not a function` from inside the
transport, naming nothing the caller wrote, and in a browser it did not fail at all: a plain object
reached `FormData.append`, which stringifies it, so the call SUCCEEDED carrying `"[object Object]"`.
Both clients now refuse by name instead, saying which word, what it received, and that renaming the
argument is the whole fix.

**Why:** so the one place the framework silently reinterprets a caller's data is a thing an agent can
be TOLD, rather than something learned from a transport crash that names nothing.

**A DECLARED LEAF, and the reason is what it IS.** This concept carries no outbound edge on purpose:
it is a wire CONTRACT, and a contract has nothing downstream of it. Every site where it bites points
at it instead — the ClientModule call that triggers the lift, the Router that carries the re-routed
request, the HttpClient whose `upload` performs it, the Express server whose multer middleware is
where it lands, and MCPServer.dispatch which refuses the same word at the same depth. Five inbound
edges and no outbound is the correct shape for a constraint, not a wall a reader cannot leave.

**Documented in slice 3, and the absence it replaced is worth remembering.** Until 2026-12-24
nothing in `README.md` or `docs/API.md` mentioned either word as reserved — the contract was
enforced in `extractFilesFromArguments` and written down nowhere, which is how it cost a peer a
debugging session. The chapter it now points at carries the top-level-only depth and its coupling to
`MCPServer`'s refusal.
</concept>

<concept id="router" label="the Router chain" docs="corpus:systemlynx:docs/API.md#The Router chain">
Six stages, in order, and every request walks all of them: a tagging step that puts `module_name`,
`fn` and a COPY of the Module on `req` → `parseRequest` → the module's `before` chain →
`handleRequest` → the module's `after` chain → `sendResponseMiddleware`. `handleRequest` is where the
method is finally called, applied against `{ ...Module, req, res }` — which is why a method's `this`
is a spread copy and why `this.req` exists over RPC and not in process.

A thrown error and a rejected promise land in the same `sendError`, which both answers the caller and
`$emit`s a local-only `error` event on the module. The response always carries `SystemLynxService:
true`, and that marker is what lets a Client tell a real answer from a stranger on the port.

**Why:** so "a method is just a function" survives all the way to the wire — nothing in a module is a
handler, and the chain is what makes that true rather than aspirational.

**Documented in slice 3.** Before it the chain existed nowhere in prose, and the available
pointer — `docs/API.md#Middleware` — documented two of these six stages and would have resolved
perfectly while saying nothing about the other four. That is why the concept carried no address
rather than a reaching one: a pointer that opens the wrong chapter is worse than none.

<relation verb="uses" to="concept:middleware" relationship="the before and after chains are two of the six stages, and a module declares them per method" />
<relation verb="applies-to" to="concept:reserved-argument-names" relationship="this is the SERVER end of that contract — parseRequest swaps the __file__ and __files__ markers back for multer's objects, so the two ends have to agree or an upload arrives as a literal string" />
</concept>

<concept id="express-server" label="the Express server" docs="corpus:systemlynx:docs/API.md#The two servers — Express and WebSocket">
The Express app ServerManager builds — or the one a consumer handed to `startService({ server })` —
carrying the multer upload middleware and a `temp` folder that is ensured at require time and
cleared on start. Uploads land on the host's disk before a method ever sees them.

**Why:** so a consumer can bring their own server and keep their own routes, which is the whole
reason the framework mounts onto one rather than owning the process.

**Documented in slice 3, in a chapter shared with the WebSocket server** — the two are named
together because the fact worth having is that they are SEPARATE. `docs/API.md#Service.server`
documents the handle a consumer reads back, which is a different subject.

<relation verb="applies-to" to="concept:reserved-argument-names" relationship="the multer upload middleware and the temp folder are where a re-routed call LANDS, so the reserved names are the reason this server carries an upload path at all" />
</concept>

<concept id="web-socket-server" label="the WebSocket server" docs="corpus:systemlynx:docs/API.md#The two servers — Express and WebSocket">
The socket.io instance, mounted at a configured `path` with `cors.origin: "*"` — **on the same
`http.Server` as the Express app, not on one of its own.** `ServerManager.js:65` wraps the Express
app in one `httpServer`, line 69 hands THAT server to `socketIO()`, and line 116 calls `listen` on
it once. One listener, one port, sockets at `/<route>/socket.io`.

**Why:** named because "the server" is ambiguous in this framework in a way that costs a consumer an
afternoon — and because `ServerManager.WebSocket` does not exist until `startService` builds it,
which is exactly the trap G-104 was filed for.

**CORRECTED 2026-12-24, and the old text was a confident wrong answer.** This concept previously
read "a SECOND `http.Server`, built over its own bare Express app… the two listen independently."
That is false, and it is the worst shape of false: a consumer taking it at its word goes looking for
a second port, and the concept existed precisely to disambiguate "the server". `Service.server` and
`Service.WebSocket` ARE two different handles — the http server and the socket.io instance — but
they are two handles onto ONE listener, which is the distinction the old sentence collapsed in the
wrong direction. Found because autobot's convergence reading ranked `server-manager` /
`express-server` first in this ontology and sent me back to an edge I had stopped re-reading.

<relation verb="uses" to="concept:express-server" relationship="socket.io is attached TO the http server wrapping the Express app - socketIO(httpServer) at ServerManager.js:69 - so there is ONE listener and ONE port, mounted at /[route]/socket.io, not a second server on a second port" />
<relation verb="uses" to="concept:socket-emitter" relationship="every module namespace is a socket.io namespace carved off this one server" />
</concept>

<concept id="socket-emitter" label="the SocketEmitter" docs="corpus:systemlynx:docs/API.md#SocketEmitter — `$emit` and `emit`">
One per module, built on a Dispatcher, owning the socket.io namespace at `/{namespace}`. It joins and
leaves ROOMS on `subscribe`/`unsubscribe` from the client, and it splits the verb in two: `$emit` is
the original local emit, `emit` is replaced with one that sends `{ id, data, type: "WebSocket" }` to
the room of that name.

**Why:** so `module.emit` crosses the wire and `module.$emit` does not, which is the distinction the
built-in `error` event depends on — a failure is announced to server-side observers without being
broadcast to every connected client.

**Documented in slice 3.** `docs/API.md#module.emit(eventName, data)` documents the consumer-facing
verb; the `$emit`/`emit` substitution that makes it work had no chapter until this one.

<relation verb="uses" to="concept:dispatcher" relationship="it IS a Dispatcher with emit replaced — the local event surface is inherited rather than reimplemented" />
</concept>

<concept id="parse-methods" label="parseMethods" docs="corpus:systemlynx:docs/API.md#parseMethods — what becomes an address">
Reads a module object's own enumerable function properties, drops anything named in
`reserved_methods`, and returns `{ method, fn }` for each — `post` for everything unless `useREST` is
on and the name is one of `get`, `put`, `post`, `delete`, `options`, in which case the NAME decides
the verb.

**Why:** so what is published is derived from the object rather than declared twice, and a method
added to a module is addressable without anything being registered by hand.

**Documented in slice 3.** The REST opt-in and the reserved-methods list are both consequences a
consumer meets, and neither had a chapter until this one — the `useREST` surprise especially, where
naming a method `delete` changes its HTTP verb.

<relation verb="uses" to="concept:namespace-addressing" relationship="its output IS the address list — one entry per method the service will answer at" />
</concept>

<concept id="tentacle" label="the Tentacle" docs="corpus:systemlynx:docs/API.md#LoadBalancer.Tentacle">
The LoadBalancer's own central module and the shared remote every clone reaches through its local
`this.clone` handle. It keys services by `serviceId` rather than by url, and on a load COMPOSES the
union of modules across every member — each module entry carrying its own resolved location — so a
client gets one logical service whose modules may physically live in several places.

It also carries the cluster's coordination primitives: `delegate` (run a task exactly once, keys
remembered for 60s), `broadcast`, and `elect` (a leader lease of 15s that holders renew by
re-electing). Routing policy is `round-robin` or `least-load`, and a location that stops
heartbeating for 30s is evicted.

**Why:** so cloning is a plugin rather than a deployment topology — a member joins by naming its
`serviceId` and the composition is somebody else's problem.

<relation verb="uses" to="concept:connection-data" relationship="the union it composes IS a connectionData document, which is why a client pointed at the balancer bootstraps exactly as it would against one service" />
</concept>

</ontology>
