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
new Function("module", bundle("src/core/training.js", "cjs"))(training);
const { formatDate, getDates, summarize, workoutIntervals } = training.exports;
const dates = getDates(new Date(2027, 0, 3, 23, 55), 14);
const ride = { date: "2027-01-03", time: "08:00", duration: 3600 };

test("Sunday and Monday across the year boundary", () => {
  assert.equal(formatDate(dates.weekStart), "2026-12-28");
  assert.equal(formatDate(dates.weekEnd), "2027-01-03");
  assert.equal(formatDate(getDates(new Date(2027, 0, 4), 14).weekStart), "2027-01-04");
});

test("weekly boundaries and zero vs unknown values", () => {
  const last = { ...ride, date: "2026-12-27" };
  const next = { ...ride, date: "2027-01-04" };
  const indoor = { ...ride, elevation: 0 };
  const data = summarize(dates, [last, next, indoor], [last, next, indoor]);
  assert.deepEqual(data.planned, { time: 3600, distance: null, elevation: 0, load: null });
  assert.deepEqual(data.completed, data.planned);
});

test("done events count in totals but not the next workout", () => {
  const data = summarize(dates, [
    { ...ride, done: true }, { ...ride, time: "18:00" }, { ...ride, time: "12:00" },
  ], []);
  assert.equal(data.planned.time, 3 * 3600);
  assert.equal(data.nextWorkout.time, "12:00");
});

test("empty week and inclusive horizon", () => {
  const data = summarize(dates, [{ ...ride, date: "2027-01-18" }], []);
  assert.equal(data.nextWorkout, null);
  assert.equal(data.completed.time, 0);
  assert.equal(data.planned.time, null);
  assert.ok(summarize(dates, [{ ...ride, date: "2027-01-17" }], []).nextWorkout);
});

test("nested BLOCKS repeats retain duration and inherited targets", () => {
  const blocks = [{ reps: 2, children: [
    { dur: 60, power: 80 },
    { target: "hr", reps: 2, children: [{ dur: 30, power: 70 }] },
  ] }];
  const steps = workoutIntervals({ blocks }, 250);
  assert.equal(steps.length, 6);
  assert.equal(steps[0].startWatts, 200);
  assert.equal(steps[1].startWatts, null);
  assert.equal(steps.reduce((n, step) => n + step.duration, 0), 240);
});

test("invalid block durations are skipped and missing FTP is explicit", () => {
  const steps = workoutIntervals({ blocks: [{ dur: 0 }, null, { dur: 120, power: 95 }] });
  assert.equal(steps.length, 1);
  assert.ok(steps[0].needsFtp);
  assert.equal(steps[0].startWatts, null);
});
