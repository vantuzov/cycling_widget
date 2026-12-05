
import { CONFIG } from "./config.js";

function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");

  return `${y}-${m}-${d}`;
}

export async function getWorkouts() {
  if (!Keychain.contains(CONFIG.keyName)) {
    throw new Error("API Key не найден в Keychain");
  }

  const key = Keychain.get(CONFIG.keyName);

  const start = new Date();
  const end = new Date();
  end.setDate(end.getDate() + CONFIG.daysAhead);

  const url = CONFIG.apiUrl
    + `?oldest=${formatDate(start)}`
    + `&newest=${formatDate(end)}`
    + "&category=WORKOUT";

  const request = new Request(url);

  request.headers = {
    Authorization: "Basic " +
      Data.fromString("API_KEY:" + key).toBase64String()
  };

  const events = await request.loadJSON();

  if (!Array.isArray(events)) {
    throw new Error("Ошибка получения тренировок");
  }

  return events.sort((a, b) =>
    new Date(a.start_date_local) -
    new Date(b.start_date_local)
  );
}
