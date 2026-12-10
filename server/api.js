const crypto = require("node:crypto");
const express = require("express");
const config = require("./config");
const {
  authMiddleware,
  checkLoginRate,
  clearLoginFailures,
  clearSessionCookie,
  createSession,
  hashPassword,
  hashToken,
  loginKey,
  normalizeUsername,
  readSessionToken,
  recordLoginFailure,
  sessionCookieOptions,
  validateDisplayName,
  validateRegistration,
  verifyPassword
} = require("./auth");

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    createdAt: user.createdAt
  };
}

function sendError(res, status, message) {
  res.status(status).json({ ok: false, error: message });
}

function withRate(stats) {
  const rate = (value, total) => total ? Math.round((value / total) * 1000) / 10 : 0;
  return {
    ...stats,
    winRate: rate(stats.wins, stats.games),
    civilianWinRate: rate(stats.civilianWins, stats.civilianGames),
    undercoverWinRate: rate(stats.undercoverWins, stats.undercoverGames)
  };
}

function createApiRouter(store) {
  const router = express.Router();
  router.use(express.json({ limit: "16kb" }));
  router.use(authMiddleware(store));
  router.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  router.post("/register", async (req, res) => {
    const result = validateRegistration(req.body || {});
    if (!result.ok) return sendError(res, 400, result.error);
    try {
      const user = await store.createUser({
        id: crypto.randomUUID(),
        username: result.username,
        displayName: result.displayName,
        passwordHash: await hashPassword(result.password)
      });
      const session = await createSession(store, user.id);
      res.cookie(config.cookieName, session.token, sessionCookieOptions());
      res.status(201).json({ ok: true, user: publicUser(user) });
    } catch (error) {
      if (error.code === "USERNAME_TAKEN") return sendError(res, 409, error.message);
      throw error;
    }
  });

  router.post("/login", async (req, res) => {
    const username = normalizeUsername(req.body && req.body.username);
    const password = String((req.body && req.body.password) || "");
    const key = loginKey(req, username);
    const limited = checkLoginRate(key);
    if (limited.blocked) {
      return sendError(res, 429, "登录尝试过多，请稍后再试");
    }
    const user = await store.findUserByUsername(username);
    const valid = user ? await verifyPassword(password, user.passwordHash) : false;
    if (!valid) {
      recordLoginFailure(key);
      return sendError(res, 401, "用户名或密码不正确");
    }
    clearLoginFailures(key);
    const session = await createSession(store, user.id);
    res.cookie(config.cookieName, session.token, sessionCookieOptions());
    res.json({ ok: true, user: publicUser(user) });
  });

  router.post("/logout", async (req, res) => {
    const token = readSessionToken(req);
    if (token) await store.deleteSession(hashToken(token));
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  router.get("/me", (req, res) => {
    res.json({ ok: true, user: publicUser(req.user) });
  });

  router.patch("/me", async (req, res) => {
    if (!req.user) return sendError(res, 401, "请先登录");
    const result = validateDisplayName(req.body && req.body.displayName);
    if (!result.ok) return sendError(res, 400, result.error);
    const user = await store.updateDisplayName(req.user.id, result.value);
    res.json({ ok: true, user: publicUser(user) });
  });

  router.get("/me/stats", async (req, res) => {
    if (!req.user) return sendError(res, 401, "请先登录");
    const stats = await store.getStats(req.user.id);
    res.json({ ok: true, stats: withRate(stats) });
  });

  router.get("/me/history", async (req, res) => {
    if (!req.user) return sendError(res, 401, "请先登录");
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit || "20", 10) || 20, 1), 20);
    const history = await store.getHistory(req.user.id, limit);
    res.json({ ok: true, history });
  });

  return router;
}

module.exports = { createApiRouter };
