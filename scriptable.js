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
        apiUrl: "https://intervals.icu/api/v1/athlete/0",
        daysAhead: 14,
        refreshMinutes: 30,
        keyName: "intervals_api_key"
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
  function durationSeconds(duration) {
    if (Number.isFinite(duration)) return duration;
    if (!Number.isFinite(duration?.value)) return null;
    const unit = String(duration.units || duration.unit || "s").toLowerCase();
    if (unit.startsWith("min")) return duration.value * 60;
    if (unit.startsWith("h")) return duration.value * 3600;
    return duration.value;
  }
  function powerTarget(step, ftp) {
    const resolved = step._power;
    const power = resolved && (Number.isFinite(resolved.value) || Number.isFinite(resolved.start)) ? { ...resolved, units: "w" } : step.power;
    if (!power) return null;
    const value = typeof power.value === "object" && power.value ? power.value : power;
    const start = value.start ?? value.low ?? value.value;
    const end = value.end ?? value.high ?? value.value;
    if (![start, end].every((n) => Number.isFinite(n) && n >= 0)) return null;
    const units = String(power.units || power.unit || "").toLowerCase();
    let scale = 1;
    if (units.includes("ftp")) {
      if (!Number.isFinite(ftp) || ftp <= 0) return null;
      scale = !units.includes("%") && Math.max(start, end) <= 1 ? ftp : ftp / 100;
    } else if (units !== "w" && !units.includes("watt")) {
      return null;
    }
    const mid = (start + end) / 2;
    return {
      startWatts: (step.ramp ? start : mid) * scale,
      endWatts: (step.ramp ? end : mid) * scale
    };
  }
  function workoutIntervals(doc, ftp = doc?.ftp) {
    const intervals = [];
    let budget = 4096;
    function visit(steps, depth) {
      if (!Array.isArray(steps)) return;
      if (depth > 12) {
        budget = 0;
        return;
      }
      for (const step of steps) {
        if (--budget < 0) break;
        if (!step) continue;
        if (Array.isArray(step.steps)) {
          const reps = Math.max(1, Math.floor(step.reps) || 1);
          for (let i = 0; i < reps && budget > 0 && step.steps.length; i++) {
            visit(step.steps, depth + 1);
          }
        } else {
          const duration = durationSeconds(step.duration);
          if (duration > 0) {
            const target = powerTarget(step, ftp);
            const units = step.power?.units || step.power?.unit;
            intervals.push({ duration, ...target, needsFtp: !target && /ftp/i.test(units) });
          }
        }
      }
    }
    visit(doc?.steps, 0);
    return intervals;
  }
  function plannedTime(event) {
    if (event.moving_time > 0) return event.moving_time;
    const duration = durationSeconds(event.workout_doc?.duration);
    if (duration > 0) return duration;
    return sum(workoutIntervals(event.workout_doc), (step) => step.duration);
  }
  function totals(items, planned) {
    const metric = (read) => !planned && !items.length ? 0 : sum(items, read);
    return {
      time: metric(planned ? plannedTime : (item) => item.moving_time),
      load: metric((item) => item.icu_training_load),
      distance: metric((item) => item.distance ?? item.workout_doc?.distance),
      elevation: metric((item) => item.total_elevation_gain)
    };
  }
  function isCycling(item) {
    return typeof item?.type === "string" && /(ride$|cycling|bicycle|biking$)/i.test(item.type);
  }
  function day(item) {
    return String(item.start_date_local || "").slice(0, 10);
  }
  function hasId(id) {
    return id != null && id !== "";
  }
  function summarize(dates, events, activities) {
    const start = formatDate(dates.weekStart);
    const end = formatDate(dates.weekEnd);
    const today = formatDate(dates.today);
    const horizon = formatDate(dates.horizon);
    const rides = activities.filter((a) => isCycling(a) && day(a) >= start && day(a) <= today);
    const sessions = events.filter((e) => isCycling(e) && (!e.category || e.category === "WORKOUT"));
    const paired = new Set(rides.map((a) => a.paired_event_id).filter(hasId).map(String));
    const next = sessions.filter((e) => day(e) >= today && day(e) <= horizon && !hasId(e.paired_activity_id) && !paired.has(String(e.id))).sort((a, b) => a.start_date_local.localeCompare(b.start_date_local))[0];
    return {
      ...dates,
      planned: totals(sessions.filter((e) => day(e) >= start && day(e) <= end), true),
      completed: totals(rides, false),
      nextWorkout: next ? { ...next, moving_time: plannedTime(next) } : null,
      intervals: workoutIntervals(next?.workout_doc)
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
  function ride(item, date) {
    return {
      id: item.iid ?? item.id,
      type: "Ride",
      name: item.title || item.name,
      start_date_local: date,
      moving_time: scaled(item.durationMin, 60),
      icu_training_load: item.tss,
      distance: scaled(item.distanceKm, 1e3),
      total_elevation_gain: item.elevationM
    };
  }
  function normalized(text) {
    return String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
  }
  async function pairToday(call, events, rides, today) {
    const available = events.filter((e) => e.start_date_local.startsWith(today) && !e.paired_activity_id);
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
        match.paired_activity_id = activity.id || true;
        available.splice(available.indexOf(match), 1);
      }
    }
  }
  function toSteps(blocks, target, depth = 0) {
    if (!Array.isArray(blocks) || depth > 12) return [];
    return blocks.filter(Boolean).map((block) => {
      const mode = block.target || target;
      if (Array.isArray(block.children)) {
        return { reps: block.reps, steps: toSteps(block.children, mode, depth + 1) };
      }
      const step = { duration: block.dur };
      if (mode && mode !== "power") return step;
      if (Number.isFinite(block.power)) {
        step.power = { value: block.power, units: "%ftp" };
      }
      return step;
    });
  }
  async function addChart(call, data) {
    const workout = data.nextWorkout;
    if (!workout?.id) return;
    const [detail, profile] = await Promise.all([
      call("get_plan_workout", { date: workout.start_date_local.slice(0, 10), iid: workout.id }),
      call("get_athlete_profile").catch(() => null)
    ]);
    const steps = toSteps(detail.blocks, detail.target);
    const ftp = profile?.effective?.ftp;
    data.intervals = workoutIntervals({ steps, ftp });
    if (!workout.moving_time && data.intervals.length) {
      workout.moving_time = data.intervals.reduce((sum2, item) => sum2 + item.duration, 0);
    }
  }
  async function readBlocks(call, now = /* @__PURE__ */ new Date()) {
    const dates = getDates(now, CONFIG.daysAhead);
    const today = formatDate(dates.today);
    const from = formatDate(dates.weekStart);
    const endDate = formatDate(new Date(Math.max(dates.weekEnd, dates.horizon)));
    const [plan, log] = await Promise.all([
      call("get_plan", { startDate: from, endDate }),
      call("list_activities", { from, to: today, limit: 100 })
    ]);
    if (!Array.isArray(plan.days) || !Array.isArray(log.activities)) {
      throw new Error("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u043F\u043B\u0430\u043D \u0438\u043B\u0438 \u0441\u043F\u0438\u0441\u043E\u043A \u043F\u043E\u0435\u0437\u0434\u043E\u043A BLOCKS.");
    }
    const events = [];
    for (const day2 of plan.days) {
      for (const workout of day2.workouts || []) {
        if (workout.sport !== "cycling") continue;
        const time = /^\d{2}:\d{2}$/.test(workout.time) ? "T" + workout.time : "";
        const event = ride(workout, day2.date + time);
        if (workout.done === true || workout.completed === true) event.paired_activity_id = true;
        events.push(event);
      }
    }
    const rides = log.activities.filter((item) => item.sport === "cycling");
    await pairToday(call, events, rides, today);
    const data = summarize(dates, events, rides.map((item) => ride(item, item.date)));
    data.source = "BLOCKS";
    try {
      await addChart(call, data);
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
  var KEY;
  var init_blocks = __esm({
    "src/blocks.js"() {
      init_config();
      init_mcp();
      init_training();
      KEY = "blocks_mcp_token";
    }
  });

  // src/api.js
  async function loadJSON(url, key) {
    const request = new Request(url);
    request.timeoutInterval = 10;
    request.headers = {
      Authorization: "Basic " + Data.fromString("API_KEY:" + key).toBase64String()
    };
    let data;
    try {
      data = await request.loadJSON();
    } catch {
    }
    const status = request.response?.statusCode;
    if (status === 401 || status === 403) {
      throw new Error("\u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043A\u043B\u044E\u0447 Intervals.icu \u0438 \u043F\u0440\u0430\u0432\u0430 \u043D\u0430 \u0447\u0442\u0435\u043D\u0438\u0435 \u043A\u0430\u043B\u0435\u043D\u0434\u0430\u0440\u044F \u0438 \u043F\u043E\u0435\u0437\u0434\u043E\u043A.");
    }
    if (status && status !== 200) {
      throw new Error(`Intervals.icu \u0432\u0435\u0440\u043D\u0443\u043B \u043E\u0448\u0438\u0431\u043A\u0443 HTTP ${status}.`);
    }
    if (!data) throw new Error("\u041F\u0440\u043E\u0432\u0435\u0440\u044C \u043F\u043E\u0434\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u0435 \u043A \u0438\u043D\u0442\u0435\u0440\u043D\u0435\u0442\u0443 \u0438 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E\u0441\u0442\u044C Intervals.icu.");
    return data;
  }
  async function getWidgetData() {
    const key = Keychain.contains(CONFIG.keyName) && Keychain.get(CONFIG.keyName).trim();
    if (!key) throw new Error(`\u0412 Keychain \u043D\u0435\u0442 \u043A\u043B\u044E\u0447\u0430 ${CONFIG.keyName}.`);
    const dates = getDates(/* @__PURE__ */ new Date(), CONFIG.daysAhead);
    const oldest = formatDate(dates.weekStart);
    const newest = formatDate(new Date(Math.max(dates.weekEnd, dates.horizon)));
    const [events, activities] = await Promise.all([
      loadJSON(
        `${CONFIG.apiUrl}/events?oldest=${oldest}&newest=${newest}&category=WORKOUT&resolve=true`,
        key
      ),
      loadJSON(
        `${CONFIG.apiUrl}/activities?oldest=${oldest}&newest=${formatDate(dates.today)}`,
        key
      )
    ]);
    if (!Array.isArray(events) || !Array.isArray(activities)) {
      throw new Error("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u043F\u043B\u0430\u043D \u0438\u043B\u0438 \u0441\u043F\u0438\u0441\u043E\u043A \u043F\u043E\u0435\u0437\u0434\u043E\u043A Intervals.icu.");
    }
    const data = summarize(dates, events, activities);
    if (data.intervals.some((step) => step.needsFtp)) {
      const athlete = await loadJSON(CONFIG.apiUrl, key).catch(() => null);
      const type = data.nextWorkout.type;
      const settings = Array.isArray(athlete?.sportSettings) ? athlete.sportSettings : [];
      const sport = settings.find((s) => s.types?.includes(type)) || settings.find((s) => s.types?.includes("Ride"));
      const indoor = type === "VirtualRide" && sport?.indoor_ftp;
      const ftp = indoor || sport?.ftp || athlete?.icu_ftp;
      if (ftp > 0) data.intervals = workoutIntervals(data.nextWorkout.workout_doc, ftp);
    }
    return data;
  }
  var init_api = __esm({
    "src/api.js"() {
      init_config();
      init_training();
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
    const day2 = date.slice(0, 10);
    if (day2 === formatDate(today)) return "\u0421\u0435\u0433\u043E\u0434\u043D\u044F";
    if (day2 === formatDate(shiftDate(today, 1))) return "\u0417\u0430\u0432\u0442\u0440\u0430";
    const [y, m, d] = day2.split("-").map(Number);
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
  function addWeek(widget, data, compact) {
    const top = row(widget);
    const bike = SFSymbol.named("bicycle");
    if (bike) {
      const icon = top.addImage(bike.image);
      icon.tintColor = new Color(C.accent);
      icon.imageSize = new Size(24, 19);
      top.addSpacer(7);
    }
    label(top, data.source || "Intervals.icu", Font.boldSystemFont(16));
    top.addSpacer();
    label(top, weekRange(data.weekStart, data.weekEnd), Font.semiboldSystemFont(13), C.secondary);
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
    for (const [type, name] of metrics) {
      const actual = data.completed[type];
      const plan = data.planned[type];
      const line = row(panel, compact ? 24 : 27);
      const caption = column(line);
      label(caption, type === "load" && data.source === "BLOCKS" ? "\u041D\u0430\u0433\u0440\u0443\u0437\u043A\u0430, TSS" : name, Font.mediumSystemFont(compact ? 11 : 12));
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
  }
  function powerColor(watts) {
    if (watts < 100) return "#748BA6";
    if (watts < 150) return "#6DA9FB";
    if (watts < 200) return "#51D6C1";
    if (watts < 250) return "#B5ED72";
    if (watts < 300) return "#FFCF66";
    if (watts < 350) return "#FF975C";
    return "#FF6878";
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
    for (const { duration: seconds, startWatts, endWatts } of intervals) {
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
      ctx.setFillColor(new Color(known ? powerColor((startWatts + endWatts) / 2) : C.secondary));
      ctx.fillPath();
    }
    return ctx.getImage();
  }
  function addWorkout(widget, data, compact) {
    const workout = data.nextWorkout;
    const heading = row(widget);
    label(heading, "\u0421\u041B\u0415\u0414\u0423\u042E\u0429\u0410\u042F \u0422\u0420\u0415\u041D\u0418\u0420\u041E\u0412\u041A\u0410", Font.boldSystemFont(10), C.secondary);
    heading.addSpacer();
    if (!workout) {
      widget.addSpacer(8);
      label(widget, "\u0412\u0435\u043B\u043E\u0442\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043E\u043A \u0432 \u043F\u043B\u0430\u043D\u0435 \u043D\u0435\u0442", Font.boldSystemFont(17));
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
    label(badge, workoutDay(workout.start_date_local, data.today), Font.boldSystemFont(11), C.accent);
    widget.addSpacer(3);
    const title = String(workout.name || "").replace(/\s+/g, " ").trim();
    const name = label(widget, title || "\u0412\u0435\u043B\u043E\u0442\u0440\u0435\u043D\u0438\u0440\u043E\u0432\u043A\u0430", Font.boldSystemFont(compact ? 17 : 19));
    const peak = data.intervals.reduce((max, step) => Math.max(max, step.startWatts ?? 0, step.endWatts ?? 0), 0);
    const details = [];
    if (workout.moving_time > 0) details.push(formatValue(workout.moving_time, "time"));
    if (Number.isFinite(workout.icu_training_load)) {
      const load = formatValue(workout.icu_training_load, "load");
      details.push(data.source === "BLOCKS" ? `${load} TSS` : `\u041D\u0430\u0433\u0440\u0443\u0437\u043A\u0430 ${load}`);
    }
    if (peak) details.push(`\u041F\u0438\u043A ${Math.round(peak)} \u0412\u0442`);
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
  function createWidget(data) {
    const widget = new ListWidget();
    widget.backgroundColor = new Color(C.background);
    const screen = Device.screenSize();
    const compact = Math.min(screen.width, screen.height) <= 375;
    const inset = compact ? 12 : 15;
    widget.setPadding(inset, inset, inset, inset);
    addWeek(widget, data, compact);
    widget.addSpacer(compact ? 9 : 12);
    addWorkout(widget, data, compact);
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
  var C, months, metrics;
  var init_design = __esm({
    "src/design.js"() {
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
      metrics = [
        ["time", "\u0412\u0440\u0435\u043C\u044F"],
        ["load", "\u041D\u0430\u0433\u0440\u0443\u0437\u043A\u0430"],
        ["distance", "\u0414\u0438\u0441\u0442\u0430\u043D\u0446\u0438\u044F"],
        ["elevation", "\u041D\u0430\u0431\u043E\u0440 \u0432\u044B\u0441\u043E\u0442\u044B"]
      ];
    }
  });

  // src/widget.js
  var require_widget = __commonJS({
    "src/widget.js"() {
      init_blocks();
      init_api();
      init_design();
      async function main() {
        let widget;
        try {
          const useIntervals = String(args.widgetParameter || "").trim().toLowerCase() === "intervals";
          const data = useIntervals ? await getWidgetData() : await getBlocksData();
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
    }
  });
  require_widget();
})();
