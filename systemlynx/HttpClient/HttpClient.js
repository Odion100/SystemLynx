const { isNode } = require("../../utils/ProcessChecker");
const axios = require("axios").default;
const FormData = require("form-data");
const path = require("path");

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
    if (file) form.append("file", file, isNode ? path.basename(file.path) : file.name);
    if (files) {
      files.forEach((file) => {
        form.append("files", file, isNode ? path.basename(file.path) : file.name);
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
