import { CONFIG } from "./config.js";
import { formatDate, shiftDate } from "./training.js";

const C = {
  background: "#0D1116", panel: "#192028", line: "#333F49",
  text: "#F5F7FA", secondary: "#B1BDCA", accent: "#BEF56D", tint: "#253423",
};
const months = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const metrics = [
  ["time", "Время"],
  ["load", "Нагрузка"],
  ["distance", "Дистанция"],
  ["elevation", "Набор высоты"],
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

function addWeek(widget, data, compact) {
  const top = row(widget);
  const bike = SFSymbol.named("bicycle");
  if (bike) {
    const icon = top.addImage(bike.image);
    icon.tintColor = new Color(C.accent);
    icon.imageSize = new Size(24, 19);
    top.addSpacer(7);
  }
  label(top, data.source || "Intervals.icu", Font.boldSystemFont(16));
  top.addSpacer();
  label(top, weekRange(data.weekStart, data.weekEnd), Font.semiboldSystemFont(13), C.secondary);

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

  for (const [type, name] of metrics) {
    const actual = data.completed[type];
    const plan = data.planned[type];
    const line = row(panel, compact ? 24 : 27);
    const caption = column(line);
    label(caption, type === "load" && data.source === "BLOCKS" ? "Нагрузка, TSS" : name, Font.mediumSystemFont(compact ? 11 : 12));
    progress(caption, plan, actual);
    line.addSpacer();
    numberCell(line, formatValue(actual, type), width, Font.boldSystemFont(compact ? 13 : 14),
      actual == null ? C.secondary : C.accent);
    numberCell(line, formatValue(plan, type), width, Font.mediumSystemFont(compact ? 12 : 13), C.secondary);
  }
}

function powerColor(watts) {
  if (watts < 100) return "#748BA6";
  if (watts < 150) return "#6DA9FB";
  if (watts < 200) return "#51D6C1";
  if (watts < 250) return "#B5ED72";
  if (watts < 300) return "#FFCF66";
  if (watts < 350) return "#FF975C";
  return "#FF6878";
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
  for (const { duration: seconds, startWatts, endWatts } of intervals) {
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
    ctx.setFillColor(new Color(known ? powerColor((startWatts + endWatts) / 2) : C.secondary));
    ctx.fillPath();
  }
  return ctx.getImage();
}

function addWorkout(widget, data, compact) {
  const workout = data.nextWorkout;
  const heading = row(widget);
  label(heading, "СЛЕДУЮЩАЯ ТРЕНИРОВКА", Font.boldSystemFont(10), C.secondary);
  heading.addSpacer();
  if (!workout) {
    widget.addSpacer(8);
    label(widget, "Велотренировок в плане нет", Font.boldSystemFont(17));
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
  label(badge, workoutDay(workout.start_date_local, data.today), Font.boldSystemFont(11), C.accent);
  widget.addSpacer(3);
  const title = String(workout.name || "").replace(/\s+/g, " ").trim();
  const name = label(widget, title || "Велотренировка", Font.boldSystemFont(compact ? 17 : 19));

  const peak = data.intervals.reduce((max, step) =>
    Math.max(max, step.startWatts ?? 0, step.endWatts ?? 0), 0);
  const details = [];
  if (workout.moving_time > 0) details.push(formatValue(workout.moving_time, "time"));
  if (Number.isFinite(workout.icu_training_load)) {
    const load = formatValue(workout.icu_training_load, "load");
    details.push(data.source === "BLOCKS" ? `${load} TSS` : `Нагрузка ${load}`);
  }
  if (peak) details.push(`Пик ${Math.round(peak)} Вт`);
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

export function createWidget(data) {
  const widget = new ListWidget();
  widget.backgroundColor = new Color(C.background);
  const screen = Device.screenSize();
  const compact = Math.min(screen.width, screen.height) <= 375;
  const inset = compact ? 12 : 15;
  widget.setPadding(inset, inset, inset, inset);
  addWeek(widget, data, compact);
  widget.addSpacer(compact ? 9 : 12);
  addWorkout(widget, data, compact);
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
