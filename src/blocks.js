import { readinessScores, ridesOn, zoneColors } from "./status.js";
import { CONFIG } from "./config.js";
import { connect, TokenError } from "./mcp.js";
import { formatDate, getDates, summarize, workoutIntervals } from "./training.js";

const KEY = "blocks_mcp_token";

function scaled(value, factor) {
  return Number.isFinite(value) ? Math.round(value * factor) : null;
}

// BLOCKS can append recovery instructions. Only use the whole-session amount.
function sessionCarbs(fuel) {
  if (typeof fuel !== "string") return null;
  const match = fuel.trim().match(
    /^(\d+(?:[.,]\d+)?)\s*g\s+carbohydrates?\s+(?:over|during|for)\s+the\s+session\b/i
  );
  return match ? Number(match[1].replace(",", ".")) : null;
}

function ride(item, date) {
  return {
    id: item.iid ?? item.id,
    date,
    time: item.time,
    done: item.done === true || item.completed === true,
    name: item.title || item.name,
    duration: scaled(item.durationMin, 60),
    tss: item.tss,
    carbsGrams: sessionCarbs(item.fuel),
    distance: scaled(item.distanceKm, 1000),
    elevation: item.elevationM,
  };
}

function normalized(text) {
  return String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
}

// The calendar and activity list do not always have a shared workout ID.
// Prefer a link, then a confirmed plan title. A ride alone is not proof.
async function pairToday(call, events, rides, today) {
  const available = events.filter(e => e.date === today && !e.done);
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
      match.done = true;
      available.splice(available.indexOf(match), 1);
    }
  }
}

async function loadWorkoutDetails(call, data) {
  const workout = data.nextWorkout;
  if (!workout?.id) return;
  const [detail, profile] = await Promise.all([
    call("get_plan_workout", { date: workout.date, iid: workout.id }),
    call("get_athlete_profile").catch(() => null),
  ]);
  workout.carbsGrams = sessionCarbs(detail.fuel) ?? workout.carbsGrams;
  data.intervals = workoutIntervals(detail, profile?.effective?.ftp, zoneColors(profile));
  if (!workout.duration && data.intervals.length) {
    workout.duration = data.intervals.reduce((sum, item) => sum + item.duration, 0);
  }
}

export async function readBlocks(call, now = new Date()) {
  const dates = getDates(now, CONFIG.daysAhead);
  const today = formatDate(dates.today);
  const from = formatDate(dates.weekStart);
  const endDate = formatDate(new Date(Math.max(dates.weekEnd, dates.horizon)));
  const [plan, log, readiness] = await Promise.all([
    call("get_plan", { startDate: from, endDate }),
    call("list_activities", { from, to: today, limit: 100 }),
    call("get_readiness_today", { date: today }).catch(() => null),
  ]);
  if (!Array.isArray(plan.days) || !Array.isArray(log.activities)) {
    throw new Error("Не удалось прочитать план или список поездок BLOCKS.");
  }

  const events = [];
  for (const day of plan.days) {
    for (const workout of day.workouts || []) {
      if (workout.sport !== "cycling") continue;
      events.push(ride(workout, day.date));
    }
  }
  const rides = log.activities.filter(item => item.sport === "cycling");
  await pairToday(call, events, rides, today);
  const data = summarize(dates, events, rides.map(item => ride(item, item.date)));
  data.scores = readinessScores(readiness?.entry);
  data.todayRides = ridesOn(rides, today);
  try {
    await loadWorkoutDetails(call, data);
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

export async function checkinClient() {
  if (!config.runsInApp || !Keychain.contains(KEY)) {
    throw new Error("Сначала запусти скрипт вручную в Scriptable для подключения BLOCKS.");
  }
  return connect(Keychain.get(KEY).trim());
}
