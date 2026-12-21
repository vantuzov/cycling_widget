import { dashboard } from "./dashboard.js";
import { createErrorWidget, createWidget } from "./ui/overview.js";
import { createCheckin } from "./ui/checkin.js";
import { handleAction, activeScreen, loadState } from "./checkin.js";

export async function main() {
  try {
    // WidgetKit runs the action first and then requests a separate render.
    if (args.widgetAction?.id) {
      await handleAction(args.widgetAction.id);
      return;
    }
    let widget;
    try {
      const state = config.runsInWidget ? loadState() : null;
      const screen = activeScreen(state);
      if (screen && screen.page !== "plan") {
        widget = createCheckin(screen);
      } else {
        const data = await dashboard(state);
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
