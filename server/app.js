const http = require("node:http");
const path = require("node:path");
const express = require("express");
const { Server } = require("socket.io");
const config = require("./config");
const { createApiRouter } = require("./api");
const { createSocketHandlers } = require("./handlers");
const rooms = require("./rooms");

function createUndercoverServer({ store }) {
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, {
    maxHttpBufferSize: 100000,
    cors: config.appOrigin ? { origin: config.appOrigin, credentials: true } : undefined,
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      if (config.appOrigin && origin && origin !== config.appOrigin) {
        callback("origin not allowed", false);
      } else {
        callback(null, true);
      }
    }
  });
  const root = config.rootDir;

  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "same-origin");
    next();
  });
  app.use("/web", express.static(path.join(root, "web"), {
    maxAge: config.isProduction ? "1h" : 0
  }));

  app.get("/", (req, res) => res.sendFile(path.join(root, "index.html")));
  app.get("/online", (req, res) => res.sendFile(path.join(root, "online.html")));
  app.get("/online.html", (req, res) => res.sendFile(path.join(root, "online.html")));
  app.get("/profile", (req, res) => res.sendFile(path.join(root, "profile.html")));
  app.get("/profile.html", (req, res) => res.sendFile(path.join(root, "profile.html")));
  app.use("/api", createApiRouter(store));
  app.get("/healthz", async (req, res) => {
    try {
      await store.health();
      res.json({ ok: true, driver: store.driver, rooms: rooms.roomCount() });
    } catch (error) {
      res.status(503).json({ ok: false, error: "database unavailable" });
    }
  });
  app.use((req, res) => {
    if (req.path.startsWith("/api/")) {
      res.status(404).json({ ok: false, error: "接口不存在" });
    } else {
      res.status(404).send("页面不存在");
    }
  });
  app.use((error, req, res, next) => {
    console.error("[http]", error);
    if (res.headersSent) return next(error);
    res.status(500).json({ ok: false, error: "服务器开小差了，请稍后再试" });
  });

  const socketHandlers = createSocketHandlers({ io, store });
  const sessionCleanup = setInterval(() => {
    store.deleteExpiredSessions().catch((error) => {
      console.error("[auth] 清理会话失败：", error.message);
    });
  }, 60 * 60000);
  if (sessionCleanup.unref) sessionCleanup.unref();

  return {
    app,
    server,
    io,
    store,
    listen(port = config.port) {
      return new Promise((resolve) => {
        server.listen(port, () => resolve(server.address()));
      });
    },
    async close() {
      clearInterval(sessionCleanup);
      socketHandlers.stop();
      rooms.clearAll();
      await new Promise((resolve) => io.close(resolve));
      if (server.listening) {
        await new Promise((resolve) => server.close(() => resolve()));
      }
      await store.close();
    }
  };
}

module.exports = { createUndercoverServer };
