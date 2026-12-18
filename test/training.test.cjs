const assert = require("node:assert/strict");
const test = require("node:test");
const esbuild = require("esbuild");
const vm = require("node:vm");

function bundle(entry, format) {
  return esbuild.buildSync({
    entryPoints: [entry], bundle: true, write: false, format, target: "es2020",
  }).outputFiles[0].text;
}

const training = {};
new Function("module", bundle("src/training.js", "cjs"))(training);
const { formatDate, getDates, summarize, workoutIntervals } = training.exports;
const dates = getDates(new Date(2027, 0, 3, 23, 55), 14);
const ride = { type: "Ride", start_date_local: "2027-01-03T08:00:00", moving_time: 3600 };

test("Sunday and Monday across the year boundary", () => {
  assert.equal(formatDate(dates.weekStart), "2026-12-28");
  assert.equal(formatDate(dates.weekEnd), "2027-01-03");
  assert.equal(formatDate(getDates(new Date(2027, 0, 4), 14).weekStart), "2027-01-04");
});

test("cycling only, in the local week, with zero and missing fields distinct", () => {
  const run = { ...ride, type: "Run" };
  const last = { ...ride, start_date_local: "2026-12-27" };
  const next = { ...ride, start_date_local: "2027-01-04" };
  const indoor = { ...ride, type: "VirtualRide", total_elevation_gain: 0 };
  const data = summarize(dates, [run, last, next, indoor], [last, run, next, indoor]);
  assert.deepEqual(data.planned, { time: 3600, distance: null, elevation: 0, load: null });
  assert.deepEqual(data.completed, data.planned);
  assert.equal(data.nextWorkout.type, "VirtualRide");
});

test("skip both pairing directions, preserve plan, choose earliest remaining session", () => {
  const plan = [
    { ...ride, paired_activity_id: "a" }, { ...ride, id: 2 },
    { ...ride, id: 3, start_date_local: "2027-01-04" }, { ...ride, id: 4 },
  ];
  const data = summarize(dates, plan, [{ ...ride, paired_event_id: "2" }]);
  assert.equal(data.planned.time, 3 * 3600);
  assert.equal(data.nextWorkout.id, 4);
});

test("empty week, other sports and events outside horizon", () => {
  const data = summarize(dates, [{ ...ride, type: "Swim" },
    { ...ride, start_date_local: "2027-01-18" }], []);
  assert.equal(data.nextWorkout, null);
  assert.equal(data.completed.time, 0);
  assert.equal(data.planned.time, null);
});

test("resolved ramp watts, steady target range and %FTP fallback", () => {
  const steps = [
    { duration: 60, ramp: true, power: { value: 30, units: "%ftp" },
      _power: { start: 100, end: 175, value: 137.5 } },
    { duration: 90, power: { low: 125, high: 175, units: "watts" } },
    { duration: 60, power: { value: 80, units: "%ftp" } },
  ];
  const values = workoutIntervals({ ftp: 250, steps });
  assert.deepEqual(values.map(x => [x.startWatts, x.endWatts]), [[100, 175], [150, 150], [200, 200]]);
  assert.ok(workoutIntervals({ steps })[2].needsFtp);
});

test("nested intervals without power still count toward duration", () => {
  const steps = [{ reps: 30, steps: [{ duration: { value: 1, units: "min" } }, { duration: 30 }] }];
  const event = { ...ride, moving_time: null, workout_doc: { steps, distance: 18000 } };
  const data = summarize(dates, [event], []);
  assert.equal(data.planned.time, 2700);
  assert.equal(data.nextWorkout.moving_time, 2700);
  assert.equal(data.planned.distance, 18000);
  assert.equal(data.intervals.length, 60);
});

const api = bundle("src/api.js", "cjs");
async function fetchFixture(key, request) {
  const module = {};
  vm.runInNewContext(api, {
    module, Keychain: { contains: () => !!key, get: () => key },
    Data: { fromString: () => ({ toBase64String: () => "fixture" }) },
    Request: class {
      constructor(url) { this.url = url; }
      async loadJSON() { return request.call(this, this.url); }
    },
  });
  return module.exports.getWidgetData();
}

test("missing key and HTTP errors produce useful widget messages", async () => {
  await assert.rejects(fetchFixture(null), /Keychain/);
  await assert.rejects(fetchFixture("fixture", function () {
    this.response = { statusCode: 401 };
    throw Error("not JSON");
  }), /ключ/);
});

test("FTP fallback uses indoor profile, profile errors do not hide totals", async () => {
  for (const available of [true, false]) {
    const data = await fetchFixture("fixture", url => {
      if (url.includes("/activities?")) return [];
      if (url.includes("/events?")) {
        assert.match(url, /resolve=true/);
        return [{ type: "VirtualRide", start_date_local: formatDate(new Date()),
          workout_doc: { steps: [{ duration: 60, power: { value: 50, units: "%ftp" } }] } }];
      }
      if (!available) throw Error("offline");
      return { sportSettings: [{ types: ["VirtualRide"], indoor_ftp: 240, ftp: 270 }] };
    });
    assert.equal(data.planned.time, 60);
    assert.equal(data.intervals[0].startWatts, available ? 120 : undefined);
  }
});
