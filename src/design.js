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

function getLayoutDimensions() {
  const contentWidth = Math.min(
    370,
    Math.max(260, Device.screenSize().width - 60)
  );
  return {
    cardWidth: Math.floor((contentWidth - 7) / 2),
    contentWidth,
    sectionHeight: Math.floor(contentWidth / 2),
  };
}

function powerColor(watts) {
  if (watts < 100) return "#4D8DFF";
  if (watts < 150) return "#26B6D4";
  if (watts < 200) return "#50B66A";
  if (watts < 250) return "#A9C84A";
  if (watts < 300) return "#E7C847";
  if (watts < 350) return "#F0943C";
  return "#E45656";
}

function addProgressBar(parent, width, planned, completed) {
  const bar = parent.addStack();
  bar.layoutHorizontally();
  bar.size = new Size(width, 4);

  const ratio = planned > 0 && completed > 0
    ? Math.min(completed / planned, 1)
    : 0;
  const filledWidth = Math.round(width * ratio);

  if (filledWidth > 0) {
    const fill = bar.addStack();
    fill.backgroundColor = new Color(COLORS.accent);
    fill.size = new Size(filledWidth, 4);
  }
  if (filledWidth < width) {
    const remainder = bar.addStack();
    remainder.backgroundColor = new Color(COLORS.grid);
    remainder.size = new Size(width - filledWidth, 4);
  }
}

function addMetricCard(parent, title, type, planned, completed, width, compareToPlan) {
  const card = parent.addStack();
  card.layoutVertically();
  card.backgroundColor = new Color(COLORS.card);
  card.cornerRadius = 9;
  card.setPadding(7, 10, 7, 10);
  card.size = new Size(width, compareToPlan ? 62 : 54);

  addLabel(card, title, COLORS.muted, 9);

  if (compareToPlan) {
    card.addSpacer(2);

    const values = card.addStack();
    values.layoutHorizontally();

    const actual = values.addStack();
    actual.layoutVertically();
    const completedValue = actual.addText(formatValue(completed, type));
    completedValue.font = Font.boldSystemFont(14);
    completedValue.textColor = new Color(COLORS.accent);
    completedValue.lineLimit = 1;
    addLabel(actual, "ФАКТ", COLORS.muted, 8);

    values.addSpacer();

    const plan = values.addStack();
    plan.layoutVertically();
    const plannedValue = plan.addText(formatValue(planned, type));
    plannedValue.font = Font.semiboldSystemFont(13);
    plannedValue.textColor = new Color(COLORS.secondary);
    plannedValue.lineLimit = 1;
    addLabel(plan, "ПЛАН", COLORS.muted, 8);

    card.addSpacer(3);
    addProgressBar(card, width - 20, planned, completed);
    return;
  }

  card.addSpacer(5);
  const completedValue = card.addText(formatValue(completed, type));
  completedValue.font = Font.boldSystemFont(16);
  completedValue.textColor = new Color(COLORS.accent);
  completedValue.lineLimit = 1;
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

  const { contentWidth: width } = getLayoutDimensions();
  const height = 54;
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
  intervals.forEach(interval => {
    const x1 = left + (elapsed / totalDuration) * (right - left);
    elapsed += interval.duration;
    const x2 = left + (elapsed / totalDuration) * (right - left);
    if (!Number.isFinite(interval.startWatts) || !Number.isFinite(interval.endWatts)) {
      return;
    }

    const watts = (interval.startWatts + interval.endWatts) / 2;
    const blockHeight = Math.max(2, (watts / scaleMax) * (bottom - top));
    const blockWidth = Math.max(1, x2 - x1 - 2);
    context.setFillColor(new Color(powerColor(watts)));
    context.fillRect(new Rect(
      x1 + 1,
      bottom - blockHeight,
      blockWidth,
      blockHeight
    ));
  });

  return context.getImage();
}

function addMetrics(widget, data) {
  const { cardWidth } = getLayoutDimensions();

  const firstRow = widget.addStack();
  firstRow.layoutHorizontally();
  firstRow.spacing = 7;
  addMetricCard(
    firstRow,
    "ВРЕМЯ",
    "time",
    data.planned.time,
    data.completed.time,
    cardWidth,
    true
  );
  addMetricCard(
    firstRow,
    "НАГРУЗКА",
    "load",
    data.planned.load,
    data.completed.load,
    cardWidth,
    true
  );

  widget.addSpacer(5);

  const secondRow = widget.addStack();
  secondRow.layoutHorizontally();
  secondRow.spacing = 7;
  addMetricCard(
    secondRow,
    "ДИСТАНЦИЯ",
    "distance",
    null,
    data.completed.distance,
    cardWidth,
    false
  );
  addMetricCard(
    secondRow,
    "НАБОР ВЫСОТЫ",
    "elevation",
    null,
    data.completed.elevation,
    cardWidth,
    false
  );
}

export function createWidget(data) {
  const widget = new ListWidget();
  widget.backgroundColor = new Color(COLORS.background);
  widget.setPadding(8, 14, 10, 14);
  const { contentWidth, sectionHeight } = getLayoutDimensions();

  const statsSection = widget.addStack();
  statsSection.layoutVertically();
  statsSection.size = new Size(contentWidth, sectionHeight);

  const header = statsSection.addStack();
  header.layoutHorizontally();
  addLabel(header, formatWeekRange(data.weekStart, data.weekEnd), COLORS.text, 11);

  statsSection.addSpacer(5);
  addMetrics(statsSection, data);
  statsSection.addSpacer();

  const divider = statsSection.addText(" ");
  divider.font = Font.systemFont(1);
  divider.backgroundColor = new Color(COLORS.grid);

  const workoutSection = widget.addStack();
  workoutSection.layoutVertically();
  workoutSection.size = new Size(contentWidth, sectionHeight);

  addLabel(workoutSection, "СЛЕДУЮЩАЯ ТРЕНИРОВКА", COLORS.text, 11);
  workoutSection.addSpacer(3);
  if (!data.nextWorkout) {
    const empty = workoutSection.addText("Тренировок пока нет");
    empty.font = Font.semiboldSystemFont(16);
    empty.textColor = new Color(COLORS.text);
  } else {
    const name = workoutSection.addText(data.nextWorkout.name || "Велотренировка");
    name.font = Font.boldSystemFont(17);
    name.textColor = new Color(COLORS.text);
    name.lineLimit = 2;

    workoutSection.addSpacer(2);
    const info = workoutSection.addText(
      formatWorkoutInfo(data.nextWorkout, data.intervals) || "План Intervals.icu"
    );
    info.font = Font.systemFont(10);
    info.textColor = new Color(COLORS.secondary);
    info.lineLimit = 1;

    workoutSection.addSpacer(4);
    addLabel(workoutSection, "МОЩНОСТЬ (Вт) · ВРЕМЯ", COLORS.muted, 9);

    const chart = createPowerChart(data.intervals);
    if (chart) {
      workoutSection.addImage(chart).imageSize = new Size(contentWidth, 54);
    } else {
      const noChart = workoutSection.addText("Для тренировки нет структурированных интервалов");
      noChart.font = Font.systemFont(10);
      noChart.textColor = new Color(COLORS.muted);
      noChart.lineLimit = 1;
    }
  }

  workoutSection.addSpacer();
  widget.refreshAfterDate = new Date(
    Date.now() + CONFIG.refreshMinutes * 60 * 1000
  );

  return widget;
}
