import { dailyFields, recoveryValues } from "./checkin.js";
import { rating } from "./status.js";
import { CONFIG } from "./config.js";
import { formatDate, shiftDate } from "./training.js";

const C = {
  background: "#0D1116", panel: "#192028", line: "#333F49",
  text: "#F5F7FA", secondary: "#B1BDCA", accent: "#BEF56D", tint: "#253423",
};
const months = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const plannedMetrics = [
  ["time", "Время"],
  ["load", "Нагрузка, TSS"],
];

function shortDate(date) {
  return `${date.getDate()} ${months[date.getMonth()]}`;
}

function weekRange(start, end) {
  const first = start.getMonth() === end.getMonth() ? start.getDate() : shortDate(start);
  return `${first}–${shortDate(end)}`;
}

function workoutDay(date, today) {
  const day = date.slice(0, 10);
  if (day === formatDate(today)) return "Сегодня";
  if (day === formatDate(shiftDate(today, 1))) return "Завтра";
  const [y, m, d] = day.split("-").map(Number);
  const local = new Date(y, m - 1, d);
  const weekday = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][local.getDay()];
  return `${weekday}, ${shortDate(local)}`;
}

export function formatValue(value, type) {
  if (!Number.isFinite(value)) return "—";
  if (type === "time") {
    const total = Math.round(value / 60);
    const h = Math.floor(total / 60);
    const m = total % 60;
    if (!h) return `${m} мин`;
    return m ? `${h} ч ${m} мин` : `${h} ч`;
  }
  if (type === "distance") return `${String(Math.round(value / 100) / 10).replace(".", ",")} км`;
  if (type === "elevation") return `${Math.round(value)} м`;
  return String(Math.round(value));
}

function label(parent, text, font, color = C.text) {
  const view = parent.addText(text);
  view.font = font;
  view.textColor = new Color(color);
  view.lineLimit = 1;
  view.minimumScaleFactor = 0.75;
  return view;
}

function row(parent, height = 0) {
  const view = parent.addStack();
  view.layoutHorizontally();
  view.centerAlignContent();
  if (height) view.size = new Size(0, height);
  return view;
}

function column(parent) {
  const view = parent.addStack();
  view.layoutVertically();
  return view;
}

function numberCell(parent, text, width, font, color) {
  const cell = row(parent);
  cell.size = new Size(width, 0);
  cell.addSpacer();
  label(cell, text, font, color);
}

function progress(parent, planned, actual) {
  if (!(planned > 0) || !Number.isFinite(actual)) return;
  const width = 72;
  const filled = Math.round(width * Math.min(1, actual / planned));
  parent.addSpacer(3);
  const track = row(parent, 3);
  track.size = new Size(width, 3);
  track.cornerRadius = 1.5;
  track.backgroundColor = new Color(C.line);
  if (filled) {
    const fill = track.addStack();
    fill.size = new Size(filled, 3);
    fill.backgroundColor = new Color(C.accent);
    fill.cornerRadius = 1.5;
  }
  track.addSpacer();
}

function addRideTotals(panel, completed, compact) {
  panel.addSpacer(5);
  const rule = row(panel, 1);
  rule.backgroundColor = new Color(C.line);
  rule.addSpacer();
  panel.addSpacer(6);

  const totals = row(panel, compact ? 31 : 33);
  function stat(type, title, symbol) {
    const group = row(totals);
    group.size = new Size(compact ? 115 : 126, 0);
    const icon = SFSymbol.named(symbol);
    if (icon) {
      const image = group.addImage(icon.image);
      image.imageSize = new Size(17, 15);
      image.tintColor = new Color(C.secondary);
      group.addSpacer(8);
    }
    const value = column(group);
    label(value, title, Font.mediumSystemFont(10), C.secondary);
    value.addSpacer(1);
    label(value, formatValue(completed[type], type), Font.semiboldSystemFont(compact ? 13 : 14));
  }

  stat("distance", "Дистанция", "road.lanes");
  totals.addSpacer();
  const divider = totals.addStack();
  divider.size = new Size(1, 22);
  divider.backgroundColor = new Color(C.line);
  totals.addSpacer();
  stat("elevation", "Набор высоты", "mountain.2.fill");
}

function tap(stack, title, id) {
  if (typeof stack.setAction === "function") stack.setAction(title, { id });
}

function checkinButton(parent, action, title, symbol, active, done) {
  const button = row(parent);
  tap(button, title, action);
  button.setPadding(6, 9, 6, 9);
  button.cornerRadius = 13;
  button.backgroundColor = new Color(active ? C.accent : done ? C.tint : C.panel);
  const color = active ? C.background : done ? C.accent : C.secondary;
  const icon = SFSymbol.named(done ? "checkmark.circle.fill" : symbol);
  if (icon) {
    const image = button.addImage(icon.image);
    image.imageSize = new Size(14, 14);
    image.tintColor = new Color(color);
    button.addSpacer(4);
  }
  label(button, title, Font.semiboldSystemFont(12), color);
}

function addWeek(widget, data, compact, showPlan) {
  const top = row(widget);
  const before = Object.keys(data.scores).length > 0;
  const pending = data.todayRides.some(ride => !rating(ride));
  const score = rating(data.todayRides[0]);
  if (showPlan) checkinButton(top, "home", "Назад", "chevron.left", true, false);
  else checkinButton(top, "before", "До старта", "sun.max.fill", !before && !data.todayRides.length, before);
  top.addSpacer(6);
  checkinButton(top, "after", score && !pending ? `RPE ${score}` : "После",
    "flag.fill", pending, Boolean(score && !pending));
  top.addSpacer();
  label(top, weekRange(data.weekStart, data.weekEnd), Font.semiboldSystemFont(compact ? 11 : 12), C.secondary);

  widget.addSpacer(compact ? 6 : 9);
  const panel = column(widget);
  panel.backgroundColor = new Color(C.panel);
  panel.cornerRadius = 15;
  panel.setPadding(9, 12, 7, 12);
  const width = compact ? 77 : 80;
  const heading = row(panel);
  const small = Font.boldSystemFont(10);
  label(heading, "ПОКАЗАТЕЛЬ", small, C.secondary);
  heading.addSpacer();
  numberCell(heading, "ФАКТ", width, small, C.accent);
  numberCell(heading, "ПЛАН", width, small, C.secondary);
  panel.addSpacer(3);

  for (const [type, name] of plannedMetrics) {
    const actual = data.completed[type];
    const plan = data.planned[type];
    const line = row(panel, compact ? 24 : 27);
    const caption = column(line);
    label(caption, name, Font.mediumSystemFont(compact ? 11 : 12));
    progress(caption, plan, actual);
    line.addSpacer();
    numberCell(line, formatValue(actual, type), width, Font.boldSystemFont(compact ? 13 : 14),
      actual == null ? C.secondary : C.accent);
    numberCell(line, formatValue(plan, type), width, Font.mediumSystemFont(compact ? 12 : 13), C.secondary);
  }
  addRideTotals(panel, data.completed, compact);
}

function powerChart(intervals, peak, compact) {
  const width = 360;
  const height = compact ? 48 : 62;
  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const duration = intervals.reduce((sum, step) => sum + step.duration, 0);
  const bottom = height - 1;
  const y = watts => bottom - Math.max(2, (height - 4) * watts / peak);

  ctx.setFillColor(new Color(C.line));
  for (const fraction of [0, 0.5, 1]) {
    ctx.fillRect(new Rect(0, bottom - fraction * (height - 4), width, 0.6));
  }
  let elapsed = 0;
  for (const { duration: seconds, startWatts, endWatts, color } of intervals) {
    const left = width * elapsed / duration;
    elapsed += seconds;
    const right = width * elapsed / duration;
    const gap = Math.min(0.9, (right - left) / 8);
    const known = Number.isFinite(startWatts) && Number.isFinite(endWatts);
    const block = new Path();
    block.move(new Point(left + gap, bottom));
    block.addLine(new Point(left + gap, y(known ? startWatts : 0)));
    block.addLine(new Point(right - gap, y(known ? endWatts : 0)));
    block.addLine(new Point(right - gap, bottom));
    block.closeSubpath();
    ctx.addPath(block);
    ctx.setFillColor(new Color(known ? (color || C.accent) : C.secondary));
    ctx.fillPath();
  }
  return ctx.getImage();
}

function addResult(widget, data) {
  const ride = data.todayRides[0];
  const heading = row(widget);
  tap(heading, "Оценить поездку", "after");
  label(heading, "ПОЕЗДКА СЕГОДНЯ", Font.boldSystemFont(10), C.secondary);
  heading.addSpacer();
  const score = rating(ride);
  label(heading, score ? `RPE ${score}/10` : "Оценить  ›", Font.boldSystemFont(12), C.accent);
  widget.addSpacer(4);
  label(widget, ride.name || "Велотренировка", Font.boldSystemFont(17));
  widget.addSpacer(3);
  const stats = [];
  if (ride.durationMin > 0) stats.push(formatValue(ride.durationMin * 60, "time"));
  if (Number.isFinite(ride.distanceKm)) stats.push(formatValue(ride.distanceKm * 1000, "distance"));
  if (Number.isFinite(ride.tss)) stats.push(`${Math.round(ride.tss)} TSS`);
  if (Number.isFinite(ride.avgWatts)) stats.push(`${Math.round(ride.avgWatts)} Вт ср.`);
  if (stats.length) label(widget, stats.join("  ·  "), Font.mediumSystemFont(12), C.secondary);
  widget.addSpacer(9);
  const next = column(widget);
  next.setPadding(7, 10, 7, 10);
  next.backgroundColor = new Color(C.panel);
  next.cornerRadius = 10;
  const line = row(next);
  label(line, "ДАЛЕЕ", Font.boldSystemFont(10), C.secondary);
  line.addSpacer();
  const workout = data.nextWorkout;
  if (workout) {
    tap(next, "Открыть план", "plan");
    label(line, workoutDay(workout.date, data.today) + "  ›", Font.semiboldSystemFont(11), C.accent);
  }
  next.addSpacer(2);
  label(next, workout ? workout.name || "Велотренировка" : "Нет тренировок в плане",
    Font.semiboldSystemFont(13));
  widget.addSpacer();
}

function addWorkout(widget, data, compact) {
  const workout = data.nextWorkout;
  const heading = row(widget);
  const today = workout?.date === formatDate(data.today);
  const rest = !today && !data.todayRides.length;
  const caption = rest && workout
    ? (Number.isFinite(data.scores.prs) ? `ВОССТАНОВЛЕНИЕ · ${data.scores.prs}/10` : "СЕГОДНЯ БЕЗ ЗАЕЗДА")
    : "СЛЕДУЮЩАЯ ТРЕНИРОВКА";
  label(heading, caption, Font.boldSystemFont(10), C.secondary);
  heading.addSpacer();
  if (!workout) {
    widget.addSpacer(8);
    const prs = data.scores.prs;
    label(widget, Number.isFinite(prs) ? `Восстановление · ${prs}/10` : "Велотренировок в плане нет", Font.boldSystemFont(17));
    widget.addSpacer(4);
    label(widget, `Проверили календарь по ${shortDate(data.horizon)} включительно.`,
      Font.systemFont(12), C.secondary);
    widget.addSpacer();
    return;
  }

  const badge = row(heading);
  badge.setPadding(3, 8, 3, 8);
  badge.backgroundColor = new Color(C.tint);
  badge.cornerRadius = 10;
  label(badge, workoutDay(workout.date, data.today), Font.boldSystemFont(11), C.accent);
  widget.addSpacer(3);
  const title = String(workout.name || "").replace(/\s+/g, " ").trim();
  const name = label(widget, title || "Велотренировка", Font.boldSystemFont(compact ? 17 : 19));

  const peak = data.intervals.reduce((max, step) =>
    Math.max(max, step.startWatts ?? 0, step.endWatts ?? 0), 0);
  const details = [];
  if (workout.duration > 0) details.push(formatValue(workout.duration, "time"));
  if (Number.isFinite(workout.tss)) {
    const load = formatValue(workout.tss, "load");
    details.push(`${load} TSS`);
  }
  if (Number.isFinite(workout.carbsGrams)) {
    const grams = String(workout.carbsGrams).replace(".", ",");
    details.push(`${grams} г углеводов`);
  }
  if (details.length) {
    widget.addSpacer(3);
    label(widget, details.join("   ·   "), Font.mediumSystemFont(12), C.secondary);
  }
  widget.addSpacer(5);
  if (peak) {
    const chart = widget.addImage(powerChart(data.intervals, peak, compact));
    chart.resizable = true;
    chart.applyFittingContentMode();
    chart.centerAlignImage();
    widget.addSpacer(3);
    const axis = row(widget);
    const font = Font.mediumSystemFont(10);
    const seconds = data.intervals.reduce((sum, step) => sum + step.duration, 0);
    for (let i = 0; i <= 4; i++) {
      if (i) axis.addSpacer();
      const elapsed = Math.round(seconds * i / 4);
      const min = Math.floor(elapsed / 60);
      label(axis, `${min}:${String(elapsed % 60).padStart(2, "0")}`, font, C.secondary);
    }
  } else {
    name.lineLimit = 2;
    const missing = data.intervals.some(step => step.needsFtp);
    label(widget, data.chartError || (missing ? "Для расчёта мощности нужен FTP" : "В плане нет заданной мощности"),
      Font.systemFont(12), C.secondary);
    widget.addSpacer();
  }
}

export function createWidget(data, showPlan = false) {
  const widget = new ListWidget();
  widget.backgroundColor = new Color(C.background);
  const screen = Device.screenSize();
  const compact = Math.min(screen.width, screen.height) <= 375;
  const inset = compact ? 12 : 15;
  widget.setPadding(inset, inset, inset, inset);
  addWeek(widget, data, compact, showPlan);
  widget.addSpacer(compact ? 9 : 12);
  const anotherToday = data.nextWorkout?.date === formatDate(data.today);
  if (!showPlan && data.todayRides.length && !anotherToday) addResult(widget, data);
  else addWorkout(widget, data, compact);
  widget.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 60000);
  return widget;
}

export function createErrorWidget(error) {
  const widget = new ListWidget();
  widget.backgroundColor = new Color(C.background);
  widget.setPadding(18, 18, 18, 18);
  label(widget, "Велотренировки", Font.boldSystemFont(13), C.accent);
  widget.addSpacer(10);
  label(widget, "Нет данных", Font.boldSystemFont(22));
  widget.addSpacer(5);
  const detail = label(widget, error.message || "Попробуй обновить виджет.",
    Font.systemFont(14), C.secondary);
  detail.lineLimit = 4;
  widget.refreshAfterDate = new Date(Date.now() + 10 * 60000);
  return widget;
}

function control(parent, title, id, width, height, selected, size = 15) {
  const box = row(parent);
  box.size = new Size(width, height);
  box.backgroundColor = new Color(selected ? C.accent : C.panel);
  box.cornerRadius = Math.min(12, height / 3);
  box.addSpacer();
  label(box, title, Font.boldSystemFont(size), selected ? C.background : C.text);
  box.addSpacer();
  if (id) tap(box, title, id);
}

export function createCheckin(state) {
  const widget = new ListWidget();
  widget.backgroundColor = new Color(C.background);
  widget.setPadding(13, 14, 13, 14);
  widget.refreshAfterDate = new Date(Date.now() + 10 * 60000);
  if (state.page === "before") {
    renderDaily(widget, state);
  } else {
    const top = row(widget);
    control(top, "‹ Назад", "home", 72, 29, false, 13);
    top.addSpacer();
    label(top, "ПОСЛЕ ПОЕЗДКИ", Font.boldSystemFont(11), C.secondary);
    const ride = state.rides[state.index];
    if (!ride) {
      widget.addSpacer();
      label(widget, "Сегодня пока нет поездок", Font.boldSystemFont(18));
      widget.addSpacer(6);
      label(widget, "Обнови после синхронизации с BLOCKS.", Font.mediumSystemFont(12), C.secondary);
      widget.addSpacer();
      control(row(widget), "Обновить", "home", 110, 36, true);
      return widget;
    }
    widget.addSpacer();
    label(widget, ride.name || "Велотренировка", Font.boldSystemFont(19));
    const meta = row(widget);
    label(meta, [ride.start, rating(ride) ? "RPE " + ride.srpe : "Сегодня"].filter(Boolean).join("  ·  "),
      Font.mediumSystemFont(13), C.secondary);
    if (state.rides.length > 1) {
      meta.addSpacer();
      control(meta, "Другая поездка ›", "next", 125, 29, false, 12);
    }
    widget.addSpacer();
    label(widget, "Насколько тяжело было?", Font.boldSystemFont(17));
    widget.addSpacer(4);
    label(widget, "RPE   ·   1 — легко, 10 — максимум", Font.mediumSystemFont(13), C.secondary);
    widget.addSpacer(12);
    for (const first of [1, 6]) {
      const numbers = row(widget);
      for (let n = first; n < first + 5; n++) {
        if (n !== first) numbers.addSpacer();
        control(numbers, String(n), `rpe:${encodeURIComponent(ride.id)}:${n}`, 47, 45, rating(ride) === n, 19);
      }
      widget.addSpacer(7);
    }
    widget.addSpacer();
    label(widget, state.error || "Нажми число, чтобы сохранить в BLOCKS", Font.mediumSystemFont(12), C.secondary);
  }
  return widget;
}

const swatches = [
  ["#FCE6E5", "#B21B19"], ["#FDEEDF", "#A74A03"], ["#FCF3D9", "#886100"],
  ["#EEF4DC", "#506B09"], ["#E1F4ED", "#006A59"],
];

function renderDaily(widget, state) {
  const screen = Device.screenSize();
  const small = Math.min(screen.width, screen.height) <= 375;
  widget.setPadding(12, 11, 13, 11);
  widget.backgroundColor = new Color("#E4E9ED");
  const count = dailyFields.filter(([key]) => Number.isInteger(state.draft[key])).length;
  for (const [field, title, labels] of dailyFields) {
    const first = field === "prs";
    const line = row(widget);
    label(line, title, Font.boldSystemFont(first ? 14 : 11), "#182124");
    line.addSpacer();
    if (first) label(line, count + "/6", Font.mediumSystemFont(12), "#526164");
    widget.addSpacer(3);
    const choices = row(widget);
    const value = state.draft[field];
    const current = first ? Math.round(value * 4 / 10) : value - 1;
    labels.forEach((text, i) => {
      if (i) choices.addSpacer();
      const n = first ? recoveryValues[i] : i + 1;
      const selected = current === i;
      const [bg, ink] = swatches[i];
      const option = row(choices);
      option.size = new Size(small ? 53 : 59, small ? 25 : 27);
      option.backgroundColor = new Color(selected ? ink : bg);
      option.cornerRadius = 8;
      option.addSpacer();
      const size = text.length >= 11 ? (small ? 7.6 : 8.3) :
        text.length >= 9 ? (small ? 8.4 : 9.2) : 10;
      const answer = label(option, text, Font.semiboldSystemFont(size),
        selected ? "#FFFFFF" : ink);
      answer.minimumScaleFactor = 0.72;
      option.addSpacer();
      tap(option, title + " — " + text, `pick:${field}:${n}`);
    });
    widget.addSpacer();
  }
  const bottom = row(widget);
  control(bottom, "Назад", "home", 61, 28, false, 11);
  bottom.addSpacer();
  const changed = dailyFields.some(([key]) => state.draft[key] !== state.scores[key]);
  if (state.error) label(bottom, "Ошибка связи", Font.mediumSystemFont(10), "#B21B19");
  bottom.addSpacer();
  control(bottom, "Сохранить", changed ? "submit" : null, 112, 28, changed, 12);
}
