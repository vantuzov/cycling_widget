import { getBlocksData, checkinClient } from "./blocks.js";
import { createErrorWidget, createWidget } from "./design.js";
import { runCheckin, notice } from "./checkin.js";

async function main() {
  const action = config.runsInApp && !config.runsInWidget ? args.queryParameters?.cyclingAction : null;
  try {
    if (action === "before" || action === "after") {
      try {
        await runCheckin(await checkinClient(), action);
      } catch (error) {
        await notice("Проверь чек-ин в BLOCKS", error.message || "Не удалось подтвердить сохранение.");
      }
      return;
    }
    let widget;
    try {
      widget = createWidget(await getBlocksData(), action === "plan");
    } catch (error) {
      widget = createErrorWidget(error);
    }
    if (config.runsInWidget) Script.setWidget(widget);
    else await widget.presentLarge();
  } finally {
    Script.complete();
  }
}

main();
