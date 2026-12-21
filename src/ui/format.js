import { formatDate, shiftDate } from "../core/training.js";

const months = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

export function shortDate(date) {
  return `${date.getDate()} ${months[date.getMonth()]}`;
}

export function weekRange(start, end) {
  const first = start.getMonth() === end.getMonth() ? start.getDate() : shortDate(start);
  return `${first}–${shortDate(end)}`;
}

export function workoutDay(date, today) {
  const day = date.slice(0, 10);
  if (day === formatDate(today)) return "Сегодня";
  if (day === formatDate(shiftDate(today, 1))) return "Завтра";
  const [y, m, d] = day.split("-").map(Number);
  const local = new Date(y, m - 1, d);
  const weekday = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"][local.getDay()];
  return `${weekday}, ${shortDate(local)}`;
}

export function formatValue(value, type) {
  if (!Number.isFinite(value)) return "—";
  if (type === "time") {
    const total = Math.round(value / 60);
    const h = Math.floor(total / 60);
    const m = total % 60;
    if (!h) return `${m} мин`;
    return m ? `${h} ч ${m} мин` : `${h} ч`;
  }
  if (type === "distance") return `${String(Math.round(value / 100) / 10).replace(".", ",")} км`;
  if (type === "elevation") return `${Math.round(value)} м`;
  return String(Math.round(value));
}
