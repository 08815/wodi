const { io } = require("socket.io-client");
const { createMemoryStore } = require("../server/store-memory");
const { createUndercoverServer } = require("../server/app");

async function startTestServer() {
  const app = createUndercoverServer({ store: createMemoryStore() });
  const address = await app.listen(0);
  return { app, base: "http://127.0.0.1:" + address.port };
}

function readCookie(response) {
  const raw = response.headers.getSetCookie
    ? response.headers.getSetCookie()[0]
    : response.headers.get("set-cookie");
  return raw ? raw.split(";")[0] : "";
}

async function registerUser(base, prefix) {
  const suffix = Date.now().toString(36) + Math.floor(Math.random() * 1000);
  const username = (prefix + suffix).slice(0, 20);
  const response = await fetch(base + "/api/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password: "password123", displayName: prefix })
  });
  if (!response.ok) throw new Error("注册测试账号失败：" + response.status);
  const data = await response.json();
  return { cookie: readCookie(response), user: data.user };
}

async function fetchJson(base, path, options) {
  const opts = options || {};
  const response = await fetch(base + path, opts);
  return { status: response.status, data: await response.json() };
}

function createClient(base, cookie) {
  const socket = io(base, {
    transports: ["websocket"],
    forceNew: true,
    reconnection: false,
    extraHeaders: cookie ? { Cookie: cookie } : {}
  });
  let latest = { public: null, you: null };
  const waiters = [];
  socket.on("room:state", (payload) => {
    latest = payload;
    for (const waiter of waiters.slice()) {
      if (waiter.predicate(payload)) {
        clearTimeout(waiter.timer);
        waiters.splice(waiters.indexOf(waiter), 1);
        waiter.resolve(payload);
      }
    }
  });

  function connect(timeout = 4000) {
    if (socket.connected) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("连接服务器超时")), timeout);
      socket.once("connect", () => { clearTimeout(timer); resolve(); });
      socket.once("connect_error", (error) => { clearTimeout(timer); reject(error); });
    });
  }

  function waitState(predicate, timeout = 5000) {
    if (latest.public && predicate(latest)) return Promise.resolve(latest);
    return new Promise((resolve, reject) => {
      const waiter = { predicate, resolve };
      waiter.timer = setTimeout(() => {
        const index = waiters.indexOf(waiter);
        if (index >= 0) waiters.splice(index, 1);
        reject(new Error("等待房间状态超时"));
      }, timeout);
      waiters.push(waiter);
    });
  }

  function emitAck(event, payload, timeout = 5000) {
    return new Promise((resolve, reject) => {
      socket.timeout(timeout).emit(event, payload || {}, (error, response) => {
        if (error) reject(new Error("等待操作响应超时：" + event));
        else if (!response || response.ok === false) reject(new Error(response && response.error ? response.error : "操作失败"));
        else resolve(response);
      });
    });
  }

  return {
    socket,
    connect,
    waitState,
    emitAck,
    get latest() { return latest; },
    close() { socket.disconnect(); }
  };
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = {
  startTestServer,
  registerUser,
  fetchJson,
  readCookie,
  createClient,
  delay
};
