# systemlynx-client

> **This package is frozen at 3.4.1 and is being retired — install [`systemlynx`](https://www.npmjs.com/package/systemlynx) instead.**
>
> From `systemlynx@3.7.0` a browser installs the main package directly: `import { Client } from "systemlynx"` resolves the `browser` field to the client half and bundles with no Node polyfill. That removed the reason this second package existed. Two packages meant two version lines that could drift apart invisibly, which is the problem this one was created to work around and ended up carrying.
>
> Existing consumers are not broken and nothing here stops working. New browser projects should not start here.


The browser / ES module client for [SystemLynx](https://github.com/Odion100/SystemLynx). It loads a SystemLynx Service and proxies its module methods over HTTP and WebSockets — the same `Client` that ships inside `systemlynx`, packaged as native ESM for frontend use.

## ⚠️ Version compatibility

Starting with **v2.0.0**, server-to-client WebSocket events use Socket.io **named events and rooms** instead of a shared broadcast channel. This is a **wire-protocol change**, so `systemlynx-client` must be on the same major version as the `systemlynx` service it connects to:

| `systemlynx-client` | [`systemlynx`](https://www.npmjs.com/package/systemlynx) (Service) |
| :--- | :--- |
| `3.x` | `3.x` |

Pairing a v2 Client with a v1 Service (or the reverse) connects but **silently delivers no events**. Upgrade both sides together.

This coupling extends across the whole SystemLynx ecosystem: **[SystemView](https://www.npmjs.com/package/systemview)** and its SystemLynx plugin must be on a matching major. Upgrade the entire stack together.
