const crypto = require("node:crypto");
const config = require("./config");

const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;
const loginAttempts = new Map();

function scryptAsync(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const key = await scryptAsync(password, salt);
  return "scrypt$" + salt + "$" + key.toString("hex");
}

async function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const expected = Buffer.from(parts[2], "hex");
  const actual = await scryptAsync(password, parts[1]);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function normalizeUsername(value) {
  return String(value || "").trim().toLowerCase();
}

function validateDisplayName(value) {
  const name = String(value || "").trim().replace(/\s+/g, " ");
  if (name.length < 1 || name.length > config.maxDisplayName) {
    return { ok: false, error: "昵称长度需为 1 到 " + config.maxDisplayName + " 个字符" };
  }
  if (/[\u0000-\u001f\u007f]/.test(name)) {
    return { ok: false, error: "昵称包含非法字符" };
  }
  return { ok: true, value: name };
}

function validateRegistration(input) {
  const username = normalizeUsername(input.username);
  if (!USERNAME_PATTERN.test(username)) {
    return { ok: false, error: "用户名需为 3 到 20 位小写字母、数字或下划线" };
  }
  const defaultName = username.slice(0, config.maxDisplayName);
  const nameResult = validateDisplayName(input.displayName || defaultName);
  if (!nameResult.ok) return nameResult;
  const password = String(input.password || "");
  if (password.length < 8 || password.length > 72) {
    return { ok: false, error: "密码长度需为 8 到 72 位" };
  }
  return { ok: true, username, displayName: nameResult.value, password };
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function createSession(store, userId) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + config.sessionDays * 86400000);
  await store.createSession({ tokenHash: hashToken(token), userId, expiresAt });
  return { token, expiresAt };
}

function parseCookies(header) {
  const result = {};
  for (const part of String(header || "").split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(value);
    } catch (error) {
      result[key] = value;
    }
  }
  return result;
}

function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: config.isProduction,
    path: "/",
    maxAge: config.sessionDays * 86400000
  };
}

function clearSessionCookie(res) {
  res.clearCookie(config.cookieName, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.isProduction,
    path: "/"
  });
}

function readSessionToken(req) {
  return parseCookies(req.headers.cookie)[config.cookieName] || "";
}

async function authenticateToken(store, token) {
  if (!token) return null;
  const session = await store.findSession(hashToken(token));
  return session ? session.user : null;
}

function authMiddleware(store) {
  return async (req, res, next) => {
    try {
      const token = readSessionToken(req);
      req.user = await authenticateToken(store, token);
      next();
    } catch (error) {
      next(error);
    }
  };
}

async function socketUser(store, socket) {
  const token = parseCookies(socket.handshake.headers.cookie)[config.cookieName] || "";
  return authenticateToken(store, token);
}

function loginKey(req, username) {
  return String(req.ip || "unknown") + "|" + username;
}

function checkLoginRate(key) {
  const item = loginAttempts.get(key);
  if (!item) return { blocked: false };
  if (item.resetAt <= Date.now()) {
    loginAttempts.delete(key);
    return { blocked: false };
  }
  return { blocked: item.count >= 5, retryAfterMs: item.resetAt - Date.now() };
}

function recordLoginFailure(key) {
  const item = loginAttempts.get(key);
  if (!item || item.resetAt <= Date.now()) {
    loginAttempts.set(key, { count: 1, resetAt: Date.now() + 15 * 60000 });
    return;
  }
  item.count += 1;
}

function clearLoginFailures(key) {
  loginAttempts.delete(key);
}

module.exports = {
  hashPassword,
  verifyPassword,
  normalizeUsername,
  validateDisplayName,
  validateRegistration,
  hashToken,
  createSession,
  parseCookies,
  sessionCookieOptions,
  clearSessionCookie,
  readSessionToken,
  authenticateToken,
  authMiddleware,
  socketUser,
  loginKey,
  checkLoginRate,
  recordLoginFailure,
  clearLoginFailures
};
