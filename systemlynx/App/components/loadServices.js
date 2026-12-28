const createClient = require("../../Client/Client");

// G-126 half two — A PEER THAT WAS DOWN AT BOOT IS REACHED WITHOUT A RESTART.
//
// Before this, a failed load left `serviceData.client` as the bare `{}` it was initialised with and
// nothing ever replaced it: `loadServices` runs once at init, so a peer that was down for the three
// seconds of boot was unreachable for the life of the process. The consumer's only recovery was a
// restart, and nothing anywhere said so — `useService` handed back `{}` and the caller got a
// TypeError on a module that does exist.
//
// THE MECHANISM IS LAZY, AND THAT IS THE DESIGN'S RECORDED DECISION rather than an implementation
// preference. A background retry on `failed_connection` would keep trying forever for a service
// nobody asked for, on a timer the consumer never set — a framework spending a consumer's sockets on
// a schedule nobody chose is getting in the way. Re-attempting when somebody ACCESSES the entry
// spends nothing until the consumer has declared they need it.
//
// AND IT CANNOT HANG, which is why this half was ordered after G-31: `Client.loadService` used to
// await a socket connect with no reject path, so a lazy re-attempt built on that would have turned a
// dead handle into a hung call — trading a bad answer for no answer, which is the worse trade. Every
// site settles now, so the re-attempt either resolves or rejects.
module.exports = (system, App, customClient, systemContext) => {
  const { services } = system;
  const Client = createClient(customClient, systemContext);

  // ONE IMPLEMENTATION, TWO CALLERS — boot maps over every entry with this; the lazy re-attempt
  // calls it for one. A second copy of the load is how the two would drift on the next option added.
  const loadOne = (serviceData) => {
    const { url, limit, wait, name, onLoad } = serviceData;
    return Client.loadService(url, { limit, wait }).then((service) => {
      serviceData.client = service;
      serviceData.loaded = true;
      if (typeof onLoad === "function") {
        onLoad(serviceData.client);
        serviceData.client.on("reconnect", onLoad);
      }
      App.emit("service_loaded", serviceData.client).emit(
        `service_loaded:${name}`,
        serviceData.client
      );
      return serviceData.client;
    });
  };

  // Re-attempt for ONE entry that never loaded. Returns the in-flight promise so concurrent callers
  // share one attempt instead of stacking sockets, and CLEARS it on failure so a later access tries
  // again rather than being pinned to the first failure forever. Returns null when there is nothing
  // to do — an unknown name, or an entry that is already loaded — so the caller can tell
  // "not applicable" from "attempting".
  // NON-ENUMERABLE ON PURPOSE, and the suite is what insisted. `App.test.js` asserts the system
  // object has EXACTLY six keys, which makes that shape a contract rather than an accident — a
  // plain assignment here added a seventh and reddened it. This is a mechanism `useService` calls,
  // not a surface a consumer enumerates, so it is defined the way `SocketDispatcher` defines
  // `__socketState`: reachable by name, invisible to Object.keys, and the published shape unchanged.
  // Widening the system object would be a change nobody asked for, paid by every consumer forever.
  Object.defineProperty(system, "reattachService", {
    writable: true,
    configurable: true,
    enumerable: false,
    value: (serviceName) => {
      const serviceData = services.find((s) => s.name === serviceName);
      if (!serviceData || serviceData.loaded) return null;
      if (serviceData.__reattaching) return serviceData.__reattaching;
      const attempt = loadOne(serviceData)
        .catch((err) => {
          App.emit("failed_connection", { err, ...serviceData });
          return null;
        })
        .finally(() => {
          delete serviceData.__reattaching;
        });
      serviceData.__reattaching = attempt;
      return attempt;
    },
  });

  return Promise.all(
    services.map(
      (serviceData) =>
        new Promise((resolve) => {
          loadOne(serviceData)
            .then(() => resolve())
            .catch((err) => {
              console.warn(err);
              App.emit("failed_connection", { err, ...serviceData });
              resolve();
            });
        })
    )
  );
};
