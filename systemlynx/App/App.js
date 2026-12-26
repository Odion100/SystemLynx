"use strict";
const createService = require("../Service/Service");
const createDispatcher = require("../Dispatcher/Dispatcher");
const initializeApp = require("./components/initializeApp");
const SystemLynxContext = require("../utils/SystemContext");
const System = require("../utils/System");

// Return a callable copy of a module whose methods are bound to the live module,
// so `this` (emit, $emit, useService, useModule, etc.) resolves correctly when the
// method is invoked locally — even if detached from the object. `this.req`/`this.res`
// are undefined for local calls, which the method is expected to handle.
const bindModule = (module) =>
  Object.keys(module).reduce((bound, key) => {
    bound[key] =
      typeof module[key] === "function" ? module[key].bind(module) : module[key];
    return bound;
  }, {});

module.exports = function createApp(server, WebSocket, customClient) {
  // G-125 — AN ARGUMENT THAT ARRIVES UNDEFINED IS AN UPSTREAM FAILURE, NOT A REQUEST FOR THE DEFAULT.
  // `Server.js` falls back with `customServer || express()`, which cannot tell *no argument* from
  // *an argument that is undefined* — so a consumer whose destructure yielded nothing got a bare
  // express app, bound a port, and registered a manifest for a service it never built (buAPI).
  //
  // `arguments.length` rather than a default parameter, deliberately: a default parameter fires for
  // an explicit `undefined` too, which is the exact conflation being fixed.
  //
  // AND IT IS HERE, NOT IN `createServer`, WHICH IS WHERE THE GAP'S ACCEPTED DESIGN PUT IT. That was
  // measured, not argued: implemented verbatim down there, `require("systemlynx")` THROWS AT LOAD —
  // `createServer` is always called with exactly one argument from `ServerManager.js:26`, so
  // `arguments.length > 0` is always true, and `index.js:12` calls `createServerManager()` with
  // none. The same trap sits one level lower too: `App.js` below always passes three arguments to
  // `createService`. `arguments.length` only means anything at the door the CONSUMER called, and
  // this is that door.
  //
  // Throw rather than warn: this runs once per service at boot, there is no hot path to protect, and
  // a warning on a boot that then proceeds is the same lie one rung quieter — the ports still bind.
  if (arguments.length > 0 && server == null)
    throw new Error(
      `[SystemLynx][createApp]: the server argument arrived as ${String(server)}. ` +
        `Pass no argument to get a default express app, or pass a real one. ` +
        `A server that arrives ${String(server)} is an upstream failure, not a request for the default.`
    );

  const system = new System();
  const systemContext = SystemLynxContext(system);
  const App = new createDispatcher(undefined, systemContext);
  const plugins = [];

  const init = () => {
    plugins.forEach((plugin) => {
      if (typeof plugin === "function") plugin.apply({}, [App, system]);
    });
    initializeApp(system, App, customClient, systemContext);
  };

  let timeoutId = setTimeout(() => {
    timeoutId = null;
    init();
  }, 0);

  system.Service = createService(server, WebSocket, systemContext);
  App.server = system.Service.server;
  // G-104 — READ IT LIVE, exactly as `Service.js` does. `App.WebSocket = system.Service.WebSocket`
  // INVOKED Service's getter once, here, at construction — and `ServerManager.WebSocket` does not
  // exist until `startService` builds it (ServerManager.js:77). So the App froze `undefined` and
  // served it forever, before AND after start, while `Service.WebSocket` on the same system read
  // the real server. A consumer reaching for `App.WebSocket` to emit from background or event code
  // got `undefined`, with nothing to say why (buAPI, 2026-12-24).
  //
  // `App.server` is deliberately left as a value: ServerManager builds the server at construction
  // and never reassigns it, so the single read captures the real thing and a getter there would fix
  // nothing. The filing reported both as frozen null; only this one was.
  Object.defineProperty(App, "WebSocket", {
    enumerable: true,
    get: () => system.Service.WebSocket,
    configurable: true,
  });
  App.close = (...args) => system.Service.close(...args);
  // Forward the connectionData contributor the same way Service forwards ServerManager's —
  // a mounted capability publishes through it (MCPServer: `{ mcp: routes }`), and it only
  // publishes `if (typeof service.contributeConnectionData === "function")`. Without this
  // forward, an MCP server mounted on an App declared its schemas and NOBODY was told: the
  // routes worked, connectionData never said so, and every discovery layer read "0 schemas"
  // (measured 2026-12-05 on two services). NON-ENUMERABLE for the same reason Service's is —
  // plumbing between capabilities, not user API.
  Object.defineProperty(App, "contributeConnectionData", {
    value: (...args) => system.Service.contributeConnectionData(...args),
    enumerable: false,
    configurable: true,
  });

  App.startService = (options) => {
    system.routing = options;
    if (!timeoutId) {
      timeoutId = setTimeout(() => {
        timeoutId = null;
        init();
      }, 0);
    }
    return App;
  };

  App.module = (name, __constructor) => {
    system.modules.push({ name, __constructor });
    return App;
  };

  // Live module accessors. Modules are constructed during initialization, so the
  // `module` reference only exists after the "ready" event — before that these
  // return undefined / an empty list.
  App.getModule = (name) => {
    const found = system.modules.find((mod) => mod.name === name);
    return found ? found.module : undefined;
  };

  App.getModules = () =>
    system.modules.reduce((obj, { name, module }) => {
      if (module) obj[name] = module;
      return obj;
    }, {});

  // Callable, `this`-bound copies of every module keyed by name — for invoking
  // module methods locally. Use getModule/getModules for the raw live handles.
  App.Modules = () =>
    system.modules.reduce((obj, { name, module }) => {
      if (module) obj[name] = bindModule(module);
      return obj;
    }, {});

  App.before = (...args) => {
    system.Service.before(...args);
    return App;
  };

  App.after = (...args) => {
    system.Service.after(...args);
    return App;
  };

  // G-126 half one — A CONSUMER SETS ITS OWN PATIENCE. The pipeline already carried this:
  // `loadServices.js` destructures `limit` and `wait` off each entry and forwards them to
  // `Client.loadService(url, { limit, wait })`, and `loadConnectionData` reads them. This door was
  // simply the one link that never let a caller supply them, so both arrived `undefined` and the
  // framework's `{limit: 3, wait: 1000}` default was the only reachable behaviour — a consumer
  // facing simultaneous restarts could not say "wait longer" however much it wanted to.
  //
  // Same two names as `LoadBalancer.clone`, deliberately: one vocabulary for patience across every
  // door that loads a peer, rather than a second spelling per entry point.
  App.loadService = (name, url, { limit, wait } = {}) => {
    system.services.push({ name, url, limit, wait, onLoad: null, client: {} });
    return App;
  };

  App.onLoad = (handler) => {
    const service = system.services[system.services.length - 1];
    service.onLoad = handler;
    return App;
  };

  App.config = (__constructor) => {
    if (typeof __constructor === "function")
      system.configurations = { __constructor, module: SystemLynxContext(system) };
    else
      throw Error(
        "[SystemLynx][App][Error]: App.config(...) methods requires a constructor function as its first parameter."
      );
    return App;
  };

  App.use = (plugin) => {
    plugins.push(plugin);
    return App;
  };

  return App;
};
