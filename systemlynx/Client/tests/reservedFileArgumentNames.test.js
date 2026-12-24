const { expect } = require("chai");
const createService = require("../../Service/Service");
const createClient = require("../../Client/Client");

// `file` AND `files` ARE A WIRE CONTRACT, AND MISUSING ONE USED TO NAME NOTHING.
//
// A top-level `file`/`files` property never travels as data: `extractFilesFromArguments` pulls it
// out, swaps the value for a marker, and re-routes the whole call as a multipart upload. So any
// method whose payload happens to carry `files` as ORDINARY data — a list of ids, a count — was
// silently hijacked.
//
// WHAT THE CALLER SAW BEFORE THIS: `foundFile.map is not a function`, thrown from inside the
// transport, naming nothing they wrote. In a browser it was worse than a throw — a plain object
// reached `FormData.append`, which stringifies it, so the upload left as "[object Object]" and the
// call SUCCEEDED carrying garbage. An error a consumer can catch; a confident wrong answer they
// cannot.
//
// The names stay reserved on purpose — consumers ship against them, and a break has to earn itself.
// What is asserted here is that misuse is named, in the caller's own vocabulary, BEFORE anything
// leaves the process.
//
// Reported by autobot-92, 2026-12-24, who hit it from the far side of the wire.
describe("Client — `file` and `files` are reserved, and say so when misused", () => {
  const port = 5851;
  const url = `http://localhost:${port}/reserved`;
  let service;
  let client;
  let Api;

  beforeAll(async () => {
    service = createService();
    service.module("Api", function () {
      this.save = async (data) => ({ ok: true, got: data });
    });
    await service.startService({ route: "reserved", port });
    client = createClient();
    const loaded = await client.loadService(url);
    Api = loaded.Api;
  });

  afterAll(async () => {
    if (client && client.disconnect) client.disconnect();
    if (service) await new Promise((r) => service.close(r));
  });

  const rejectsWith = async (promise, ...fragments) => {
    let err = null;
    try {
      await promise;
    } catch (e) {
      err = e;
    }
    expect(err, "the call should have been refused").to.not.equal(null);
    const message = String(err.message || err);
    fragments.forEach((f) => expect(message).to.include(f));
    return message;
  };

  it("names `files` and what it got when it is not an array", async () => {
    // The exact shape autobot-92 hit: `files` carrying ordinary data.
    const message = await rejectsWith(
      Api.save({ files: 3 }),
      "`files` is a RESERVED top-level argument name",
      "received number",
      "rename the argument"
    );
    // The point of the whole change: the message names the CALLER's word, not an internal one.
    expect(message).to.not.include("foundFile");
    expect(message).to.not.include("is not a function");
  });

  it("names `files` when it is an array of plain objects rather than files", async () => {
    await rejectsWith(
      Api.save({ files: [{ id: 1 }, { id: 2 }] }),
      "`files` is a RESERVED top-level argument name",
      "plain object with keys [id]"
    );
  });

  it("names `file` when it is a plain object — the case a browser silently stringified", async () => {
    await rejectsWith(
      Api.save({ file: { id: 7, caption: "hi" } }),
      "`file` is a RESERVED top-level argument name",
      "plain object with keys [id, caption]"
    );
  });

  it("leaves every other argument name alone", async () => {
    // The guard must not widen: only the two reserved words are touched, and an ordinary payload
    // carrying a similarly-named key travels as JSON exactly as before.
    const res = await Api.save({ fileIds: [1, 2], filesCount: 2, data: { file: "nested" } });
    expect(res.ok).to.equal(true);
    expect(res.got.fileIds).to.deep.equal([1, 2]);
    expect(res.got.filesCount).to.equal(2);
    // Nested `file` is untouched because extraction is TOP-LEVEL only — the depth that
    // fileExtractionDepth.test.js pins for MCPServer's security coupling.
    expect(res.got.data.file).to.equal("nested");
  });
});
