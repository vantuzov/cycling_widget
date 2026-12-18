export function formatDate(date) {
  const pad = n => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function shiftDate(date, days) {
  const shifted = new Date(date);
  shifted.setDate(date.getDate() + days);
  return shifted;
}

export function getDates(now, daysAhead) {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const weekStart = shiftDate(today, -((today.getDay() + 6) % 7));
  return {
    today,
    weekStart,
    weekEnd: shiftDate(weekStart, 6),
    horizon: shiftDate(today, daysAhead),
  };
}

function sum(items, read) {
  let total = null;
  for (const item of items) {
    const value = read(item);
    if (Number.isFinite(value) && value >= 0) total = (total ?? 0) + value;
  }
  return total;
}

function durationSeconds(duration) {
  if (Number.isFinite(duration)) return duration;
  if (!Number.isFinite(duration?.value)) return null;
  const unit = String(duration.units || duration.unit || "s").toLowerCase();
  if (unit.startsWith("min")) return duration.value * 60;
  if (unit.startsWith("h")) return duration.value * 3600;
  return duration.value;
}

function powerTarget(step, ftp) {
  // Intervals.icu resolves zones and relative targets to watts in _power.
  const resolved = step._power;
  const power = resolved && (Number.isFinite(resolved.value) || Number.isFinite(resolved.start))
    ? { ...resolved, units: "w" }
    : step.power;
  if (!power) return null;

  const value = typeof power.value === "object" && power.value ? power.value : power;
  const start = value.start ?? value.low ?? value.value;
  const end = value.end ?? value.high ?? value.value;
  if (![start, end].every(n => Number.isFinite(n) && n >= 0)) return null;

  const units = String(power.units || power.unit || "").toLowerCase();
  let scale = 1;
  if (units.includes("ftp")) {
    if (!Number.isFinite(ftp) || ftp <= 0) return null;
    scale = !units.includes("%") && Math.max(start, end) <= 1 ? ftp : ftp / 100;
  } else if (units !== "w" && !units.includes("watt")) {
    return null;
  }

  // A target range is steady. Only a ramp changes power during the step.
  const mid = (start + end) / 2;
  return {
    startWatts: (step.ramp ? start : mid) * scale,
    endWatts: (step.ramp ? end : mid) * scale,
  };
}

export function workoutIntervals(doc, ftp = doc?.ftp) {
  const intervals = [];
  let budget = 4096;
  function visit(steps, depth) {
    if (!Array.isArray(steps)) return;
    if (depth > 12) {
      budget = 0;
      return;
    }
    for (const step of steps) {
      if (--budget < 0) break;
      if (!step) continue;
      if (Array.isArray(step.steps)) {
        const reps = Math.max(1, Math.floor(step.reps) || 1);
        for (let i = 0; i < reps && budget > 0 && step.steps.length; i++) {
          visit(step.steps, depth + 1);
        }
      } else {
        const duration = durationSeconds(step.duration);
        if (duration > 0) {
          const target = powerTarget(step, ftp);
          const units = step.power?.units || step.power?.unit;
          intervals.push({ duration, ...target, needsFtp: !target && /ftp/i.test(units) });
        }
      }
    }
  }
  visit(doc?.steps, 0);
  return intervals;
}

function plannedTime(event) {
  if (event.moving_time > 0) return event.moving_time;
  const duration = durationSeconds(event.workout_doc?.duration);
  if (duration > 0) return duration;
  return sum(workoutIntervals(event.workout_doc), step => step.duration);
}

function totals(items, planned) {
  const metric = read => !planned && !items.length ? 0 : sum(items, read);
  return {
    time: metric(planned ? plannedTime : item => item.moving_time),
    load: metric(item => item.icu_training_load),
    distance: metric(item => item.distance ?? item.workout_doc?.distance),
    elevation: metric(item => item.total_elevation_gain),
  };
}

function isCycling(item) {
  return typeof item?.type === "string" && /(ride$|cycling|bicycle|biking$)/i.test(item.type);
}

function day(item) {
  return String(item.start_date_local || "").slice(0, 10);
}

function hasId(id) {
  return id != null && id !== "";
}

export function summarize(dates, events, activities) {
  const start = formatDate(dates.weekStart);
  const end = formatDate(dates.weekEnd);
  const today = formatDate(dates.today);
  const horizon = formatDate(dates.horizon);
  const rides = activities.filter(a => isCycling(a) && day(a) >= start && day(a) <= today);
  const sessions = events.filter(e => isCycling(e) && (!e.category || e.category === "WORKOUT"));
  const paired = new Set(rides.map(a => a.paired_event_id).filter(hasId).map(String));
  const next = sessions
    .filter(e => day(e) >= today && day(e) <= horizon &&
      !hasId(e.paired_activity_id) && !paired.has(String(e.id)))
    .sort((a, b) => a.start_date_local.localeCompare(b.start_date_local))[0];

  return {
    ...dates,
    planned: totals(sessions.filter(e => day(e) >= start && day(e) <= end), true),
    completed: totals(rides, false),
    nextWorkout: next ? { ...next, moving_time: plannedTime(next) } : null,
    intervals: workoutIntervals(next?.workout_doc),
  };
}
