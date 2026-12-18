import { getBlocksData } from "./blocks.js";
import { createErrorWidget, createWidget } from "./design.js";

async function main() {
  let widget;
  try {
    widget = createWidget(await getBlocksData());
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
