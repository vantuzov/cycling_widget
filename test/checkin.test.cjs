const assert = require("node:assert/strict");
const test = require("node:test");
const esbuild = require("esbuild");
const vm = require("node:vm");
const code = esbuild.buildSync({
  entryPoints: ["src/checkin.js"], bundle: true, write: false, format: "cjs", target: "es2020",
}).outputFiles[0].text;

function setup(today = new Date()) {
  const module = {};
  const memory = new Map();
  const calls = [];
  vm.runInNewContext(code, {
    module, Script: { name: () => "test" },
    Keychain: { get: k => memory.get(k), set: (k, v) => memory.set(k, v) },
  });
  const api = module.exports;
  api.rememberDashboard({ today, scores: { fatigue: 4 }, todayRides: [{id:"id:1"}, {id:"id2"}] });
  const client = async () => async (name, args) => calls.push(JSON.parse(JSON.stringify({name,args})));
  return { tap: id => api.handleAction(id, client), calls, api };
}

test("sequential questions guard stale taps and submit only changed values after review", async () => {
  const { tap, calls, api } = setup();
  await tap("before");
  assert.equal(api.activeScreen().step, 0);
  await tap("pick:prs:8");
  await tap("pick:prs:0");
  assert.equal(api.activeScreen().step, 1);
  await tap("pick:fatigue:4");
  await tap("skip:sleep_quality");
  await tap("skip:soreness");
  await tap("pick:stress:5");
  await tap("pick:bad:3");
  await tap("pick:mood:6");
  await tap("submit");
  assert.equal(api.activeScreen().step, 5);
  await tap("skip:mood");
  assert.equal(api.activeScreen().step, 6);
  await tap("edit:stress");
  assert.equal(api.activeScreen().step, 4);
  await tap("pick:stress:3");
  assert.equal(api.activeScreen().step, 6);
  assert.equal(calls.length, 0);
  const date = api.activeScreen().date;
  await tap("submit");
  await tap("submit");
  assert.deepEqual(calls, [{name:"log_readiness",args:{items:[{date,prs:8,stress:3}]}}]);
  assert.equal(api.activeScreen(), null);
});

test("back preserves answers, close cancels them, and skipping sends nothing", async () => {
  const {tap,calls,api} = setup();
  await tap("before");
  await tap("pick:prs:3");
  await tap("back");
  assert.equal(api.activeScreen().step,0);
  assert.equal(api.activeScreen().draft.prs,3);
  await tap("home");
  await tap("before");
  assert.equal(api.activeScreen().draft.prs, undefined);
  for (const [field] of api.dailyFields) await tap("skip:" + field);
  await tap("submit");
  assert.equal(calls.length,0);
});

test("one tap sends only RPE for the displayed ride, including both endpoints", async () => {
  const {tap,calls} = setup();
  await tap("after");
  await tap("rpe:id%3A1:1");
  await tap("rpe:id%3A1:1");
  await tap("after");
  await tap("next");
  await tap("rpe:id%3A1:6");
  await tap("rpe:id2:11");
  await tap("rpe:id2:0");
  await tap("rpe:id2:10");
  assert.deepEqual(calls, [
    {name:"log_session_rpe",args:{activity_id:"id:1",srpe:1}},
    {name:"log_session_rpe",args:{activity_id:"id2",srpe:10}},
  ]);
});

test("expired check-in does not write, failed request leaves draft", async () => {
  const stale = setup(new Date(2020,0,1));
  await stale.tap("after");
  await stale.tap("rpe:id%3A1:7");
  assert.equal(stale.calls.length,0);
  const {tap,api} = setup();
  await tap("before");
  for (const [field] of api.dailyFields.slice(0,5)) await tap("skip:" + field);
  await tap("pick:mood:5");
  await api.handleAction("submit",async()=>{throw Error("offline")});
  assert.ok(api.activeScreen().error);
  assert.equal(api.activeScreen().draft.mood,5);
});
