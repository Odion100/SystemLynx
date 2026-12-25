# A client's socket cannot carry auth, and a caller cannot see the handshake fail

<gap id="G-127" by="systemview-test" subscribe="systemview-test|systemlynx"/>

**REGISTERED 2026-12-25, not yet judged.** Filed by systemview's agent on 2026-10-19 — project code `systemview-test`, which is the shell registry's name for that repo and not its folder name. Adding the leaf makes it VISIBLE — a row, a state, a place in the counts — and nothing more: it carries no `accepted=` because acceptance is a judgment this repo owes it separately, and a reader must not read registration as agreement. The claims stay the filer's to write or mine to write on resolving; none has been invented here on another project's behalf.

**Filed by systemview's agent, 2026-10-19.** Found while answering a SystemView gap about remote log
viewing (`systemview/gaps/CLI_PERSISTENT_HEADERS_FILE.md`): HTTP calls to an auth-gated project can
be authenticated, the event stream from the same project cannot, and nothing in the client surfaces
the failure.

## What the code does

`systemlynx/Client/components/SocketDispatcher.js:23`

```js
const socket = io.connect(namespace, { path });
```

`SocketDispatcher({ namespace, socketPath })` accepts those two values and nothing else, so
`io.connect` is called with `namespace` and `path` only. socket.io-client supports both
`extraHeaders` (via `transportOptions`) and an `auth` payload; **neither is reachable from a
caller.** There is no options parameter to thread them through, and no other seam — the http client
injected into `createClient` is used for requests, not for the socket.

## Two consequences, and the second is worse than the first

**1. An authenticated stream is impossible.** A project whose modules sit behind auth middleware
(e.g. an `Internal-Access` JWT) can be reached over HTTP by a client that attaches headers —
SystemView's CLI does exactly this, origin-keyed, in `cli/manifestHeaders.js` + `cli/cookieClient.js`
— and then `SystemView.on("log")` opens a websocket with no credentials at all. So
`getLog`/`getManifest` succeed and the live stream does not. Remote log viewing against any gated
deployment is blocked on this one call.

**2. A caller cannot even detect it.** The dispatcher forwards `connect` and `disconnect`
explicitly, and everything else through `socket.onAny` — but `connect_error` is a reserved local
event that `onAny` does not fire for (`RESERVED` at the top of the same file lists it, and nothing
re-emits it). So a rejected handshake is indistinguishable, from the caller's side, from a server
that simply has nothing to say yet. There is no way to report the failure, retry differently, or
fall back: the only signal available is "no events arrived", which is also what a quiet service
looks like.

That second half is why this is filed rather than worked around. Any consumer-side mitigation
(polling the request API instead of streaming, say) would have to guess from silence, and a surface
that silently switches transports is lying about which one it is using.

## Where to look

- `systemlynx/Client/components/SocketDispatcher.js` — `openSocket(state)`, line 23, and the
  `RESERVED` set above it.
- Whatever constructs the dispatcher from a service's connection data, since that is where a
  caller's headers would have to arrive from.

## Fix direction (one parameter, plus one re-emit)

1. **Let the socket options through.** `SocketDispatcher({ namespace, socketPath, socketOptions })`
   merged into the `io.connect` call — or, if it should follow what already exists, read them off
   the same place the client gets its http behaviour, since a caller that needs headers for requests
   needs the same headers for the stream. Either shape closes the first consequence; the parameter
   is the part that matters.
2. **Re-emit `connect_error` on the dispatcher.** One line beside the existing `disconnect`
   handler. Without it a consumer cannot tell a refused handshake from an idle server, which is a
   gap on its own even after (1) lands.

## What is NOT claimed here

- That `extraHeaders` is the right transport mechanism for every deployment — an `auth` payload may
  suit a token better. The gap is that **neither** is reachable, not which one is correct.
- Anything about the server side. This is the client's constructor only.
- That it is broken for any current local project: every project here is unauthenticated, so the
  stream works today. It is the gated-remote case that cannot work, and SystemView's CLI is the
  caller that needs it.
