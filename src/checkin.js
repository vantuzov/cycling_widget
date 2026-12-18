import { formatDate, shiftDate } from "./training.js";
import { rating, readinessScores, ridesOn } from "./status.js";

const daily = [
  ["sleep_quality", "Сон"], ["fatigue", "Энергия"], ["soreness", "Мышцы"],
  ["stress", "Спокойствие"], ["mood", "Настроение"],
];
const completion = ["Нет", "Частично", "Да"];

async function choose(title, message, choices) {
  const alert = new Alert();
  alert.title = title;
  alert.message = message;
  for (const choice of choices) alert.addAction(choice);
  alert.addCancelAction("Отмена");
  return alert.presentAlert();
}

export async function notice(title, message) {
  const alert = new Alert();
  alert.title = title;
  alert.message = message;
  alert.addAction("ОК");
  await alert.presentAlert();
}

// This table is local. Dismissing it without reviewing never writes to BLOCKS.
async function form(before, title, initial = {}) {
  const scores = { ...initial };
  const table = new UITable();
  table.showSeparators = true;
  let review = false;
  function row(height) {
    const item = new UITableRow();
    item.height = height;
    item.dismissOnSelect = false;
    table.addRow(item);
    return item;
  }
  function scale(key, title, start, end, names) {
    const line = row(46);
    if (title) line.addText(title).widthWeight = 35;
    for (let n = start; n <= end; n++) {
      const text = names ? names[n] : String(n);
      const button = line.addButton(scores[key] === n ? "●" + text : text);
      button.centerAligned();
      button.widthWeight = title ? 13 : 20;
      button.dismissOnTap = false;
      button.onTap = () => {
        if (scores[key] === n) delete scores[key];
        else scores[key] = n;
        draw();
        table.reload();
      };
    }
  }
  function draw() {
    table.removeAllRows();
    row(70).addText(title, before
      ? "1 — плохо, 5 — отлично. Мышцы 5 — без боли."
      : "Усилие за всю поездку от 1 до 10. 10 — максимум.");
    if (before) {
      for (const [key, name] of daily) scale(key, name, 1, 5);
      row(54).addText("Восстановление", "0 — совсем нет сил, 10 — полностью восстановился");
      scale("prs", "", 0, 5);
      scale("prs", "", 6, 10);
    } else {
      scale("srpe", "", 1, 5);
      scale("srpe", "", 6, 10);
      row(54).addText("Дополнительно", "Ноги 1 — тяжёлые, 5 — свежие");
      scale("legs", "Ноги", 1, 5);
      row(38).addText("Получилось выполнить задание?");
      scale("completed", "", 0, 2, completion);
    }
    const next = row(58);
    next.addText("Проверить ответы  ›", "Отправка после подтверждения");
    next.dismissOnSelect = true;
    next.onSelect = () => { review = true; };
  }
  draw();
  await table.present();
  return review ? scores : null;
}

async function beforeRide(call, date) {
  const response = await call("get_readiness_today", { date });
  const entry = response.entry || {};
  const initial = readinessScores(entry);
  const title = "До старта · " + date;
  const scores = await form(true, title, initial);
  if (!scores) return;
  const changes = Object.fromEntries(Object.entries(scores).filter(([key, n]) => initial[key] !== n));
  const summary = [...daily, ["prs", "Восстановление"]]
    .filter(([key]) => key in changes)
    .map(([key, label]) => `${label} — ${changes[key]}/${key === "prs" ? 10 : 5}`);
  if (changes.soreness <= 3) {
    const areas = ["Ноги", "Верх тела", "Всё тело"];
    const index = await choose("Где ощущается дискомфорт?", "", areas);
    if (index < 0) return;
    changes.soreness_where = ["legs", "upper", "all"][index];
    summary.push(areas[index]);
  }
  const alert = new Alert();
  alert.title = title;
  alert.message = summary.length ? summary.join("\n") : "Оценки без изменений";
  alert.addTextField("Комментарий за день (необязательно)", "");
  alert.addAction("Сохранить в BLOCKS");
  alert.addCancelAction("Отмена");
  if (await alert.presentAlert() < 0) return;
  const note = alert.textFieldValue(0).trim();
  if (note) changes.note = [entry.note, note].filter(Boolean).join("\n");
  if (!Object.keys(changes).length) return notice("Без изменений", "Новых ответов нет.");
  if (formatDate(new Date()) !== date) throw new Error("Дата изменилась. Открой чек-ин заново.");
  await call("log_readiness", { items: [{ date, ...changes }] });
  await notice("Чек-ин сохранён", "Оценки за " + date + " отправлены в BLOCKS.");
}

function rideTitle(ride) {
  return [ride.date, ride.start, ride.name || "Велотренировка",
    ride.durationMin > 0 ? Math.round(ride.durationMin) + " мин" : "",
    rating(ride) ? "RPE " + rating(ride) : ""].filter(Boolean).join(" · ");
}

async function afterRide(call, now) {
  const today = formatDate(now);
  const yesterday = formatDate(shiftDate(now, -1));
  const log = await call("list_activities", { from: yesterday, to: today, limit: 100 });
  const rides = [...ridesOn(log.activities, today), ...ridesOn(log.activities, yesterday)];
  if (!rides.length) return notice("Поездок пока нет", "Дождись синхронизации поездки с BLOCKS.");
  const index = await choose("Какую поездку оценить?", "Сегодня и вчера", rides.map(rideTitle));
  if (index < 0) return;
  const ride = rides[index];
  const original = rating(ride);
  const scores = await form(false, ride.name || "После поездки", original ? { srpe: original } : {});
  if (!scores) return;
  if (!scores.srpe) return notice("Нет оценки RPE", "Ничего не отправлено. Выбери усилие от 1 до 10.");

  const notes = [];
  if (scores.legs) notes.push(`Ноги — ${scores.legs}/5`);
  if (scores.completed != null) notes.push("Задание выполнено — " + completion[scores.completed]);
  const alert = new Alert();
  alert.title = `RPE ${scores.srpe}/10`;
  alert.message = [rideTitle(ride), ...notes, "Дополнительные ответы можно добавить в Coach read."].join("\n");
  alert.addTextField("Комментарий (необязательно)", "");
  alert.addAction("Сохранить только RPE");
  alert.addAction("Сохранить RPE и дополнить Coach read");
  alert.addCancelAction("Отмена");
  const choice = await alert.presentAlert();
  if (choice < 0) return;
  const note = alert.textFieldValue(0).trim();
  if (note) notes.push(note);

  const changed = scores.srpe !== original;
  if (changed) await call("log_session_rpe", { activity_id: ride.id, srpe: scores.srpe });
  const append = choice === 1 && notes.length > 0;
  if (append) {
    try {
      await call("set_activity_notes", {
        id: ride.id, append: true, notes: "Чек-ин спортсмена · " + notes.join(" · "),
      });
    } catch {
      return notice("RPE сохранён", "Не удалось подтвердить запись комментария. Проверь Coach read в BLOCKS.");
    }
  }
  await notice(changed || append ? "Готово" : "Без изменений",
    `RPE ${scores.srpe}/10` + (append ? " · Комментарий добавлен в Coach read" : ""));
}

export async function runCheckin(call, action) {
  if (!config.runsInApp || config.runsInWidget) return;
  const now = new Date();
  if (action === "before") await beforeRide(call, formatDate(now));
  if (action === "after") await afterRide(call, now);
}
