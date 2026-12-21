import { rating } from "../core/status.js";
import { formatDate } from "../core/training.js";
import { CONFIG } from "../config.js";
import { C, label, row, column, tap } from "./common.js";
import { formatValue, weekRange } from "./format.js";
import { addResult, addWorkout } from "./workout.js";

const plannedMetrics = [
  ["time", "Время"],
  ["load", "Нагрузка, TSS"],
];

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
  panel.addSpacer(5);
  const totals = row(panel, 19);
  function stat(type, title) {
    label(totals, title, Font.mediumSystemFont(compact ? 12 : 13), C.secondary);
    totals.addSpacer(5);
    label(totals, formatValue(completed[type], type), Font.semiboldSystemFont(compact ? 13 : 14));
  }
  stat("distance", "Дистанция");
  totals.addSpacer();
  const divider = totals.addStack();
  divider.size = new Size(1, 13);
  divider.backgroundColor = new Color(C.line);
  totals.addSpacer();
  stat("elevation", "Набор");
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
  const refresh = row(top);
  tap(refresh, "Обновить данные BLOCKS", "refresh");
  label(refresh, weekRange(data.weekStart, data.weekEnd) + " ↻",
    Font.semiboldSystemFont(compact ? 12 : 13), C.secondary);

  widget.addSpacer(compact ? 6 : 9);
  const panel = column(widget);
  panel.backgroundColor = new Color(C.panel);
  panel.cornerRadius = 15;
  panel.setPadding(9, 12, 7, 12);
  const width = compact ? 77 : 80;
  const heading = row(panel);
  const small = Font.boldSystemFont(12);
  label(heading, "Неделя", small, C.secondary);
  heading.addSpacer();
  numberCell(heading, "Факт", width, small, C.accent);
  numberCell(heading, "План", width, small, C.secondary);
  panel.addSpacer(3);

  for (const [type, name] of plannedMetrics) {
    const actual = data.completed[type];
    const plan = data.planned[type];
    const line = row(panel, compact ? 27 : 29);
    const caption = column(line);
    label(caption, name, Font.mediumSystemFont(compact ? 12 : 13));
    progress(caption, plan, actual);
    line.addSpacer();
    numberCell(line, formatValue(actual, type), width, Font.boldSystemFont(compact ? 13 : 14),
      actual == null ? C.secondary : C.accent);
    numberCell(line, formatValue(plan, type), width, Font.mediumSystemFont(compact ? 12 : 13), C.secondary);
  }
  addRideTotals(panel, data.completed, compact);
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
  widget.refreshAfterDate = new Date(data.refreshAt || Date.now() + CONFIG.refreshMinutes * 60000);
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
