import { getWidgetData } from "./api.js";
import { createWidget } from "./design.js";

async function main() {
  try {
    const data = await getWidgetData();
    const widget = createWidget(data);

    if (config.runsInWidget) {
      Script.setWidget(widget);
    } else {
      await widget.presentLarge();
    }
  } catch (error) {
    const widget = new ListWidget();
    widget.backgroundColor = new Color("#111318");
    widget.setPadding(16, 16, 16, 16);

    const message = widget.addText("Не удалось загрузить данные");
    message.textColor = Color.white();

    const detail = widget.addText(String(error));
    detail.textColor = Color.gray();

    if (config.runsInWidget) {
      Script.setWidget(widget);
    } else {
      await widget.presentLarge();
    }
  }

  Script.complete();
}

main();