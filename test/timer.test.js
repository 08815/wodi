const test = require("node:test");
const assert = require("node:assert/strict");
const config = require("../server/config");
const { startTestServer, createClient } = require("./helpers");

config.timers.reveal = 250;
config.timers.describe = 250;
config.timers.vote = 250;

test("服务端倒计时会自动推进发词、描述、投票和重投", async (t) => {
  const { app, base } = await startTestServer();
  const host = createClient(base);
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

  const describe = await host.waitState((state) => state.public.phase === "describe", 7000);
  assert.equal(describe.you.ready, true);
  const vote = await host.waitState((state) => state.public.phase === "vote", 7000);
  assert.equal(vote.public.descriptions.length, 3);
  assert.equal(vote.public.descriptions.every((entry) => entry.system), true);

  const revote = await host.waitState((state) => state.public.phase === "vote" && state.public.vote.revote, 7000);
  assert.equal(revote.public.vote.tally.length, 3);
  assert.equal(revote.public.vote.tally.every((row) => row.count === 0), true);

  const ended = await host.waitState((state) => state.public.phase === "roundEnd" ||
    state.public.phase === "gameover", 7000);
  assert.equal(ended.public.eliminated !== null, true);
  assert.equal(ended.public.deadlineAt, null);
});
