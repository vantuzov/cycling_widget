var CyclingWidget = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key2 of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key2) && key2 !== except)
          __defProp(to, key2, { get: () => from[key2], enumerable: !(desc = __getOwnPropDesc(from, key2)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/widget.js
  var widget_exports = {};
  __export(widget_exports, {
    main: () => main
  });

  // src/core/status.js
  function readinessScores(entry) {
    const values = {
      sleep_quality: entry?.sleepQuality ?? entry?.sleep_quality,
      fatigue: entry?.energy ?? entry?.fatigue,
      soreness: entry?.soreness,
      stress: entry?.stress,
      mood: entry?.mood,
      prs: entry?.prs
    };
    return Object.fromEntries(Object.entries(values).filter(([key2, n]) => Number.isInteger(n) && (key2 === "prs" ? n >= 0 && n <= 10 : n >= 1 && n <= 5)));
  }
  function ridesOn(activities, date) {
    return activities.filter((a) => a.sport === "cycling" && a.date === date && a.id).sort((a, b) => (b.start || "").localeCompare(a.start || ""));
  }
  function rating(ride2) {
    const value = ride2?.srpe;
    return Number.isFinite(value) && value >= 1 && value <= 10 ? value : null;
  }
  var keys = ["recovery", "endurance", "tempo", "threshold", "vo2", "sprint"];
  var palette = ["#5C8AE6", "#1FA378", "#F0BE1A", "#F47216", "#E95353", "#BA89FF"];
  function zoneColors(profile) {
    const zones = profile?.zones;
    const bounds = profile?.effective?.cycling?.zoneBounds ?? keys.slice(0, -1).map((k) => zones?.[k]?.hi);
    if (!Array.isArray(bounds) || bounds.length !== 5 || !bounds.every((x, i) => Number.isFinite(x) && x > (bounds[i - 1] ?? 0))) return [];
    return keys.map((key2, index) => {
      const color = zones?.[key2]?.vivid;
      return {
        upper: bounds[index] ?? Infinity,
        color: /^#[0-9a-f]{6}$/i.test(color) ? color : palette[index]
      };
    });
  }

  // src/config.js
  var CONFIG = {
    daysAhead: 14,
    refreshMinutes: 30
  };

  // src/blocks/mcp.js
  var ENDPOINT = "https://blocks.zone/api/mcp";
  var VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];
  var TokenError = class extends Error {
    constructor() {
      super("BLOCKS \u043D\u0435 \u043F\u0440\u0438\u043D\u044F\u043B \u0442\u043E\u043A\u0435\u043D. \u0417\u0430\u043F\u0443\u0441\u0442\u0438 \u0441\u043A\u0440\u0438\u043F\u0442 \u0432\u0440\u0443\u0447\u043D\u0443\u044E \u0432 Scriptable, \u0447\u0442\u043E\u0431\u044B \u0437\u0430\u043C\u0435\u043D\u0438\u0442\u044C \u0435\u0433\u043E.");
    }
  };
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
    if (["log_readiness", "log_session_rpe"].includes(name)) {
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
        const key2 = Object.keys(responseHeaders).find((k) => k.toLowerCase() === "mcp-session-id");
        if (key2) headers["Mcp-Session-Id"] = responseHeaders[key2];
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

  // src/core/training.js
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
    const metric = (key2) => !planned && !items.length ? 0 : sum(items, (item) => item[key2]);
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

  // src/blocks/client.js
  var KEY = "blocks_mcp_token";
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
    if (!Keychain.contains(KEY)) {
      throw new Error("\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0437\u0430\u043F\u0443\u0441\u0442\u0438 \u0441\u043A\u0440\u0438\u043F\u0442 \u0432\u0440\u0443\u0447\u043D\u0443\u044E \u0432 Scriptable \u0434\u043B\u044F \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u044F BLOCKS.");
    }
    return connect(Keychain.get(KEY).trim());
  }

  // src/checkin.js
  var recoveryValues = [0, 3, 5, 8, 10];
  var dailyFields = [
    ["prs", "\u041A\u0430\u043A \u0432\u044B \u0441\u0435\u0431\u044F \u0447\u0443\u0432\u0441\u0442\u0432\u0443\u0435\u0442\u0435 \u0441\u0435\u0433\u043E\u0434\u043D\u044F?", ["\u0423\u0436\u0430\u0441\u043D\u043E", "\u041F\u043B\u043E\u0445\u043E", "\u041D\u043E\u0440\u043C\u0430\u043B\u044C\u043D\u043E", "\u0425\u043E\u0440\u043E\u0448\u043E", "\u0421\u0443\u043F\u0435\u0440"]],
    ["fatigue", "\u042D\u043D\u0435\u0440\u0433\u0438\u044F", ["\u041D\u0435\u0442 \u0441\u0438\u043B", "\u041C\u0430\u043B\u043E \u0441\u0438\u043B", "\u041D\u043E\u0440\u043C\u0430\u043B\u044C\u043D\u043E", "\u0425\u043E\u0440\u043E\u0448\u043E", "\u041F\u043E\u043B\u043D\u043E \u0441\u0438\u043B"]],
    ["sleep_quality", "\u0421\u043E\u043D", ["\u0423\u0436\u0430\u0441\u043D\u043E", "\u041F\u043B\u043E\u0445\u043E", "\u041D\u043E\u0440\u043C\u0430\u043B\u044C\u043D\u043E", "\u0425\u043E\u0440\u043E\u0448\u043E", "\u041E\u0442\u043B\u0438\u0447\u043D\u043E"]],
    ["soreness", "\u041C\u044B\u0448\u0446\u044B", ["\u0421\u0438\u043B\u044C\u043D\u043E \u0431\u043E\u043B\u044F\u0442", "\u0411\u043E\u043B\u044F\u0442", "\u0417\u0430\u0431\u0438\u0442\u044B", "\u041D\u043E\u0440\u043C\u0430\u043B\u044C\u043D\u043E", "\u0421\u0432\u0435\u0436\u0438\u0435"]],
    ["stress", "\u0421\u0442\u0440\u0435\u0441\u0441", ["\u0417\u0430\u0448\u043A\u0430\u043B\u0438\u0432\u0430\u0435\u0442", "\u0421\u0438\u043B\u044C\u043D\u044B\u0439", "\u0423\u043C\u0435\u0440\u0435\u043D\u043D\u044B\u0439", "\u041D\u0435\u0431\u043E\u043B\u044C\u0448\u043E\u0439", "\u041D\u0435\u0442"]],
    ["mood", "\u041D\u0430\u0441\u0442\u0440\u043E\u0435\u043D\u0438\u0435", ["\u041F\u043B\u043E\u0445\u043E\u0435", "\u0412\u044F\u043B\u043E\u0435", "\u041D\u043E\u0440\u043C\u0430\u043B\u044C\u043D\u043E\u0435", "\u0425\u043E\u0440\u043E\u0448\u0435\u0435", "\u041E\u0442\u043B\u0438\u0447\u043D\u043E\u0435"]]
  ];
  var key = () => "cycling.checkin." + Script.name();
  function loadState() {
    try {
      const state = JSON.parse(Keychain.get(key()));
      if (state.date === formatDate(/* @__PURE__ */ new Date())) return state;
    } catch {
    }
    return null;
  }
  function save(state) {
    state.updated = Date.now();
    Keychain.set(key(), JSON.stringify(state));
  }
  function rememberDashboard(data) {
    const snapshot = {
      date: formatDate(data.today),
      scores: data.scores,
      rides: data.todayRides.map(({ id, name, start, srpe }) => ({ id, name, start, srpe }))
    };
    save(snapshot);
  }
  function activeScreen(state = loadState()) {
    if (!state?.page || Date.now() - state.updated > 10 * 6e4) return null;
    return state;
  }
  async function handleAction(id, client = checkinClient) {
    const state = loadState();
    if (!state) return;
    const [action, field, raw] = id.split(":");
    if (id === "home" || id === "refresh") {
      save({ date: state.date, scores: state.scores, rides: state.rides, refresh: id === "refresh" });
      return;
    }
    if (["before", "after", "plan"].includes(action)) {
      save({
        date: state.date,
        scores: state.scores,
        rides: state.rides,
        page: action,
        draft: { ...state.scores },
        step: 0,
        index: 0
      });
      return;
    }
    if (!activeScreen(state)) return;
    delete state.error;
    const n = Number(raw);
    if (state.page === "before") {
      const step = state.step ?? 0;
      const review = dailyFields.length;
      if (action === "edit" && step === review) {
        const index = dailyFields.findIndex(([key2]) => key2 === field);
        if (index < 0) return;
        state.step = index;
        state.editing = true;
        save(state);
        return;
      }
      if (id === "back") {
        state.step = state.editing ? review : Math.max(0, step - 1);
        state.editing = false;
        save(state);
        return;
      }
      if (action === "pick" || action === "skip") {
        if (dailyFields[step]?.[0] !== field) return;
        if (action === "pick") {
          const valid = field === "prs" ? recoveryValues.includes(n) : n >= 1 && n <= 5;
          if (!valid || !Number.isInteger(n)) return;
          state.draft[field] = n;
        }
        state.step = state.editing ? review : step + 1;
        state.editing = false;
        save(state);
        return;
      }
    }
    if (state.page === "after" && action === "next" && state.rides.length) {
      state.index = (state.index + 1) % state.rides.length;
      save(state);
      return;
    }
    let name, params;
    if (state.page === "before" && state.step === dailyFields.length && id === "submit") {
      const changes = Object.entries(state.draft).filter(([k, v]) => state.scores[k] !== v);
      if (!changes.length) return;
      name = "log_readiness";
      params = { items: [{ date: state.date, ...Object.fromEntries(changes) }] };
    } else if (state.page === "after" && action === "rpe" && Number.isInteger(n) && n >= 1 && n <= 10) {
      const ride2 = state.rides[state.index];
      if (!ride2?.id || field !== encodeURIComponent(ride2.id)) return;
      name = "log_session_rpe";
      params = { activity_id: ride2.id, srpe: n };
    } else return;
    try {
      const call = await client();
      await call(name, params);
      if (name === "log_readiness") state.scores = state.draft;
      else state.rides[state.index].srpe = n;
      delete state.page;
    } catch {
      state.error = "\u041D\u0435\u0442 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u044F \u043E\u0442 BLOCKS";
    }
    save(state);
  }

  // src/dashboard.js
  var ttl = CONFIG.refreshMinutes * 6e4;
  function storage() {
    const fm = FileManager.local();
    const path = fm.joinPath(fm.cacheDirectory(), "cycling-summary-v5-" + encodeURIComponent(Script.name()) + ".json");
    return { fm, path };
  }
  function readCache(state, now) {
    if (!state || state.refresh || state.date !== formatDate(now)) return null;
    try {
      const { fm, path } = storage();
      if (!fm.fileExists(path)) return null;
      const item = JSON.parse(fm.readString(path));
      const age = now.getTime() - item.at;
      if (!(age >= 0 && age < ttl) || item.date !== state.date) return null;
      const todayRides = item.rides.map((ride2) => {
        const saved = state.rides.find((r) => r.id === ride2.id);
        return saved ? { ...ride2, srpe: saved.srpe } : ride2;
      });
      return {
        ...getDates(now, CONFIG.daysAhead),
        ...item.summary,
        scores: state.scores,
        todayRides,
        refreshAt: item.at + ttl
      };
    } catch {
      return null;
    }
  }
  function cacheSummary(data, now) {
    const { planned, completed, intervals, nextWorkout, chartError } = data;
    const rides = data.todayRides.map(({ id, name, start, srpe, durationMin, distanceKm, tss, avgWatts }) => ({ id, name, start, srpe, durationMin, distanceKm, tss, avgWatts }));
    const { fm, path } = storage();
    fm.writeString(path, JSON.stringify({
      date: formatDate(data.today),
      at: now.getTime(),
      rides,
      summary: { planned, completed, intervals, nextWorkout, chartError }
    }));
  }
  async function dashboard(state, now = /* @__PURE__ */ new Date(), fetchData = getBlocksData) {
    const cached = readCache(state, now);
    if (cached) return cached;
    const data = await fetchData();
    try {
      cacheSummary(data, now);
    } catch {
    }
    rememberDashboard(data);
    return data;
  }

  // src/ui/common.js
  var C = {
    background: "#0D1116",
    panel: "#192028",
    line: "#333F49",
    text: "#F5F7FA",
    secondary: "#B1BDCA",
    accent: "#BEF56D",
    tint: "#253423"
  };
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
  function tap(stack, title, id) {
    if (typeof stack.setAction === "function") stack.setAction(title, { id });
  }

  // src/ui/format.js
  var months = ["\u044F\u043D\u0432", "\u0444\u0435\u0432", "\u043C\u0430\u0440", "\u0430\u043F\u0440", "\u043C\u0430\u044F", "\u0438\u044E\u043D", "\u0438\u044E\u043B", "\u0430\u0432\u0433", "\u0441\u0435\u043D", "\u043E\u043A\u0442", "\u043D\u043E\u044F", "\u0434\u0435\u043A"];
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

  // src/ui/workout.js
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
    tap(heading, "\u041E\u0446\u0435\u043D\u0438\u0442\u044C \u043F\u043E\u0435\u0437\u0434\u043A\u0443", "after");
    label(heading, "\u041F\u041E\u0415\u0417\u0414\u041A\u0410 \u0421\u0415\u0413\u041E\u0414\u041D\u042F", Font.boldSystemFont(11.5), C.secondary);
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
    label(line, "\u0414\u0410\u041B\u0415\u0415", Font.boldSystemFont(11.5), C.secondary);
    line.addSpacer();
    const workout = data.nextWorkout;
    if (workout) {
      tap(next, "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u043F\u043B\u0430\u043D", "plan");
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
    label(heading, caption, Font.boldSystemFont(11.5), C.secondary);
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
      const font = Font.mediumSystemFont(11.5);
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

  // src/ui/overview.js
  var plannedMetrics = [
    ["time", "\u0412\u0440\u0435\u043C\u044F"],
    ["load", "\u041D\u0430\u0433\u0440\u0443\u0437\u043A\u0430, TSS"]
  ];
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
    panel.addSpacer(5);
    const totals2 = row(panel, 19);
    function stat(type, title) {
      label(totals2, title, Font.mediumSystemFont(compact ? 12 : 13), C.secondary);
      totals2.addSpacer(5);
      label(totals2, formatValue(completed[type], type), Font.semiboldSystemFont(compact ? 13 : 14));
    }
    stat("distance", "\u0414\u0438\u0441\u0442\u0430\u043D\u0446\u0438\u044F");
    totals2.addSpacer();
    const divider = totals2.addStack();
    divider.size = new Size(1, 13);
    divider.backgroundColor = new Color(C.line);
    totals2.addSpacer();
    stat("elevation", "\u041D\u0430\u0431\u043E\u0440");
  }
  function checkinButton(parent, action, title, symbol, active, done) {
    const button = row(parent);
    tap(button, title, action);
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
  function addWeek(widget, data, compact, showPlan) {
    const top = row(widget);
    const before = Object.keys(data.scores).length > 0;
    const pending = data.todayRides.some((ride2) => !rating(ride2));
    const score = rating(data.todayRides[0]);
    if (showPlan) checkinButton(top, "home", "\u041D\u0430\u0437\u0430\u0434", "chevron.left", true, false);
    else checkinButton(top, "before", "\u0414\u043E \u0441\u0442\u0430\u0440\u0442\u0430", "sun.max.fill", !before && !data.todayRides.length, before);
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
    const refresh = row(top);
    tap(refresh, "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0434\u0430\u043D\u043D\u044B\u0435 BLOCKS", "refresh");
    label(
      refresh,
      weekRange(data.weekStart, data.weekEnd) + " \u21BB",
      Font.semiboldSystemFont(compact ? 12 : 13),
      C.secondary
    );
    widget.addSpacer(compact ? 6 : 9);
    const panel = column(widget);
    panel.backgroundColor = new Color(C.panel);
    panel.cornerRadius = 15;
    panel.setPadding(9, 12, 7, 12);
    const width = compact ? 77 : 80;
    const heading = row(panel);
    const small = Font.boldSystemFont(12);
    label(heading, "\u041D\u0435\u0434\u0435\u043B\u044F", small, C.secondary);
    heading.addSpacer();
    numberCell(heading, "\u0424\u0430\u043A\u0442", width, small, C.accent);
    numberCell(heading, "\u041F\u043B\u0430\u043D", width, small, C.secondary);
    panel.addSpacer(3);
    for (const [type, name] of plannedMetrics) {
      const actual = data.completed[type];
      const plan = data.planned[type];
      const line = row(panel, compact ? 27 : 29);
      const caption = column(line);
      label(caption, name, Font.mediumSystemFont(compact ? 12 : 13));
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
  function createWidget(data, showPlan = false) {
    const widget = new ListWidget();
    widget.backgroundColor = new Color(C.background);
    const screen = Device.screenSize();
    const compact = Math.min(screen.width, screen.height) <= 375;
    const inset = compact ? 12 : 15;
    widget.setPadding(inset, inset, inset, inset);
    addWeek(widget, data, compact, showPlan);
    widget.addSpacer(compact ? 9 : 12);
    const anotherToday = data.nextWorkout?.date === formatDate(data.today);
    if (!showPlan && data.todayRides.length && !anotherToday) addResult(widget, data);
    else addWorkout(widget, data, compact);
    widget.refreshAfterDate = new Date(data.refreshAt || Date.now() + CONFIG.refreshMinutes * 6e4);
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

  // src/ui/checkin.js
  function control(parent, title, id, width, height, selected, size = 15) {
    const box = row(parent);
    box.size = new Size(width, height);
    box.backgroundColor = new Color(selected ? C.accent : C.panel);
    box.cornerRadius = Math.min(12, height / 3);
    box.addSpacer();
    label(box, title, Font.boldSystemFont(size), selected ? C.background : C.text);
    box.addSpacer();
    if (id) tap(box, title, id);
  }
  function createCheckin(state) {
    const widget = new ListWidget();
    widget.backgroundColor = new Color(C.background);
    widget.setPadding(13, 14, 13, 14);
    widget.refreshAfterDate = new Date(Date.now() + 10 * 6e4);
    if (state.page === "before") {
      renderDaily(widget, state);
    } else {
      const top = row(widget);
      control(top, "\u2039 \u041D\u0430\u0437\u0430\u0434", "home", 72, 29, false, 13);
      top.addSpacer();
      label(top, "\u041F\u041E\u0421\u041B\u0415 \u041F\u041E\u0415\u0417\u0414\u041A\u0418", Font.boldSystemFont(11), C.secondary);
      const ride2 = state.rides[state.index];
      if (!ride2) {
        widget.addSpacer();
        label(widget, "\u0421\u0435\u0433\u043E\u0434\u043D\u044F \u043F\u043E\u043A\u0430 \u043D\u0435\u0442 \u043F\u043E\u0435\u0437\u0434\u043E\u043A", Font.boldSystemFont(18));
        widget.addSpacer(6);
        label(widget, "\u041E\u0431\u043D\u043E\u0432\u0438 \u043F\u043E\u0441\u043B\u0435 \u0441\u0438\u043D\u0445\u0440\u043E\u043D\u0438\u0437\u0430\u0446\u0438\u0438 \u0441 BLOCKS.", Font.mediumSystemFont(12), C.secondary);
        widget.addSpacer();
        control(row(widget), "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C", "refresh", 110, 36, true);
        return widget;
      }
      widget.addSpacer();
      label(widget, ride2.name || "\u0412\u0435\u043B\u043E\u0442\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043A\u0430", Font.boldSystemFont(19));
      const meta = row(widget);
      label(
        meta,
        [ride2.start, rating(ride2) ? "RPE " + ride2.srpe : "\u0421\u0435\u0433\u043E\u0434\u043D\u044F"].filter(Boolean).join("  \xB7  "),
        Font.mediumSystemFont(13),
        C.secondary
      );
      if (state.rides.length > 1) {
        meta.addSpacer();
        control(meta, "\u0414\u0440\u0443\u0433\u0430\u044F \u043F\u043E\u0435\u0437\u0434\u043A\u0430 \u203A", "next", 125, 29, false, 12);
      }
      widget.addSpacer();
      label(widget, "\u041D\u0430\u0441\u043A\u043E\u043B\u044C\u043A\u043E \u0442\u044F\u0436\u0435\u043B\u043E \u0431\u044B\u043B\u043E?", Font.boldSystemFont(17));
      widget.addSpacer(4);
      label(widget, "RPE   \xB7   1 \u2014 \u043B\u0435\u0433\u043A\u043E, 10 \u2014 \u043C\u0430\u043A\u0441\u0438\u043C\u0443\u043C", Font.mediumSystemFont(13), C.secondary);
      widget.addSpacer(12);
      for (const first of [1, 6]) {
        const numbers = row(widget);
        for (let n = first; n < first + 5; n++) {
          if (n !== first) numbers.addSpacer();
          const selected = rating(ride2) === n;
          const key2 = row(numbers);
          key2.size = new Size(49, 46);
          key2.cornerRadius = 12;
          key2.backgroundColor = new Color(rpePalette[n - 1]);
          if (selected) {
            key2.borderWidth = 3;
            key2.borderColor = new Color(C.accent);
          }
          key2.addSpacer();
          label(key2, String(n), Font.boldSystemFont(20), n <= 2 ? "#FFFFFF" : "#172229");
          key2.addSpacer();
          tap(key2, `RPE ${n}`, `rpe:${encodeURIComponent(ride2.id)}:${n}`);
        }
        widget.addSpacer(7);
      }
      widget.addSpacer();
      label(widget, state.error || "\u041D\u0430\u0436\u043C\u0438 \u0447\u0438\u0441\u043B\u043E, \u0447\u0442\u043E\u0431\u044B \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0432 BLOCKS", Font.mediumSystemFont(12), C.secondary);
    }
    return widget;
  }
  var rpePalette = [
    "#7E8CB0",
    "#6E86C4",
    "#6FA97F",
    "#BAD5C9",
    "#DFDCBB",
    "#E2DCB7",
    "#E1CAB6",
    "#E0C2B4",
    "#DFBAB6",
    "#D1AFAF"
  ];
  var choiceColors = ["#FF847D", "#FFB274", "#F5D17B", "#BBE77E", "#66DEC0"];
  var questions = [
    "\u041A\u0430\u043A \u0432\u044B \u0441\u0435\u0431\u044F \u0447\u0443\u0432\u0441\u0442\u0432\u0443\u0435\u0442\u0435 \u0441\u0435\u0433\u043E\u0434\u043D\u044F?",
    "\u0421\u043A\u043E\u043B\u044C\u043A\u043E \u0443 \u0432\u0430\u0441 \u044D\u043D\u0435\u0440\u0433\u0438\u0438?",
    "\u041A\u0430\u043A \u0432\u044B \u0441\u043F\u0430\u043B\u0438?",
    "\u041A\u0430\u043A \u0447\u0443\u0432\u0441\u0442\u0432\u0443\u044E\u0442 \u0441\u0435\u0431\u044F \u043C\u044B\u0448\u0446\u044B?",
    "\u041A\u0430\u043A\u043E\u0439 \u0443 \u0432\u0430\u0441 \u0443\u0440\u043E\u0432\u0435\u043D\u044C \u0441\u0442\u0440\u0435\u0441\u0441\u0430?",
    "\u041A\u0430\u043A\u043E\u0435 \u0443 \u0432\u0430\u0441 \u043D\u0430\u0441\u0442\u0440\u043E\u0435\u043D\u0438\u0435?"
  ];
  function answerIndex(field, scores) {
    const value = scores[field];
    if (!Number.isFinite(value)) return -1;
    return field === "prs" ? Math.round(value * 4 / 10) : value - 1;
  }
  function renderReview(widget, state, small) {
    const top = row(widget);
    label(top, "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u043E\u0442\u0432\u0435\u0442\u043E\u0432", Font.boldSystemFont(18));
    top.addSpacer();
    control(top, "\u041E\u0442\u043C\u0435\u043D\u0430", "home", 75, 29, false, 13);
    widget.addSpacer();
    dailyFields.forEach(([field, title, answers], i) => {
      const line = row(widget, small ? 30 : 34);
      const index = answerIndex(field, state.draft);
      label(line, i === 0 ? "\u0421\u0430\u043C\u043E\u0447\u0443\u0432\u0441\u0442\u0432\u0438\u0435" : title, Font.mediumSystemFont(14), C.secondary);
      line.addSpacer();
      label(
        line,
        (answers[index] || "\u041F\u0440\u043E\u043F\u0443\u0449\u0435\u043D\u043E") + "  \u203A",
        Font.semiboldSystemFont(14),
        choiceColors[index] || C.secondary
      );
      tap(line, "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u043E\u0442\u0432\u0435\u0442", "edit:" + field);
    });
    widget.addSpacer();
    if (state.error) {
      label(widget, state.error, Font.mediumSystemFont(12), choiceColors[0]);
      widget.addSpacer(4);
    }
    const changed = dailyFields.some(([field]) => state.draft[field] !== state.scores[field]);
    const bottom = row(widget);
    control(bottom, "\u2039 \u041D\u0430\u0437\u0430\u0434", "back", 85, 34, false, 14);
    bottom.addSpacer();
    control(bottom, changed ? "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C" : "\u0413\u043E\u0442\u043E\u0432\u043E", changed ? "submit" : "home", 149, 34, true, 15);
  }
  function renderDaily(widget, state) {
    const screen = Device.screenSize();
    const small = Math.min(screen.width, screen.height) <= 375;
    const step = state.step ?? 0;
    if (step === dailyFields.length) return renderReview(widget, state, small);
    const [field, title, labels] = dailyFields[step];
    const top = row(widget);
    control(top, "\u2039 \u041D\u0430\u0437\u0430\u0434", step ? "back" : "home", 76, 29, false, 13);
    top.addSpacer();
    label(top, `\u0414\u043E \u0441\u0442\u0430\u0440\u0442\u0430   ${step + 1}/${dailyFields.length}`, Font.semiboldSystemFont(13), C.accent);
    top.addSpacer();
    control(top, "\u0417\u0430\u043A\u0440\u044B\u0442\u044C", "home", 76, 29, false, 13);
    widget.addSpacer(9);
    const steps = row(widget);
    dailyFields.forEach(([key2], i) => {
      if (i) steps.addSpacer();
      const segment = steps.addStack();
      segment.size = new Size(small ? 41 : 45, 3);
      segment.cornerRadius = 1.5;
      segment.backgroundColor = new Color(i === step ? C.accent : Number.isFinite(state.draft[key2]) ? "#739856" : C.line);
    });
    widget.addSpacer();
    const question = label(widget, questions[step], Font.boldSystemFont(small ? 17 : 18));
    question.lineLimit = 2;
    widget.addSpacer();
    const current = answerIndex(field, state.draft);
    labels.forEach((text, i) => {
      if (i) widget.addSpacer(5);
      const selected = current === i;
      const option = row(widget, small ? 33 : 37);
      option.backgroundColor = new Color(selected ? choiceColors[i] : C.panel);
      option.cornerRadius = 11;
      option.addSpacer(13);
      const dot = option.addStack();
      dot.size = new Size(9, 9);
      dot.cornerRadius = 4.5;
      dot.backgroundColor = new Color(selected ? C.background : choiceColors[i]);
      option.addSpacer(10);
      label(option, text, Font.semiboldSystemFont(15), selected ? C.background : C.text);
      option.addSpacer();
      label(option, selected ? "\u2713" : "\u203A", Font.boldSystemFont(17), selected ? C.background : C.secondary);
      option.addSpacer(14);
      const n = field === "prs" ? recoveryValues[i] : i + 1;
      tap(option, title + " \u2014 " + text, `pick:${field}:${n}`);
    });
    widget.addSpacer();
    const skip = row(widget, 24);
    skip.addSpacer();
    label(skip, current < 0 ? "\u041F\u0440\u043E\u043F\u0443\u0441\u0442\u0438\u0442\u044C" : "\u041E\u0441\u0442\u0430\u0432\u0438\u0442\u044C \u043E\u0442\u0432\u0435\u0442", Font.mediumSystemFont(13), C.secondary);
    skip.addSpacer();
    tap(skip, "\u041F\u0435\u0440\u0435\u0439\u0442\u0438 \u0434\u0430\u043B\u044C\u0448\u0435", "skip:" + field);
  }

  // src/widget.js
  async function main() {
    try {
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
  return __toCommonJS(widget_exports);
})();
CyclingWidget.main();
