import { getBlocksData } from "./blocks.js";
import { createErrorWidget, createWidget, createCheckin } from "./design.js";
import { handleAction, activeScreen, rememberDashboard } from "./checkin.js";

export async function main() {
  try {
    // WidgetKit runs the action first and then requests a separate render.
    if (args.widgetAction?.id) {
      await handleAction(args.widgetAction.id);
      return;
    }
    let widget;
    try {
      const screen = config.runsInWidget && activeScreen();
      if (screen && screen.page !== "plan") {
        widget = createCheckin(screen);
      } else {
        const data = await getBlocksData();
        if (config.runsInWidget) rememberDashboard(data);
        widget = createWidget(data, screen?.page === "plan");
      }
    } catch (error) {
      widget = createErrorWidget(error);
    }
    if (config.runsInWidget) Script.setWidget(widget);
    else await widget.presentLarge();
  } finally {
    Script.complete();
  }
}
