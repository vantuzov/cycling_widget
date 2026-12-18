import { getWidgetData } from "./api.js";
import { createErrorWidget, createWidget } from "./design.js";

async function main() {
  let widget;
  try {
    widget = createWidget(await getWidgetData());
  } catch (error) {
    widget = createErrorWidget(error);
  }

  if (config.runsInWidget) {
    Script.setWidget(widget);
  } else {
    await widget.presentLarge();
  }
  Script.complete();
}

main();
