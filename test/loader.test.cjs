const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");

test("loader uses local script during widget actions, manual launch fetches updates", async () => {
  const script = "(async () => {" + fs.readFileSync("loader.js", "utf8") + "})()";
  let cached, downloads = 0, renders = 0;
  const fm = {
    cacheDirectory: () => "cache", joinPath: (dir, file) => dir + "/" + file,
    fileExists: () => Boolean(cached), readString: () => cached, modificationDate: () => new Date(),
    writeString: (_, code) => { cached = code; },
  };
  const ctx = {
    FileManager: { local: () => fm }, args: {}, config: { runsInWidget: true },
    Request: class {
      async loadString() {
        downloads++;
        this.response = { statusCode: 200 };
        return "Script.complete()";
      }
    },
    Script: { complete: () => { renders++; } },
  };
  await vm.runInNewContext(script, ctx);
  ctx.args.widgetAction = { id: "before" };
  await vm.runInNewContext(script, ctx);
  ctx.args = {};
  await vm.runInNewContext(script, ctx);
  assert.equal(downloads, 1);
  ctx.config.runsInWidget = false;
  await vm.runInNewContext(script, ctx);
  assert.equal(downloads, 2);
  assert.equal(renders, 4);
});
