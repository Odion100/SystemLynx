"use strict";
const loadConnectionData = require("./components/loadConnectionData");
const SocketDispatcher = require("./components/SocketDispatcher");
const HeaderSetter = require("./components/HeaderSetter");
const ClientModule = require("./components/ClientModule");
const HttpClient = require("../HttpClient/HttpClient");
const Hooker = require("../utils/Hooker");

module.exports = function createClient(httpClient = HttpClient(), systemContext) {
  const Client = {};
  Client.cachedServices = {};

  // RFC 005: the client is a hooks-haver — client-level before/after apply to every outbound call
  // on every loaded service. Composed the same way as HeaderSetter.
  Hooker.apply(Client);
  Client.use = (plugin) => (plugin(Client), Client);

  // G-31 — SINGLE-FLIGHT THE LOAD. Two callers for one URL must get one outcome: before this, the
  // cache was written BEFORE the connect wait, so a socket that never connected left caller one
  // hanging and handed caller two a resolved handle to a dead socket — instantly, and forever,
  // because the entry stayed. A hang shows a spinner; a resolved dead handle shows success, which
  // is why it was the expensive half. Same shape as RFC 010 §3 one layer up: join the load already
  // running rather than starting a rival.
  const inFlight = {};

  const loadOnce = async (url, options) => {
    const connData = await loadConnectionData(httpClient, url, options);

    // FORCE-RELOAD MUST EVICT, NOT OVERWRITE — and it was broken two ways at once.
    //
    // `createService` returns the cached instance when one exists for this serviceUrl, so a reload
    // handed back the OLD service and then awaited its "connect" — an event that already fired and
    // never fires again. `forceReload: true` HUNG FOREVER on anything already cached. And had it
    // returned, the replaced instance would have been dropped still holding every socket it opened
    // (one per module plus one for the service), which is RFC 013's leak reached down the sanctioned
    // refresh path rather than by discarding a client.
    //
    // Evicting first fixes both: unloadService closes those sockets and deletes the entry, so
    // createService genuinely builds a new instance and there is a real "connect" to wait for.
    // Done AFTER the fetch on purpose — a refresh that fails to reach the service leaves the working
    // instance in place instead of tearing down a live service on a transient network blip.
    if (options.forceReload) {
      Client.unloadService(url);
      // createService keys off connData.serviceUrl, which is not guaranteed to be the url we were
      // given. Evicting only one of the two would leave the stale instance reachable and the hang
      // intact, so both are cleared. unloadService is idempotent and safe on a missing entry.
      if (connData.serviceUrl && connData.serviceUrl !== url)
        Client.unloadService(connData.serviceUrl);
    }

    const Service = Client.createService(connData);
    Client.cachedServices[url] = Service;

    // A SOCKET THAT CANNOT CONNECT MUST SETTLE. This await had no timeout and no reject path, so a
    // peer that answered discovery and failed at the socket layer hung it forever — and because
    // `initializeApp` awaits loadServices() before listen, one such peer stopped a host binding its
    // port at all. The HTTP stage already fails loud (3 retries then reject); this is the socket
    // stage catching up. No timeout option: a consumer that wants a deadline owns one.
    try {
      await new Promise((resolve, reject) => {
        const offOk = Service.on("connect", () => (offOk(), offBad(), resolve()));
        const offBad = Service.on("connect_error", (err) => (offOk(), offBad(), reject(err)));
      });
    } catch (err) {
      // Evict before rethrowing, or the dead handle survives and later callers resolve against it.
      // unloadService also closes the sockets socket.io is still retrying — leaving them open would
      // be RFC 010's leak reached down this road instead.
      Client.unloadService(url);
      if (connData.serviceUrl && connData.serviceUrl !== url)
        Client.unloadService(connData.serviceUrl);
      throw err;
    }
    return Service;
  };

  Client.loadService = async (url, options = {}) => {
    if (Client.cachedServices[url] && !options.forceReload)
      return Client.cachedServices[url];
    if (inFlight[url] && !options.forceReload) return inFlight[url];

    const load = loadOnce(url, options);
    inFlight[url] = load;
    try {
      return await load;
    } finally {
      delete inFlight[url];
    }
  };

  // RFC 012 — consume an MCP server, ours or anyone's. No separate MCP client object: the client
  // built on load IS the client, and the wire is JSON-RPC over the same axios this client already
  // uses — no MCP SDK on the consuming side at all (which is also why the browser build needs no
  // new dependency). Tools arrive as handles shaped like modules — `tools.Users.get(...)` — and
  // calls run the client's OWN before/after chain, which is where control lives: auth,
  // allow-lists, validation, logging, all ordinary middleware.
  Client.loadMCP = async (url, { headers: baseHeaders = {} } = {}) => {
    let nextId = 1;
    const rpc = async (method, params) => {
      const message = { jsonrpc: "2.0", method, ...(params ? { params } : {}) };
      const isRequest = !method.startsWith("notifications/");
      if (isRequest) message.id = nextId++;
      const res = await httpClient.request({
        method: "post",
        url,
        // The spec requires a client to accept both; the server answers with whichever it does.
        headers: { Accept: "application/json, text/event-stream", ...baseHeaders },
        body: message,
      });
      if (!isRequest) return undefined;
      if (res && res.error)
        throw { message: res.error.message, code: res.error.code, MCP: true };
      return res && res.result;
    };

    await rpc("initialize", {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "systemlynx-client", version: "1.0.0" },
    });
    await rpc("notifications/initialized");
    const { tools: toolList } = await rpc("tools/list");

    const tools = {};
    Object.defineProperties(tools, {
      __tools: { value: toolList }, // the raw tool list, to inspect
      __close: { value: () => undefined }, // stateless HTTP — nothing held open
    });

    toolList.forEach((tool) => {
      // "Users.get" → tools.Users.get; a dotless tool name lands at the top level.
      const [moduleName, fn] = tool.name.includes(".")
        ? tool.name.split(".")
        : [null, tool.name];
      const holder = moduleName ? (tools[moduleName] = tools[moduleName] || {}) : tools;

      holder[fn] = async (args) => {
        // The client's hook chain applies to tool calls exactly as it does to method calls.
        const stores = { namespaced: [Client.__middleware] };
        const payload = [args];
        await Hooker.runChain(
          Hooker.gather("before", stores, moduleName || fn, fn),
          tools,
          [payload]
        );
        const result = await rpc("tools/call", { name: tool.name, arguments: payload[0] });
        const text = ((result.content || []).find((c) => c.type === "text") || {}).text;
        let returnValue;
        try {
          returnValue = text ? JSON.parse(text) : undefined;
        } catch (e) {
          returnValue = text;
        }
        if (result.isError)
          throw { message: text || "tool call failed", MCPTool: tool.name };
        const after = Hooker.gather("after", stores, moduleName || fn, fn);
        await Hooker.runChain(after, tools, [returnValue]);
        return returnValue;
      };
    });

    return tools;
  };

  // RFC 013 — CLOSING A CLIENT. Every `loadService` opens one socket per module PLUS one for the
  // service, and until now nothing could close them: `disconnect`/`destroy` live on each dispatcher
  // and nothing aggregated them. A caller that discards a client (SystemView's hub rebuilt one every
  // 20s on a failed proof) left 7 live sockets per discard with no handle attached to anything —
  // ~10,000 ESTABLISHED in 8 hours. Not RFC 010: that was re-application onto a live service; this
  // is repeated construction, and it leaked identically after that fix.
  //
  // The order below is the whole reason this belongs in the framework rather than in a caller:
  // `Service.on("disconnect", Service.resetConnection)` means a naive `disconnect()` FIRES A
  // RECONNECT and rebuilds everything it just closed.
  Client.unloadService = (url) => {
    const Service = Client.cachedServices[url];
    if (!Service) return false; // idempotent: safe on a failed proof, cached or not

    // Drop the entry FIRST so anything re-entrant can't resurrect this service mid-teardown.
    delete Client.cachedServices[url];

    const quietly = (fn) => {
      try {
        if (typeof fn === "function") fn();
      } catch (e) {
        /* a socket that never connected still has to be let go */
      }
    };

    // Stop the reconnect BEFORE anything closes, or teardown reopens itself. This removes only the
    // handler the client installed — a caller's own `on("disconnect", …)` is left alone.
    quietly(Service.__stopReconnect);

    Object.keys(Service).forEach((key) => {
      const Module = Service[key];
      if (!Module || !Module.__isClientModule) return;
      // destroy() unsubscribes tracked events OVER the socket, so it must run before the close.
      quietly(() => Module.destroy());
      quietly(() => Module.disconnect());
    });

    quietly(() => Service.destroy());
    quietly(() => Service.disconnect());
    return true;
  };

  // The discarded-client case: close everything this client ever loaded.
  Client.disconnect = () =>
    Object.keys(Client.cachedServices).reduce(
      (closed, url) => closed + (Client.unloadService(url) ? 1 : 0),
      0
    );

  Client.createService = (connData) => {
    const events = {};

    if (Client.cachedServices[connData.serviceUrl])
      return Client.cachedServices[connData.serviceUrl];

    const Service = {};
    SocketDispatcher.apply(Service, [connData, events, systemContext]);
    HeaderSetter.apply(Service);
    Client.cachedServices[connData.serviceUrl] = Service;

    // RFC 005: the service instance is a hooks-haver — before/after apply to every call on this
    // loaded service. Composed the same way (non-enumerable, so the public shape is unchanged).
    Hooker.apply(Service);

    // RFC 010 — one reconnect at a time. Each socket emits `disconnect` on its own dispatcher, but
    // only the SERVICE's is wired to resetConnection (`Service.on("disconnect", …)` below); a
    // module's disconnect starts no reconnect. The rival generators are elsewhere: a failing call
    // retries up to three times through ServiceRequestHandler, and consumers call resetConnection
    // directly (BUApp does, on every return to foreground). Each reconnect re-applies
    // SocketDispatcher to the service and every module, so R reconnects open R × (1 + M) sockets.
    //
    // An earlier version of this comment said a blip "starts a reconnect per event", which implied
    // (1 + M)² per outage. That was wrong and it was load-bearing — it got read as a leak model and
    // handed to a consumer as a number. Corrected after BUApp checked it against their own wiring.
    let reconnecting = null;

    const rebuild = async () => {
      const { modules, host, port, route, namespace, socketPath } =
        await loadConnectionData(httpClient, connData.serviceUrl);

      SocketDispatcher.apply(Service, [
        { socketPath, namespace },
        events,
        systemContext,
      ]);

      modules.forEach(({ namespace, route, name, connectionData }) => {
        if (Service[name]) {
          // RFC 006: re-point each module to ITS OWN location from the freshly-composed view,
          // so one module's dead location doesn't drag its siblings. Falls back to the
          // service-level location for a plain single-location service (today's behavior).
          const loc = connectionData || {};
          Service[name].__setConnection({
            host: loc.host || host,
            port: loc.port || port,
            route,
            namespace,
            socketPath: loc.socketPath || socketPath,
          });
          Service[name].emit("reconnect");
        }
      });

      Service.emit("reconnect");
    };

    Service.resetConnection = async (cb) => {
      // A reconnect already running is the one we want — join it rather than start a rival.
      if (!reconnecting) reconnecting = rebuild().finally(() => (reconnecting = null));
      try {
        await reconnecting;
        if (typeof cb === "function") cb();
      } catch (error) {
        console.error(
          `[SystemLynx][Client]: Failed to reconnect service @${connData.serviceUrl}`
        );
        // surface the failure so callers reject instead of hanging on an unfulfilled retry
        if (typeof cb === "function") cb(error);
      }
    };

    // RFC 011 — the service-level counterpart: scope every module in one call.
    //
    //   const asUser = Profiles.withHeaders({ "Internal-Identity": sid });
    //   await asUser.Teams.add(team);
    //   await asUser.Users.get(id);
    //
    // The request handler reads the SERVICE from a closure (not `this`), so this can't work by
    // overriding `Service.headers()`. It scopes each module view instead — module headers layer on
    // top of the service's, so the result is the same and the shared service is untouched.
    Service.withHeaders = function withHeaders(extra = {}) {
      return new Proxy(Service, {
        get(target, prop, receiver) {
          if (prop === "withHeaders")
            return (more = {}) => target.withHeaders({ ...extra, ...more });
          const value = Reflect.get(target, prop, receiver);
          return value && value.__isClientModule ? value.withHeaders(extra) : value;
        },
        set() {
          throw new Error(
            "[SystemLynx][Client]: a withHeaders view is read-only — set on the service itself"
          );
        },
      });
    };

    connData.modules.forEach(
      (mod) =>
        (Service[mod.name] = ClientModule(
          httpClient,
          mod,
          connData,
          Service,
          systemContext,
          { client: Client.__middleware, service: Service.__middleware }
        ))
    );

    // RFC 013 — KEEP THE UNSUBSCRIBE. `on()` hands back the function that removes exactly this
    // handler; discarding it is what forced teardown to reach for `$clearEvent("disconnect")`,
    // which removes EVERY disconnect listener including a caller's own. Precise beats broad.
    const stopReconnectingOnDisconnect = Service.on("disconnect", Service.resetConnection);
    Object.defineProperty(Service, "__stopReconnect", {
      value: stopReconnectingOnDisconnect,
      enumerable: false,
      configurable: true,
    });

    return Service;
  };

  return Client;
};
