"use strict";

// G-197 — THE RETRY DECISION TURNS ON WHETHER A SERVICE ANSWERED, NOT ON WHETHER HTTP SUCCEEDED.
//
// G-103 established the first half: a response WITH a status is an ANSWER rather than an absence, so
// reconnecting cannot help, and the retry was gated on ARRIVAL (78a3205). This is the inverse case on
// the same seam — something arrived, so by arrival alone the retry was suppressed, but what arrived
// was not a service. Arrival is necessary; a manifest is what makes it sufficient. One rule, not two.
//
// The failure it closes: a URL answering 200 with a non-manifest body — the common case being a dev
// server's history fallback serving index.html while the api half restarts — RESOLVED on attempt one.
// `Client.rebuild()` then opened a socket on `namespace: undefined` and threw
// `Cannot read properties of undefined (reading 'forEach')`: a sentence about this client's own
// destructure, handed to every in-flight call, which reached a human's chat attached to two perfectly
// healthy commits and sent their author diagnosing the records, the hub and the transcript on disk
// before the real site surfaced. The retry/wait machinery built for exactly that mid-restart window
// was bypassed by the one answer a restarting host behind a static server is most likely to give —
// so `limit` and `wait` could not help, because the attempt that should be retried never counted.
//
// Checked HERE rather than in `rebuild()` for four reasons, the third being load-bearing: this is the
// only site that gets the retry schedule; one change covers both entry points (first connect and
// reconnect, which would otherwise still throw its own `connData.modules.forEach`);
// `SocketDispatcher.apply` runs ABOVE the `forEach` in `rebuild()`, so a guard there would have to
// sit above it too and the fix would depend on statement order inside a function somebody will
// reorder later; and a non-manifest attempt pushes onto the existing `errors` array like any other,
// so the rejection contract carries the new case without inventing a second shape.

// EXACTLY TWO CONDITIONS — neither more nor fewer, which is the decision most likely to be
// second-guessed. `ServerManager` answers with `res.json({ ...connectionData, ...contributed, modules })`
// and `modules` is spread LAST off an array initialized at declaration, so a genuine service always
// serves it. An EMPTY one is legitimate — a `startService` with no `.module()` call is a real service —
// so the test is the array's PRESENCE, never its length. Nothing else is required on purpose: `route`,
// `host`, `port` and `socketPath` can each be supplied differently by a LoadBalancer's composed view
// or a future shape, and every additional required field is a migration every consumer pays for, to
// exclude cases `Array.isArray(modules)` already excludes. An HTML string, null, a number and a JSON
// object from an unrelated API all fail this.
//
// NOT validated: the module rows themselves. A manifest whose rows are malformed is a different gap,
// declared out of scope in G-197's design and countersigned there by the filer; inventing it here
// would be designing for a case nobody has hit.
const isManifest = (results) =>
  !!results && typeof results === "object" && Array.isArray(results.modules);

// WHAT THE ANSWER WAS, in one short phrase, bounded so a 2MB index.html never reaches a log line.
// Deliberately not a bare type name: "received a string" sends somebody looking at their serializer,
// while the first 40 characters of `<!DOCTYPE html>` tell them instantly that a static server
// answered for the api — which is the whole diagnosis.
const describe = (value) => {
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (Array.isArray(value)) return `an array of ${value.length}`;
  if (typeof value === "string")
    return `a string starting ${JSON.stringify(value.slice(0, 40))}`;
  if (typeof value === "object") {
    const keys = Object.keys(value);
    return `an object with keys [${keys.slice(0, 8).join(", ")}${
      keys.length > 8 ? ", …" : ""
    }]`;
  }
  return `a ${typeof value} (${String(value)})`;
};

module.exports = function loadConnectionData(
  httpClient,
  url,
  { limit = 3, wait = 1000 } = {}
) {
  const errors = [];

  // The executor is deliberately NOT async (no-async-promise-executor): an async executor's own
  // rejection is swallowed by the Promise constructor rather than reaching this `reject`, so the one
  // path that must never go quiet — a throw outside the try — would have vanished silently. The
  // retry recursion lives in `attempt` instead, which closes over resolve/reject rather than being
  // handed them on every pass.
  return new Promise((resolve, reject) => {
    const attempt = async () => {
      try {
        const results = await httpClient.request({ url });

        // A non-manifest is a FAILED ATTEMPT, thrown into this function's own catch on purpose: it
        // then takes the identical path a refused connection takes — pushed onto `errors`, retried
        // on the same schedule, and counted against the same `limit`.
        if (!isManifest(results))
          throw new Error(
            `Request to ${url} was answered, but the answer was not a service manifest ` +
              `— expected an object with a \`modules\` array, received ${describe(results)}`
          );

        resolve(results);
      } catch (error) {
        errors.push(error);

        if (errors.length < limit)
          setTimeout(attempt, errors.length * wait);
        else {
          // One concise line (not a dump of every attempt): a background reconnect has no caller
          // to catch the rejection, so we surface the freshest failure — but reject with the full
          // `errors` array so a caller that cares can still inspect every attempt.
          const last = errors[errors.length - 1];
          const detail = last && last.message ? last.message : JSON.stringify(last);
          console.error(
            `[SystemLynx][Client]: Failed to load Service @${url} after ${errors.length} attempts — ${detail}`
          );
          reject(errors);
        }
      }
    };

    attempt();
  });
};
