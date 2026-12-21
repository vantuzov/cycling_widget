import { rating } from "../core/status.js";
import { C, label, row, tap } from "./common.js";
import { dailyFields, recoveryValues } from "../checkin.js";

function control(parent, title, id, width, height, selected, size = 15) {
  const box = row(parent);
  box.size = new Size(width, height);
  box.backgroundColor = new Color(selected ? C.accent : C.panel);
  box.cornerRadius = Math.min(12, height / 3);
  box.addSpacer();
  label(box, title, Font.boldSystemFont(size), selected ? C.background : C.text);
  box.addSpacer();
  if (id) tap(box, title, id);
}

export function createCheckin(state) {
  const widget = new ListWidget();
  widget.backgroundColor = new Color(C.background);
  widget.setPadding(13, 14, 13, 14);
  widget.refreshAfterDate = new Date(Date.now() + 10 * 60000);
  if (state.page === "before") {
    renderDaily(widget, state);
  } else {
    const top = row(widget);
    control(top, "‹ Назад", "home", 72, 29, false, 13);
    top.addSpacer();
    label(top, "ПОСЛЕ ПОЕЗДКИ", Font.boldSystemFont(11), C.secondary);
    const ride = state.rides[state.index];
    if (!ride) {
      widget.addSpacer();
      label(widget, "Сегодня пока нет поездок", Font.boldSystemFont(18));
      widget.addSpacer(6);
      label(widget, "Обнови после синхронизации с BLOCKS.", Font.mediumSystemFont(12), C.secondary);
      widget.addSpacer();
      control(row(widget), "Обновить", "refresh", 110, 36, true);
      return widget;
    }
    widget.addSpacer();
    label(widget, ride.name || "Велотренировка", Font.boldSystemFont(19));
    const meta = row(widget);
    label(meta, [ride.start, rating(ride) ? "RPE " + ride.srpe : "Сегодня"].filter(Boolean).join("  ·  "),
      Font.mediumSystemFont(13), C.secondary);
    if (state.rides.length > 1) {
      meta.addSpacer();
      control(meta, "Другая поездка ›", "next", 125, 29, false, 12);
    }
    widget.addSpacer();
    label(widget, "Насколько тяжело было?", Font.boldSystemFont(17));
    widget.addSpacer(4);
    label(widget, "RPE   ·   1 — легко, 10 — максимум", Font.mediumSystemFont(13), C.secondary);
    widget.addSpacer(12);
    for (const first of [1, 6]) {
      const numbers = row(widget);
      for (let n = first; n < first + 5; n++) {
        if (n !== first) numbers.addSpacer();
        const selected = rating(ride) === n;
        const key = row(numbers);
        key.size = new Size(49, 46);
        key.cornerRadius = 12;
        key.backgroundColor = new Color(rpePalette[n - 1]);
        if (selected) {
          key.borderWidth = 3;
          key.borderColor = new Color(C.accent);
        }
        key.addSpacer();
        label(key, String(n), Font.boldSystemFont(20), n <= 2 ? "#FFFFFF" : "#172229");
        key.addSpacer();
        tap(key, `RPE ${n}`, `rpe:${encodeURIComponent(ride.id)}:${n}`);
      }
      widget.addSpacer(7);
    }
    widget.addSpacer();
    label(widget, state.error || "Нажми число, чтобы сохранить в BLOCKS", Font.mediumSystemFont(12), C.secondary);
  }
  return widget;
}

// BLOCKS RPE colors, from easy to maximum effort.
const rpePalette = [
  "#7E8CB0", "#6E86C4", "#6FA97F", "#BAD5C9", "#DFDCBB",
  "#E2DCB7", "#E1CAB6", "#E0C2B4", "#DFBAB6", "#D1AFAF",
];
const choiceColors = ["#FF847D", "#FFB274", "#F5D17B", "#BBE77E", "#66DEC0"];
const questions = [
  "Как вы себя чувствуете сегодня?",
  "Сколько у вас энергии?",
  "Как вы спали?",
  "Как чувствуют себя мышцы?",
  "Какой у вас уровень стресса?",
  "Какое у вас настроение?",
];

function answerIndex(field, scores) {
  const value = scores[field];
  if (!Number.isFinite(value)) return -1;
  return field === "prs" ? Math.round(value * 4 / 10) : value - 1;
}

function renderReview(widget, state, small) {
  const top = row(widget);
  label(top, "Проверка ответов", Font.boldSystemFont(18));
  top.addSpacer();
  control(top, "Отмена", "home", 75, 29, false, 13);
  widget.addSpacer();
  dailyFields.forEach(([field, title, answers], i) => {
    const line = row(widget, small ? 30 : 34);
    const index = answerIndex(field, state.draft);
    label(line, i === 0 ? "Самочувствие" : title, Font.mediumSystemFont(14), C.secondary);
    line.addSpacer();
    label(line, (answers[index] || "Пропущено") + "  ›", Font.semiboldSystemFont(14),
      choiceColors[index] || C.secondary);
    tap(line, "Изменить ответ", "edit:" + field);
  });
  widget.addSpacer();
  if (state.error) {
    label(widget, state.error, Font.mediumSystemFont(12), choiceColors[0]);
    widget.addSpacer(4);
  }
  const changed = dailyFields.some(([field]) => state.draft[field] !== state.scores[field]);
  const bottom = row(widget);
  control(bottom, "‹ Назад", "back", 85, 34, false, 14);
  bottom.addSpacer();
  control(bottom, changed ? "Сохранить" : "Готово", changed ? "submit" : "home", 149, 34, true, 15);
}

function renderDaily(widget, state) {
  const screen = Device.screenSize();
  const small = Math.min(screen.width, screen.height) <= 375;
  const step = state.step ?? 0;
  if (step === dailyFields.length) return renderReview(widget, state, small);
  const [field, title, labels] = dailyFields[step];
  const top = row(widget);
  control(top, "‹ Назад", step ? "back" : "home", 76, 29, false, 13);
  top.addSpacer();
  label(top, `До старта   ${step + 1}/${dailyFields.length}`, Font.semiboldSystemFont(13), C.accent);
  top.addSpacer();
  control(top, "Закрыть", "home", 76, 29, false, 13);
  widget.addSpacer(9);
  const steps = row(widget);
  dailyFields.forEach(([key], i) => {
    if (i) steps.addSpacer();
    const segment = steps.addStack();
    segment.size = new Size(small ? 41 : 45, 3);
    segment.cornerRadius = 1.5;
    segment.backgroundColor = new Color(i === step ? C.accent :
      Number.isFinite(state.draft[key]) ? "#739856" : C.line);
  });
  widget.addSpacer();
  const question = label(widget, questions[step], Font.boldSystemFont(small ? 17 : 18));
  question.lineLimit = 2;
  widget.addSpacer();
  const current = answerIndex(field, state.draft);
  labels.forEach((text, i) => {
    if (i) widget.addSpacer(5);
    const selected = current === i;
    const option = row(widget, small ? 33 : 37);
    option.backgroundColor = new Color(selected ? choiceColors[i] : C.panel);
    option.cornerRadius = 11;
    option.addSpacer(13);
    const dot = option.addStack();
    dot.size = new Size(9, 9);
    dot.cornerRadius = 4.5;
    dot.backgroundColor = new Color(selected ? C.background : choiceColors[i]);
    option.addSpacer(10);
    label(option, text, Font.semiboldSystemFont(15), selected ? C.background : C.text);
    option.addSpacer();
    label(option, selected ? "✓" : "›", Font.boldSystemFont(17), selected ? C.background : C.secondary);
    option.addSpacer(14);
    const n = field === "prs" ? recoveryValues[i] : i + 1;
    tap(option, title + " — " + text, `pick:${field}:${n}`);
  });
  widget.addSpacer();
  const skip = row(widget, 24);
  skip.addSpacer();
  label(skip, current < 0 ? "Пропустить" : "Оставить ответ", Font.mediumSystemFont(13), C.secondary);
  skip.addSpacer();
  tap(skip, "Перейти дальше", "skip:" + field);
}
