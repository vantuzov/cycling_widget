import { getBlocksData } from "./blocks/client.js";
import { rememberDashboard } from "./checkin.js";
import { getDates, formatDate } from "./core/training.js";
import { CONFIG } from "./config.js";

const ttl = CONFIG.refreshMinutes * 60000;

function storage() {
  const fm = FileManager.local();
  const path = fm.joinPath(fm.cacheDirectory(), "cycling-summary-v5-" + encodeURIComponent(Script.name()) + ".json");
  return { fm, path };
}

function readCache(state, now) {
  if (!state || state.refresh || state.date !== formatDate(now)) return null;
  try {
    const { fm, path } = storage();
    if (!fm.fileExists(path)) return null;
    const item = JSON.parse(fm.readString(path));
    const age = now.getTime() - item.at;
    if (!(age >= 0 && age < ttl) || item.date !== state.date) return null;
    // The short-lived view state includes any writes made since this snapshot.
    const todayRides = item.rides.map(ride => {
      const saved = state.rides.find(r => r.id === ride.id);
      return saved ? { ...ride, srpe: saved.srpe } : ride;
    });
    return {
      ...getDates(now, CONFIG.daysAhead), ...item.summary,
      scores: state.scores, todayRides, refreshAt: item.at + ttl,
    };
  } catch {
    return null;
  }
}

function cacheSummary(data, now) {
  const { planned, completed, intervals, nextWorkout, chartError } = data;
  // Do not cache activity notes, the full profile or credentials.
  const rides = data.todayRides.map(({ id, name, start, srpe, durationMin, distanceKm, tss, avgWatts }) =>
    ({ id, name, start, srpe, durationMin, distanceKm, tss, avgWatts }));
  const { fm, path } = storage();
  fm.writeString(path, JSON.stringify({
    date: formatDate(data.today), at: now.getTime(), rides,
    summary: { planned, completed, intervals, nextWorkout, chartError },
  }));
}

export async function dashboard(state, now = new Date(), fetchData = getBlocksData) {
  const cached = readCache(state, now);
  if (cached) return cached;
  const data = await fetchData();
  try {
    cacheSummary(data, now);
  } catch {
    // iOS may evict or temporarily restrict the cache.
  }
  rememberDashboard(data);
  return data;
}
