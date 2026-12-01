> **RESOLVED — shipped in `systemlynx-client@3.4.1` / `systemlynx@3.6.1`.** Both paths this report
> identified now settle: retry exhaustion calls `cb(err)` instead of logging and abandoning the
> promise, and `resetConnection`'s catch calls `cb(error)` so a failed reconnect rejects rather than
> leaving `tryRequest` un-re-entered. Verified independently by the filer against the published
> package (`ServiceRequestHandler.mjs:97-112`, `Client.mjs:207-220`).
>
> **Two things this report did not know, both of which matter more than the fix:**
>
> 1. **A third hang was deleted rather than fixed.** `ClientModule.mjs` in 2.0.0 defined a
>    `reconnectModule` that was armed whenever a module entry carried `connectionData` — exactly what
>    the LoadBalancer's `composeService` adds. It called `loadConnectionData(url)` against a
>    `(httpClient, url, options)` signature, its catch referenced a `url` block-scoped to the `try`,
>    and being `async` the whole thing became an unhandled rejection with `cb` never called. It does
>    not exist in 3.4.1; the `else` branch is the only path.
> 2. **The filer could not receive this fix.** BUApp is pinned `^2.0.0`, which can never resolve to
>    3.x. The fix was published and the consumer who reported the bug carried it for two months.
>    Delivery is not publication when the consumer's range excludes it.
>
> Original report below, unedited.

---

# A service call that exhausts its retries never settles — the promise hangs forever

**Dropped by BUApp, 2026-09-14**, while building outage handling in the app after a live
production outage of one service (Basketball on :4900) with the others up. Third member of the
silent-hang family alongside
[CLONE_JOIN_NO_TIMEOUT_SILENT_HANG](CLONE_JOIN_NO_TIMEOUT_SILENT_HANG.md) and
[LOADSERVICE_HANGS_SILENTLY_OVER_SELF_SIGNED_HTTPS](LOADSERVICE_HANGS_SILENTLY_OVER_SELF_SIGNED_HTTPS.md) —
but on the **per-call path**, which is the one every app touches on every screen.

## Symptom

A service that connects successfully and dies later does not produce a catchable error for
calls made after it dies. `await Basketball.Games.getPage(...)` never resolves and never
rejects. In the app this presents as a spinner that spins forever and a `.catch()` that never
runs — indistinguishable from a very slow network, with no way for the caller to tell the
difference or give up.

Distinct from the missing-service case: there the client rejects out of `loadService` and the
app can see it. Here the service object exists, so every call site believes it has a working
service.

## Root cause

**Path 1 — retry exhaustion.** `systemlynx/Client/components/ServiceRequestHandler.mjs`, in
`ErrorHandler` (~line 91):

```js
const ErrorHandler = (err, errCount, cb) => {
  if (err.SystemLynxService) {
    cb(err);                          // service-level error: settles correctly
  } else if (errCount <= 3) {
    errCount++;
    if (reconnectModule) reconnectModule(() => tryRequest(cb, errCount));
    else Service.resetConnection(() => tryRequest(cb, errCount));
  } else {
    console.error(`[SystemLynx][ServiceRequestHandler][Error]: ${err.message}\n`);
    console.error(err);               // ← gives up WITHOUT calling cb
  }
};
```

The returned promise is created around `tryRequest`:

```js
return new Promise((resolve, reject) =>
  tryRequest((err, results) => {
    if (err) reject(err);
    else resolve(results.returnValue);
  })
);
```

When the final branch runs, `cb` is never invoked, so neither `resolve` nor `reject` is ever
called. The promise is abandoned in the pending state.

**Path 2 — failed reconnect.** The retry branch above depends on `resetConnection`'s callback,
but `systemlynx/Client/Client.mjs` (~line 37) only invokes it on success:

```js
Service.resetConnection = async (cb) => {
  try {
    const { modules, host, port, route, namespace, socketPath } =
      await loadConnectionData(httpClient, connData.serviceUrl);
    ...
    if (typeof cb === "function") cb();     // success only
  } catch (error) {
    console.error(
      `[SystemLynx][Client]: Failed to reconnect service @${connData.serviceUrl}`
    );                                       // ← cb never called
  }
};
```

So when the service is genuinely down, the reconnect fails, `cb` never fires, `tryRequest` is
never re-entered, and the same promise hangs — reached before the retry counter can even
exhaust.

## Proof

Observed in BUApp against production `ballersunited.global:4900` refusing connections while
:4100, :4000 and :5100 answered. Calls issued through a `Basketball` service object that had
connected earlier in the session produced no resolution and no rejection; the app's existing
`.catch()` handlers never ran.

The two code paths above are reachable by inspection: neither branch has a path to `cb`.

## Blast radius

Every consumer, on every call, for any service that becomes unreachable after connecting.
Callers cannot defend against it without imposing their own deadline on every call, because
there is no error to catch and no signal that the call was abandoned. Retry-exhaustion is
also currently invisible to the app — it exists only as a console line.
