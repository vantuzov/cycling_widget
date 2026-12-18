const SCRIPT_URL =
  "https://raw.githubusercontent.com/vantuzov/cycling_widget/main/scriptable.js";

const CACHE_MS = 30 * 60 * 1000;

async function widgetSource() {
  const fm = FileManager.local();
  const path = fm.joinPath(fm.cacheDirectory(), "cycling-widget-main-v5.js");
  const cached = fm.fileExists(path) ? fm.readString(path) : "";
  if (cached && (args.widgetAction?.id ||
      (config.runsInWidget && Date.now() - fm.modificationDate(path).getTime() < CACHE_MS))) {
    return cached;
  }
  try {
    const request = new Request(SCRIPT_URL);
    request.timeoutInterval = 20;
    const source = await request.loadString();
    const statusCode = request.response
      ? Number(request.response.statusCode)
      : NaN;

    if (Number.isFinite(statusCode) && statusCode !== 200) {
      throw new Error(`GitHub вернул HTTP ${statusCode}`);
    }
    if (!source.trim()) {
      throw new Error("GitHub вернул пустой скрипт");
    }
    if (!source.includes("Script.complete()")) {
      throw new Error("GitHub вернул содержимое, не похожее на скрипт виджета");
    }

    fm.writeString(path, source);
    return source;
  } catch (error) {
    if (cached && config.runsInWidget) return cached;
    throw error;
  }
}

async function run() {
  try {
    const source = await widgetSource();
    await eval(source);
  } catch (error) {
    const widget = new ListWidget();
    widget.backgroundColor = new Color("#111318");
    widget.setPadding(16, 16, 16, 16);

    const message = widget.addText("Не удалось загрузить виджет с GitHub");
    message.textColor = Color.white();

    const detail = widget.addText(String(error));
    detail.textColor = Color.gray();

    if (config.runsInWidget) {
      Script.setWidget(widget);
    } else {
      await widget.presentLarge();
    }

    Script.complete();
  }
}

await run();
