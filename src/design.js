import { CONFIG } from "./config.js";

const COLORS = {
  background: "#111318",
  card: "#1A2029",
  accent: "#B7F36B",
  text: "#F4F6F8",
  secondary: "#9AA6B5",
  muted: "#687386",
  grid: "#303846",
};

function addLabel(parent, text, color = COLORS.secondary, size = 9) {
  const label = parent.addText(text);
  label.font = Font.boldSystemFont(size);
  label.textColor = new Color(color);
  label.lineLimit = 1;
  return label;
}

function formatHours(seconds) {
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder > 0 ? `${hours}ч ${remainder}м` : `${hours}ч`;
}

function formatValue(value, type) {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }
  if (type === "time") {
    return formatHours(value);
  }
  if (type === "distance") {
    const km = value / 1000;
    return `${Number.isInteger(km) ? km : km.toFixed(1)} км`;
  }
  if (type === "elevation") {
    return `${Math.round(value)} м`;
  }
  return `${Math.round(value)}`;
}

function addMetricCard(parent, title, type, planned, completed) {
  const card = parent.addStack();
  card.layoutVertically();
  card.backgroundColor = new Color(COLORS.card);
  card.cornerRadius = 9;
  card.setPadding(7, 9, 6, 9);
  card.size = new Size(145, 52);

  addLabel(card, title, COLORS.muted, 8);
  card.addSpacer(3);

  const values = card.addStack();
  values.layoutHorizontally();

  const plan = values.addStack();
  plan.layoutVertically();
  const plannedValue = plan.addText(formatValue(planned, type));
  plannedValue.font = Font.semiboldSystemFont(11);
  plannedValue.textColor = new Color(COLORS.secondary);
  plannedValue.lineLimit = 1;
  addLabel(plan, "ПЛАН", COLORS.muted, 7);

  values.addSpacer();

  const actual = values.addStack();
  actual.layoutVertically();
  const completedValue = actual.addText(formatValue(completed, type));
  completedValue.font = Font.boldSystemFont(12);
  completedValue.textColor = new Color(COLORS.accent);
  completedValue.lineLimit = 1;
  addLabel(actual, "ФАКТ", COLORS.muted, 7);
}

function formatWeekRange(start, end) {
  const startMonth = start.toLocaleDateString("ru-RU", { month: "short" })
    .replace(".", "")
    .toUpperCase();
  const endMonth = end.toLocaleDateString("ru-RU", { month: "short" })
    .replace(".", "")
    .toUpperCase();

  if (startMonth === endMonth) {
    return `${start.getDate()}–${end.getDate()} ${endMonth}`;
  }
  return `${start.getDate()} ${startMonth} – ${end.getDate()} ${endMonth}`;
}

function formatWorkoutInfo(workout, intervals) {
  const parts = [];
  const date = new Date(workout.start_date_local);
  if (Number.isFinite(date.getTime())) {
    parts.push(date.toLocaleDateString("ru-RU", {
      weekday: "short",
      day: "numeric",
      month: "short",
    }).toUpperCase());
  }

  const seconds = Number(workout.moving_time)
    || intervals.reduce((total, interval) => total + interval.duration, 0);
  if (seconds > 0) {
    parts.push(formatHours(seconds));
  }

  if (Number.isFinite(workout.icu_training_load) && workout.icu_training_load > 0) {
    parts.push(`НАГРУЗКА ${Math.round(workout.icu_training_load)}`);
  }

  return parts.join("  ·  ");
}

function createPowerChart(intervals) {
  const powered = intervals.filter(interval =>
    Number.isFinite(interval.startWatts) && Number.isFinite(interval.endWatts)
  );
  if (powered.length === 0) {
    return null;
  }

  const width = 280;
  const height = 58;
  const left = 2;
  const right = width - 2;
  const top = 5;
  const bottom = height - 4;
  const totalDuration = intervals.reduce(
    (total, interval) => total + interval.duration,
    0
  );
  const maxWatts = Math.max(
    100,
    ...powered.flatMap(interval => [interval.startWatts, interval.endWatts])
  );
  const scaleMax = Math.ceil(maxWatts / 50) * 50;
  const yForWatts = watts =>
    bottom - (watts / scaleMax) * (bottom - top);

  const context = new DrawContext();
  context.size = new Size(width, height);
  context.opaque = false;
  context.respectScreenScale = true;

  [0.5, 1].forEach(fraction => {
    const y = bottom - fraction * (bottom - top);
    const grid = new Path();
    grid.move(new Point(left, y));
    grid.addLine(new Point(right, y));
    context.addPath(grid);
    context.setStrokeColor(new Color(COLORS.grid));
    context.setLineWidth(1);
    context.strokePath();
  });

  let elapsed = 0;
  let lastY = null;
  const line = new Path();

  intervals.forEach(interval => {
    const x1 = left + (elapsed / totalDuration) * (right - left);
    elapsed += interval.duration;
    const x2 = left + (elapsed / totalDuration) * (right - left);
    const startWatts = Number.isFinite(interval.startWatts)
      ? interval.startWatts
      : 0;
    const endWatts = Number.isFinite(interval.endWatts)
      ? interval.endWatts
      : startWatts;
    const y1 = yForWatts(startWatts);
    const y2 = yForWatts(endWatts);

    if (lastY === null) {
      line.move(new Point(x1, y1));
    } else {
      line.addLine(new Point(x1, lastY));
      line.addLine(new Point(x1, y1));
    }
    line.addLine(new Point(x2, y2));
    lastY = y2;
  });

  context.addPath(line);
  context.setStrokeColor(new Color(COLORS.accent));
  context.setLineWidth(2.5);
  context.strokePath();

  return context.getImage();
}

function addMetrics(widget, data) {
  const firstRow = widget.addStack();
  firstRow.layoutHorizontally();
  firstRow.spacing = 7;
  addMetricCard(firstRow, "ВРЕМЯ", "time", data.planned.time, data.completed.time);
  addMetricCard(firstRow, "НАГРУЗКА", "load", data.planned.load, data.completed.load);

  widget.addSpacer(6);

  const secondRow = widget.addStack();
  secondRow.layoutHorizontally();
  secondRow.spacing = 7;
  addMetricCard(
    secondRow,
    "ДИСТАНЦИЯ",
    "distance",
    data.planned.distance,
    data.completed.distance
  );
  addMetricCard(
    secondRow,
    "НАБОР ВЫСОТЫ",
    "elevation",
    data.planned.elevation,
    data.completed.elevation
  );
}

export function createWidget(data) {
  const widget = new ListWidget();
  widget.backgroundColor = new Color(COLORS.background);
  widget.setPadding(14, 14, 14, 14);

  const header = widget.addStack();
  header.layoutHorizontally();
  addLabel(header, "ЭТА НЕДЕЛЯ", COLORS.text, 10);
  header.addSpacer();
  addLabel(header, formatWeekRange(data.weekStart, data.weekEnd), COLORS.secondary, 9);

  widget.addSpacer(7);
  addMetrics(widget, data);
  widget.addSpacer(9);

  const divider = widget.addText(" ");
  divider.font = Font.systemFont(1);
  divider.backgroundColor = new Color(COLORS.grid);
  widget.addSpacer(8);

  addLabel(widget, "СЛЕДУЮЩАЯ ТРЕНИРОВКА", COLORS.muted, 8);
  widget.addSpacer(3);

  if (!data.nextWorkout) {
    const empty = widget.addText("Тренировок пока нет");
    empty.font = Font.semiboldSystemFont(14);
    empty.textColor = new Color(COLORS.text);
  } else {
    const name = widget.addText(data.nextWorkout.name || "Велотренировка");
    name.font = Font.boldSystemFont(15);
    name.textColor = new Color(COLORS.text);
    name.lineLimit = 2;

    widget.addSpacer(2);
    const info = widget.addText(
      formatWorkoutInfo(data.nextWorkout, data.intervals) || "План Intervals.icu"
    );
    info.font = Font.systemFont(9);
    info.textColor = new Color(COLORS.secondary);
    info.lineLimit = 1;

    widget.addSpacer(4);
    addLabel(widget, "МОЩНОСТЬ · ВРЕМЯ", COLORS.muted, 8);

    const chart = createPowerChart(data.intervals);
    if (chart) {
      widget.addImage(chart).imageSize = new Size(280, 58);
    } else {
      const noChart = widget.addText("Для тренировки нет структурированных интервалов");
      noChart.font = Font.systemFont(9);
      noChart.textColor = new Color(COLORS.muted);
      noChart.lineLimit = 1;
    }
  }

  widget.refreshAfterDate = new Date(
    Date.now() + CONFIG.refreshMinutes * 60 * 1000
  );

  return widget;
}
