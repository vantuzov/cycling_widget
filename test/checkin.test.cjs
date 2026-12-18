const assert = require("node:assert/strict");
const test = require("node:test");
const esbuild = require("esbuild");
const vm = require("node:vm");
const code = esbuild.buildSync({
  entryPoints: ["src/checkin.js"], bundle: true, write: false, format: "cjs", target: "es2020",
}).outputFiles[0].text;

async function simulate(action, taps, answers, extra = {}) {
  const module = {};
  const requests = [];
  class Row {
    buttons = [];
    addText() { return {}; }
    addButton(text) {
      const button = { text, centerAligned() {} };
      this.buttons.push(button);
      return button;
    }
  }
  class Table {
    rows = [];
    removeAllRows() { this.rows = []; }
    addRow(item) { this.rows.push(item); }
    reload() {}
    async present() {
      for (const [row, button] of taps) this.rows[row].buttons[button].onTap();
      if (!extra.dismiss) this.rows.at(-1).onSelect();
    }
  }
  class Alert {
    addAction() {}
    addCancelAction() {}
    addTextField() {}
    textFieldValue() { return extra.note || ""; }
    async presentAlert() { return answers.shift() ?? -1; }
  }
  const config = { runsInApp: true, runsInWidget: !!extra.widget };
  vm.runInNewContext(code, { config, module, UITable: Table, UITableRow: Row, Alert });
  await module.exports.runCheckin(async (name, args) => {
    requests.push({ name, args });
    if (name === "get_readiness_today") return { entry: { energy: 4, note: "Старая запись" } };
    if (name === "list_activities") return { activities: [
      { sport: "cycling", date: args.to, start: "08:00", id: "morning" },
      { sport: "cycling", date: args.to, start: "17:00", id: "evening" },
      { sport: "running", date: args.to, start: "18:00", id: "run" },
    ] };
    return { ok: true };
  }, action);
  return requests;
}

test("daily check-in merges only changed values after confirmation", async () => {
  const calls = await simulate("before", [[1, 3], [3, 1], [7, 0]], [0, 0], { note: "Новая" });
  assert.equal(calls.length, 2);
  assert.equal(calls[1].name, "log_readiness");
  const item = calls[1].args.items[0];
  assert.equal(item.date, calls[0].args.date);
  assert.equal(item.sleep_quality, 4);
  assert.equal(item.soreness_where, "legs");
  assert.equal(item.prs, 0);
  assert.equal(item.note, "Старая запись\nНовая");
  assert.ok(!("fatigue" in item));
});

test("dismissal, cancellation and background refresh cannot write", async () => {
  assert.equal((await simulate("before", [[1, 0]], [], { dismiss: true })).length, 1);
  assert.equal((await simulate("before", [[2, 0]], [-1])).length, 1);
  assert.equal((await simulate("after", [[2, 0]], [0, -1])).length, 1);
  assert.equal((await simulate("after", [], [0, 0])).length, 1);
  assert.equal((await simulate("before", [], [], { widget: true })).length, 0);
});

test("post-ride rating uses the selected ride and notes are opt-in", async () => {
  for (const choice of [0, 1]) {
    const calls = await simulate("after", [[2, 1], [4, 3], [6, 2]], [1, choice], { note: "Тест" });
    assert.equal(calls[1].name, "log_session_rpe");
    assert.equal(calls[1].args.activity_id, "morning");
    assert.equal(calls[1].args.srpe, 7);
    assert.equal(calls.length, 2 + choice);
    if (choice) {
      assert.equal(calls[2].name, "set_activity_notes");
      assert.equal(calls[2].args.append, true);
      assert.equal(calls[2].args.id, "morning");
      assert.match(calls[2].args.notes, /Ноги — 4.*Да.*Тест/);
    }
  }
});
