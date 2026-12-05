import { getWorkouts } from "./api.js";
import { createWidget } from "./design.js";

async function main() {
  try {
    const events = await getWorkouts();
    const widget = createWidget(events);

    if (config.runsInWidget) {
      Script.setWidget(widget);
    } else {
      await widget.presentMedium();
    }
  } catch (error) {
    const widget = new ListWidget();
    widget.backgroundColor = new Color("#111318");

    const message = widget.addText("Не удалось загрузить тренировки");
    message.textColor = Color.white();

    const detail = widget.addText(String(error));
    detail.textColor = Color.gray();

    if (config.runsInWidget) {
      Script.setWidget(widget);
    } else {
      await widget.presentMedium();
    }
  }

  Script.complete();
}

main();