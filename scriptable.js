(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // src/config.js
  var CONFIG;
  var init_config = __esm({
    "src/config.js"() {
      CONFIG = {
        apiUrl: "https://intervals.icu/api/v1/athlete/0/events",
        daysAhead: 14,
        refreshMinutes: 30,
        workoutsToShow: 4,
        keyName: "intervals_api_key"
      };
    }
  });

  // src/api.js
  function formatDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  async function getWorkouts() {
    if (!Keychain.contains(CONFIG.keyName)) {
      throw new Error("API Key \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D \u0432 Keychain");
    }
    const key = Keychain.get(CONFIG.keyName);
    const start = /* @__PURE__ */ new Date();
    const end = /* @__PURE__ */ new Date();
    end.setDate(end.getDate() + CONFIG.daysAhead);
    const url = CONFIG.apiUrl + `?oldest=${formatDate(start)}&newest=${formatDate(end)}&category=WORKOUT`;
    const request = new Request(url);
    request.headers = {
      Authorization: "Basic " + Data.fromString("API_KEY:" + key).toBase64String()
    };
    const events = await request.loadJSON();
    if (!Array.isArray(events)) {
      throw new Error("\u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u043E\u043B\u0443\u0447\u0435\u043D\u0438\u044F \u0442\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043E\u043A");
    }
    return events.sort(
      (a, b) => new Date(a.start_date_local) - new Date(b.start_date_local)
    );
  }
  var init_api = __esm({
    "src/api.js"() {
      init_config();
    }
  });

  // src/design.js
  function createWidget(events) {
    const widget = new ListWidget();
    widget.backgroundColor = new Color("#111318");
    widget.setPadding(16, 16, 16, 16);
    const header = widget.addText("CYCLING PLAN");
    header.font = Font.boldSystemFont(12);
    header.textColor = new Color("#8B9AAF");
    widget.addSpacer(12);
    const today = /* @__PURE__ */ new Date();
    const todayString = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, "0"),
      String(today.getDate()).padStart(2, "0")
    ].join("-");
    const upcoming = events.filter(
      (event) => event.start_date_local.slice(0, 10) >= todayString
    ).slice(0, CONFIG.workoutsToShow);
    if (upcoming.length === 0) {
      const empty = widget.addText("\u041D\u0435\u0442 \u0437\u0430\u043F\u043B\u0430\u043D\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0445 \u0442\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043E\u043A");
      empty.textColor = Color.white();
    }
    upcoming.forEach((event, index) => {
      const date = new Date(event.start_date_local);
      const dateText = widget.addText(
        date.toLocaleDateString("ru-RU", {
          day: "numeric",
          month: "short"
        }).toUpperCase()
      );
      dateText.font = Font.boldSystemFont(10);
      dateText.textColor = new Color("#8B9AAF");
      widget.addSpacer(2);
      const name = widget.addText(event.name || "\u0422\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043A\u0430");
      name.font = Font.semiboldSystemFont(14);
      name.textColor = Color.white();
      name.lineLimit = 1;
      const duration = Math.round(
        (event.moving_time || 0) / 60
      );
      const info = widget.addText(
        duration > 0 ? `${duration} \u043C\u0438\u043D.` : "\u0412\u0435\u043B\u043E\u0442\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043A\u0430"
      );
      info.font = Font.systemFont(11);
      info.textColor = new Color("#A0A8B5");
      if (index !== upcoming.length - 1) {
        widget.addSpacer(10);
      }
    });
    widget.addSpacer();
    const footer = widget.addText("INTERVALS.ICU");
    footer.font = Font.systemFont(8);
    footer.textColor = new Color("#687386");
    widget.refreshAfterDate = new Date(
      Date.now() + CONFIG.refreshMinutes * 60 * 1e3
    );
    return widget;
  }
  var init_design = __esm({
    "src/design.js"() {
      init_config();
    }
  });

  // src/widget.js
  var require_widget = __commonJS({
    "src/widget.js"() {
      init_api();
      init_design();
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
          const message = widget.addText("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0442\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043A\u0438");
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
    }
  });
  require_widget();
})();
