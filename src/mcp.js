const ENDPOINT = "https://blocks.zone/api/mcp";
const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];

export class TokenError extends Error {
  constructor() {
    super("BLOCKS не принял токен. Запусти скрипт вручную в Scriptable, чтобы заменить его.");
  }
}

function parseJSON(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// Streamable HTTP can return plain JSON or a series of SSE messages.
export function readReply(body, id) {
  const text = body.trim();
  const direct = parseJSON(text);
  const messages = direct ? [direct] : text.split(/\r?\n\r?\n/).map(event => {
    const data = event.split(/\r?\n/)
      .filter(line => line.startsWith("data:"))
      .map(line => line.slice(5).trimStart());
    return parseJSON(data.join("\n"));
  });
  const reply = messages.find(message => message?.id === id);
  if (reply?.error) {
    throw new Error(`Ошибка MCP в BLOCKS (код ${Number(reply.error.code)}).`);
  }
  if (!reply?.result) throw new Error("BLOCKS вернул неполный ответ MCP.");
  return reply.result;
}

function readTool(result, name) {
  if (result.isError) throw new Error(`BLOCKS не смог выполнить ${name}.`);
  const data = result.structuredContent ?? result.content
    ?.filter(item => item.type === "text")
    .map(item => parseJSON(item.text))
    .find(item => item && typeof item === "object");
  // Some MCP writes return a text acknowledgement rather than a JSON document.
  if (["log_readiness", "log_session_rpe", "set_activity_notes"].includes(name)) {
    if (data?.error || data?.ok === false || data?.success === false) {
      throw new Error(`BLOCKS отклонил запрос ${name}.`);
    }
    if (!data && result.content?.some(item => item.type === "text" && item.text)) return {};
  }
  if (!data) throw new Error(`Не удалось прочитать ответ BLOCKS (${name}).`);
  return data;
}

export async function connect(token) {
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json, text/event-stream",
    "Content-Type": "application/json",
  };
  let sequence = 0;
  async function send(method, params, notify = false) {
    const id = notify ? undefined : ++sequence;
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
      // Preserve an HTTP status if available, without exposing request details.
    }
    const status = request.response?.statusCode;
    if (status === 401 || status === 403) throw new TokenError();
    if (status === 429) throw new Error("Слишком много запросов к BLOCKS. Попробуй позже.");
    if (status && (status < 200 || status >= 300)) {
      throw new Error(`BLOCKS вернул ошибку HTTP ${status}.`);
    }
    if (notify && status >= 200 && status < 300) return;
    if (!text) throw new Error("Нет ответа от BLOCKS. Проверь подключение к интернету.");
    if (method === "initialize") {
      const responseHeaders = request.response?.headers || {};
      const key = Object.keys(responseHeaders).find(k => k.toLowerCase() === "mcp-session-id");
      if (key) headers["Mcp-Session-Id"] = responseHeaders[key];
    }
    return readReply(text, id);
  }

  const result = await send("initialize", {
    protocolVersion: VERSIONS[0],
    clientInfo: { name: "cycling-widget", version: "1.0.0" },
    capabilities: {},
  });
  if (!VERSIONS.includes(result.protocolVersion)) {
    throw new Error("Версия MCP в BLOCKS не поддерживается виджетом.");
  }
  headers["MCP-Protocol-Version"] = result.protocolVersion;
  await send("notifications/initialized", {}, true);

  return async (name, args = {}) => {
    const response = await send("tools/call", { name, arguments: args });
    return readTool(response, name);
  };
}
