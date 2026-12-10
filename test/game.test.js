const test = require("node:test");
const assert = require("node:assert/strict");
const game = require("../server/game");

function makeRoom(count) {
  const players = Array.from({ length: count }, (_, index) => ({
    id: "p" + index,
    name: "玩家" + (index + 1),
    connected: true,
    socketId: "socket" + index,
    alive: true,
    ready: false,
    role: null,
    word: null,
    eliminatedRound: null
  }));
  return {
    code: "TEST01",
    hostId: players[0].id,
    phase: "lobby",
    players,
    round: 1,
    words: null,
    descriptions: [],
    votes: {},
    voteCandidates: [],
    lastTally: null,
    revote: false,
    eliminated: null,
    winner: null,
    currentPlayerId: null,
    deadlineAt: null,
    timerKind: null,
    pausedRemainingMs: null,
    recorded: false
  };
}

function readyRoom(room) {
  for (const player of room.players) game.markReady(room, player.id);
}

function describeAll(room) {
  while (room.phase === "describe") {
    game.submitDescription(room, room.currentPlayerId, "这是一条线索");
  }
}

function readyAndDescribe(room) {
  readyRoom(room);
  describeAll(room);
}

function undercoverOf(room) {
  return room.players.find((player) => player.role === "undercover");
}

test("发词阶段只给每名玩家自己的词，公共状态不泄露身份", () => {
  const room = makeRoom(4);
  game.startGame(room);
  const publicState = game.buildPublicState(room);
  assert.equal(publicState.words, null);
  assert.equal(publicState.roles, null);
  assert.equal(publicState.phase, "reveal");
  assert.equal(publicState.players.filter((player) => player.word || player.role).length, 0);
  assert.equal(JSON.stringify(publicState).includes(room.words.undercover), false);
  assert.equal(room.players.filter((player) => player.role === "undercover").length, 1);
  for (const player of room.players) {
    const privateState = game.buildPrivateState(room, player.id);
    assert.equal(privateState.word, player.word);
    assert.equal(privateState.role, null);
    assert.equal(privateState.alive, true);
  }
});

test("描述不能包含自己的词，投票不能投自己", () => {
  const room = makeRoom(3);
  game.startGame(room);
  readyRoom(room);
  assert.equal(room.phase, "describe");
  const current = room.players.find((player) => player.id === room.currentPlayerId);
  assert.throws(() => game.submitDescription(room, current.id, current.word), /不能直接包含/);
  assert.equal(game.submitDescription(room, current.id, "不含词的描述"), undefined);
  describeAll(room);
  assert.equal(room.phase, "vote");
  const voter = room.players[0];
  assert.throws(() => game.castVote(room, voter.id, voter.id), /不能投自己/);
});

test("平票进入一次重投，重投后正常放逐", () => {
  const room = makeRoom(4);
  game.startGame(room);
  readyAndDescribe(room);
  game.castVote(room, "p0", "p1");
  game.castVote(room, "p1", "p0");
  game.castVote(room, "p2", "p0");
  game.castVote(room, "p3", "p1");
  assert.equal(room.phase, "vote");
  assert.equal(room.revote, true);
  assert.deepEqual(room.voteCandidates.sort(), ["p0", "p1"]);
  game.castVote(room, "p0", "p1");
  game.castVote(room, "p1", "p0");
  game.castVote(room, "p2", "p0");
  game.castVote(room, "p3", "p0");
  assert.equal(room.players.find((player) => player.id === "p0").alive, false);
  assert.equal(room.eliminated.id, "p0");
  assert.ok(room.phase === "roundEnd" || room.phase === "gameover");
});

test("卧底被放逐平民获胜，胜利后公布所有身份", () => {
  const room = makeRoom(3);
  game.startGame(room);
  readyAndDescribe(room);
  const undercover = undercoverOf(room);
  const civilians = room.players.filter((player) => player.role === "civilian");
  game.castVote(room, civilians[0].id, undercover.id);
  game.castVote(room, civilians[1].id, undercover.id);
  game.castVote(room, undercover.id, civilians[0].id);
  assert.equal(room.winner, "civilian");
  assert.equal(room.phase, "gameover");
  const publicState = game.buildPublicState(room);
  assert.equal(publicState.winner, "civilian");
  assert.deepEqual(publicState.words, room.words);
  assert.equal(publicState.roles[undercover.id], "undercover");
  assert.equal(publicState.roles[civilians[0].id], "civilian");
  assert.equal(game.buildPrivateState(room, undercover.id).role, "undercover");
});

test("只剩两人且卧底存活时卧底获胜", () => {
  const room = makeRoom(3);
  game.startGame(room);
  readyAndDescribe(room);
  const undercover = undercoverOf(room);
  const civilians = room.players.filter((player) => player.role === "civilian");
  game.castVote(room, undercover.id, civilians[0].id);
  game.castVote(room, civilians[0].id, undercover.id);
  game.castVote(room, civilians[1].id, civilians[0].id);
  assert.equal(room.winner, "undercover");
  assert.equal(room.phase, "gameover");
});

test("超时自动推进发词、描述、投票和重投", () => {
  const room = makeRoom(3);
  game.startGame(room);
  game.expirePhase(room);
  assert.equal(room.phase, "describe");
  game.expirePhase(room);
  assert.equal(room.descriptions.length, 1);
  assert.equal(room.descriptions[0].system, true);
  game.expirePhase(room);
  game.expirePhase(room);
  assert.equal(room.phase, "vote");
  assert.equal(room.descriptions.length, 3);
  game.expirePhase(room);
  assert.equal(room.phase, "vote");
  assert.equal(room.revote, true);
  game.expirePhase(room);
  assert.ok(room.phase === "roundEnd" || room.phase === "gameover");
});

test("返回大厅会清空身份词和本局状态", () => {
  const room = makeRoom(3);
  game.startGame(room);
  game.resetToLobby(room);
  assert.equal(room.phase, "lobby");
  assert.equal(room.words, null);
  assert.equal(room.players.every((player) => player.role === null && player.word === null), true);
});
