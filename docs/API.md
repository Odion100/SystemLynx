# SystemLynx API Documentation

SystemLynx is a Node.js framework for building modular, distributed web APIs. It lets you host plain JavaScript objects as **Modules** on a server and load them transparently into a client application, calling their methods over HTTP or WebSockets.

For a high-level introduction see the [README](./README.md).

---

## Table of Contents

- [Service](#service)
- [ServerModule](#servermodule)
- [Middleware](#middleware)
- [App](#app)
- [Client](#client)
- [ClientModule](#clientmodule)
- [MCPServer](#mcpserver)
- [LoadBalancer](#loadbalancer)
- [HttpClient](#httpclient)
- [ServerManager](#servermanager)
- [Dispatcher](#dispatcher)
- [SocketDispatcher](#socketdispatcher)

---

## Service

`Service` is used to host objects that can be loaded remotely by a SystemLynx `Client`.

```javascript
const { Service } = require("systemlynx");
```

Alternatively, use `createService` to create an isolated instance:

```javascript
const { createService } = require("systemlynx");
const Service = createService();
```

---

### Service.module(name, constructor [, reserved_methods])

Registers an object or constructor function as a **ServerModule** hosted by this Service. Returns the constructed module.

| Parameter | Type | Description |
|:---|:---|:---|
| `name` | string | The name used to identify and route to this module |
| `constructor` | object \| function | The module object, or a constructor function where `this` is the module instance |
| `reserved_methods` | string[] | Method names to exclude from routing (not accessible remotely) |

**Object constructor:**
```javascript
const Users = {
  add(data) {
    return { message: "User added" };
  },
  find(query) {
    return { message: "Users found" };
  }
};

Service.module("Users", Users);
```

**Function constructor:**

When a function is used, `this` inside it is the module instance. Methods added to `this` are exposed remotely. The constructor receives the Express server and Socket.io instance as arguments, useful for adding custom routes or listeners.

```javascript
Service.module("Orders", function (server, WebSocket) {
  const Orders = this;

  Orders.find = async function (query) {
    return { results: [] };
  };

  Orders.create = async function (data) {
    return { created: true };
  };

  // Scope middleware to specific methods
  Orders.before("create", validateData);
  Orders.after("find", formatResults);
});
```

**Excluding methods from routing:**

```javascript
Service.module("Users", Users, ["internalMethod", "helperFn"]);
```

---

### Service.startService(options)

Starts the Express and Socket.io servers and sets up routing for all registered modules. Returns a promise that resolves with the service connection data once the server is listening.

```javascript
await Service.startService({
  route: "api/users",
  port: 4400,
  host: "localhost",
});
```

| Option | Type | Required | Description |
|:---|:---|:---:|:---|
| `route` | string | ✓ | The base route for this service (e.g. `"api/users"`) |
| `port` | number | ✓ | The port to listen on |
| `host` | string | | Hostname for the service URL. Default: `"localhost"` |
| `protocol` | string | | `"http"` or `"https"`. Inferred from `ssl` if not set |
| `ssl` | object | | `{ key, cert }` — file contents for HTTPS. When provided, an HTTPS server is created |
| `useREST` | boolean | | When `true`, module methods named `get`, `post`, `put`, or `delete` are also exposed as REST routes. Default: `false` |

**With SSL:**
```javascript
const fs = require("fs");

await Service.startService({
  route: "api/users",
  port: 443,
  host: "example.com",
  protocol: "https",
  ssl: {
    key: fs.readFileSync("/path/to/key.pem"),
    cert: fs.readFileSync("/path/to/cert.pem"),
  },
});
```

---

### CORS — and what passing your own server turns off

A service that builds its **own** express app answers every route with:

```
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET, POST, PUT ,DELETE
Access-Control-Allow-Headers: X-Requested-With,content-type, Authorization
```

so a browser page can `Client.loadService` it cross-origin out of the box. The websocket gets
`cors: { origin: "*" }` unconditionally.

**Passing your own express app opts you out of all of it.** `createApp(myExpressApp)` /
`createServerManager(myServer)` deliberately skips that middleware — it is your app, and the
framework will not put headers on routes it does not own. Add your own:

```javascript
const app = express();
app.use(cors());                 // or your own allowlist
const Service = createApp(app);
```

**The failure mode if you forget** is misleading: the browser blocks the manifest fetch, axios
reports a generic `Network Error`, and the client throws an **Array** of three such attempts — which
reads like the service is down rather than like the browser refused it. Check for
`access-control-allow-origin` on `GET /<route>` before chasing a dead service.

---

### Service.before([name,] ...middleware)

Adds middleware that runs **before** a module method is called.

- With no name — runs before every method on every module
- With a module name — runs before every method on that module
- With `"ModuleName.methodName"` — runs before that specific method only
- With `"$all"` — same as no name, explicitly runs before everything

```javascript
// Before every method on every module
Service.before(authenticate);

// Same, explicit form
Service.before("$all", authenticate);

// Before every method on the Users module
Service.before("Users", requireAuth);

// Before only Users.delete
Service.before("Users.delete", requireAdmin);

// Multiple middleware in one call
Service.before("Users.edit", validate, sanitize);
```

---

### Service.after([name,] ...middleware)

Adds middleware that runs **after** a module method returns, before the response is sent. Same scoping rules as `Service.before`.

```javascript
// After every method
Service.after(logResponse);

// After every method on Orders
Service.after("Orders", formatResponse);

// After only Orders.find
Service.after("Orders.find", attachMetadata);
```

---

### Service.server

The underlying Express app instance. Use this to add custom Express routes, static file serving, or any Express middleware.

```javascript
Service.module("Storage", function (server) {
  const express = require("express");
  server.use("/files", express.static("/path/to/files"));

  this.list = () => { /* ... */ };
});
```

---

### Service.WebSocket

The Socket.io server instance.

---

## ServerModule

A `ServerModule` is the object returned by `Service.module()`. It is also the value of `this` inside a module constructor function. It has the following built-in methods in addition to whatever methods you define.

---

### module.on(eventName, callback [, options]) (ServerModule)

Listens for a WebSocket event emitted to this module's namespace. Returns an unsubscribe function.

```javascript
const Users = Service.module("Users", function () {
  this.on("user_connected", (data) => {
    console.log("User connected:", data);
  });
});
```

| Option | Type | Description |
|:---|:---|:---|
| `eventId` | string | Stable key for this listener. Re-registering with the same `eventId` replaces the previous listener instead of adding a new one |
| `interval` | number | Throttle interval in milliseconds |
| `limit` | number | Max calls within the throttle interval |

---

### module.once(eventName, callback [, options]) (ServerModule)

Same as `on`, but the listener is automatically removed after firing once. Returns an unsubscribe function.

---

### module.emit(eventName, data) (ServerModule)

Emits a WebSocket event to all connected clients listening on this module.

```javascript
Service.module("Orders", function () {
  this.create = function (data) {
    const order = createOrder(data);
    this.emit("order_created", order);
    return order;
  };
});
```

This is also available in middleware via `req.module.emit(...)`:

```javascript
function notifyClients(req, res, next) {
  req.module.emit(`updated:${req.returnValue._id}`, req.returnValue);
  next();
}
```

---

### Built-in `"error"` event

SystemLynx emits a local `"error"` event on a module whenever one of its methods sends an error back to the client (a thrown error, a rejected promise, or a middleware error). This is a **server-side, local-only** event — it is *not* broadcast over WebSockets to clients (the failing client already receives the error over HTTP). It lets observers monitor failures that bypass `after` middleware.

| Event | Payload | Description |
|:---|:---|:---|
| `"error"` | `{ module_name, fn, arguments, status, message, error }` | Fires when a method on this module returns an error to the client |

```javascript
Service.module("Orders", function () {
  this.on("error", (info) => {
    console.log(`${info.module_name}.${info.fn} failed (${info.status}): ${info.message}`);
    console.log("called with:", info.arguments);
  });
});
```

A plugin can subscribe across every module via [`App.getModules()`](#appgetmodulename--appgetmodules).

---

### module.$clearEvent(eventName [, fn]) (ServerModule)

Removes event listeners. If a function is provided, removes only the listener matching that function's name. If no function is provided, removes all listeners for that event.

```javascript
module.$clearEvent("order_created");           // remove all
module.$clearEvent("order_created", myHandler); // remove by name
```

---

### module.destroy() (ServerModule)

Removes all event listeners on this module.

---

### module.before([name,] ...middleware)

Adds middleware scoped to this module. Same as `Service.before("ModuleName", ...)` but callable from within the constructor.

```javascript
Service.module("Users", function () {
  this.edit = editUser;
  this.delete = deleteUser;

  this.before("edit", validateEditData);
  this.before("delete", requireAdmin);
  this.after("$all", logAction);
});
```

---

### module.after([name,] ...middleware)

Same as `module.before` but runs after the method returns.

---

## Middleware

Middleware functions follow the Express convention: `(req, res, next) => {}`. They can be async.

The `this` value inside middleware is the module instance — the same context as inside module methods. This gives middleware access to `this.emit`, `this.useModule`, `this.useService`, and any other properties on the module.

SystemLynx adds the following properties to the request and response objects.

### The wire format — and why not to hand-roll it

Arguments travel as a single `__arguments` **array** on the request body, not as the body itself:

```
POST /<route>/<Module>/<method>
{ "__arguments": [ { "id": "abc" } ] }
```

Posting the argument object directly produces a method called with **no arguments** — a plausible
empty answer, not an error. Uploads use `/sf/` and `/mf/` variants of the same path, with the file
placeholder swapped in by the client.

**Call services through the client** (`Client.loadService`, or the MCP surface), which builds this
for you. Hand-rolled HTTP against the wire is the most common way to get a silent wrong answer out
of a service that is working perfectly.

---

### Reserved argument names — `file` and `files`

**`file` and `files` are reserved as TOP-LEVEL argument names.** A call carrying either one does not
send JSON: the client lifts the value out of the arguments, replaces it with a marker, and re-routes
the whole call as a multipart upload. `parseRequest` swaps the marker back for multer's object on the
way in, so both ends have to agree.

Extraction is **top-level only** — a nested `file` is ordinary data and travels untouched. That depth
is load-bearing: `MCPServer`'s refusal of a remote caller's `file` argument is written to exactly the
same depth, and making extraction recurse without changing that refusal would turn a nested
`{ a: { file: "/etc/passwd" } }` into an unauthenticated file read.

```javascript
Api.save({ files: [1, 2, 3] });   // ✗ refused — `files` is reserved
Api.save({ fileIds: [1, 2, 3] }); // ✓ ordinary JSON
Api.save({ data: { file: "x" } });// ✓ nested, untouched
```

Misusing one is refused **by name**, before anything leaves the process, saying which word it was and
what it received. Before that guard it failed as `foundFile.map is not a function` from inside the
transport — and in a browser it did not fail at all: a plain object reached `FormData.append`, which
stringifies it, so the upload left as `"[object Object]"` and the call succeeded carrying garbage.

### Request properties

| Property | Type | Description |
|:---|:---|:---|
| `req.module_name` | string | Name of the module being called (e.g. `"Users"`) |
| `req.fn` | string | Name of the method being called (e.g. `"find"`) |
| `req.arguments` | array | The arguments passed by the client to the method |
| `req.module` | object | The ServerModule instance itself |
| `req.returnValue` | any | The value returned by the method — available in `after` middleware |

Any properties you add to `req` are accessible in subsequent middleware in the chain:

```javascript
function authenticate(req, res, next) {
  const token = req.headers.authorization;
  const session = verifyToken(token);

  if (!session) return res.sendError({ status: 401, message: "Unauthorized" });

  req.session = session;
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session.isAdmin)
    return res.sendError({ status: 403, message: "Forbidden" });
  next();
}
```

### Response methods

| Method | Description |
|:---|:---|
| `res.sendError({ status, message })` | Sends an error response and stops the middleware chain |
| `res.sendResponse(value)` | Sends a successful response with the given value |

```javascript
function validate(req, res, next) {
  const [data] = req.arguments;
  if (!data.name) return res.sendError({ status: 400, message: "name is required" });
  next();
}
```

**Modifying the return value in `after` middleware:**

```javascript
function attachMeta(req, res, next) {
  req.returnValue.timestamp = Date.now();
  next();
}
```

---

## App

`App` combines the functionality of `Service` and `Client` into a single object with a chainable interface and lifecycle events. It is the recommended entry point for production services.

```javascript
const { App } = require("systemlynx");
```

To use a custom Express server or create isolated instances:

```javascript
const { createApp } = require("systemlynx");
const express = require("express");

const server = express();
const App = createApp(server);
```

---

### App.startService(options)

Same options as [`Service.startService`](#servicestartserviceoptions). Returns `App` for chaining.

```javascript
App.startService({ route: "api/profiles", port: 4400, host: "localhost" });
```

---

### App.module(name, constructor [, reserved_methods])

Same as [`Service.module`](#servicemodulename-constructor--reserved_methods). Returns `App` for chaining.

```javascript
App.startService({ route: "api", port: 4400 })
  .module("Users", UsersConstructor)
  .module("Orders", OrdersConstructor);
```

---

### App.loadService(name, url)

Loads a remote SystemLynx Service and makes it available inside module constructors via `this.useService(name)`. Returns `App` for chaining.

```javascript
App.startService({ route: "api/basketball", port: 4401 })
  .loadService("Profiles", "http://localhost:4400/api/profiles")
  .module("Games", function () {
    const Profiles = this.useService("Profiles");

    this.create = async function (data) {
      const profile = await Profiles.Users.get({ id: data.userId });
      // ...
    };
  });
```

---

### App.onLoad(callback)

Fires a callback when the most recently chained `loadService` connects. Receives the loaded service object.

```javascript
App.loadService("Profiles", url)
  .onLoad((Profiles) => {
    console.log("Profiles service connected:", Object.keys(Profiles));
  });
```

---

### App.config(constructor)

Registers a configuration constructor that runs before modules are initialized. Use it to set up shared state or configuration accessible to all modules via `this.useConfig()`.

```javascript
App.config(function (next) {
  this.dbConnection = connectToDatabase();
  this.settings = loadSettings();
  next();
});

App.module("Users", function () {
  const config = this.useConfig();
  this.db = config.dbConnection;
});
```

---

### App.getModule(name) / App.getModules()

Return the **live** module objects hosted on this App — the same instances the server invokes. `getModule(name)` returns a single module (or `undefined`); `getModules()` returns an object keyed by module name (`{ [name]: module }`).

These are raw handles: mutating one (attaching a listener, adding a property such as `log`) affects the real module, so the change is visible to the method when it runs. This is what a plugin (e.g. a monitoring/observability plugin) uses to **decorate or observe** modules.

Modules are constructed during initialization, so the live references only exist **after** the `"ready"` event. Before that, `getModule` returns `undefined` and `getModules` returns an empty object. Call them inside an `App.on("ready", ...)` handler.

### App.Modules()

Returns an object keyed by module name of **callable, `this`-bound copies** of every module — for invoking module methods locally. Each method is bound to the live module, so inside a call `this` resolves correctly (`this.emit`, `this.$emit`, `this.useService`, `this.useModule`, etc.) even if the method is detached from the object. `this.req`/`this.res` are `undefined` for local calls (there is no HTTP request), which the method should handle.

Use `Modules()` when you want to **call** modules; use `getModule`/`getModules` when you need the raw handle to **mutate** them.

```javascript
App.on("ready", () => {
  const { Users } = App.Modules();
  Users.add({ name: "Ada" }); // `this` bound to the live Users module
});
```

```javascript
App.use((App) => {
  App.on("ready", () => {
    Object.entries(App.getModules()).forEach(([name, module]) => {
      // raw handle: mutate/observe the real module
      module.on("error", (info) => {
        console.log(`[${name}] ${info.module_name}.${info.fn} failed:`, info.message);
      });
    });
  });
});
```

---

### App.before / App.after

Same as [`Service.before`](#servicebeforename-middleware) and [`Service.after`](#serviceafterename-middleware).

```javascript
App.startService({ route: "api", port: 4400 })
  .before("$all", authenticate)
  .module("Users", Users)
  .module("Orders", Orders);
```

---

### App.on(eventName, callback)

Listens for a lifecycle event on the App. Returns an unsubscribe function.

| Event | Payload | Description |
|:---|:---|:---|
| `"ready"` | system object | Fires when the App has fully initialized — service started, all modules loaded, all remote services connected |
| `"service_loaded"` | service object | Fires each time a remote service finishes connecting |
| `"service_loaded:<name>"` | service object | Fires when the named service finishes connecting |
| `"failed_connection"` | `{ err, ...the service entry }` | Fires when a remote service fails to connect. The whole entry is spread, so alongside `name` and `url` you also get `limit` and `wait` as the caller set them, and `err` is the full **array** of attempt errors from `loadConnectionData` — one per attempt, which is how you count what patience was actually spent |

```javascript
App.on("ready", function (system) {
  console.log("App ready");
  console.log("Modules:", system.modules.map(m => m.name));
});

App.on("service_loaded:Profiles", (Profiles) => {
  console.log("Profiles connected");
});
```

The `this` value inside a `"ready"` callback is the system context, giving access to `this.useModule()`, `this.useService()`, and `this.useConfig()`.

---

### App.emit(eventName, data)

Emits a lifecycle event on the App.

---

### App.use(plugin)

Registers a plugin function that runs before App initialization. The plugin receives `(App, system)` and can add modules, load services, or configure the App.

```javascript
const myPlugin = (App, system) => {
  App.loadService("Analytics", "http://localhost:4500/analytics");
  App.module("Tracker", TrackerConstructor);
};

App.use(myPlugin).startService({ route: "api", port: 4400 });
```

---

### System context inside modules

Inside any module constructor (and `App.on("ready", ...)` callbacks), `this` includes:

| Method | Description |
|:---|:---|
| `this.useModule(name)` | Returns another module registered on this App by name |
| `this.useService(name)` | Returns a remote service loaded via `App.loadService(name, url)` |
| `this.useConfig()` | Returns the configuration object built by `App.config(constructor)` |

```javascript
App.module("Games", function () {
  const Users = this.useModule("Users");
  const Profiles = this.useService("Profiles");

  this.create = async function (data) {
    const user = await Users.get({ id: data.userId });
    const profile = await Profiles.Players.get({ id: data.userId });
    // ...
  };
});
```

---

## Client

`Client` is used to load a remote SystemLynx Service and call its module methods from a client application.

```javascript
const { Client } = require("systemlynx");
```

---

### Client.loadService(url [, options])

Loads a remote SystemLynx Service. Returns a promise that resolves into an object containing all the modules hosted by that service, plus service-level methods.

```javascript
const { Users, Orders } = await Client.loadService("http://localhost:4400/api");
```

| Option | Type | Description |
|:---|:---|:---|
| `forceReload` | boolean | When `true`, bypasses the cache and reconnects even if this URL was already loaded |

**Loading multiple services:**

```javascript
const ProfilesAPI = await Client.loadService("http://localhost:4400/api/profiles");
const BasketballAPI = await Client.loadService("http://localhost:4401/api/basketball");

const user = await ProfilesAPI.Users.get({ id: "abc123" });
const games = await BasketballAPI.Games.find({ userId: "abc123" });
```

### Client.loadMCP(url [, options])

Loads **any** MCP server — not just a SystemLynx one — and returns its tools shaped like modules, so an MCP tool is called the same way a remote method is.

```javascript
const tools = await Client.loadMCP("http://localhost:6400/mcp/my-mcp");

await tools.Repo.findRfc({ query: "teardown" });
```

A tool named `Module.method` becomes `tools.Module.method`. A tool with no dot is called directly: `tools.search({ q })`.

| Option | Type | Description |
|:---|:---|:---|
| `headers` | object | Sent with every tool call — this is how identity reaches the server |

| Property | Description |
|:---|:---|
| `tools.__tools` | The raw `tools/list` result — names, descriptions and input schemas |
| `tools.__close()` | Release the connection |

Client hooks (`Client.before` / `Client.after`) apply to tool calls, so retries, logging and auth work the same way they do for `loadService`.

No dependency is required for this — SystemLynx speaks JSON-RPC over the HTTP client it already ships, and the browser client gets `loadMCP` too.

---

**Service-level methods on the returned object:**

| Method | Description |
|:---|:---|
| `service.on(event, callback)` | Listen for service-level WebSocket events (`"connect"`, `"disconnect"`, `"reconnect"`) |
| `service.setHeaders(headers)` | Set default headers sent with every request from this service |
| `service.headers()` | Returns the current default headers |
| `service.resetConnection()` | Manually trigger a reconnection |
| `service.withHeaders(headers)` | A view of the whole service scoped to these headers, for one chain of calls |
| `service.disconnect()` | Disconnect the WebSocket |

---

### service.withHeaders(headers)

Returns a **view** of the service with these headers layered on for every module — without mutating
the service. Use it to act as a particular caller for a few calls, instead of `setHeaders` and
remembering to put it back.

```javascript
const asUser = await Client.loadService(url).then((s) => s.withHeaders({ "Internal-Identity": sid }));

await asUser.Teams.add(team);
await asUser.Users.get(id);     // same identity, no global state changed
```

Module-level headers layer **on top of** the service's — `{ ...service.headers(), ...module.headers() }` —
so a module view can add to the service's identity without losing it.

---

### Client.unloadService(url)

Closes a loaded service and forgets it: every module's socket, plus the service's own, then the cache
entry. Returns `true` if something was unloaded.

```javascript
Client.unloadService("http://localhost:4400/api");
```

**This is how you refresh a service.** A client that discards its handle without unloading leaks one
socket per module plus one for the service, with nothing left holding them. When a service
re-registers and you want a fresh handle, evict and load again:

```javascript
Client.unloadService(url);
const fresh = await Client.loadService(url);
```

`loadService(url, { forceReload: true })` does the eviction for you — it closes the cached instance
before building the replacement, rather than overwriting the reference.

---

### Client.disconnect()

Unloads **every** loaded service. Call it when a client is finished — a discarded client otherwise
leaves every socket it ever opened running.

```javascript
const closed = Client.disconnect();   // number of services unloaded
```

---

### Client.before / Client.after / Client.use(plugin)

The client is a hooks-haver: `before` and `after` wrap **every outbound call on every loaded
service**, and a loaded service has its own pair scoped to itself. Hooks take the same
`(value, next)` shape as server middleware and **must call `next()`** — one that forgets hangs the
call.

```javascript
Client.before(function (args, next) {        // every call, every service
  this.setHeaders({ "X-Request-Id": id() });
  next();
});

Client.before("Users.get", function (args, next) { … next(); });   // only that method

Client.after(function (returnValue, next) { … next(); });
```

A `before` hook receives the call's arguments and may modify them; an `after` hook receives the
return value and may modify it before the caller sees it. `this` is the module being called — its
name is on `this.__name`.

`Client.use(plugin)` hands the client to a function so a plugin can register hooks in one place.

---

### When a service is unreachable

A call to a service that is not listening **throws an `Array`**, not an `Error` — the failed
attempts, with element 0 carrying the underlying `AxiosError` (`code: "ECONNREFUSED"`). Code that
reads `err.message` gets `undefined`.

```javascript
try {
  await Games.getPage({ page: 1 });
} catch (err) {
  const first = Array.isArray(err) ? err[0] : err;
  console.error(first.code, first.message);
}
```

A service that connects and dies later rejects the same way once its retries are exhausted. It does
not hang.

---

## ClientModule

Each module on a loaded service is a `ClientModule`. Calling any method returns a promise that resolves with the method's return value.

```javascript
const { Users } = await Client.loadService(url);

const result = await Users.find({ city: "New York" });
```

File uploads are handled automatically — include a `file` (single) or `files` (array) property on any argument object:

```javascript
const result = await Storage.save({
  file: fs.createReadStream("/path/to/photo.jpg"),
  userId: "abc123",
});

const result = await Storage.save({
  files: [fs.createReadStream("a.jpg"), fs.createReadStream("b.jpg")],
  albumId: "xyz",
});
```

---

### module.on(eventName, callback [, options]) (ClientModule)

Listens for WebSocket events emitted by the server-side module. Returns an unsubscribe function — useful for React `useEffect` cleanup.

**A subscription is a room join, and it is not instant.** The server emits with
`socket.to(eventName)` — a socket.io room named after the event — and a client joins that room only
when its `.on()` reaches the server over the websocket. So an event emitted **before** the
subscription lands is not delivered late; it is never heard at all. If a method triggers an event
you need, subscribe first and await the handshake, rather than subscribing and calling in the same
tick.

```javascript
const unsubscribe = Orders.on("order_created", (data) => {
  console.log("New order:", data);
});

// Later, to clean up:
unsubscribe();
```

| Option | Type | Description |
|:---|:---|:---|
| `eventId` | string | Stable key for this listener. Re-registering with the same `eventId` replaces the previous listener. Useful in React re-renders |
| `interval` | number | Throttle interval in milliseconds |
| `limit` | number | Max calls within the throttle interval |

**React usage:**
```javascript
useEffect(() => {
  const unsubscribe = Orders.on("order_created", handleNewOrder, {
    eventId: "order-list-listener",
  });
  return unsubscribe;
}, []);
```

---

### module.once(eventName, callback [, options]) (ClientModule)

Same as `on`, but fires only once then removes itself automatically. Returns an unsubscribe function.

---

### module.emit(eventName, data) (ClientModule)

Emits a WebSocket event to the server-side module's namespace.

---

### module.$clearEvent(eventName [, fn]) (ClientModule)

Removes listeners. Without a function argument, removes all listeners for that event.

---

### module.destroy() (ClientModule)

Removes all listeners on this module.

---

### module.setHeaders(headers)

Sets default HTTP headers sent with every request from this module. Module-level headers take priority over service-level headers.

```javascript
Users.setHeaders({ Authorization: `Bearer ${token}` });
```

---

### module.withHeaders(headers)

A view of this module scoped to these headers, without mutating it — the module-level counterpart of
`service.withHeaders`. Layers on top of the service's headers rather than replacing them.

```javascript
await Teams.withHeaders({ "Internal-Identity": sid }).add(team);
```

---

### module.headers()

Returns the current module-level headers object.

---

---

## MCPServer

Serves your modules as [MCP](https://modelcontextprotocol.io) tools, so an agent can call them. A method becomes a tool only when it has been given a schema **and** a route exposes it — nothing is published because it exists.

```javascript
const { createMCPServer } = require("systemlynx");
```

### createMCPServer([serviceOrUrl])

Three forms, chosen by what you pass:

| Call | Form | What it does |
|:---|:---|:---|
| `createMCPServer(service)` | **mounted** | Adds MCP routes to a service you already have. Calls go through that service's front door, so middleware, `this.req` and auth all run. |
| `createMCPServer(url)` | **standalone** | Fronts a *remote* SystemLynx service by URL, on its own listener. The remote service is not modified and does not know. |
| `createMCPServer()` | **inert** | No target. Useful for building and inspecting a schema without serving it. |

### mcp.schema(moduleName, definitions)

Declares the tools a module offers. Returns the server, so it chains.

```javascript
mcp.schema("Repo", {
  findRfc: {
    description: "Search every RFC for a word or phrase and return the ones that mention it.",
    input: { query: { type: "string", description: "a word or phrase, case-insensitive" } },
    required: ["query"],
  },
});
```

| Key | Description |
|:---|:---|
| `description` | **The whole interface a model decides from.** Say what it does *and when to reach for it*. |
| `input` | JSON-Schema properties for the tool's arguments |
| `required` | Names from `input` that must be supplied |
| `args` | Only for **positional** methods — the `input` names to spread, in order. See below. |

### mcp.serve(routePath, { expose })

Defines one endpoint with one tool list. Call it as many times as you want different surfaces — **one server, many routes.**

```javascript
mcp.serve("support-mcp", { expose: ["Users.get", "Orders.find"] });
mcp.serve("admin-mcp",   { expose: ["Users", "Orders", "Billing"] });
```

`expose` takes `"*"`, a module name, a `"Module.method"` name, or a list of those. Anything else throws — a route that quietly advertises nothing is worse than one that refuses.

Routes may be served **after** `startService()`; they are live on the next call.

### mcp.start(options) / mcp.close()

Only for the standalone and inert forms — a mounted server rides on its service and needs neither.

```javascript
await mcp.start({ port: 6400, route: "mcp" });   // host defaults to localhost
```

### mcp.plugin(App)

Mounts onto an `App` via `App.use(...)`, the same as any other plugin.

### mcp.routes() / mcp.tools(routePath)

Read-only. `routes()` returns `{ path, kind }` for everything this server answers — `kind` is `"served"` or `"module"` — and is what gets published in the service's connection data, so a service describes its own MCP routes rather than a human keeping a list. `tools(routePath)` returns the tool list one route would advertise, without going over the wire.

### Per-module endpoints, automatic

Every module with declarations also answers at `<base>/<Module>/mcp`, exposing only itself. There is **no service-wide endpoint** unless you serve one deliberately.

### Positional methods and `args`

MCP hands a tool one object. A method written `({ id })` receives it as-is. A method written `(pattern, dir)` would bind the whole object to `pattern` and leave `dir` undefined — a plausible **empty answer**, not an error. Declare `args` for those:

```javascript
mcp.schema("Codebase", {
  grep: {
    description: "Search the source and return matching lines.",
    input: { pattern: { type: "string" }, dir: { type: "string" } },
    args: ["pattern", "dir"],   // spread positionally, in this order
  },
});
```

You rarely need this: **a method meant to be consumed should take one object.** Positional is fine where the caller is a programmer holding the signature; it is the wrong shape where the caller only has a schema.

### What it refuses, and why

Mounted servers check their own declarations on first contact and **drop** anything provably wrong rather than advertising it:

| Refusal | Reason |
|:---|:---|
| a declared method the service does not answer | the schema is a liar |
| a method taking 2+ positional parameters, served as one object | it would return a confident empty answer |
| a schema declaring a field the method cannot read | a caller following it would send a field nothing looks at |
| any method taking `file` / `files` | uploads resolve paths on the **server's** disk — a remote caller must never reach that |

Each refusal is printed with the reason and the offending name.

### Identity

An MCP call is an HTTP request carrying whatever the caller sent, so **whatever your service's auth already does, it keeps doing.** Headers are forwarded per call — including across the standalone form's proxy hop — and absence is forwarded as absence.

**Never put identity in a schema.** A model filling in whose behalf it acts on is a hole, not a feature.

---

## LoadBalancer

`LoadBalancer` turns many identical instances of your services into one cluster: service
discovery, connect-time load balancing (sticky — clients connect once), and cluster delegation
(`delegate` / `broadcast` / `elect`). See [LOADBALANCER.md](./LOADBALANCER.md) for the full guide.

```javascript
const { LoadBalancer } = require("systemlynx");
```

Two halves: **`LoadBalancer.clone(...)`** is the plugin a service installs (local); it routes
to **`LoadBalancer.Tentacle`**, the central module (remote) that does the work.

---

### LoadBalancer.startService(options)

Same options as [`Service.startService`](#servicestartserviceoptions). Starts the LoadBalancer
as a Service whose only module is `Tentacle`.

```javascript
await LoadBalancer.startService({ route: "loadbalancer", port: 4000 });
```

---

### LoadBalancer.clone(options)

Returns a plugin that a service installs with `App.use(...)` to join the cluster. It connects
to the LoadBalancer, auto-registers this service, installs `this.clone` on every module (and
`App.clone` as a capturable handle), and reports load. Options is an open object:

| Option | Default | Description |
|:---|:---|:---|
| `url` | *(required)* | The LoadBalancer to connect to |
| `namespace` | `"clone"` | The per-module handle name; **throws** if a module already defines it |
| `serviceId` | *(required)* | The identity this service registers under; members sharing one compose into a single logical service served at `/{serviceId}` (SystemView convention) |
| `reportInterval` | `10000` | How often (ms) to push load + heartbeat |

```javascript
App.startService({ route: "orders", port: 4100 })
  .module("Orders", Orders)
  .use(LoadBalancer.clone({
    url: "http://localhost:4000/loadbalancer",
    serviceId: "Orders",
  }));
```

`serviceId` is required — `clone()` throws without it and `Tentacle.register` answers 400. Nothing
guesses an id from the route or url.

Members that share a `serviceId` may host **different module subsets**. The LoadBalancer composes
the union: one `loadService("<lb>/Orders")` returns every module across every member, each pointed
at its own location, with per-module routing and failover.

---

### this.clone / App.clone

The handle installed by the plugin. `this.clone` inside any module method; `App.clone` for
background/event code where there is no `this`. Each call proxies to the remote `Tentacle`.

| Method | Semantics |
|:---|:---|
| `clone.delegate(key)` | Exactly one clone proceeds (at-most-once). Returns `{ delegated }` |
| `clone.broadcast(key, data)` | Fan an action to every clone |
| `clone.on(key, handler)` | Receive a broadcast (subscribe once the handle is wired, e.g. in `App.on("clone_ready", ...)`) |
| `clone.elect({ role, holderId })` | One clone holds a role over time; re-elect to renew. Returns `{ leader }` |
| `clone.resign({ role, holderId })` | Step down cleanly so another clone takes over now |

```javascript
Orders.on("order_paid", async function (order) {
  const { delegated } = await this.clone.delegate(`receipt:${order.id}`);
  if (delegated) sendReceiptEmail(order);
});
```

---

### LoadBalancer.Tentacle

The central module. Clones reach it through `this.clone`; you rarely call it directly.

- `Tentacle.register({ url, name })` — URL-first registration (the fetch is a liveness check)
- `Tentacle.directory(only)` — a keyed bundle of `connectionData` for many services at once
- `Tentacle.delegate / broadcast / elect / resign` — the coordination primitives above
- `Tentacle.report({ location, load })` / `heartbeat({ location })` — pushed by clone tentacles

Routing config: `Tentacle.policy` (`"round-robin"` default, or `"least-load"`) and
`Tentacle.heartbeatTTL` (default `30000` ms, `0` disables staleness eviction).

---

## HttpClient

A lightweight HTTP client for making requests to SystemLynx services or any HTTP endpoint.

```javascript
const { HttpClient } = require("systemlynx");
```

---

### HttpClient.request(options)

Makes an HTTP request. Returns a promise.

```javascript
const data = await HttpClient.request({
  url: "http://localhost:4400/api/users/Users/find",
  method: "put",
  body: { __arguments: [{ city: "New York" }] },
  headers: { Authorization: "Bearer token" },
});
```

| Option | Type | Description |
|:---|:---|:---|
| `url` | string | Request URL |
| `method` | string | HTTP method (`"get"`, `"post"`, `"put"`, `"delete"`). Default: `"get"` |
| `body` | object | Request body |
| `headers` | object | Request headers |

---

## Errors — what a failed call throws, and how to tell a refusal from a dead service

*(This is its own section rather than a subheading of [HttpClient](#httpclient) for a retrieval reason, not an editorial one: `## HttpClient` is large enough to be split by size, which buries its subheadings inside unnamed chunks. A consumer asking "what does a failed call actually throw" got the server's `error` event instead of this. Measured 2026-12-30.)*

### What a rejection actually carries

**On failure you are rejected with the SERVER'S BODY, not with an Error wrapping it.** If a method
throws, what you catch is the error body the Router built — and the Router stamps every one of them:

| on an answered error | |
|---|---|
| `status` | the HTTP status, **on the body** |
| `message` | the thrown message, or a generated one |
| `SystemLynxService: true` | a genuine SystemLynx service produced this, not a stranger on the port |

```js
try {
  await service.Orders.place(order);
} catch (err) {
  if (err.SystemLynxService) {
    // the service answered and refused — err.status and err.message are on it
  } else if (err.isAxiosError) {
    // NOTHING answered — err.code is the transport failure (ECONNREFUSED, …)
  } else {
    // something answered that is not this framework — a proxy, a stale server, an HTML 404
  }
}
```

**`isAxiosError` is the other half and it is the absence test.** When nothing came back, the axios
error itself passes through, carrying `code`. When a service answered, the bare body is thrown and
`isAxiosError` is gone. Those two together answer *"is it down, or did it say no?"* — and both are
**enumerable**, so `Object.keys` and `JSON.stringify` show them.

**The third row of that table is not hypothetical.** An express 404 from a route the framework did
not build — an unknown path, a proxy, a stale server — is thrown as its raw body, often an HTML
string, with none of these fields. That is exactly what the `SystemLynxService` marker exists to
exclude, and it is why checking it is better than checking `status`.

#### A `status` field in a RETURN value becomes the HTTP status

Not an error-handling note, but it belongs beside one: the Router reads a `status` property on a
method's **return value** as the response status, and a `message` property as the response message
([`Router.js:133-151`](../systemlynx/ServerManager/components/Router.js)). A method returning
`{ status: 418, … }` as ordinary data answers **418**, and the caller gets a **rejection** for a call
that succeeded.

**Your data is not lost — the success is.** Measured: a method returning
`{ status: 418, carriedAlong: "…", count: 7 }` produces this on the wire, every field intact:

```json
{ "serviceUrl": "…", "module_name": "…", "fn": "…", "status": 418,
  "carriedAlong": "…", "count": 7,
  "message": "[SystemLynx]: handled error While calling <Module>.<fn>(...)",
  "SystemLynxService": true }
```

So the payload arrives; what is destroyed is the *distinction between a result and a failure*. **Any
tool that shows only `message` on a rejection — probes and CLIs generally do — displays a handled
error that never happened, while the answer sits in the fields beside it.** That is also why the
message varies: it is taken from your return value if you supplied one, and generated if you did not,
so the same mistake looks like your own error in one case and like a framework error in the other.

**AND IT IS WORSE THAN AN ERROR-RANGE TRAP, because the field is never inert above 100.** All three
bands measured:

| `status` you return | HTTP answered | the payload | the caller |
|---|---|---|---|
| under 100 | `200` | intact in `returnValue` | resolves — the field is ignored |
| 100–399 | **that code** | intact in `returnValue` | resolves |
| 400 and up | that code | **spread to top level** | **rejects** |

So returning `status: 201` answers **201**, and `status: 399` answers **399** — a method that merely
*reports* a status has been setting its own response code the whole time, quietly, on every
successful call.

**This is why the trap hides, and the distribution is the worst possible one.** Exercise a
transcribing door against a success and it looks correct: 2xx in, 2xx out, the object intact. It
misbehaves only on the refusal it exists to report. *"I tested it and it was fine"* is not evidence
either way, and both projects that hit this reached the error band only by accident.

**If you are REPORTING a status rather than SETTING one, name the field something else** —
`httpStatus`, `bodyStatus`. This bit two projects independently on 2026-12-26, from opposite sides:
a transcribing door whose entire job is to report what came off the wire is exactly the kind of
method that wants a field called `status`, and exactly the one that cannot afford a false failure.

#### `SystemLynxResponded` — 3.7.0 and later only

From **3.7.0**, every rejection that ARRIVED also carries a non-enumerable `SystemLynxResponded`,
which the client's own retry decides on — an answer is not retried, a silence is
([`ServiceRequestHandler.js:176`](../systemlynx/Client/components/ServiceRequestHandler.js)).

**Do not reach for it on an earlier version — it is genuinely absent, not hidden.** It landed at
`3.6.3`, which was never published, so nothing before `3.7.0` has it; a grep across `3.5.0` or
`3.6.2` returns nothing. Use `SystemLynxService` and `isAxiosError` above, which exist in every
version and are enumerable besides. (And being non-enumerable, `SystemLynxResponded` is invisible to
`Object.keys`, `JSON.stringify` and a logged object even where it IS present — read the property
directly.)

---

## HttpClient, continued

### HttpClient.upload(options)

Uploads files using multipart form data. Returns a promise.

```javascript
const result = await HttpClient.upload({
  url: "http://localhost:4400/sf/api/storage/Storage/save",
  method: "put",
  formData: {
    __arguments: [{ message: "profile photo" }],
    file: fs.createReadStream("/path/to/photo.jpg"),
  },
});
```


---

## ServerManager

`ServerManager` is what a `Service` or an `App` actually runs on: it builds the servers, mounts every
module method as a route, and owns the socket side. A consumer never constructs one — `startService`
does — but three of its behaviours are visible from the outside and are the reason things that look
surprising are not bugs.

### The Router chain

Every request walks six stages, in this order:

| | stage | what it does |
|---|---|---|
| 1 | tag | puts `module_name`, `fn` and a **copy** of the module on `req` |
| 2 | `parseRequest` | assembles `arguments`, installs `res.sendError` / `res.sendResponse` |
| 3 | `before` | the module's own before chain for this method |
| 4 | `handleRequest` | **calls the method** |
| 5 | `after` | the module's own after chain |
| 6 | `sendResponseMiddleware` | writes the status and the envelope |

**`handleRequest` is where `this` comes from.** The method is applied against
`{ ...Module, req, res }` — a spread copy of the module with the request pair added. That single line
explains two things consumers ask about: why `this.req` and `this.res` exist over RPC and are
**absent when the same method is called in process**, and why `emit` survives the spread (it is an
own enumerable closure on the module).

A thrown error and a rejected promise both land in `sendError`, which answers the caller *and*
`$emit`s a local-only `"error"` event on the module. Every response — success or failure — carries
`SystemLynxService: true`, and that marker is what lets a Client tell a real answer from a stranger
on the port.

### The two servers — Express and WebSocket

**These are different servers and they listen independently.** `ServerManager` builds an Express app
(or uses the one you passed to `startService({ server })`) for HTTP, and a **second** `http.Server`
over its own bare Express app to carry socket.io. That is why [`Service.server`](#serviceserver) and
[`Service.WebSocket`](#servicewebsocket) are two different handles onto two different things.

**`WebSocket` does not exist until `startService` runs.** Reading it before then is `undefined`, and
that is correct rather than broken — there is no socket server yet. Read it after the `ready` event.

The Express side carries the multer upload middleware and a `temp` folder that is ensured at require
time and cleared on start: uploads land on the host's disk before any method sees them.

### SocketEmitter — `$emit` and `emit`

Each module gets one `SocketEmitter`, built on a [Dispatcher](#dispatcher), owning the socket.io
namespace at `/{namespace}`. It joins and leaves **rooms** as clients `subscribe` and `unsubscribe`,
and it splits the verb in two:

- **`$emit`** is the original local emit — observers in this process only.
- **`emit`** is replaced with one that sends `{ id, data, type: "WebSocket" }` to the room of that name.

That split is what lets the built-in `"error"` event reach server-side observers without broadcasting
every failure to every connected client.

### parseMethods — what becomes an address

The published surface is derived from the object, never declared twice. `parseMethods` reads a
module's own function properties, drops anything named in `reserved_methods`, and returns one
`{ method, fn }` per method — `post` for everything, unless `useREST` is on and the name is one of
`get`, `put`, `post`, `delete`, `options`, in which case **the name decides the verb**.

So adding a method to a module makes it addressable with nothing registered by hand — and naming a
method `delete` under `useREST` changes its HTTP verb, which is a surprise worth knowing before it
is a bug.

---

## Dispatcher

The local event surface every other abstraction is built on: `on`, `once`, `emit`, `$clearEvent`.
`Service`, `App` and each module are Dispatchers — which is why they all carry the same event verbs
without any of them implementing events.

`createDispatcher` is exported from the package root and can be used on its own for in-process
events. Two things to know:

- **`emit` is the one verb that gets replaced.** On a module, [`SocketEmitter`](#socketemitter--emit-and-emit)
  swaps it for the room send and keeps the original as `$emit`. A bare Dispatcher has no `$emit`
  until something does that.
- **Reserved event names.** `connect`, `disconnect`, `connect_error` and the rest of socket.io's
  lifecycle set are reserved: subscribing to one listens to the transport rather than to a room, and
  the client relies on that to settle a socket that cannot connect.

---

## SocketDispatcher

The Client's socket-facing half. A [Dispatcher](#dispatcher) gives a module `on`/`once`/`emit`
in-process; SocketDispatcher is what makes those verbs reach across the wire — it opens the module's
socket, forwards what arrives, and reference-counts the rooms the module is listening to. You never
construct one: `Client.loadService` applies it to each module, and the module is the dispatcher.

```js
const service = await createClient().loadService(url);

const off = service.Orders.on("order_placed", (data, event) => {
  // data is the payload; event is { id, name, data, type }
});

off();                       // leaves the room when the last listener goes
service.Orders.disconnect(); // closes the socket
```

### Subscriptions are reference-counted, and the count is what talks to the server

`on(name, cb)` returns an **unsubscribe function**, and that function is the only thing that leaves a
room. The wire traffic is driven by the count, not by each listener:

| | |
|---|---|
| first listener for a name (0 → 1) | emits `subscribe <name>` |
| second, third listener | nothing goes out — the room is already joined |
| unsubscribe down to 0 | emits `unsubscribe <name>` |

`once` subscribes the same way and unsubscribes when it fires — or when you call its returned
function before it fires, whichever happens first, never both. `$clearEvent(name)` drops every
listener for a name and sends the `unsubscribe`; `destroy()` sends one for every room it holds.

**So dropping a listener reference is not leaving a room.** If you discard the function `on` returned,
the count never falls, the `unsubscribe` is never sent, and the server keeps publishing to a room
nobody reads.

### Reserved names listen to the TRANSPORT, not to a room

`connect`, `disconnect`, `error` and `connect_error` are reserved. Subscribing to one attaches a local
listener and sends **no** `subscribe` — there is no room by that name, and treating one as a room is
how a lifecycle event would get mistaken for a message.

```js
service.Orders.on("connect_error", (err) => { /* the socket could not be established */ });
```

`connect_error` is the one worth knowing. Socket.io's own lifecycle never reaches `onAny`, so before
it was forwarded explicitly nothing could listen for a socket that would not connect, and an
`await` on `"connect"` had nothing to lose the race to — the promise simply never settled. It fires
**once per failed attempt** while socket.io retries, so a one-shot listener should unsubscribe itself.

### Reconnect re-sends the rooms

On every `connect` — the first one and each reconnect — every room with a live count is re-subscribed.
A module that was listening before the drop is listening again afterwards, without the caller
re-registering anything.

### Re-application REPLACES the socket, and never stacks one

Applying SocketDispatcher to a dispatcher that already has one tears the old socket down first: its
listeners are removed so it cannot emit on its way out, it is disconnected, and the subscription
counts carry over to be re-sent on the new socket's `connect`. The state lives on the dispatcher
itself, so a re-application swaps the socket *underneath* the existing wrappers rather than wrapping
the wrappers again.

This is not a detail. When re-application stacked instead of replaced, the old socket was reachable
only through `dispatcher.disconnect`, which the next application overwrote — so every reconnect left
a live socket nobody could close. A consumer measured **34,418** of them (RFC 010).

### The room name IS the event name — and disagreeing is silent

This end emits `subscribe`/`unsubscribe` carrying an **event name**
([`SocketDispatcher.js:84`, `:91`](../systemlynx/Client/components/SocketDispatcher.js)). The server
end — [`SocketEmitter`](#servermodule) — turns those into socket.io room join/leave and publishes
with `socket.to(name).emit(name, …)`. The two ends must agree on the name, and **nothing errors if
they do not**: the subscriber simply never hears anything, which reads as "no event has happened yet"
rather than as a fault.
