"use strict";

const { isNode } = require("../../../utils/ProcessChecker");
const Hooker = require("../../utils/Hooker");
const isObject = (value) =>
  typeof value === "object" ? (!value ? false : !Array.isArray(value)) : false;
const makeQuery = (data) =>
  Object.getOwnPropertyNames(data).reduce(
    (query, name) => (query += `${name}=${data[name]}&`),
    "?"
  );

// DEPTH IS LOAD-BEARING FOR SECURITY ELSEWHERE. This checks `arg.file` / `arg.files` on each
// TOP-LEVEL argument and does not recurse. MCPServer's guard against remote callers naming a
// server-side path is written to exactly this depth — if you make this recurse so uploads work on
// nested objects, `MCPServer.dispatch` must recurse in the same change or a nested `file` becomes
// an unauthenticated arbitrary file read. `Client/tests/fileExtractionDepth.test.js` fails if this
// depth changes.
const extractFilesFromArguments = (__arguments) => {
  let foundFile = null;
  let fileType = null;

  __arguments.forEach((arg) => {
    if (isObject(arg)) {
      if (arg.file) {
        if (foundFile)
          throw new Error("Only one file or files allowed across arguments.");
        foundFile = arg.file;
        fileType = "file";
        arg.file = "__file__";
      } else if (arg.files) {
        if (foundFile)
          throw new Error("Only one file or files allowed across arguments.");
        foundFile = arg.files;
        fileType = "files";
        arg.files = "__files__";
      }
    }
  });

  return { foundFile, fileType };
};

module.exports = function ServiceRequestHandler(
  httpClient,
  protocol,
  method,
  fn,
  Service,
  reconnectModule
) {
  return function sendRequest() {
    const self = this;
    const __arguments = Array.from(arguments);
    const stores = self.__middlewareStores || {}; // { client, service, module } (RFC 005)
    const moduleName = self.__name;

    const tryRequest = (cb, errCount = 0) => {
      const { route, port, host } = self.__connectionData();
      const { foundFile, fileType } = extractFilesFromArguments(__arguments);

      const defaultURL = `${protocol}${host}:${port}${route}/${fn}`;
      const url =
        fileType === "file"
          ? `${protocol}${host}:${port}/sf${route}/${fn}`
          : fileType === "files"
          ? `${protocol}${host}:${port}/mf${route}/${fn}`
          : defaultURL;

      // Layer service-level headers as the base with this module's headers on top, so a module
      // `setHeaders` no longer wholesale-SHADOWS service-level headers (auth included). Previously
      // any module header replaced the service headers entirely — and since HeaderSetter never
      // clears and the client is cached process-wide, that shadowing was permanent.
      const headers = { ...Service.headers(), ...self.headers() };

      if (!foundFile) {
        const query =
          method === "get" && isObject(__arguments[0]) ? makeQuery(__arguments[0]) : "";
        httpClient
          .request({
            url: `${url}${query}`,
            method,
            body: { __arguments },
            headers,
          })
          .then((results) => cb(null, results))
          .catch((err) => ErrorHandler(err, errCount, cb));
      } else {
        const formData = { __arguments };
        // G-32 — required inside the guard, not at module top level. `convertToReadStream` pulls
        // `fs` and `stream`, which have no browser equivalent, and a browser never takes this
        // branch: it hands the File object straight to FormData.
        const toReadStream = isNode
          ? require("./convertToReadStream").convertToReadStream
          : null;
        if (fileType === "file")
          formData.file = isNode ? toReadStream(foundFile) : foundFile;
        if (fileType === "files")
          formData.files = isNode ? foundFile.map(toReadStream) : foundFile;

        httpClient
          .upload({
            url,
            method,
            formData,
            headers,
          })
          .then((results) => cb(null, results))
          .catch((err) => ErrorHandler(err, errCount, cb));
      }
    };

    // G-103 — RETRY ON SILENCE, NEVER ON AN ANSWER. A refusal that ARRIVED must reach the caller
    // as it is; only a call that got nothing back is worth reconnecting for. Three things count as
    // arrival, and the third is the one with no better option:
    //   · `SystemLynxService` — a service's own marker, when it survived the trip;
    //   · `SystemLynxResponded` — HttpClient's non-enumerable record that a response WAS received,
    //     which is what covers an empty body and a marker a proxy mangled on the way back;
    //   · a PRIMITIVE — a non-object can only have come from `error.response.data`, and that exists
    //     solely when a response arrived. There is nowhere to hang a flag on a string, so the shape
    //     IS the signal.
    const answered = (err) =>
      err === null || typeof err !== "object"
        ? true
        : !!(err.SystemLynxService || err.SystemLynxResponded);

    const ErrorHandler = (err, errCount, cb) => {
      if (answered(err)) {
        cb(err);
      } else if (errCount <= 3) {
        errCount++;
        // Reconnect, then retry — but if reconnect itself fails, reject rather than hang.
        const afterReconnect = (reconnectErr) =>
          reconnectErr ? cb(reconnectErr) : tryRequest(cb, errCount);
        if (reconnectModule) reconnectModule(afterReconnect);
        else Service.resetConnection(afterReconnect);
      } else {
        // retries exhausted — reject the original call instead of hanging forever
        console.error(`[SystemLynx][ServiceRequestHandler][Error]: ${err.message}\n`);
        cb(err);
      }
    };

    return new Promise((resolve, reject) => {
      // RFC 005: run the before-chain first (client → service → module). A hook sets headers via
      // `this.setHeaders(...)` and/or reads/modifies `payload` (the arguments); it runs synchronously
      // right before the request builds & reads headers, so the set is captured for this call. Then
      // send, then run the after-chain on the returned value.
      const before = Hooker.gather("before", stores, moduleName, fn);
      const after = Hooker.gather("after", stores, moduleName, fn);
      Hooker.runChain(before, self, [__arguments])
        .then(() =>
          tryRequest((err, results) => {
            if (err) return reject(err);
            const returnValue = results.returnValue;
            Hooker.runChain(after, self, [returnValue])
              .then(() => resolve(returnValue))
              .catch(reject);
          })
        )
        .catch(reject);
    });
  };
};
