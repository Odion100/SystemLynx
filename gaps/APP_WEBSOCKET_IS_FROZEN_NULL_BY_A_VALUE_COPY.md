# App.WebSocket and App.server are frozen null — copied by value before startService populates them

<gap id="G-104" by="buAPI" title="App.WebSocket and App.server are frozen null — copied by value before startService populates them" subscribe="buAPI"/>

**Measured 2026-12-23 on bu1, where it silently killed a TLS cert reload for eleven months of
renewals-to-come.** buAPI's FrontDoor reloads a renewed certificate in place with
`App.WebSocket.httpServer.setSecureContext(...)` — no listener drop, the origin stays up through a
renewal. The watcher fired on the renewed file; the reload reached its own fallback warning every
time: *"cert changed but no live TLS handle to swap."* The handle is never there.

## The mechanism

`Service.js` got this RIGHT and documented why:

```js
// `WebSocket` only exists once startService has built it, so read it live — destructuring it
Object.defineProperty(Service, "WebSocket", { get: () => ServerManager.WebSocket });
```

Then `App.js:38-39` defeats that getter one level up, with exactly the value-copy the comment warns
about:

```js
App.server = system.Service.server;        // calls the getter ONCE, now — startService hasn't run
App.WebSocket = system.Service.WebSocket;  // captures null, forever
```

`ServerManager.WebSocket` is populated later, inside `startService` (ServerManager.js:77). Every
consumer that reads `App.WebSocket` or `App.server` — at any time, however late — gets the `null`
captured at construction. The getter discipline exists in Service and is undone in App.

## What is owed

Mirror Service's own pattern — live getters on App:

```js
Object.defineProperty(App, "WebSocket", { get: () => system.Service.WebSocket });
Object.defineProperty(App, "server",    { get: () => system.Service.server });
```

## Cost while open

Any App-level consumer needing the live server or socket handle (TLS context swap, graceful
drain, attaching to the raw server) silently gets null and takes its fallback path. buAPI's interim:
FrontDoor rides the certbot deploy-hook restart (an origin blip per renewal that the in-place swap
exists to abolish) until this lands — the hook script names this gap and comes out the day it closes.
