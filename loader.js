const SCRIPT_URL =
  "https://raw.githubusercontent.com/vantuzov/cycling_widget/main/scriptable.js";

async function run() {
  try {
    const request = new Request(SCRIPT_URL);
    request.timeoutInterval = 20;
    const source = await request.loadString();

    if (request.response.statusCode !== 200) {
      throw new Error(`GitHub вернул HTTP ${request.response.statusCode}`);
    }
    if (!source.trim()) {
      throw new Error("GitHub вернул пустой скрипт");
    }

    eval(source);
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

run();
