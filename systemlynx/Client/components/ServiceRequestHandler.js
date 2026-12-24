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
// RESERVED NAMES MUST NAME THEMSELVES WHEN THEY ARE MISUSED.
//
// A top-level `file` or `files` property does not travel as data — it is pulled out of the arguments
// here, replaced with a marker, and the whole call is re-routed through a multipart upload. So the
// two words are a WIRE CONTRACT, not ordinary argument names. Nothing said so.
//
// What happened before this guard: a method taking `{ files }` as ordinary data — a list of ids, a
// count, an object — was hijacked, and died downstream on `foundFile.map is not a function`, thrown
// from inside the transport, naming nothing the caller wrote. In a browser it was worse than a
// throw: a plain object reached `FormData.append`, which stringifies it, so the upload left as
// "[object Object]" and the call SUCCEEDED with corrupted content. A confident wrong answer costs
// more than an error, because it is believed.
//
// The names stay reserved — consumers ship against them and a break has to earn itself. What changes
// is that misusing one says so, in the caller's vocabulary, before anything leaves the process.
// Reported by autobot-92, 2026-12-24.
const isPlainObject = (v) =>
  v !== null && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype;

const assertFileShaped = (name, value) => {
  const reserved =
    "[SystemLynx][Client]: `" +
    name +
    "` is a RESERVED top-level argument name — the client pulls it out of the arguments and sends " +
    "the call as a multipart upload instead of JSON.";
  const rename =
    " If this is ordinary data rather than an upload, rename the argument; nothing else about the " +
    "call has to change.";

  if (name === "files" && !Array.isArray(value))
    throw new Error(
      reserved +
        " It must be an ARRAY of files (paths, streams, or File objects); received " +
        (value === null ? "null" : typeof value) +
        "." +
        rename
    );

  const bad = (Array.isArray(value) ? value : [value]).find(isPlainObject);
  if (bad)
    throw new Error(
      reserved +
        " A file must be a path, a stream, or a File object; received a plain object with keys [" +
        Object.keys(bad).join(", ") +
        "]." +
        rename
    );
};

const extractFilesFromArguments = (__arguments) => {
  let foundFile = null;
  let fileType = null;

  __arguments.forEach((arg) => {
    if (isObject(arg)) {
      if (arg.file) {
        if (foundFile)
          throw new Error("Only one file or files allowed across arguments.");
        assertFileShaped("file", arg.file);
        foundFile = arg.file;
        fileType = "file";
        arg.file = "__file__";
      } else if (arg.files) {
        if (foundFile)
          throw new Error("Only one file or files allowed across arguments.");
        assertFileShaped("files", arg.files);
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
