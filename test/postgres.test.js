const test = require("node:test");
const assert = require("node:assert/strict");
const { newDb } = require("pg-mem");
const { createPostgresStore } = require("../server/store-postgres");

test("PostgreSQL 存储层建表、账号、会话和战绩查询", async (t) => {
  const db = newDb();
  const { Pool } = db.adapters.createPg();
  const store = createPostgresStore(new Pool());
  await store.init();
  t.after(() => store.close());

  const user = await store.createUser({
    id: "user-1",
    username: "alice",
    displayName: "Alice",
    passwordHash: "hash"
  });
  assert.equal(user.username, "alice");
  await assert.rejects(
    () => store.createUser({ id: "user-2", username: "alice", displayName: "Bob", passwordHash: "hash" }),
    (error) => error.code === "USERNAME_TAKEN"
  );

  await store.createSession({
    tokenHash: "token-1",
    userId: "user-1",
    expiresAt: new Date(Date.now() + 60000)
  });
  assert.equal((await store.findSession("token-1")).user.id, "user-1");
  await store.deleteSession("token-1");
  assert.equal(await store.findSession("token-1"), null);

  await store.saveGame({
    roomCode: "ABC123",
    playerCount: 3,
    winner: "civilian",
    civilianWord: "苹果",
    undercoverWord: "梨",
    players: [
      { seatNo: 1, userId: "user-1", guestName: null, role: "civilian", word: "苹果", won: true, eliminatedRound: null },
      { seatNo: 2, userId: null, guestName: "客人", role: "undercover", word: "梨", won: false, eliminatedRound: 1 }
    ]
  });
  const stats = await store.getStats("user-1");
  assert.equal(stats.games, 1);
  assert.equal(stats.wins, 1);
  assert.equal(stats.civilianWins, 1);
  const history = await store.getHistory("user-1", 20);
  assert.equal(history.length, 1);
  assert.equal(history[0].roomCode, "ABC123");
  assert.equal(history[0].won, true);
  assert.equal(await store.health(), true);
});
