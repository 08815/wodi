const test = require("node:test");
const assert = require("node:assert/strict");
const { startTestServer, registerUser, readCookie } = require("./helpers");

test("HTTP 页面、健康检查、注册登录和禁止暴露源码目录", async (t) => {
  const { app, base } = await startTestServer();
  t.after(() => app.close());

  const home = await fetch(base + "/");
  assert.equal(home.status, 200);
  assert.match(await home.text(), /谁是卧底/);

  const online = await fetch(base + "/online");
  assert.equal(online.status, 200);
  assert.match(await online.text(), /在线联机/);

  const profile = await fetch(base + "/profile");
  assert.equal(profile.status, 200);
  assert.match(await profile.text(), /个人中心/);

  const script = await fetch(base + "/web/online.js");
  assert.equal(script.status, 200);
  assert.match(await script.text(), /OnlineUI/);

  const blocked = await fetch(base + "/server/config.js");
  assert.equal(blocked.status, 404);

  const health = await fetch(base + "/healthz");
  assert.equal(health.status, 200);
  const healthData = await health.json();
  assert.equal(healthData.ok, true);
  assert.equal(healthData.driver, "memory");

  const missing = await fetch(base + "/api/not-found");
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).ok, false);

  const username = "tester" + Date.now().toString(36);
  const registerResponse = await fetch(base + "/api/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password: "password123", displayName: "测试侦探" })
  });
  assert.equal(registerResponse.status, 201);
  const rawCookie = registerResponse.headers.getSetCookie
    ? registerResponse.headers.getSetCookie()[0]
    : registerResponse.headers.get("set-cookie");
  assert.match(rawCookie, /HttpOnly/i);
  assert.match(rawCookie, /SameSite=Lax/i);
  const cookie = readCookie(registerResponse);
  const registered = await registerResponse.json();
  assert.equal(registered.user.username, username);
  assert.ok(registered.user.createdAt);

  const me = await fetch(base + "/api/me", { headers: { Cookie: cookie } });
  const meData = await me.json();
  assert.equal(meData.user.displayName, "测试侦探");
  assert.equal(me.headers.get("cache-control"), "no-store");

  const stats = await (await fetch(base + "/api/me/stats", { headers: { Cookie: cookie } })).json();
  assert.deepEqual(stats.stats, {
    games: 0, wins: 0, civilianGames: 0, civilianWins: 0,
    undercoverGames: 0, undercoverWins: 0,
    winRate: 0, civilianWinRate: 0, undercoverWinRate: 0
  });
  const history = await (await fetch(base + "/api/me/history", { headers: { Cookie: cookie } })).json();
  assert.deepEqual(history.history, []);

  const rename = await fetch(base + "/api/me", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ displayName: "新昵称" })
  });
  assert.equal(rename.status, 200);
  assert.equal((await rename.json()).user.displayName, "新昵称");

  const duplicate = await fetch(base + "/api/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password: "password123" })
  });
  assert.equal(duplicate.status, 409);

  const wrong = await fetch(base + "/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password: "wrong-password" })
  });
  assert.equal(wrong.status, 401);

  const login = await fetch(base + "/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password: "password123" })
  });
  assert.equal(login.status, 200);
  const loginCookie = readCookie(login);

  const logout = await fetch(base + "/api/logout", {
    method: "POST",
    headers: { Cookie: loginCookie }
  });
  assert.equal(logout.status, 200);
  const afterLogout = await (await fetch(base + "/api/me", { headers: { Cookie: loginCookie } })).json();
  assert.equal(afterLogout.user, null);

  const host = await registerUser(base, "host");
  assert.ok(host.cookie);
});
