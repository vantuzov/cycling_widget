
import { CONFIG } from "./config.js";

export function createWidget(events) {
  const widget = new ListWidget();

  widget.backgroundColor = new Color("#111318");
  widget.setPadding(16, 16, 16, 16);

  const header = widget.addText("CYCLING PLAN");
  header.font = Font.boldSystemFont(12);
  header.textColor = new Color("#8B9AAF");

  widget.addSpacer(12);

  const today = new Date();
  const todayString = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0")
  ].join("-");

  const upcoming = events.filter(event =>
    event.start_date_local.slice(0, 10) >= todayString
  ).slice(0, CONFIG.workoutsToShow);

  if (upcoming.length === 0) {
    const empty = widget.addText("Нет запланированных тренировок");
    empty.textColor = Color.white();
  }

  upcoming.forEach((event, index) => {
    const date = new Date(event.start_date_local);

    const dateText = widget.addText(
      date.toLocaleDateString("ru-RU", {
        day: "numeric",
        month: "short"
      }).toUpperCase()
    );

    dateText.font = Font.boldSystemFont(10);
    dateText.textColor = new Color("#8B9AAF");

    widget.addSpacer(2);

    const name = widget.addText(event.name || "Тренировка");
    name.font = Font.semiboldSystemFont(14);
    name.textColor = Color.white();
    name.lineLimit = 1;

    const duration = Math.round(
      (event.moving_time || 0) / 60
    );

    const info = widget.addText(
      duration > 0 ? `${duration} мин.` : "Велотренировка"
    );

    info.font = Font.systemFont(11);
    info.textColor = new Color("#A0A8B5");

    if (index !== upcoming.length - 1) {
      widget.addSpacer(10);
    }
  });

  widget.addSpacer();

  const footer = widget.addText("INTERVALS.ICU");
  footer.font = Font.systemFont(8);
  footer.textColor = new Color("#687386");

  widget.refreshAfterDate = new Date(
    Date.now() + CONFIG.refreshMinutes * 60 * 1000
  );

  return widget;
}
