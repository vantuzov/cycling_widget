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

  // src/status.js
  function readinessScores(entry) {
    const values = {
      sleep_quality: entry?.sleepQuality ?? entry?.sleep_quality,
      fatigue: entry?.energy ?? entry?.fatigue,
      soreness: entry?.soreness,
      stress: entry?.stress,
      mood: entry?.mood,
      prs: entry?.prs
    };
    return Object.fromEntries(Object.entries(values).filter(([key, n]) => Number.isInteger(n) && (key === "prs" ? n >= 0 && n <= 10 : n >= 1 && n <= 5)));
  }
  function ridesOn(activities, date) {
    return activities.filter((a) => a.sport === "cycling" && a.date === date && a.id).sort((a, b) => (b.start || "").localeCompare(a.start || ""));
  }
  function rating(ride2) {
    const value = ride2?.srpe;
    return Number.isFinite(value) && value >= 1 && value <= 10 ? value : null;
  }
  function zoneColors(profile) {
    const zones = profile?.zones;
    const bounds = profile?.effective?.cycling?.zoneBounds ?? keys.slice(0, -1).map((k) => zones?.[k]?.hi);
    if (!Array.isArray(bounds) || bounds.length !== 5 || !bounds.every((x, i) => Number.isFinite(x) && x > (bounds[i - 1] ?? 0))) return [];
    return keys.map((key, index) => {
      const color = zones?.[key]?.vivid;
      return {
        upper: bounds[index] ?? Infinity,
        color: /^#[0-9a-f]{6}$/i.test(color) ? color : palette[index]
      };
    });
  }
  var keys, palette;
  var init_status = __esm({
    "src/status.js"() {
      keys = ["recovery", "endurance", "tempo", "threshold", "vo2", "sprint"];
      palette = ["#5C8AE6", "#1FA378", "#F0BE1A", "#F47216", "#E95353", "#BA89FF"];
    }
  });

  // src/config.js
  var CONFIG;
  var init_config = __esm({
    "src/config.js"() {
      CONFIG = {
        daysAhead: 14,
        refreshMinutes: 30
      };
    }
  });

  // src/mcp.js
  function parseJSON(text) {
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }
  function readReply(body, id) {
    const text = body.trim();
    const direct = parseJSON(text);
    const messages = direct ? [direct] : text.split(/\r?\n\r?\n/).map((event) => {
      const data = event.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart());
      return parseJSON(data.join("\n"));
    });
    const reply = messages.find((message) => message?.id === id);
    if (reply?.error) {
      throw new Error(`\u041E\u0448\u0438\u0431\u043A\u0430 MCP \u0432 BLOCKS (\u043A\u043E\u0434 ${Number(reply.error.code)}).`);
    }
    if (!reply?.result) throw new Error("BLOCKS \u0432\u0435\u0440\u043D\u0443\u043B \u043D\u0435\u043F\u043E\u043B\u043D\u044B\u0439 \u043E\u0442\u0432\u0435\u0442 MCP.");
    return reply.result;
  }
  function readTool(result, name) {
    if (result.isError) throw new Error(`BLOCKS \u043D\u0435 \u0441\u043C\u043E\u0433 \u0432\u044B\u043F\u043E\u043B\u043D\u0438\u0442\u044C ${name}.`);
    const data = result.structuredContent ?? result.content?.filter((item) => item.type === "text").map((item) => parseJSON(item.text)).find((item) => item && typeof item === "object");
    if (["log_readiness", "log_session_rpe", "set_activity_notes"].includes(name)) {
      if (data?.error || data?.ok === false || data?.success === false) {
        throw new Error(`BLOCKS \u043E\u0442\u043A\u043B\u043E\u043D\u0438\u043B \u0437\u0430\u043F\u0440\u043E\u0441 ${name}.`);
      }
      if (!data && result.content?.some((item) => item.type === "text" && item.text)) return {};
    }
    if (!data) throw new Error(`\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u043E\u0442\u0432\u0435\u0442 BLOCKS (${name}).`);
    return data;
  }
  async function connect(token) {
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json"
    };
    let sequence = 0;
    async function send(method, params, notify = false) {
      const id = notify ? void 0 : ++sequence;
      const request = new Request(ENDPOINT);
      request.method = "POST";
      request.timeoutInterval = 8;
      request.onRedirect = () => null;
      request.headers = { ...headers };
      request.body = JSON.stringify({ jsonrpc: "2.0", id, method, params });
      let text;
      try {
        text = await request.loadString();
      } catch {
      }
      const status = request.response?.statusCode;
      if (status === 401 || status === 403) throw new TokenError();
      if (status === 429) throw new Error("\u0421\u043B\u0438\u0448\u043A\u043E\u043C \u043C\u043D\u043E\u0433\u043E \u0437\u0430\u043F\u0440\u043E\u0441\u043E\u0432 \u043A BLOCKS. \u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439 \u043F\u043E\u0437\u0436\u0435.");
      if (status && (status < 200 || status >= 300)) {
        throw new Error(`BLOCKS \u0432\u0435\u0440\u043D\u0443\u043B \u043E\u0448\u0438\u0431\u043A\u0443 HTTP ${status}.`);
      }
      if (notify && status >= 200 && status < 300) return;
      if (!text) throw new Error("\u041D\u0435\u0442 \u043E\u0442\u0432\u0435\u0442\u0430 \u043E\u0442 BLOCKS. \u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u043A \u0438\u043D\u0442\u0435\u0440\u043D\u0435\u0442\u0443.");
      if (method === "initialize") {
        const responseHeaders = request.response?.headers || {};
        const key = Object.keys(responseHeaders).find((k) => k.toLowerCase() === "mcp-session-id");
        if (key) headers["Mcp-Session-Id"] = responseHeaders[key];
      }
      return readReply(text, id);
    }
    const result = await send("initialize", {
      protocolVersion: VERSIONS[0],
      clientInfo: { name: "cycling-widget", version: "1.0.0" },
      capabilities: {}
    });
    if (!VERSIONS.includes(result.protocolVersion)) {
      throw new Error("\u0412\u0435\u0440\u0441\u0438\u044F MCP \u0432 BLOCKS \u043D\u0435 \u043F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u0442\u0441\u044F \u0432\u0438\u0434\u0436\u0435\u0442\u043E\u043C.");
    }
    headers["MCP-Protocol-Version"] = result.protocolVersion;
    await send("notifications/initialized", {}, true);
    return async (name, args2 = {}) => {
      const response = await send("tools/call", { name, arguments: args2 });
      return readTool(response, name);
    };
  }
  var ENDPOINT, VERSIONS, TokenError;
  var init_mcp = __esm({
    "src/mcp.js"() {
      ENDPOINT = "https://blocks.zone/api/mcp";
      VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];
      TokenError = class extends Error {
        constructor() {
          super("BLOCKS \u043D\u0435 \u043F\u0440\u0438\u043D\u044F\u043B \u0442\u043E\u043A\u0435\u043D. \u0417\u0430\u043F\u0443\u0441\u0442\u0438 \u0441\u043A\u0440\u0438\u043F\u0442 \u0432\u0440\u0443\u0447\u043D\u0443\u044E \u0432 Scriptable, \u0447\u0442\u043E\u0431\u044B \u0437\u0430\u043C\u0435\u043D\u0438\u0442\u044C \u0435\u0433\u043E.");
        }
      };
    }
  });

  // src/training.js
  function formatDate(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }
  function shiftDate(date, days) {
    const shifted = new Date(date);
    shifted.setDate(date.getDate() + days);
    return shifted;
  }
  function getDates(now, daysAhead) {
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const weekStart = shiftDate(today, -((today.getDay() + 6) % 7));
    return {
      today,
      weekStart,
      weekEnd: shiftDate(weekStart, 6),
      horizon: shiftDate(today, daysAhead)
    };
  }
  function sum(items, read) {
    let total = null;
    for (const item of items) {
      const value = read(item);
      if (Number.isFinite(value) && value >= 0) total = (total ?? 0) + value;
    }
    return total;
  }
  function workoutIntervals({ blocks, target }, ftp, zones = []) {
    const intervals = [];
    const hasFtp = Number.isFinite(ftp) && ftp > 0;
    let budget = 4096;
    function visit(items, mode, depth) {
      if (!Array.isArray(items) || depth > 12) return;
      for (const block of items) {
        if (--budget < 0) break;
        if (!block) continue;
        const goal = block.target || mode;
        if (Array.isArray(block.children)) {
          if (!block.children.length || depth === 12) continue;
          const reps = Math.max(1, Math.floor(block.reps) || 1);
          for (let i = 0; i < reps && budget > 0; i++) {
            visit(block.children, goal, depth + 1);
          }
          continue;
        }
        if (!Number.isFinite(block.dur) || block.dur <= 0) continue;
        const power = (!goal || goal === "power") && Number.isFinite(block.power) && block.power >= 0;
        const watts = power && hasFtp ? block.power * ftp / 100 : null;
        intervals.push({
          color: power ? zones.find((zone) => block.power <= zone.upper)?.color : void 0,
          duration: block.dur,
          startWatts: watts,
          endWatts: watts,
          needsFtp: power && !hasFtp
        });
      }
    }
    visit(blocks, target, 0);
    return intervals;
  }
  function totals(items, planned) {
    const metric = (key) => !planned && !items.length ? 0 : sum(items, (item) => item[key]);
    return {
      time: metric("duration"),
      load: metric("tss"),
      distance: metric("distance"),
      elevation: metric("elevation")
    };
  }
  function summarize(dates, events, rides) {
    const start = formatDate(dates.weekStart);
    const end = formatDate(dates.weekEnd);
    const today = formatDate(dates.today);
    const horizon = formatDate(dates.horizon);
    const next = events.filter((e) => !e.done && e.date >= today && e.date <= horizon).sort((a, b) => a.date.localeCompare(b.date) || (a.time || "").localeCompare(b.time || ""))[0];
    return {
      ...dates,
      planned: totals(events.filter((e) => e.date >= start && e.date <= end), true),
      completed: totals(rides.filter((r) => r.date >= start && r.date <= today), false),
      nextWorkout: next || null,
      intervals: []
    };
  }
  var init_training = __esm({
    "src/training.js"() {
    }
  });

  // src/blocks.js
  function scaled(value, factor) {
    return Number.isFinite(value) ? Math.round(value * factor) : null;
  }
  function sessionCarbs(fuel) {
    if (typeof fuel !== "string") return null;
    const match = fuel.trim().match(
      /^(\d+(?:[.,]\d+)?)\s*g\s+carbohydrates?\s+(?:over|during|for)\s+the\s+session\b/i
    );
    return match ? Number(match[1].replace(",", ".")) : null;
  }
  function ride(item, date) {
    return {
      id: item.iid ?? item.id,
      date,
      time: item.time,
      done: item.done === true || item.completed === true,
      name: item.title || item.name,
      duration: scaled(item.durationMin, 60),
      tss: item.tss,
      carbsGrams: sessionCarbs(item.fuel),
      distance: scaled(item.distanceKm, 1e3),
      elevation: item.elevationM
    };
  }
  function normalized(text) {
    return String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
  }
  async function pairToday(call, events, rides, today) {
    const available = events.filter((e) => e.date === today && !e.done);
    for (const activity of rides) {
      if (!available.length) break;
      if (activity.date !== today) continue;
      const matches = (title) => available.filter((e) => e.name && normalized(e.name) === normalized(title));
      let match = available.find((e) => e.id && e.id === activity.iid);
      if (!match) {
        let candidates = matches(activity.name);
        if (candidates.length !== 1 && activity.id) {
          const detail = await call("get_activity", { id: activity.id }).catch(() => null);
          candidates = matches(detail?.plan_check?.planned);
        }
        if (candidates.length === 1) match = candidates[0];
      }
      if (match) {
        match.done = true;
        available.splice(available.indexOf(match), 1);
      }
    }
  }
  async function loadWorkoutDetails(call, data) {
    const workout = data.nextWorkout;
    if (!workout?.id) return;
    const [detail, profile] = await Promise.all([
      call("get_plan_workout", { date: workout.date, iid: workout.id }),
      call("get_athlete_profile").catch(() => null)
    ]);
    workout.carbsGrams = sessionCarbs(detail.fuel) ?? workout.carbsGrams;
    data.intervals = workoutIntervals(detail, profile?.effective?.ftp, zoneColors(profile));
    if (!workout.duration && data.intervals.length) {
      workout.duration = data.intervals.reduce((sum2, item) => sum2 + item.duration, 0);
    }
  }
  async function readBlocks(call, now = /* @__PURE__ */ new Date()) {
    const dates = getDates(now, CONFIG.daysAhead);
    const today = formatDate(dates.today);
    const from = formatDate(dates.weekStart);
    const endDate = formatDate(new Date(Math.max(dates.weekEnd, dates.horizon)));
    const [plan, log, readiness] = await Promise.all([
      call("get_plan", { startDate: from, endDate }),
      call("list_activities", { from, to: today, limit: 100 }),
      call("get_readiness_today", { date: today }).catch(() => null)
    ]);
    if (!Array.isArray(plan.days) || !Array.isArray(log.activities)) {
      throw new Error("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u043F\u043B\u0430\u043D \u0438\u043B\u0438 \u0441\u043F\u0438\u0441\u043E\u043A \u043F\u043E\u0435\u0437\u0434\u043E\u043A BLOCKS.");
    }
    const events = [];
    for (const day of plan.days) {
      for (const workout of day.workouts || []) {
        if (workout.sport !== "cycling") continue;
        events.push(ride(workout, day.date));
      }
    }
    const rides = log.activities.filter((item) => item.sport === "cycling");
    await pairToday(call, events, rides, today);
    const data = summarize(dates, events, rides.map((item) => ride(item, item.date)));
    data.scores = readinessScores(readiness?.entry);
    data.todayRides = ridesOn(rides, today);
    try {
      await loadWorkoutDetails(call, data);
    } catch (error) {
      if (error instanceof TokenError) throw error;
      data.chartError = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0438\u043D\u0442\u0435\u0440\u0432\u0430\u043B\u044B BLOCKS";
    }
    return data;
  }
  async function enterToken(replace) {
    const alert = new Alert();
    alert.title = "\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0438\u0442\u044C BLOCKS";
    alert.message = (replace ? "\u041F\u0440\u043E\u0432\u0435\u0440\u044C \u0438\u043B\u0438 \u0437\u0430\u043C\u0435\u043D\u0438 \u0442\u043E\u043A\u0435\u043D. " : "") + "\u0412\u0441\u0442\u0430\u0432\u044C MCP-\u0442\u043E\u043A\u0435\u043D \u0438\u0437 BLOCKS. \u041F\u043E\u0441\u043B\u0435 \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0438 \u043E\u043D \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u0441\u044F \u0432 Keychain.";
    alert.addSecureTextField("MCP-\u0442\u043E\u043A\u0435\u043D", "");
    alert.addAction("\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0438\u0442\u044C");
    alert.addCancelAction("\u041E\u0442\u043C\u0435\u043D\u0430");
    if (await alert.presentAlert() < 0) return null;
    const token = alert.textFieldValue(0).trim().replace(/^Bearer\s+/i, "");
    if (!token || /\s/.test(token)) throw new Error("\u0412\u0441\u0442\u0430\u0432\u044C \u0442\u043E\u043B\u044C\u043A\u043E \u0442\u043E\u043A\u0435\u043D BLOCKS \u0431\u0435\u0437 \u043F\u0440\u043E\u0431\u0435\u043B\u043E\u0432.");
    return token;
  }
  async function getBlocksData() {
    const stored = Keychain.contains(KEY) ? Keychain.get(KEY).trim() : "";
    if (stored) {
      try {
        return await readBlocks(await connect(stored));
      } catch (error) {
        if (!(error instanceof TokenError) || !config.runsInApp) throw error;
      }
    }
    if (!config.runsInApp) {
      throw new Error("\u0417\u0430\u043F\u0443\u0441\u0442\u0438 \u0441\u043A\u0440\u0438\u043F\u0442 \u0432 Scriptable \u0438 \u0432\u0432\u0435\u0434\u0438 \u0442\u043E\u043A\u0435\u043D BLOCKS.");
    }
    const token = await enterToken(Boolean(stored));
    if (!token) throw new Error("\u041F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 BLOCKS \u043E\u0442\u043C\u0435\u043D\u0435\u043D\u043E.");
    const data = await readBlocks(await connect(token));
    Keychain.set(KEY, token);
    return data;
  }
  async function checkinClient() {
    if (!config.runsInApp || !Keychain.contains(KEY)) {
      throw new Error("\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0437\u0430\u043F\u0443\u0441\u0442\u0438 \u0441\u043A\u0440\u0438\u043F\u0442 \u0432\u0440\u0443\u0447\u043D\u0443\u044E \u0432 Scriptable \u0434\u043B\u044F \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u044F BLOCKS.");
    }
    return connect(Keychain.get(KEY).trim());
  }
  var KEY;
  var init_blocks = __esm({
    "src/blocks.js"() {
      init_status();
      init_config();
      init_mcp();
      init_training();
      KEY = "blocks_mcp_token";
    }
  });

  // src/design.js
  function shortDate(date) {
    return `${date.getDate()} ${months[date.getMonth()]}`;
  }
  function weekRange(start, end) {
    const first = start.getMonth() === end.getMonth() ? start.getDate() : shortDate(start);
    return `${first}\u2013${shortDate(end)}`;
  }
  function workoutDay(date, today) {
    const day = date.slice(0, 10);
    if (day === formatDate(today)) return "\u0421\u0435\u0433\u043E\u0434\u043D\u044F";
    if (day === formatDate(shiftDate(today, 1))) return "\u0417\u0430\u0432\u0442\u0440\u0430";
    const [y, m, d] = day.split("-").map(Number);
    const local = new Date(y, m - 1, d);
    const weekday = ["\u0412\u0441", "\u041F\u043D", "\u0412\u0442", "\u0421\u0440", "\u0427\u0442", "\u041F\u0442", "\u0421\u0431"][local.getDay()];
    return `${weekday}, ${shortDate(local)}`;
  }
  function formatValue(value, type) {
    if (!Number.isFinite(value)) return "\u2014";
    if (type === "time") {
      const total = Math.round(value / 60);
      const h = Math.floor(total / 60);
      const m = total % 60;
      if (!h) return `${m} \u043C\u0438\u043D`;
      return m ? `${h} \u0447 ${m} \u043C\u0438\u043D` : `${h} \u0447`;
    }
    if (type === "distance") return `${String(Math.round(value / 100) / 10).replace(".", ",")} \u043A\u043C`;
    if (type === "elevation") return `${Math.round(value)} \u043C`;
    return String(Math.round(value));
  }
  function label(parent, text, font, color = C.text) {
    const view = parent.addText(text);
    view.font = font;
    view.textColor = new Color(color);
    view.lineLimit = 1;
    view.minimumScaleFactor = 0.75;
    return view;
  }
  function row(parent, height = 0) {
    const view = parent.addStack();
    view.layoutHorizontally();
    view.centerAlignContent();
    if (height) view.size = new Size(0, height);
    return view;
  }
  function column(parent) {
    const view = parent.addStack();
    view.layoutVertically();
    return view;
  }
  function numberCell(parent, text, width, font, color) {
    const cell = row(parent);
    cell.size = new Size(width, 0);
    cell.addSpacer();
    label(cell, text, font, color);
  }
  function progress(parent, planned, actual) {
    if (!(planned > 0) || !Number.isFinite(actual)) return;
    const width = 72;
    const filled = Math.round(width * Math.min(1, actual / planned));
    parent.addSpacer(3);
    const track = row(parent, 3);
    track.size = new Size(width, 3);
    track.cornerRadius = 1.5;
    track.backgroundColor = new Color(C.line);
    if (filled) {
      const fill = track.addStack();
      fill.size = new Size(filled, 3);
      fill.backgroundColor = new Color(C.accent);
      fill.cornerRadius = 1.5;
    }
    track.addSpacer();
  }
  function addRideTotals(panel, completed, compact) {
    panel.addSpacer(5);
    const rule = row(panel, 1);
    rule.backgroundColor = new Color(C.line);
    rule.addSpacer();
    panel.addSpacer(6);
    const totals2 = row(panel, compact ? 31 : 33);
    function stat(type, title, symbol) {
      const group = row(totals2);
      group.size = new Size(compact ? 115 : 126, 0);
      const icon = SFSymbol.named(symbol);
      if (icon) {
        const image = group.addImage(icon.image);
        image.imageSize = new Size(17, 15);
        image.tintColor = new Color(C.secondary);
        group.addSpacer(8);
      }
      const value = column(group);
      label(value, title, Font.mediumSystemFont(10), C.secondary);
      value.addSpacer(1);
      label(value, formatValue(completed[type], type), Font.semiboldSystemFont(compact ? 13 : 14));
    }
    stat("distance", "\u0414\u0438\u0441\u0442\u0430\u043D\u0446\u0438\u044F", "road.lanes");
    totals2.addSpacer();
    const divider = totals2.addStack();
    divider.size = new Size(1, 22);
    divider.backgroundColor = new Color(C.line);
    totals2.addSpacer();
    stat("elevation", "\u041D\u0430\u0431\u043E\u0440 \u0432\u044B\u0441\u043E\u0442\u044B", "mountain.2.fill");
  }
  function actionURL(action) {
    const url = URLScheme.forRunningScript();
    return url + (url.includes("?") ? "&" : "?") + "cyclingAction=" + action;
  }
  function checkinButton(parent, action, title, symbol, active, done) {
    const button = row(parent);
    button.url = actionURL(action);
    button.setPadding(6, 9, 6, 9);
    button.cornerRadius = 13;
    button.backgroundColor = new Color(active ? C.accent : done ? C.tint : C.panel);
    const color = active ? C.background : done ? C.accent : C.secondary;
    const icon = SFSymbol.named(done ? "checkmark.circle.fill" : symbol);
    if (icon) {
      const image = button.addImage(icon.image);
      image.imageSize = new Size(14, 14);
      image.tintColor = new Color(color);
      button.addSpacer(4);
    }
    label(button, title, Font.semiboldSystemFont(12), color);
  }
  function addWeek(widget, data, compact) {
    const top = row(widget);
    const before = Object.keys(data.scores).length > 0;
    const pending = data.todayRides.some((ride2) => !rating(ride2));
    const score = rating(data.todayRides[0]);
    checkinButton(top, "before", "\u0414\u043E \u0441\u0442\u0430\u0440\u0442\u0430", "sun.max.fill", !before && !data.todayRides.length, before);
    top.addSpacer(6);
    checkinButton(
      top,
      "after",
      score && !pending ? `RPE ${score}` : "\u041F\u043E\u0441\u043B\u0435",
      "flag.fill",
      pending,
      Boolean(score && !pending)
    );
    top.addSpacer();
    label(top, weekRange(data.weekStart, data.weekEnd), Font.semiboldSystemFont(compact ? 11 : 12), C.secondary);
    widget.addSpacer(compact ? 6 : 9);
    const panel = column(widget);
    panel.backgroundColor = new Color(C.panel);
    panel.cornerRadius = 15;
    panel.setPadding(9, 12, 7, 12);
    const width = compact ? 77 : 80;
    const heading = row(panel);
    const small = Font.boldSystemFont(10);
    label(heading, "\u041F\u041E\u041A\u0410\u0417\u0410\u0422\u0415\u041B\u042C", small, C.secondary);
    heading.addSpacer();
    numberCell(heading, "\u0424\u0410\u041A\u0422", width, small, C.accent);
    numberCell(heading, "\u041F\u041B\u0410\u041D", width, small, C.secondary);
    panel.addSpacer(3);
    for (const [type, name] of plannedMetrics) {
      const actual = data.completed[type];
      const plan = data.planned[type];
      const line = row(panel, compact ? 24 : 27);
      const caption = column(line);
      label(caption, name, Font.mediumSystemFont(compact ? 11 : 12));
      progress(caption, plan, actual);
      line.addSpacer();
      numberCell(
        line,
        formatValue(actual, type),
        width,
        Font.boldSystemFont(compact ? 13 : 14),
        actual == null ? C.secondary : C.accent
      );
      numberCell(line, formatValue(plan, type), width, Font.mediumSystemFont(compact ? 12 : 13), C.secondary);
    }
    addRideTotals(panel, data.completed, compact);
  }
  function powerChart(intervals, peak, compact) {
    const width = 360;
    const height = compact ? 48 : 62;
    const ctx = new DrawContext();
    ctx.size = new Size(width, height);
    ctx.opaque = false;
    ctx.respectScreenScale = true;
    const duration = intervals.reduce((sum2, step) => sum2 + step.duration, 0);
    const bottom = height - 1;
    const y = (watts) => bottom - Math.max(2, (height - 4) * watts / peak);
    ctx.setFillColor(new Color(C.line));
    for (const fraction of [0, 0.5, 1]) {
      ctx.fillRect(new Rect(0, bottom - fraction * (height - 4), width, 0.6));
    }
    let elapsed = 0;
    for (const { duration: seconds, startWatts, endWatts, color } of intervals) {
      const left = width * elapsed / duration;
      elapsed += seconds;
      const right = width * elapsed / duration;
      const gap = Math.min(0.9, (right - left) / 8);
      const known = Number.isFinite(startWatts) && Number.isFinite(endWatts);
      const block = new Path();
      block.move(new Point(left + gap, bottom));
      block.addLine(new Point(left + gap, y(known ? startWatts : 0)));
      block.addLine(new Point(right - gap, y(known ? endWatts : 0)));
      block.addLine(new Point(right - gap, bottom));
      block.closeSubpath();
      ctx.addPath(block);
      ctx.setFillColor(new Color(known ? color || C.accent : C.secondary));
      ctx.fillPath();
    }
    return ctx.getImage();
  }
  function addResult(widget, data) {
    const ride2 = data.todayRides[0];
    const heading = row(widget);
    heading.url = actionURL("after");
    label(heading, "\u041F\u041E\u0415\u0417\u0414\u041A\u0410 \u0421\u0415\u0413\u041E\u0414\u041D\u042F", Font.boldSystemFont(10), C.secondary);
    heading.addSpacer();
    const score = rating(ride2);
    label(heading, score ? `RPE ${score}/10` : "\u041E\u0446\u0435\u043D\u0438\u0442\u044C  \u203A", Font.boldSystemFont(12), C.accent);
    widget.addSpacer(4);
    label(widget, ride2.name || "\u0412\u0435\u043B\u043E\u0442\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043A\u0430", Font.boldSystemFont(17));
    widget.addSpacer(3);
    const stats = [];
    if (ride2.durationMin > 0) stats.push(formatValue(ride2.durationMin * 60, "time"));
    if (Number.isFinite(ride2.distanceKm)) stats.push(formatValue(ride2.distanceKm * 1e3, "distance"));
    if (Number.isFinite(ride2.tss)) stats.push(`${Math.round(ride2.tss)} TSS`);
    if (Number.isFinite(ride2.avgWatts)) stats.push(`${Math.round(ride2.avgWatts)} \u0412\u0442 \u0441\u0440.`);
    if (stats.length) label(widget, stats.join("  \xB7  "), Font.mediumSystemFont(12), C.secondary);
    widget.addSpacer(9);
    const next = column(widget);
    next.setPadding(7, 10, 7, 10);
    next.backgroundColor = new Color(C.panel);
    next.cornerRadius = 10;
    const line = row(next);
    label(line, "\u0414\u0410\u041B\u0415\u0415", Font.boldSystemFont(10), C.secondary);
    line.addSpacer();
    const workout = data.nextWorkout;
    if (workout) {
      next.url = actionURL("plan");
      label(line, workoutDay(workout.date, data.today) + "  \u203A", Font.semiboldSystemFont(11), C.accent);
    }
    next.addSpacer(2);
    label(
      next,
      workout ? workout.name || "\u0412\u0435\u043B\u043E\u0442\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043A\u0430" : "\u041D\u0435\u0442 \u0442\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043E\u043A \u0432 \u043F\u043B\u0430\u043D\u0435",
      Font.semiboldSystemFont(13)
    );
    widget.addSpacer();
  }
  function addWorkout(widget, data, compact) {
    const workout = data.nextWorkout;
    const heading = row(widget);
    const today = workout?.date === formatDate(data.today);
    const rest = !today && !data.todayRides.length;
    const caption = rest && workout ? Number.isFinite(data.scores.prs) ? `\u0412\u041E\u0421\u0421\u0422\u0410\u041D\u041E\u0412\u041B\u0415\u041D\u0418\u0415 \xB7 ${data.scores.prs}/10` : "\u0421\u0415\u0413\u041E\u0414\u041D\u042F \u0411\u0415\u0417 \u0417\u0410\u0415\u0417\u0414\u0410" : "\u0421\u041B\u0415\u0414\u0423\u042E\u0429\u0410\u042F \u0422\u0420\u0415\u041D\u0418\u0420\u041E\u0412\u041A\u0410";
    label(heading, caption, Font.boldSystemFont(10), C.secondary);
    heading.addSpacer();
    if (!workout) {
      widget.addSpacer(8);
      const prs = data.scores.prs;
      label(widget, Number.isFinite(prs) ? `\u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \xB7 ${prs}/10` : "\u0412\u0435\u043B\u043E\u0442\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043E\u043A \u0432 \u043F\u043B\u0430\u043D\u0435 \u043D\u0435\u0442", Font.boldSystemFont(17));
      widget.addSpacer(4);
      label(
        widget,
        `\u041F\u0440\u043E\u0432\u0435\u0440\u0438\u043B\u0438 \u043A\u0430\u043B\u0435\u043D\u0434\u0430\u0440\u044C \u043F\u043E ${shortDate(data.horizon)} \u0432\u043A\u043B\u044E\u0447\u0438\u0442\u0435\u043B\u044C\u043D\u043E.`,
        Font.systemFont(12),
        C.secondary
      );
      widget.addSpacer();
      return;
    }
    const badge = row(heading);
    badge.setPadding(3, 8, 3, 8);
    badge.backgroundColor = new Color(C.tint);
    badge.cornerRadius = 10;
    label(badge, workoutDay(workout.date, data.today), Font.boldSystemFont(11), C.accent);
    widget.addSpacer(3);
    const title = String(workout.name || "").replace(/\s+/g, " ").trim();
    const name = label(widget, title || "\u0412\u0435\u043B\u043E\u0442\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043A\u0430", Font.boldSystemFont(compact ? 17 : 19));
    const peak = data.intervals.reduce((max, step) => Math.max(max, step.startWatts ?? 0, step.endWatts ?? 0), 0);
    const details = [];
    if (workout.duration > 0) details.push(formatValue(workout.duration, "time"));
    if (Number.isFinite(workout.tss)) {
      const load = formatValue(workout.tss, "load");
      details.push(`${load} TSS`);
    }
    if (Number.isFinite(workout.carbsGrams)) {
      const grams = String(workout.carbsGrams).replace(".", ",");
      details.push(`${grams} \u0433 \u0443\u0433\u043B\u0435\u0432\u043E\u0434\u043E\u0432`);
    }
    if (details.length) {
      widget.addSpacer(3);
      label(widget, details.join("   \xB7   "), Font.mediumSystemFont(12), C.secondary);
    }
    widget.addSpacer(5);
    if (peak) {
      const chart = widget.addImage(powerChart(data.intervals, peak, compact));
      chart.resizable = true;
      chart.applyFittingContentMode();
      chart.centerAlignImage();
      widget.addSpacer(3);
      const axis = row(widget);
      const font = Font.mediumSystemFont(10);
      const seconds = data.intervals.reduce((sum2, step) => sum2 + step.duration, 0);
      for (let i = 0; i <= 4; i++) {
        if (i) axis.addSpacer();
        const elapsed = Math.round(seconds * i / 4);
        const min = Math.floor(elapsed / 60);
        label(axis, `${min}:${String(elapsed % 60).padStart(2, "0")}`, font, C.secondary);
      }
    } else {
      name.lineLimit = 2;
      const missing = data.intervals.some((step) => step.needsFtp);
      label(
        widget,
        data.chartError || (missing ? "\u0414\u043B\u044F \u0440\u0430\u0441\u0447\u0451\u0442\u0430 \u043C\u043E\u0449\u043D\u043E\u0441\u0442\u0438 \u043D\u0443\u0436\u0435\u043D FTP" : "\u0412 \u043F\u043B\u0430\u043D\u0435 \u043D\u0435\u0442 \u0437\u0430\u0434\u0430\u043D\u043D\u043E\u0439 \u043C\u043E\u0449\u043D\u043E\u0441\u0442\u0438"),
        Font.systemFont(12),
        C.secondary
      );
      widget.addSpacer();
    }
  }
  function createWidget(data, showPlan = false) {
    const widget = new ListWidget();
    widget.backgroundColor = new Color(C.background);
    const screen = Device.screenSize();
    const compact = Math.min(screen.width, screen.height) <= 375;
    const inset = compact ? 12 : 15;
    widget.setPadding(inset, inset, inset, inset);
    addWeek(widget, data, compact);
    widget.addSpacer(compact ? 9 : 12);
    const anotherToday = data.nextWorkout?.date === formatDate(data.today);
    if (!showPlan && data.todayRides.length && !anotherToday) addResult(widget, data);
    else addWorkout(widget, data, compact);
    widget.refreshAfterDate = new Date(Date.now() + CONFIG.refreshMinutes * 6e4);
    return widget;
  }
  function createErrorWidget(error) {
    const widget = new ListWidget();
    widget.backgroundColor = new Color(C.background);
    widget.setPadding(18, 18, 18, 18);
    label(widget, "\u0412\u0435\u043B\u043E\u0442\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043A\u0438", Font.boldSystemFont(13), C.accent);
    widget.addSpacer(10);
    label(widget, "\u041D\u0435\u0442 \u0434\u0430\u043D\u043D\u044B\u0445", Font.boldSystemFont(22));
    widget.addSpacer(5);
    const detail = label(
      widget,
      error.message || "\u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439 \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0432\u0438\u0434\u0436\u0435\u0442.",
      Font.systemFont(14),
      C.secondary
    );
    detail.lineLimit = 4;
    widget.refreshAfterDate = new Date(Date.now() + 10 * 6e4);
    return widget;
  }
  var C, months, plannedMetrics;
  var init_design = __esm({
    "src/design.js"() {
      init_status();
      init_config();
      init_training();
      C = {
        background: "#0D1116",
        panel: "#192028",
        line: "#333F49",
        text: "#F5F7FA",
        secondary: "#B1BDCA",
        accent: "#BEF56D",
        tint: "#253423"
      };
      months = ["\u044F\u043D\u0432", "\u0444\u0435\u0432", "\u043C\u0430\u0440", "\u0430\u043F\u0440", "\u043C\u0430\u044F", "\u0438\u044E\u043D", "\u0438\u044E\u043B", "\u0430\u0432\u0433", "\u0441\u0435\u043D", "\u043E\u043A\u0442", "\u043D\u043E\u044F", "\u0434\u0435\u043A"];
      plannedMetrics = [
        ["time", "\u0412\u0440\u0435\u043C\u044F"],
        ["load", "\u041D\u0430\u0433\u0440\u0443\u0437\u043A\u0430, TSS"]
      ];
    }
  });

  // src/checkin.js
  async function choose(title, message, choices) {
    const alert = new Alert();
    alert.title = title;
    alert.message = message;
    for (const choice of choices) alert.addAction(choice);
    alert.addCancelAction("\u041E\u0442\u043C\u0435\u043D\u0430");
    return alert.presentAlert();
  }
  async function notice(title, message) {
    const alert = new Alert();
    alert.title = title;
    alert.message = message;
    alert.addAction("\u041E\u041A");
    await alert.presentAlert();
  }
  async function form(before, title, initial = {}) {
    const scores = { ...initial };
    const table = new UITable();
    table.showSeparators = true;
    let review = false;
    function row2(height) {
      const item = new UITableRow();
      item.height = height;
      item.dismissOnSelect = false;
      table.addRow(item);
      return item;
    }
    function scale(key, title2, start, end, names) {
      const line = row2(46);
      if (title2) line.addText(title2).widthWeight = 35;
      for (let n = start; n <= end; n++) {
        const text = names ? names[n] : String(n);
        const button = line.addButton(scores[key] === n ? "\u25CF" + text : text);
        button.centerAligned();
        button.widthWeight = title2 ? 13 : 20;
        button.dismissOnTap = false;
        button.onTap = () => {
          if (scores[key] === n) delete scores[key];
          else scores[key] = n;
          draw();
          table.reload();
        };
      }
    }
    function draw() {
      table.removeAllRows();
      row2(70).addText(title, before ? "1 \u2014 \u043F\u043B\u043E\u0445\u043E, 5 \u2014 \u043E\u0442\u043B\u0438\u0447\u043D\u043E. \u041C\u044B\u0448\u0446\u044B 5 \u2014 \u0431\u0435\u0437 \u0431\u043E\u043B\u0438." : "\u0423\u0441\u0438\u043B\u0438\u0435 \u0437\u0430 \u0432\u0441\u044E \u043F\u043E\u0435\u0437\u0434\u043A\u0443 \u043E\u0442 1 \u0434\u043E 10. 10 \u2014 \u043C\u0430\u043A\u0441\u0438\u043C\u0443\u043C.");
      if (before) {
        for (const [key, name] of daily) scale(key, name, 1, 5);
        row2(54).addText("\u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435", "0 \u2014 \u0441\u043E\u0432\u0441\u0435\u043C \u043D\u0435\u0442 \u0441\u0438\u043B, 10 \u2014 \u043F\u043E\u043B\u043D\u043E\u0441\u0442\u044C\u044E \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u043B\u0441\u044F");
        scale("prs", "", 0, 5);
        scale("prs", "", 6, 10);
      } else {
        scale("srpe", "", 1, 5);
        scale("srpe", "", 6, 10);
        row2(54).addText("\u0414\u043E\u043F\u043E\u043B\u043D\u0438\u0442\u0435\u043B\u044C\u043D\u043E", "\u041D\u043E\u0433\u0438 1 \u2014 \u0442\u044F\u0436\u0451\u043B\u044B\u0435, 5 \u2014 \u0441\u0432\u0435\u0436\u0438\u0435");
        scale("legs", "\u041D\u043E\u0433\u0438", 1, 5);
        row2(38).addText("\u041F\u043E\u043B\u0443\u0447\u0438\u043B\u043E\u0441\u044C \u0432\u044B\u043F\u043E\u043B\u043D\u0438\u0442\u044C \u0437\u0430\u0434\u0430\u043D\u0438\u0435?");
        scale("completed", "", 0, 2, completion);
      }
      const next = row2(58);
      next.addText("\u041F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C \u043E\u0442\u0432\u0435\u0442\u044B  \u203A", "\u041E\u0442\u043F\u0440\u0430\u0432\u043A\u0430 \u043F\u043E\u0441\u043B\u0435 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u044F");
      next.dismissOnSelect = true;
      next.onSelect = () => {
        review = true;
      };
    }
    draw();
    await table.present();
    return review ? scores : null;
  }
  async function beforeRide(call, date) {
    const response = await call("get_readiness_today", { date });
    const entry = response.entry || {};
    const initial = readinessScores(entry);
    const title = "\u0414\u043E \u0441\u0442\u0430\u0440\u0442\u0430 \xB7 " + date;
    const scores = await form(true, title, initial);
    if (!scores) return;
    const changes = Object.fromEntries(Object.entries(scores).filter(([key, n]) => initial[key] !== n));
    const summary = [...daily, ["prs", "\u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435"]].filter(([key]) => key in changes).map(([key, label2]) => `${label2} \u2014 ${changes[key]}/${key === "prs" ? 10 : 5}`);
    if (changes.soreness <= 3) {
      const areas = ["\u041D\u043E\u0433\u0438", "\u0412\u0435\u0440\u0445 \u0442\u0435\u043B\u0430", "\u0412\u0441\u0451 \u0442\u0435\u043B\u043E"];
      const index = await choose("\u0413\u0434\u0435 \u043E\u0449\u0443\u0449\u0430\u0435\u0442\u0441\u044F \u0434\u0438\u0441\u043A\u043E\u043C\u0444\u043E\u0440\u0442?", "", areas);
      if (index < 0) return;
      changes.soreness_where = ["legs", "upper", "all"][index];
      summary.push(areas[index]);
    }
    const alert = new Alert();
    alert.title = title;
    alert.message = summary.length ? summary.join("\n") : "\u041E\u0446\u0435\u043D\u043A\u0438 \u0431\u0435\u0437 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0439";
    alert.addTextField("\u041A\u043E\u043C\u043C\u0435\u043D\u0442\u0430\u0440\u0438\u0439 \u0437\u0430 \u0434\u0435\u043D\u044C (\u043D\u0435\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u043E)", "");
    alert.addAction("\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0432 BLOCKS");
    alert.addCancelAction("\u041E\u0442\u043C\u0435\u043D\u0430");
    if (await alert.presentAlert() < 0) return;
    const note = alert.textFieldValue(0).trim();
    if (note) changes.note = [entry.note, note].filter(Boolean).join("\n");
    if (!Object.keys(changes).length) return notice("\u0411\u0435\u0437 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0439", "\u041D\u043E\u0432\u044B\u0445 \u043E\u0442\u0432\u0435\u0442\u043E\u0432 \u043D\u0435\u0442.");
    if (formatDate(/* @__PURE__ */ new Date()) !== date) throw new Error("\u0414\u0430\u0442\u0430 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0430\u0441\u044C. \u041E\u0442\u043A\u0440\u043E\u0439 \u0447\u0435\u043A-\u0438\u043D \u0437\u0430\u043D\u043E\u0432\u043E.");
    await call("log_readiness", { items: [{ date, ...changes }] });
    await notice("\u0427\u0435\u043A-\u0438\u043D \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D", "\u041E\u0446\u0435\u043D\u043A\u0438 \u0437\u0430 " + date + " \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u044B \u0432 BLOCKS.");
  }
  function rideTitle(ride2) {
    return [
      ride2.date,
      ride2.start,
      ride2.name || "\u0412\u0435\u043B\u043E\u0442\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043A\u0430",
      ride2.durationMin > 0 ? Math.round(ride2.durationMin) + " \u043C\u0438\u043D" : "",
      rating(ride2) ? "RPE " + rating(ride2) : ""
    ].filter(Boolean).join(" \xB7 ");
  }
  async function afterRide(call, now) {
    const today = formatDate(now);
    const yesterday = formatDate(shiftDate(now, -1));
    const log = await call("list_activities", { from: yesterday, to: today, limit: 100 });
    const rides = [...ridesOn(log.activities, today), ...ridesOn(log.activities, yesterday)];
    if (!rides.length) return notice("\u041F\u043E\u0435\u0437\u0434\u043E\u043A \u043F\u043E\u043A\u0430 \u043D\u0435\u0442", "\u0414\u043E\u0436\u0434\u0438\u0441\u044C \u0441\u0438\u043D\u0445\u0440\u043E\u043D\u0438\u0437\u0430\u0446\u0438\u0438 \u043F\u043E\u0435\u0437\u0434\u043A\u0438 \u0441 BLOCKS.");
    const index = await choose("\u041A\u0430\u043A\u0443\u044E \u043F\u043E\u0435\u0437\u0434\u043A\u0443 \u043E\u0446\u0435\u043D\u0438\u0442\u044C?", "\u0421\u0435\u0433\u043E\u0434\u043D\u044F \u0438 \u0432\u0447\u0435\u0440\u0430", rides.map(rideTitle));
    if (index < 0) return;
    const ride2 = rides[index];
    const original = rating(ride2);
    const scores = await form(false, ride2.name || "\u041F\u043E\u0441\u043B\u0435 \u043F\u043E\u0435\u0437\u0434\u043A\u0438", original ? { srpe: original } : {});
    if (!scores) return;
    if (!scores.srpe) return notice("\u041D\u0435\u0442 \u043E\u0446\u0435\u043D\u043A\u0438 RPE", "\u041D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u043E. \u0412\u044B\u0431\u0435\u0440\u0438 \u0443\u0441\u0438\u043B\u0438\u0435 \u043E\u0442 1 \u0434\u043E 10.");
    const notes = [];
    if (scores.legs) notes.push(`\u041D\u043E\u0433\u0438 \u2014 ${scores.legs}/5`);
    if (scores.completed != null) notes.push("\u0417\u0430\u0434\u0430\u043D\u0438\u0435 \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u043E \u2014 " + completion[scores.completed]);
    const alert = new Alert();
    alert.title = `RPE ${scores.srpe}/10`;
    alert.message = [rideTitle(ride2), ...notes, "\u0414\u043E\u043F\u043E\u043B\u043D\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u0435 \u043E\u0442\u0432\u0435\u0442\u044B \u043C\u043E\u0436\u043D\u043E \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0432 Coach read."].join("\n");
    alert.addTextField("\u041A\u043E\u043C\u043C\u0435\u043D\u0442\u0430\u0440\u0438\u0439 (\u043D\u0435\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u043E)", "");
    alert.addAction("\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0442\u043E\u043B\u044C\u043A\u043E RPE");
    alert.addAction("\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C RPE \u0438 \u0434\u043E\u043F\u043E\u043B\u043D\u0438\u0442\u044C Coach read");
    alert.addCancelAction("\u041E\u0442\u043C\u0435\u043D\u0430");
    const choice = await alert.presentAlert();
    if (choice < 0) return;
    const note = alert.textFieldValue(0).trim();
    if (note) notes.push(note);
    const changed = scores.srpe !== original;
    if (changed) await call("log_session_rpe", { activity_id: ride2.id, srpe: scores.srpe });
    const append = choice === 1 && notes.length > 0;
    if (append) {
      try {
        await call("set_activity_notes", {
          id: ride2.id,
          append: true,
          notes: "\u0427\u0435\u043A-\u0438\u043D \u0441\u043F\u043E\u0440\u0442\u0441\u043C\u0435\u043D\u0430 \xB7 " + notes.join(" \xB7 ")
        });
      } catch {
        return notice("RPE \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D", "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u044C \u043A\u043E\u043C\u043C\u0435\u043D\u0442\u0430\u0440\u0438\u044F. \u041F\u0440\u043E\u0432\u0435\u0440\u044C Coach read \u0432 BLOCKS.");
      }
    }
    await notice(
      changed || append ? "\u0413\u043E\u0442\u043E\u0432\u043E" : "\u0411\u0435\u0437 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0439",
      `RPE ${scores.srpe}/10` + (append ? " \xB7 \u041A\u043E\u043C\u043C\u0435\u043D\u0442\u0430\u0440\u0438\u0439 \u0434\u043E\u0431\u0430\u0432\u043B\u0435\u043D \u0432 Coach read" : "")
    );
  }
  async function runCheckin(call, action) {
    if (!config.runsInApp || config.runsInWidget) return;
    const now = /* @__PURE__ */ new Date();
    if (action === "before") await beforeRide(call, formatDate(now));
    if (action === "after") await afterRide(call, now);
  }
  var daily, completion;
  var init_checkin = __esm({
    "src/checkin.js"() {
      init_training();
      init_status();
      daily = [
        ["sleep_quality", "\u0421\u043E\u043D"],
        ["fatigue", "\u042D\u043D\u0435\u0440\u0433\u0438\u044F"],
        ["soreness", "\u041C\u044B\u0448\u0446\u044B"],
        ["stress", "\u0421\u043F\u043E\u043A\u043E\u0439\u0441\u0442\u0432\u0438\u0435"],
        ["mood", "\u041D\u0430\u0441\u0442\u0440\u043E\u0435\u043D\u0438\u0435"]
      ];
      completion = ["\u041D\u0435\u0442", "\u0427\u0430\u0441\u0442\u0438\u0447\u043D\u043E", "\u0414\u0430"];
    }
  });

  // src/widget.js
  var require_widget = __commonJS({
    "src/widget.js"() {
      init_blocks();
      init_design();
      init_checkin();
      async function main() {
        const action = config.runsInApp && !config.runsInWidget ? args.queryParameters?.cyclingAction : null;
        try {
          if (action === "before" || action === "after") {
            try {
              await runCheckin(await checkinClient(), action);
            } catch (error) {
              await notice("\u041F\u0440\u043E\u0432\u0435\u0440\u044C \u0447\u0435\u043A-\u0438\u043D \u0432 BLOCKS", error.message || "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u0435.");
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
    }
  });
  require_widget();
})();
