import { CONFIG } from "./config.js";
import { connect, TokenError } from "./mcp.js";
import { formatDate, getDates, summarize, workoutIntervals } from "./training.js";

const KEY = "blocks_mcp_token";

function scaled(value, factor) {
  return Number.isFinite(value) ? Math.round(value * factor) : null;
}

function ride(item, date) {
  return {
    id: item.iid ?? item.id,
    type: "Ride",
    name: item.title || item.name,
    start_date_local: date,
    moving_time: scaled(item.durationMin, 60),
    icu_training_load: item.tss,
    distance: scaled(item.distanceKm, 1000),
    total_elevation_gain: item.elevationM,
  };
}

function normalized(text) {
  return String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
}

// The calendar and activity list do not always have a shared workout ID.
// Prefer a link, then a confirmed plan title. A ride alone is not proof.
async function pairToday(call, events, rides, today) {
  const available = events.filter(e => e.start_date_local.startsWith(today) && !e.paired_activity_id);
  for (const activity of rides) {
    if (!available.length) break;
    if (activity.date !== today) continue;
    const matches = title => available.filter(e => e.name && normalized(e.name) === normalized(title));
    let match = available.find(e => e.id && e.id === activity.iid);
    if (!match) {
      let candidates = matches(activity.name);
      if (candidates.length !== 1 && activity.id) {
        const detail = await call("get_activity", { id: activity.id }).catch(() => null);
        candidates = matches(detail?.plan_check?.planned);
      }
      if (candidates.length === 1) match = candidates[0];
    }
    if (match) {
      match.paired_activity_id = activity.id || true;
      available.splice(available.indexOf(match), 1);
    }
  }
}

function toSteps(blocks, target, depth = 0) {
  if (!Array.isArray(blocks) || depth > 12) return [];
  return blocks.filter(Boolean).map(block => {
    const mode = block.target || target;
    if (Array.isArray(block.children)) {
      return { reps: block.reps, steps: toSteps(block.children, mode, depth + 1) };
    }
    const step = { duration: block.dur };
    if (mode && mode !== "power") return step;
    if (Number.isFinite(block.power)) {
      step.power = { value: block.power, units: "%ftp" };
    }
    return step;
  });
}

async function addChart(call, data) {
  const workout = data.nextWorkout;
  if (!workout?.id) return;
  const [detail, profile] = await Promise.all([
    call("get_plan_workout", { date: workout.start_date_local.slice(0, 10), iid: workout.id }),
    call("get_athlete_profile").catch(() => null),
  ]);
  const steps = toSteps(detail.blocks, detail.target);
  const ftp = profile?.effective?.ftp;
  data.intervals = workoutIntervals({ steps, ftp });
  if (!workout.moving_time && data.intervals.length) {
    workout.moving_time = data.intervals.reduce((sum, item) => sum + item.duration, 0);
  }
}

export async function readBlocks(call, now = new Date()) {
  const dates = getDates(now, CONFIG.daysAhead);
  const today = formatDate(dates.today);
  const from = formatDate(dates.weekStart);
  const endDate = formatDate(new Date(Math.max(dates.weekEnd, dates.horizon)));
  const [plan, log] = await Promise.all([
    call("get_plan", { startDate: from, endDate }),
    call("list_activities", { from, to: today, limit: 100 }),
  ]);
  if (!Array.isArray(plan.days) || !Array.isArray(log.activities)) {
    throw new Error("Не удалось прочитать план или список поездок BLOCKS.");
  }

  const events = [];
  for (const day of plan.days) {
    for (const workout of day.workouts || []) {
      if (workout.sport !== "cycling") continue;
      const time = /^\d{2}:\d{2}$/.test(workout.time) ? "T" + workout.time : "";
      const event = ride(workout, day.date + time);
      if (workout.done === true || workout.completed === true) event.paired_activity_id = true;
      events.push(event);
    }
  }
  const rides = log.activities.filter(item => item.sport === "cycling");
  await pairToday(call, events, rides, today);
  const data = summarize(dates, events, rides.map(item => ride(item, item.date)));
  data.source = "BLOCKS";
  try {
    await addChart(call, data);
  } catch (error) {
    if (error instanceof TokenError) throw error;
    data.chartError = "Не удалось загрузить интервалы BLOCKS";
  }
  return data;
}

async function enterToken(replace) {
  const alert = new Alert();
  alert.title = "Подключить BLOCKS";
  alert.message = (replace ? "Проверь или замени токен. " : "") +
    "Вставь MCP-токен из BLOCKS. После проверки он сохранится в Keychain.";
  alert.addSecureTextField("MCP-токен", "");
  alert.addAction("Подключить");
  alert.addCancelAction("Отмена");
  if (await alert.presentAlert() < 0) return null;
  const token = alert.textFieldValue(0).trim().replace(/^Bearer\s+/i, "");
  if (!token || /\s/.test(token)) throw new Error("Вставь только токен BLOCKS без пробелов.");
  return token;
}

export async function getBlocksData() {
  const stored = Keychain.contains(KEY) ? Keychain.get(KEY).trim() : "";
  if (stored) {
    try {
      return await readBlocks(await connect(stored));
    } catch (error) {
      if (!(error instanceof TokenError) || !config.runsInApp) throw error;
    }
  }
  if (!config.runsInApp) {
    throw new Error("Запусти скрипт в Scriptable и введи токен BLOCKS.");
  }
  const token = await enterToken(Boolean(stored));
  if (!token) throw new Error("Подключение BLOCKS отменено.");
  const data = await readBlocks(await connect(token));
  Keychain.set(KEY, token);
  return data;
}
