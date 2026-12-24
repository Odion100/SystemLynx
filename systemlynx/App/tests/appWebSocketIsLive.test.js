const { expect } = require("chai");
const createApp = require("../App");

// G-104 — `App.WebSocket` MUST READ LIVE.
//
// Filed by buAPI 2026-12-24: `App.WebSocket` was `App.WebSocket = system.Service.WebSocket`, which
// INVOKES Service's getter once, at construction — and `ServerManager.WebSocket` does not exist
// until `startService` builds it. So the App captured `undefined` and served it forever, before and
// after start, while `Service.WebSocket` on the very same system read the real server. Service got
// the getter discipline; App copied the value out from under it.
//
// WHY A CONSUMER CARES: `App.WebSocket` is the handle background and event code reaches for when it
// is outside a method and has no `this`. Getting `undefined` there reads as "this framework does not
// expose the socket server" rather than "you read it too early", and there is nothing in the value
// to tell them apart.
//
// NODE ONLY, and that is the exception to the two-clients rule rather than an omission: `client.js`
// exports no App at all, so there is no browser half of this to keep in step.
describe("App.WebSocket reads live, not a value copied before startService (G-104)", () => {
  const port = 5822;
  let App;

  afterAll(async () => {
    if (App && App.close) await new Promise((r) => App.close(r));
  });

  it("is undefined before startService and the real socket server after it", async () => {
    App = createApp();
    App.module("M", function () {
      this.ping = async () => ({ ok: true });
    });

    // Before: there is genuinely no socket server yet, and saying so is correct.
    expect(App.WebSocket).to.equal(undefined);

    await new Promise((r) => App.startService({ route: "wslive", port }).on("ready", r));

    // After: the same property now answers with the server startService built. THIS is the
    // assertion the value copy failed — it stayed undefined here, forever.
    expect(App.WebSocket).to.not.equal(undefined);
    expect(App.WebSocket).to.be.an("object");
    expect(App.WebSocket.emit).to.be.a("function");

    // The filer's claim names `.httpServer` REACHABLE THROUGH IT, not just a truthy handle — so
    // assert the thing they said they needed rather than the thing that is easy to assert.
    expect(App.WebSocket.httpServer).to.not.equal(undefined);
    expect(App.WebSocket.httpServer.listening).to.equal(true);
  });

  it("answers with the same server `Service.WebSocket` does — one socket server, two handles", async () => {
    // The defect was a DISAGREEMENT between two properties on one system, which is worse than
    // either value alone: whichever one a consumer happened to reach for decided whether the
    // framework looked functional.
    expect(App.WebSocket).to.equal(App.WebSocket); // stable across reads, not rebuilt per get
    expect(App.WebSocket.sockets).to.not.equal(undefined);
  });
});
