(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // src/config.js
  var CONFIG;
  var init_config = __esm({
    "src/config.js"() {
      CONFIG = {
        apiUrl: "https://intervals.icu/api/v1/athlete/0/events",
        daysAhead: 14,
        refreshMinutes: 30,
        keyName: "intervals_api_key"
      };
    }
  });

  // src/api.js
  function formatDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  function getWeekRange(now) {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (start.getDay() + 6) % 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    return { start, end };
  }
  function finiteNumber(value) {
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  }
  function sumMetric(items, getValue) {
    let total = 0;
    let count = 0;
    items.forEach((item) => {
      const value = finiteNumber(getValue(item));
      if (value !== null && value > 0) {
        total += value;
        count += 1;
      }
    });
    return count > 0 ? total : null;
  }
  function stepDuration(step) {
    const duration = step.duration;
    if (typeof duration === "number") {
      return duration;
    }
    if (!duration || typeof duration !== "object") {
      return null;
    }
    const value = finiteNumber(duration.value);
    if (value === null) {
      return null;
    }
    const units = String(duration.units || duration.unit || "").toLowerCase();
    if (units.startsWith("min")) {
      return value * 60;
    }
    if (units.startsWith("h")) {
      return value * 3600;
    }
    return value;
  }
  function powerValueToWatts(value, units, ftp) {
    const watts = finiteNumber(value);
    if (watts === null) {
      return null;
    }
    const normalizedUnits = String(units || "").toLowerCase();
    if (normalizedUnits.includes("ftp")) {
      if (finiteNumber(ftp) === null) {
        return null;
      }
      return watts * (watts <= 1 ? 1 : 0.01) * ftp;
    }
    if (normalizedUnits === "w" || normalizedUnits.includes("watt")) {
      return watts;
    }
    return null;
  }
  function powerRange(power, ftp) {
    if (!power || typeof power !== "object") {
      return null;
    }
    const units = power.units || power.unit;
    let low = power.value;
    let high = power.value;
    if (low && typeof low === "object") {
      high = low.end ?? low.high ?? low.value;
      low = low.start ?? low.low ?? low.value;
    } else {
      low = power.start ?? power.low ?? low;
      high = power.end ?? power.high ?? high;
    }
    const start = powerValueToWatts(low, units, ftp);
    const end = powerValueToWatts(high, units, ftp);
    return start !== null && end !== null ? { start, end } : null;
  }
  function workoutIntervals(workoutDoc, ftp) {
    const intervals = [];
    function visit(steps) {
      if (!Array.isArray(steps) || intervals.length >= 100) {
        return;
      }
      steps.forEach((step) => {
        if (!step || typeof step !== "object" || intervals.length >= 100) {
          return;
        }
        if (Array.isArray(step.steps)) {
          const reps = Math.max(1, Math.min(20, Math.floor(finiteNumber(step.reps) || 1)));
          for (let i = 0; i < reps && intervals.length < 100; i += 1) {
            visit(step.steps);
          }
          return;
        }
        const duration = stepDuration(step);
        if (duration === null || duration <= 0) {
          return;
        }
        const target = powerRange(step.power, ftp);
        intervals.push({
          duration,
          startWatts: target ? target.start : null,
          endWatts: target ? target.end : null
        });
      });
    }
    visit(workoutDoc && workoutDoc.steps);
    return intervals;
  }
  function isCyclingActivity(activity) {
    return typeof activity.type === "string" && /(ride|cycling|bicycle)/i.test(activity.type);
  }
  function isCompletedWorkout(event, activities) {
    if (event.paired_activity_id !== null && event.paired_activity_id !== void 0 && String(event.paired_activity_id) !== "") {
      return true;
    }
    if (event.id === null || event.id === void 0) {
      return false;
    }
    return activities.some(
      (activity) => activity.paired_event_id !== null && activity.paired_event_id !== void 0 && String(activity.paired_event_id) === String(event.id)
    );
  }
  async function loadJSON(url, key) {
    const request = new Request(url);
    request.headers = {
      Authorization: "Basic " + Data.fromString("API_KEY:" + key).toBase64String()
    };
    return request.loadJSON();
  }
  async function getWidgetData() {
    if (!Keychain.contains(CONFIG.keyName)) {
      throw new Error("API Key \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D \u0432 Keychain");
    }
    const key = Keychain.get(CONFIG.keyName);
    const now = /* @__PURE__ */ new Date();
    const { start, end } = getWeekRange(now);
    const weekOldest = formatDate(start);
    const weekNewest = formatDate(end);
    const today = formatDate(now);
    const upcomingEnd = new Date(now);
    upcomingEnd.setDate(upcomingEnd.getDate() + CONFIG.daysAhead);
    const baseUrl = CONFIG.apiUrl.replace(/\/events$/, "");
    const [events, activities, athlete] = await Promise.all([
      loadJSON(
        `${baseUrl}/events?oldest=${weekOldest}&newest=${formatDate(upcomingEnd)}&category=WORKOUT`,
        key
      ),
      loadJSON(
        `${baseUrl}/activities?oldest=${weekOldest}&newest=${today}`,
        key
      ),
      loadJSON(baseUrl, key)
    ]);
    if (!Array.isArray(events)) {
      throw new Error("\u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u043F\u043B\u0430\u043D\u0430 \u0442\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043E\u043A");
    }
    if (!Array.isArray(activities)) {
      throw new Error("\u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0437\u0430\u0432\u0435\u0440\u0448\u0451\u043D\u043D\u044B\u0445 \u0442\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043E\u043A");
    }
    if (!athlete || typeof athlete !== "object") {
      throw new Error("\u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u043F\u0440\u043E\u0444\u0438\u043B\u044F \u0441\u043F\u043E\u0440\u0442\u0441\u043C\u0435\u043D\u0430");
    }
    const weekEvents = events.filter((event) => {
      const eventDay = String(event.start_date_local || "").slice(0, 10);
      return eventDay >= weekOldest && eventDay <= weekNewest;
    });
    const cyclingActivities = activities.filter(isCyclingActivity);
    const planned = {
      time: sumMetric(
        weekEvents,
        (event) => finiteNumber(event.moving_time) || sumMetric(
          workoutIntervals(event.workout_doc, athlete.icu_ftp),
          (interval) => interval.duration
        )
      ),
      load: sumMetric(weekEvents, (event) => event.icu_training_load),
      distance: sumMetric(weekEvents, (event) => event.distance),
      elevation: sumMetric(weekEvents, (event) => event.total_elevation_gain)
    };
    const completed = {
      time: sumMetric(cyclingActivities, (activity) => activity.moving_time) ?? (cyclingActivities.length === 0 ? 0 : null),
      load: sumMetric(cyclingActivities, (activity) => activity.icu_training_load) ?? (cyclingActivities.length === 0 ? 0 : null),
      distance: sumMetric(cyclingActivities, (activity) => activity.distance) ?? (cyclingActivities.length === 0 ? 0 : null),
      elevation: sumMetric(cyclingActivities, (activity) => activity.total_elevation_gain) ?? (cyclingActivities.length === 0 ? 0 : null)
    };
    const upcoming = events.filter((event) => {
      const startDateLocal = String(event.start_date_local || "");
      const eventDay = startDateLocal.slice(0, 10);
      return eventDay.length === 10 && eventDay >= today && !isCompletedWorkout(event, cyclingActivities);
    }).sort(
      (a, b) => new Date(a.start_date_local).getTime() - new Date(b.start_date_local).getTime()
    );
    return {
      weekStart: start,
      weekEnd: end,
      planned,
      completed,
      nextWorkout: upcoming[0] || null,
      ftp: finiteNumber(athlete.icu_ftp),
      intervals: upcoming.length > 0 ? workoutIntervals(upcoming[0].workout_doc, athlete.icu_ftp) : []
    };
  }
  var init_api = __esm({
    "src/api.js"() {
      init_config();
    }
  });

  // src/design.js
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
    return remainder > 0 ? `${hours}\u0447 ${remainder}\u043C` : `${hours}\u0447`;
  }
  function formatValue(value, type) {
    if (value === null || !Number.isFinite(value)) {
      return "\u2014";
    }
    if (type === "time") {
      return formatHours(value);
    }
    if (type === "distance") {
      const km = value / 1e3;
      return `${Number.isInteger(km) ? km : km.toFixed(1)} \u043A\u043C`;
    }
    if (type === "elevation") {
      return `${Math.round(value)} \u043C`;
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
      sectionHeight: Math.floor(contentWidth / 2)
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
    const ratio = planned > 0 && completed > 0 ? Math.min(completed / planned, 1) : 0;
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
      const completedValue2 = actual.addText(formatValue(completed, type));
      completedValue2.font = Font.boldSystemFont(14);
      completedValue2.textColor = new Color(COLORS.accent);
      completedValue2.lineLimit = 1;
      addLabel(actual, "\u0424\u0410\u041A\u0422", COLORS.muted, 8);
      values.addSpacer();
      const plan = values.addStack();
      plan.layoutVertically();
      const plannedValue = plan.addText(formatValue(planned, type));
      plannedValue.font = Font.semiboldSystemFont(13);
      plannedValue.textColor = new Color(COLORS.secondary);
      plannedValue.lineLimit = 1;
      addLabel(plan, "\u041F\u041B\u0410\u041D", COLORS.muted, 8);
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
    const startMonth = start.toLocaleDateString("ru-RU", { month: "short" }).replace(".", "").toUpperCase();
    const endMonth = end.toLocaleDateString("ru-RU", { month: "short" }).replace(".", "").toUpperCase();
    if (startMonth === endMonth) {
      return `${start.getDate()}\u2013${end.getDate()} ${endMonth}`;
    }
    return `${start.getDate()} ${startMonth} \u2013 ${end.getDate()} ${endMonth}`;
  }
  function formatWorkoutInfo(workout, intervals) {
    const parts = [];
    const date = new Date(workout.start_date_local);
    if (Number.isFinite(date.getTime())) {
      parts.push(date.toLocaleDateString("ru-RU", {
        weekday: "short",
        day: "numeric",
        month: "short"
      }).toUpperCase());
    }
    const seconds = Number(workout.moving_time) || intervals.reduce((total, interval) => total + interval.duration, 0);
    if (seconds > 0) {
      parts.push(formatHours(seconds));
    }
    if (Number.isFinite(workout.icu_training_load) && workout.icu_training_load > 0) {
      parts.push(`\u041D\u0410\u0413\u0420\u0423\u0417\u041A\u0410 ${Math.round(workout.icu_training_load)}`);
    }
    return parts.join("  \xB7  ");
  }
  function createPowerChart(intervals) {
    const powered = intervals.filter(
      (interval) => Number.isFinite(interval.startWatts) && Number.isFinite(interval.endWatts)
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
      ...powered.flatMap((interval) => [interval.startWatts, interval.endWatts])
    );
    const scaleMax = Math.ceil(maxWatts / 50) * 50;
    const yForWatts = (watts) => bottom - watts / scaleMax * (bottom - top);
    const context = new DrawContext();
    context.size = new Size(width, height);
    context.opaque = false;
    context.respectScreenScale = true;
    [0.5, 1].forEach((fraction) => {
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
    intervals.forEach((interval) => {
      const x1 = left + elapsed / totalDuration * (right - left);
      elapsed += interval.duration;
      const x2 = left + elapsed / totalDuration * (right - left);
      if (!Number.isFinite(interval.startWatts) || !Number.isFinite(interval.endWatts)) {
        return;
      }
      const watts = (interval.startWatts + interval.endWatts) / 2;
      const blockHeight = Math.max(2, watts / scaleMax * (bottom - top));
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
      "\u0412\u0420\u0415\u041C\u042F",
      "time",
      data.planned.time,
      data.completed.time,
      cardWidth,
      true
    );
    addMetricCard(
      firstRow,
      "\u041D\u0410\u0413\u0420\u0423\u0417\u041A\u0410",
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
      "\u0414\u0418\u0421\u0422\u0410\u041D\u0426\u0418\u042F",
      "distance",
      null,
      data.completed.distance,
      cardWidth,
      false
    );
    addMetricCard(
      secondRow,
      "\u041D\u0410\u0411\u041E\u0420 \u0412\u042B\u0421\u041E\u0422\u042B",
      "elevation",
      null,
      data.completed.elevation,
      cardWidth,
      false
    );
  }
  function createWidget(data) {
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
    addLabel(workoutSection, "\u0421\u041B\u0415\u0414\u0423\u042E\u0429\u0410\u042F \u0422\u0420\u0415\u041D\u0418\u0420\u041E\u0412\u041A\u0410", COLORS.text, 11);
    workoutSection.addSpacer(3);
    if (!data.nextWorkout) {
      const empty = workoutSection.addText("\u0422\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043E\u043A \u043F\u043E\u043A\u0430 \u043D\u0435\u0442");
      empty.font = Font.semiboldSystemFont(16);
      empty.textColor = new Color(COLORS.text);
    } else {
      const name = workoutSection.addText(data.nextWorkout.name || "\u0412\u0435\u043B\u043E\u0442\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043A\u0430");
      name.font = Font.boldSystemFont(17);
      name.textColor = new Color(COLORS.text);
      name.lineLimit = 2;
      workoutSection.addSpacer(2);
      const info = workoutSection.addText(
        formatWorkoutInfo(data.nextWorkout, data.intervals) || "\u041F\u043B\u0430\u043D Intervals.icu"
      );
      info.font = Font.systemFont(10);
      info.textColor = new Color(COLORS.secondary);
      info.lineLimit = 1;
      workoutSection.addSpacer(4);
      addLabel(workoutSection, "\u041C\u041E\u0429\u041D\u041E\u0421\u0422\u042C (\u0412\u0442) \xB7 \u0412\u0420\u0415\u041C\u042F", COLORS.muted, 9);
      const chart = createPowerChart(data.intervals);
      if (chart) {
        workoutSection.addImage(chart).imageSize = new Size(contentWidth, 54);
      } else {
        const noChart = workoutSection.addText("\u0414\u043B\u044F \u0442\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043A\u0438 \u043D\u0435\u0442 \u0441\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0445 \u0438\u043D\u0442\u0435\u0440\u0432\u0430\u043B\u043E\u0432");
        noChart.font = Font.systemFont(10);
        noChart.textColor = new Color(COLORS.muted);
        noChart.lineLimit = 1;
      }
    }
    workoutSection.addSpacer();
    widget.refreshAfterDate = new Date(
      Date.now() + CONFIG.refreshMinutes * 60 * 1e3
    );
    return widget;
  }
  var COLORS;
  var init_design = __esm({
    "src/design.js"() {
      init_config();
      COLORS = {
        background: "#111318",
        card: "#1A2029",
        accent: "#B7F36B",
        text: "#F4F6F8",
        secondary: "#9AA6B5",
        muted: "#687386",
        grid: "#303846"
      };
    }
  });

  // src/widget.js
  var require_widget = __commonJS({
    "src/widget.js"() {
      init_api();
      init_design();
      async function main() {
        try {
          const data = await getWidgetData();
          const widget = createWidget(data);
          if (config.runsInWidget) {
            Script.setWidget(widget);
          } else {
            await widget.presentLarge();
          }
        } catch (error) {
          const widget = new ListWidget();
          widget.backgroundColor = new Color("#111318");
          widget.setPadding(16, 16, 16, 16);
          const message = widget.addText("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0434\u0430\u043D\u043D\u044B\u0435");
          message.textColor = Color.white();
          const detail = widget.addText(String(error));
          detail.textColor = Color.gray();
          if (config.runsInWidget) {
            Script.setWidget(widget);
          } else {
            await widget.presentLarge();
          }
        }
        Script.complete();
      }
      main();
    }
  });
  require_widget();
})();
