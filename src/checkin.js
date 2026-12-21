import { checkinClient } from "./blocks/client.js";
import { formatDate } from "./core/training.js";

// BLOCKS exposes PRS as 0–10. Approximate the five labels at equal intervals.
export const recoveryValues = [0, 3, 5, 8, 10];
export const dailyFields = [
  ["prs", "Как вы себя чувствуете сегодня?", ["Ужасно", "Плохо", "Нормально", "Хорошо", "Супер"]],
  ["fatigue", "Энергия", ["Нет сил", "Мало сил", "Нормально", "Хорошо", "Полно сил"]],
  ["sleep_quality", "Сон", ["Ужасно", "Плохо", "Нормально", "Хорошо", "Отлично"]],
  ["soreness", "Мышцы", ["Сильно болят", "Болят", "Забиты", "Нормально", "Свежие"]],
  ["stress", "Стресс", ["Зашкаливает", "Сильный", "Умеренный", "Небольшой", "Нет"]],
  ["mood", "Настроение", ["Плохое", "Вялое", "Нормальное", "Хорошее", "Отличное"]],
];

const key = () => "cycling.checkin." + Script.name();
export function loadState() {
  try {
    const state = JSON.parse(Keychain.get(key()));
    if (state.date === formatDate(new Date())) return state;
  } catch {
    // First launch or a previous version's state.
  }
  return null;
}

function save(state) {
  state.updated = Date.now();
  Keychain.set(key(), JSON.stringify(state));
}

export function rememberDashboard(data) {
  const snapshot = {
    date: formatDate(data.today), scores: data.scores,
    rides: data.todayRides.map(({ id, name, start, srpe }) => ({ id, name, start, srpe })),
  };
  save(snapshot);
}

export function activeScreen(state = loadState()) {
  if (!state?.page || Date.now() - state.updated > 10 * 60000) return null;
  return state;
}

export async function handleAction(id, client = checkinClient) {
  const state = loadState();
  if (!state) return;
  const [action, field, raw] = id.split(":");
  if (id === "home" || id === "refresh") {
    save({ date: state.date, scores: state.scores, rides: state.rides, refresh: id === "refresh" });
    return;
  }
  if (["before", "after", "plan"].includes(action)) {
    save({ date: state.date, scores: state.scores, rides: state.rides,
      page: action, draft: { ...state.scores }, step: 0, index: 0 });
    return;
  }
  if (!activeScreen(state)) return;
  delete state.error;
  const n = Number(raw);
  if (state.page === "before") {
    const step = state.step ?? 0;
    const review = dailyFields.length;
    if (action === "edit" && step === review) {
      const index = dailyFields.findIndex(([key]) => key === field);
      if (index < 0) return;
      state.step = index;
      state.editing = true;
      save(state);
      return;
    }
    if (id === "back") {
      state.step = state.editing ? review : Math.max(0, step - 1);
      state.editing = false;
      save(state);
      return;
    }
    if (action === "pick" || action === "skip") {
      // Ignore a second tap on the previous question while iOS is reloading.
      if (dailyFields[step]?.[0] !== field) return;
      if (action === "pick") {
        const valid = field === "prs" ? recoveryValues.includes(n) : n >= 1 && n <= 5;
        if (!valid || !Number.isInteger(n)) return;
        state.draft[field] = n;
      }
      state.step = state.editing ? review : step + 1;
      state.editing = false;
      save(state);
      return;
    }
  }
  if (state.page === "after" && action === "next" && state.rides.length) {
    state.index = (state.index + 1) % state.rides.length;
    save(state);
    return;
  }

  let name, params;
  if (state.page === "before" && state.step === dailyFields.length && id === "submit") {
    const changes = Object.entries(state.draft).filter(([k, v]) => state.scores[k] !== v);
    if (!changes.length) return;
    name = "log_readiness";
    params = { items: [{ date: state.date, ...Object.fromEntries(changes) }] };
  } else if (state.page === "after" && action === "rpe" && Number.isInteger(n) && n >= 1 && n <= 10) {
    const ride = state.rides[state.index];
    if (!ride?.id || field !== encodeURIComponent(ride.id)) return;
    name = "log_session_rpe";
    params = { activity_id: ride.id, srpe: n };
  } else return;

  try {
    const call = await client();
    await call(name, params);
    if (name === "log_readiness") state.scores = state.draft;
    else state.rides[state.index].srpe = n;
    delete state.page;
  } catch {
    state.error = "Нет подтверждения от BLOCKS";
  }
  save(state);
}
