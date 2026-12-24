const { isNode } = require("../../utils/ProcessChecker");
const axios = require("axios").default;

// G-32 — THE BROWSER ENTRY MUST NOT REACH A NODE BUILT-IN.
//
// `package.json`'s `browser` field maps the ENTRY POINT to `client.js`, which loads only the client
// half — but a redirected entry does not help if what it loads requires `path` at module top level.
// The guard was already here and in the wrong place: `isNode ? path.basename(...) : file.name` sits
// at the CALL, so the code always knew which environment it was in while the `require` resolved
// unconditionally. A bundler reads the require, not the guard.
//
// `form-data` is a SUBSTITUTION rather than a deferral — it is the one of the four genuinely used on
// both paths, and a browser has `FormData` natively.
const FormData = isNode ? require("form-data") : globalThis.FormData;

// G-103 — PRESERVE *ARRIVAL* THROUGH THE THROW.
//
// `ErrorHandler` has to tell a definitive refusal from a service being down, and the ONLY fact that
// separates them is whether a response arrived at all. That fact was known here and thrown away: the
// catch collapsed "no response" and "a response with no body" into the same bare `throw error`, so a
// 4xx carrying an empty body reached the retry path indistinguishable from ECONNREFUSED and paid
// three reconnect cycles before the caller heard it. No proxy, no React Native and no parse
// weirdness required — just a service that refuses without a body.
//
// NON-ENUMERABLE on purpose: this is plumbing between two of our own components, exactly like
// `contributeConnectionData`. A consumer who logs or serialises their error body must not find a
// SystemLynx flag sitting in it.
const responded = (thrown) => {
  if (thrown !== null && typeof thrown === "object")
    Object.defineProperty(thrown, "SystemLynxResponded", {
      value: true,
      enumerable: false,
      configurable: true,
    });
  return thrown;
};

// The one rethrow both doors share. `error.response` ABSENT means nothing came back — the single
// case the retry is right about — so it is thrown unmarked and still reconnects.
const rethrowPreservingArrival = (error) => {
  if (!error.isAxiosError) throw error;
  if (!error.response) throw error;
  if (!error.response.data) throw responded(error);
  throw responded(error.response.data);
};

module.exports = function createHttpClient() {
  const Client = {};
  Client.request = async ({ method = "get", url, body: data, headers }) => {
    method = method.toLowerCase();
    try {
      const res = await axios({ url, method, headers, data });
      if (res.status >= 400) {
        // Marked before it is thrown: this lands in the catch below, where `isAxiosError` is false
        // and it is rethrown by reference — so the mark survives. Reachable only when a caller has
        // widened `validateStatus`, and unmarked it was a third way an ANSWER reached the retry.
        throw responded(res.data);
      } else return res.data;
    } catch (error) {
      rethrowPreservingArrival(error);
    }
  };

  Client.upload = async ({ url, formData, headers }) => {
    const { file, files, __arguments } = formData;
    const form = new FormData();
    // Required here rather than at the top: a browser never reaches either branch, and `path` has no
    // browser equivalent to polyfill toward.
    const filename = isNode
      ? (f) => require("path").basename(f.path)
      : (f) => f.name;
    if (file) form.append("file", file, filename(file));
    if (files) {
      files.forEach((file) => {
        form.append("files", file, filename(file));
      });
    }
    if (__arguments) form.append("__arguments", JSON.stringify(__arguments));

    try {
      const res = await axios.post(url, form, {
        headers: { ...headers, "Content-Type": "multipart/form-data" },
      });
      if (res.status >= 400) {
        // Marked before it is thrown: this lands in the catch below, where `isAxiosError` is false
        // and it is rethrown by reference — so the mark survives. Reachable only when a caller has
        // widened `validateStatus`, and unmarked it was a third way an ANSWER reached the retry.
        throw responded(res.data);
      } else return res.data;
    } catch (error) {
      rethrowPreservingArrival(error);
    }
  };

  return Client;
};
