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

export function workoutIntervals({ blocks, target }, ftp, zones = []) {
  const intervals = [];
  const hasFtp = Number.isFinite(ftp) && ftp > 0;
  let budget = 4096;

  function visit(items, mode, depth) {
    if (!Array.isArray(items) || depth > 12) return;
    for (const block of items) {
      if (--budget < 0) break;
      if (!block) continue;
      const goal = block.target || mode;
      if (Array.isArray(block.children)) {
        if (!block.children.length || depth === 12) continue;
        const reps = Math.max(1, Math.floor(block.reps) || 1);
        for (let i = 0; i < reps && budget > 0; i++) {
          visit(block.children, goal, depth + 1);
        }
        continue;
      }
      if (!Number.isFinite(block.dur) || block.dur <= 0) continue;
      const power = (!goal || goal === "power") && Number.isFinite(block.power) && block.power >= 0;
      const watts = power && hasFtp ? block.power * ftp / 100 : null;
      intervals.push({
        color: power ? zones.find(zone => block.power <= zone.upper)?.color : undefined,
        duration: block.dur, startWatts: watts, endWatts: watts, needsFtp: power && !hasFtp,
      });
    }
  }

  visit(blocks, target, 0);
  return intervals;
}

function totals(items, planned) {
  const metric = key => !planned && !items.length ? 0 : sum(items, item => item[key]);
  return {
    time: metric("duration"),
    load: metric("tss"),
    distance: metric("distance"),
    elevation: metric("elevation"),
  };
}

export function summarize(dates, events, rides) {
  const start = formatDate(dates.weekStart);
  const end = formatDate(dates.weekEnd);
  const today = formatDate(dates.today);
  const horizon = formatDate(dates.horizon);
  const next = events
    .filter(e => !e.done && e.date >= today && e.date <= horizon)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || "").localeCompare(b.time || ""))[0];

  return {
    ...dates,
    planned: totals(events.filter(e => e.date >= start && e.date <= end), true),
    completed: totals(rides.filter(r => r.date >= start && r.date <= today), false),
    nextWorkout: next || null,
    intervals: [],
  };
}
