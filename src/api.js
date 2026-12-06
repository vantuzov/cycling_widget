import { CONFIG } from "./config.js";

function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");

  return `${y}-${m}-${d}`;
}

function getWeekRange(now) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));

  const end = new Date(start);
  end.setDate(end.getDate() + 6);

  return { start, end };
}

function finiteNumber(value) {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : null;
}

function sumMetric(items, getValue) {
  let total = 0;
  let count = 0;

  items.forEach(item => {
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

    steps.forEach(step => {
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
        endWatts: target ? target.end : null,
      });
    });
  }

  visit(workoutDoc && workoutDoc.steps);
  return intervals;
}

function isCyclingActivity(activity) {
  return typeof activity.type === "string"
    && /(ride|cycling|bicycle)/i.test(activity.type);
}

function isCompletedWorkout(event, activities) {
  if (
    event.paired_activity_id !== null
    && event.paired_activity_id !== undefined
    && String(event.paired_activity_id) !== ""
  ) {
    return true;
  }

  if (event.id === null || event.id === undefined) {
    return false;
  }

  return activities.some(activity =>
    activity.paired_event_id !== null
    && activity.paired_event_id !== undefined
    && String(activity.paired_event_id) === String(event.id)
  );
}

async function loadJSON(url, key) {
  const request = new Request(url);
  request.headers = {
    Authorization: "Basic " +
      Data.fromString("API_KEY:" + key).toBase64String()
  };
  return request.loadJSON();
}

export async function getWidgetData() {
  if (!Keychain.contains(CONFIG.keyName)) {
    throw new Error("API Key не найден в Keychain");
  }

  const key = Keychain.get(CONFIG.keyName);
  const now = new Date();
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
    loadJSON(baseUrl, key),
  ]);

  if (!Array.isArray(events)) {
    throw new Error("Ошибка получения плана тренировок");
  }
  if (!Array.isArray(activities)) {
    throw new Error("Ошибка получения завершённых тренировок");
  }
  if (!athlete || typeof athlete !== "object") {
    throw new Error("Ошибка получения профиля спортсмена");
  }

  const weekEvents = events.filter(event => {
    const eventDay = String(event.start_date_local || "").slice(0, 10);
    return eventDay >= weekOldest && eventDay <= weekNewest;
  });
  const cyclingActivities = activities.filter(isCyclingActivity);
  const planned = {
    time: sumMetric(weekEvents, event =>
      finiteNumber(event.moving_time)
      || sumMetric(
        workoutIntervals(event.workout_doc, athlete.icu_ftp),
        interval => interval.duration
      )
    ),
    load: sumMetric(weekEvents, event => event.icu_training_load),
    distance: sumMetric(weekEvents, event => event.distance),
    elevation: sumMetric(weekEvents, event => event.total_elevation_gain),
  };
  const completed = {
    time: sumMetric(cyclingActivities, activity => activity.moving_time)
      ?? (cyclingActivities.length === 0 ? 0 : null),
    load: sumMetric(cyclingActivities, activity => activity.icu_training_load)
      ?? (cyclingActivities.length === 0 ? 0 : null),
    distance: sumMetric(cyclingActivities, activity => activity.distance)
      ?? (cyclingActivities.length === 0 ? 0 : null),
    elevation: sumMetric(cyclingActivities, activity => activity.total_elevation_gain)
      ?? (cyclingActivities.length === 0 ? 0 : null),
  };

  const upcoming = events
    .filter(event => {
      const startDateLocal = String(event.start_date_local || "");
      const eventDay = startDateLocal.slice(0, 10);
      return eventDay.length === 10
        && eventDay >= today
        && !isCompletedWorkout(event, cyclingActivities);
    })
    .sort((a, b) =>
      new Date(a.start_date_local).getTime() -
      new Date(b.start_date_local).getTime()
    );

  return {
    weekStart: start,
    weekEnd: end,
    planned,
    completed,
    nextWorkout: upcoming[0] || null,
    ftp: finiteNumber(athlete.icu_ftp),
    intervals: upcoming.length > 0
      ? workoutIntervals(upcoming[0].workout_doc, athlete.icu_ftp)
      : [],
  };
}
