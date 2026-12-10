const test = require("node:test");
const assert = require("node:assert/strict");
const { startTestServer, registerUser, createClient, fetchJson } = require("./helpers");

function clientById(clients) {
  return new Map(clients.map((client) => [client.latest.you.playerId, client]));
}

test("三名玩家完整对局、身份隐私和注册用户战绩落库", async (t) => {
  const { app, base } = await startTestServer();
  const hostAccount = await registerUser(base, "host");
  const host = createClient(base, hostAccount.cookie);
  const guestA = createClient(base);
  const guestB = createClient(base);
  const clients = [host, guestA, guestB];
  t.after(async () => {
    clients.forEach((client) => client.close());
    await app.close();
  });
  await Promise.all(clients.map((client) => client.connect()));

  const created = await host.emitAck("room:create", { name: "房主" });
  await guestA.emitAck("room:join", { code: created.roomCode, name: "阿青" });
  await guestB.emitAck("room:join", { code: created.roomCode, name: "老周" });
  await Promise.all(clients.map((client) => client.waitState((state) => state.public.players.length === 3)));
  await host.emitAck("game:start", {});
  await Promise.all(clients.map((client) => client.waitState((state) => state.public.phase === "reveal")));

  const words = new Map();
  for (const client of clients) {
    assert.equal(client.latest.public.words, null);
    assert.equal(client.latest.public.roles, null);
    assert.equal(client.latest.you.role, null);
    assert.equal(client.latest.you.alive, true);
    assert.ok(client.latest.you.word);
    assert.equal(client.latest.public.players.some((player) => "word" in player || "role" in player), false);
    words.set(client.latest.you.playerId, client.latest.you.word);
  }
  const counts = new Map();
  for (const word of words.values()) counts.set(word, (counts.get(word) || 0) + 1);
  const undercoverEntry = Array.from(words.entries()).find(([, word]) => counts.get(word) === 1);
  assert.ok(undercoverEntry);
  const undercoverId = undercoverEntry[0];
  const civilianId = Array.from(words.keys()).find((id) => id !== undercoverId);
  assert.equal(JSON.stringify(host.latest.public).includes(undercoverEntry[1]), false);

  await Promise.all(clients.map((client) => client.emitAck("game:ready", {})));
  await host.waitState((state) => state.public.phase === "describe");
  const byId = clientById(clients);

  let descriptionIndex = 0;
  while (host.latest.public.phase === "describe") {
    const currentId = host.latest.public.currentPlayerId;
    const actor = byId.get(currentId);
    assert.ok(actor);
    descriptionIndex += 1;
    await actor.emitAck("game:describe", { text: "第" + descriptionIndex + "条线索" });
    await host.waitState((state) => state.public.phase === "vote" ||
      state.public.currentPlayerId !== currentId);
  }
  assert.equal(host.latest.public.phase, "vote");

  for (const client of clients) {
    const target = client.latest.you.playerId === undercoverId ? civilianId : undercoverId;
    await client.emitAck("game:vote", { targetId: target });
  }
  await Promise.all(clients.map((client) => client.waitState((state) => state.public.phase === "gameover")));
  assert.equal(host.latest.public.winner, "civilian");
  assert.equal(host.latest.public.roles[undercoverId], "undercover");
  assert.ok(host.latest.you.role);

  const history = await fetchJson(base, "/api/me/history?limit=20", { headers: { Cookie: hostAccount.cookie } });
  const stats = await fetchJson(base, "/api/me/stats", { headers: { Cookie: hostAccount.cookie } });
  assert.equal(history.status, 200);
  assert.equal(history.data.history.length, 1);
  assert.equal(history.data.history[0].role, host.latest.you.role);
  assert.equal(history.data.history[0].won, host.latest.you.role !== "undercover");
  assert.equal(stats.data.stats.games, 1);
  assert.equal(stats.data.stats.wins, host.latest.you.role === "undercover" ? 0 : 1);
});

test("断线后可以凭重连令牌恢复玩家身份", async (t) => {
  const { app, base } = await startTestServer();
  const host = createClient(base);
  const guestA = createClient(base);
  const guestB = createClient(base);
  let resumed = null;
  const clients = [host, guestA, guestB];
  t.after(async () => {
    clients.forEach((client) => client.close());
    if (resumed) resumed.close();
    await app.close();
  });
  await Promise.all(clients.map((client) => client.connect()));

  const created = await host.emitAck("room:create", { name: "房主" });
  await guestA.emitAck("room:join", { code: created.roomCode, name: "阿青" });
  await guestB.emitAck("room:join", { code: created.roomCode, name: "老周" });
  await Promise.all(clients.map((client) => client.waitState((state) => state.public.players.length === 3)));

  const oldHostId = host.latest.you.playerId;
  host.close();
  const newHostState = await guestA.waitState((state) => state.public.hostId !== oldHostId);
  assert.equal(newHostState.public.players.find((player) => player.id === oldHostId).connected, false);

  resumed = createClient(base);
  await resumed.connect();
  await resumed.emitAck("room:resume", { code: created.roomCode, token: created.token });
  const restored = await resumed.waitState((state) => state.you.playerId === oldHostId);
  assert.equal(restored.public.players.find((player) => player.id === oldHostId).connected, true);
  assert.equal(restored.public.hostId, newHostState.public.hostId);
});
