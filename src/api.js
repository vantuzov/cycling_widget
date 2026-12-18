import { CONFIG } from "./config.js";
import { formatDate, getDates, summarize, workoutIntervals } from "./training.js";

async function loadJSON(url, key) {
  const request = new Request(url);
  request.timeoutInterval = 10;
  request.headers = {
    Authorization: "Basic " + Data.fromString("API_KEY:" + key).toBase64String(),
  };

  let data;
  try {
    data = await request.loadJSON();
  } catch {
    // Even error responses without a JSON body may have a useful HTTP status.
  }
  const status = request.response?.statusCode;
  if (status === 401 || status === 403) {
    throw new Error("Проверь ключ Intervals.icu и права на чтение календаря и поездок.");
  }
  if (status && status !== 200) {
    throw new Error(`Intervals.icu вернул ошибку HTTP ${status}.`);
  }
  if (!data) throw new Error("Проверь подключение к интернету и доступность Intervals.icu.");
  return data;
}

export async function getWidgetData() {
  const key = Keychain.contains(CONFIG.keyName) && Keychain.get(CONFIG.keyName).trim();
  if (!key) throw new Error(`В Keychain нет ключа ${CONFIG.keyName}.`);

  const dates = getDates(new Date(), CONFIG.daysAhead);
  const oldest = formatDate(dates.weekStart);
  const newest = formatDate(new Date(Math.max(dates.weekEnd, dates.horizon)));
  const [events, activities] = await Promise.all([
    loadJSON(
      `${CONFIG.apiUrl}/events?oldest=${oldest}&newest=${newest}&category=WORKOUT&resolve=true`,
      key
    ),
    loadJSON(
      `${CONFIG.apiUrl}/activities?oldest=${oldest}&newest=${formatDate(dates.today)}`,
      key
    ),
  ]);
  if (!Array.isArray(events) || !Array.isArray(activities)) {
    throw new Error("Не удалось прочитать план или список поездок Intervals.icu.");
  }

  const data = summarize(dates, events, activities);
  // Only older/unresolved workouts need an extra athlete request.
  if (data.intervals.some(step => step.needsFtp)) {
    const athlete = await loadJSON(CONFIG.apiUrl, key).catch(() => null);
    const type = data.nextWorkout.type;
    const settings = Array.isArray(athlete?.sportSettings) ? athlete.sportSettings : [];
    const sport = settings.find(s => s.types?.includes(type))
      || settings.find(s => s.types?.includes("Ride"));
    const indoor = type === "VirtualRide" && sport?.indoor_ftp;
    const ftp = indoor || sport?.ftp || athlete?.icu_ftp;
    if (ftp > 0) data.intervals = workoutIntervals(data.nextWorkout.workout_doc, ftp);
  }
  return data;
}
