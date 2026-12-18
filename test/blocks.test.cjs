const assert = require("node:assert/strict");
const test = require("node:test");
const esbuild = require("esbuild");
const vm = require("node:vm");

const bundle = esbuild.buildSync({
  entryPoints: ["src/blocks.js"], bundle: true, write: false, format: "cjs", target: "es2020",
}).outputFiles[0].text;

function load(environment = {}) {
  const module = {};
  vm.runInNewContext(bundle, { module, ...environment });
  return module.exports;
}

const now = new Date(2026, 11, 19, 12);
const ride = { sport: "cycling", iid: "A", title: "Tempo", tss: 40, durationMin: 30 };
const run = { sport: "running", title: "Run", tss: 99, durationMin: 120 };
const plan = { days: [
  { date: "2026-12-19", workouts: [run, ride] },
  { date: "2026-12-20", workouts: [{ ...ride, iid: "B", title: "Base" }] },
  { date: "2026-12-21", workouts: [ride] },
] };
const activity = {
  id: "x", date: "2026-12-19", sport: "cycling", name: "Tempo", tss: 42,
  durationMin: 31, distanceKm: 16.4, elevationM: 0,
};
const payloads = {
  get_plan: plan,
  list_activities: { activities: [activity, { ...activity, sport: "running" }] },
  get_athlete_profile: { effective: { ftp: 250 } },
  get_plan_workout: { target: "power", blocks: [
    { type: "repeat", reps: 3, children: [{ dur: 400, power: 80 }, { dur: 200, power: 50 }] },
  ] },
};

test("BLOCKS totals, paired ride, seconds and power in repeated intervals", async () => {
  const calls = {};
  const data = await load().readBlocks(async (name, args) => {
    calls[name] = args;
    return payloads[name];
  }, now);
  assert.equal(calls.get_plan.startDate, "2026-12-14");
  assert.equal(calls.get_plan.endDate, "2027-01-02");
  assert.equal(calls.list_activities.to, "2026-12-19");
  assert.equal(calls.get_plan_workout.iid, "B");
  assert.equal(data.completed.time, 1860);
  assert.equal(data.completed.distance, 16400);
  assert.equal(data.completed.load, 42);
  assert.equal(data.completed.elevation, 0);
  assert.equal(data.planned.time, 3600);
  assert.equal(data.planned.load, 80);
  assert.equal(data.planned.distance, null);
  assert.equal(data.nextWorkout.name, "Base");
  assert.equal(data.intervals.length, 6);
  assert.equal(data.intervals[0].startWatts, 200);
  assert.equal(data.intervals[1].startWatts, 125);
});

test("unrelated ride today does not hide a workout, confirmed plan title does", async () => {
  for (const matched of [true, false]) {
    const data = await load().readBlocks(async name => {
      if (name === "list_activities") return { activities: [{ ...activity, name: "Trainer" }] };
      if (name === "get_activity") return matched ? { plan_check: { planned: "Tempo" } } : {};
      return payloads[name];
    }, now);
    assert.equal(data.nextWorkout.id, matched ? "B" : "A");
  }
});

test("missing FTP, missing details and non-power targets preserve totals", async () => {
  for (const unavailable of ["get_athlete_profile", "get_plan_workout", "hr"]) {
    const data = await load().readBlocks(async name => {
      if (name === unavailable) throw new Error("offline");
      if (name === "get_plan_workout" && unavailable === "hr") {
        return { ...payloads[name], target: "hr" };
      }
      return payloads[name];
    }, now);
    assert.equal(data.completed.load, 42);
    assert.ok(!data.intervals.some(i => i.startWatts));
    if (unavailable === "get_athlete_profile") assert.ok(data.intervals[0].needsFtp);
    if (unavailable === "get_plan_workout") assert.ok(data.chartError);
  }
});

function fixture({ stored, app = true, status, cancel, offline } = {}) {
  const requests = [];
  const saved = [];
  const errors = [];
  const api = load({
    config: { runsInApp: app },
    Keychain: {
      contains: key => key === "blocks_mcp_token" && !!stored,
      get: () => stored,
      set: (key, value) => saved.push([key, value]),
    },
    Alert: class {
      addSecureTextField() {}
      addAction() {}
      addCancelAction() {}
      async presentAlert() { return cancel ? -1 : 0; }
      textFieldValue() { return " Bearer test-token "; }
    },
    Request: class {
      constructor(url) { this.url = url; }
      async loadString() {
        const { method, id, params } = JSON.parse(this.body);
        requests.push({ method, id, params, req: this });
        if (offline) throw Error(this.headers.Authorization);
        const invalid = this.headers.Authorization === "Bearer old";
        this.response = { statusCode: invalid ? 401 : status || 200, headers: { "mcp-session-id": "s1" } };
        if (invalid || status) return "non-JSON error";
        if (method === "initialize") return JSON.stringify({ id, result: { protocolVersion: "2025-06-18" } });
        if (method === "notifications/initialized") {
          this.response.statusCode = 202;
          return "";
        }
        let result;
        if (params.name === "get_plan") {
          result = { content: [{ type: "text", text: JSON.stringify({ days: [] }) }] };
        } else if (params.name === "list_activities") {
          result = { structuredContent: { activities: [] } };
        } else errors.push(params.name);
        return ": ping\r\n\r\nevent: message\r\ndata: " + JSON.stringify({ id, result }) + "\r\n\r\n";
      }
    },
  });
  return { api, requests, saved, errors };
}

test("first run uses the secure prompt, negotiated session, SSE and JSON", async () => {
  const { api, requests, saved, errors } = fixture();
  const data = await api.getBlocksData();
  assert.equal(data.nextWorkout, null);
  assert.deepEqual(errors, []);
  assert.deepEqual(saved, [["blocks_mcp_token", "test-token"]]);
  assert.deepEqual(requests.map(r => r.method), ["initialize", "notifications/initialized", "tools/call", "tools/call"]);
  assert.equal(requests[1].id, undefined);
  for (const { req, method } of requests) {
    assert.equal(req.method, "POST");
    assert.equal(req.url, "https://blocks.zone/api/mcp");
    assert.equal(req.headers.Authorization, "Bearer test-token");
    assert.equal(req.onRedirect(), null);
    assert.ok(!req.body.includes("test-token"));
    if (method !== "initialize") {
      assert.equal(req.headers["Mcp-Session-Id"], "s1");
      assert.equal(req.headers["MCP-Protocol-Version"], "2025-06-18");
    }
  }
});

test("cancel, authentication failure, timeout and missing widget token do not store secrets", async () => {
  for (const [options, message] of [
    [{ cancel: true }, /отменено/], [{ app: false }, /Scriptable.*токен BLOCKS/],
    [{ status: 401 }, /токен/], [{ status: 429 }, /много запросов/],
    [{ offline: true }, /Нет ответа/], [{ stored: "old", app: false }, /токен/],
  ]) {
    const { api, saved } = fixture(options);
    await assert.rejects(api.getBlocksData(), e => message.test(e.message) && !e.message.includes("test-token"));
    assert.deepEqual(saved, []);
  }
});

test("rejected stored token can be replaced in the app", async () => {
  const { api, saved } = fixture({ stored: "old" });
  await api.getBlocksData();
  assert.deepEqual(saved, [["blocks_mcp_token", "test-token"]]);
});
