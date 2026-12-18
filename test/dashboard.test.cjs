const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
const esbuild = require("esbuild");
const code = esbuild.buildSync({
  stdin: { contents: 'export * from "./src/dashboard.js"; export * from "./src/checkin.js";', resolveDir: process.cwd() },
  bundle: true, write: false, format: "cjs", target: "es2020",
}).outputFiles[0].text;

function setup() {
  const module = {};
  const memory = new Map();
  const fm = {
    cacheDirectory: () => "cache", joinPath: (dir, name) => dir + "/" + name,
    fileExists: k => memory.has(k), writeString: (k,v) => memory.set(k,v), readString: k => memory.get(k),
  };
  vm.runInNewContext(code, {
    module, Script: { name: () => "test" }, FileManager: { local: () => fm },
    Keychain: { get: k => memory.get(k), set: (k, v) => memory.set(k, v) },
  });
  const api = module.exports;
  let loads = 0;
  const now = new Date();
  const render = (at = now) => api.dashboard(api.loadState(), at, async () => {
    loads++;
    return {
      today: at, todayRides: [{id:"ride",name:"Test", note:"private text"}],
      scores:{}, completed:{distance:1000}, intervals:[{duration:900}], planned:{load:10},
    };
  });
  return {api,render,now,memory,count:()=>loads};
}

test("navigation and a confirmed RPE reuse the local dashboard without fetching",async()=>{
  const {api,render,memory,count} = setup();
  await render();
  assert.ok(![...memory.values()].join("").includes("private text"));
  await api.handleAction("before");
  await api.handleAction("home");
  const home = await render();
  assert.equal(home.completed.distance,1000);
  assert.equal(typeof home.weekStart.getDate, "function");
  await api.handleAction("plan");
  await render();
  await api.handleAction("after");
  await api.handleAction("rpe:ride:8",async()=>async()=>({ok:true}));
  const updated = await render();
  assert.equal(updated.todayRides[0].srpe,8);
  assert.equal(count(),1);
});

test("explicit refresh, expired and missing cache each load data", async()=>{
  const {api,render,count,now,memory} = setup();
  await render();
  await api.handleAction("refresh");
  await render();
  assert.equal(count(),2);
  for (const key of memory.keys()) if (key.startsWith("cache/")) memory.delete(key);
  await render();
  assert.equal(count(),3);
  await render(new Date(now.getTime()+31*60000));
  assert.equal(count(),4);
});
