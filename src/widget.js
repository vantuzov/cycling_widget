import { getBlocksData } from "./blocks.js";
import { getWidgetData as getIntervalsData } from "./api.js";
import { createErrorWidget, createWidget } from "./design.js";

async function main() {
  let widget;
  try {
    const useIntervals = String(args.widgetParameter || "").trim().toLowerCase() === "intervals";
    const data = useIntervals ? await getIntervalsData() : await getBlocksData();
    widget = createWidget(data);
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
