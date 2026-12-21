import { rating } from "../core/status.js";
import { formatDate } from "../core/training.js";
import { C, label, row, column, tap } from "./common.js";
import { formatValue, shortDate, workoutDay } from "./format.js";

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

export function addResult(widget, data) {
  const ride = data.todayRides[0];
  const heading = row(widget);
  tap(heading, "Оценить поездку", "after");
  label(heading, "ПОЕЗДКА СЕГОДНЯ", Font.boldSystemFont(11.5), C.secondary);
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
  label(line, "ДАЛЕЕ", Font.boldSystemFont(11.5), C.secondary);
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

export function addWorkout(widget, data, compact) {
  const workout = data.nextWorkout;
  const heading = row(widget);
  const today = workout?.date === formatDate(data.today);
  const rest = !today && !data.todayRides.length;
  const caption = rest && workout
    ? (Number.isFinite(data.scores.prs) ? `ВОССТАНОВЛЕНИЕ · ${data.scores.prs}/10` : "СЕГОДНЯ БЕЗ ЗАЕЗДА")
    : "СЛЕДУЮЩАЯ ТРЕНИРОВКА";
  label(heading, caption, Font.boldSystemFont(11.5), C.secondary);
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
    const font = Font.mediumSystemFont(11.5);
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
