const config = require("./config");
const { WORD_PAIRS } = require("../web/words.js");

function fail(message) {
  throw new Error(message);
}

function phaseDuration(room, kind) {
  const preset = config.timerPresets[room.timerPreset] || config.timerPresets.normal;
  return preset[kind] || config.timers[kind];
}

function setDeadline(room, kind, now) {
  const duration = phaseDuration(room, kind);
  room.deadlineAt = now + duration;
  room.timerDuration = duration;
  room.timerKind = kind;
}

function playerById(room, playerId) {
  return room.players.find((player) => player.id === playerId) || null;
}

function alivePlayers(room) {
  return room.players.filter((player) => player.alive);
}

function undercoverPlayer(room) {
  return room.players.find((player) => player.role === "undercover");
}

function startGame(room, now = Date.now()) {
  const pair = WORD_PAIRS[Math.floor(Math.random() * WORD_PAIRS.length)];
  const flip = Math.random() < 0.5;
  const civilianWord = flip ? pair.wordA : pair.wordB;
  const undercoverWord = flip ? pair.wordB : pair.wordA;
  const undercoverId = room.players[Math.floor(Math.random() * room.players.length)].id;

  room.phase = "reveal";
  room.round = 1;
  room.words = { civilian: civilianWord, undercover: undercoverWord };
  room.descriptions = [];
  room.votes = {};
  room.voteCandidates = [];
  room.lastTally = null;
  room.revote = false;
  room.eliminated = null;
  room.winner = null;
  room.currentPlayerId = null;
  room.recorded = false;
  room.pausedRemainingMs = null;
  setDeadline(room, "reveal", now);
  for (const player of room.players) {
    player.alive = true;
    player.ready = false;
    player.eliminatedRound = null;
    player.role = player.id === undercoverId ? "undercover" : "civilian";
    player.word = player.role === "undercover" ? undercoverWord : civilianWord;
  }
  return room;
}

function markReady(room, playerId) {
  if (room.phase !== "reveal") fail("当前不在查看身份词阶段");
  const player = playerById(room, playerId);
  if (!player) fail("玩家不存在");
  player.ready = true;
  if (room.players.every((item) => item.ready)) beginDescribe(room);
}

function beginDescribe(room, now = Date.now()) {
  const alive = alivePlayers(room);
  if (!alive.length) fail("没有存活玩家");
  room.phase = "describe";
  room.descriptions = [];
  room.votes = {};
  room.voteCandidates = [];
  room.lastTally = null;
  room.revote = false;
  room.eliminated = null;
  room.turnOrder = alive.map((player) => player.id);
  room.turnIndex = 0;
  room.currentPlayerId = room.turnOrder[0];
  room.pausedRemainingMs = null;
  setDeadline(room, "describe", now);
}

function advanceDescription(room, now) {
  room.turnIndex += 1;
  if (room.turnIndex < room.turnOrder.length) {
    room.currentPlayerId = room.turnOrder[room.turnIndex];
    room.pausedRemainingMs = null;
    setDeadline(room, "describe", now);
    return;
  }
  beginVote(room, now);
}

function submitDescription(room, playerId, rawText, now = Date.now()) {
  if (room.phase !== "describe") fail("当前不在描述阶段");
  if (room.currentPlayerId !== playerId) fail("还没轮到你发言");
  const player = playerById(room, playerId);
  if (!player || !player.alive) fail("你已经不能发言");
  const text = String(rawText || "").trim();
  if (!text) fail("描述不能为空");
  if (text.length > config.maxDescription) fail("描述不能超过 " + config.maxDescription + " 字");
  if (text.toLowerCase().includes(player.word.toLowerCase())) {
    fail("描述里不能直接包含你拿到的词");
  }
  room.descriptions.push({ playerId, name: player.name, text, system: false });
  advanceDescription(room, now);
}

function beginVote(room, now, tiedIds = null) {
  const alive = alivePlayers(room);
  room.phase = "vote";
  room.currentPlayerId = null;
  room.voteCandidates = tiedIds ? tiedIds.slice() : alive.map((player) => player.id);
  room.votes = {};
  room.revote = Boolean(tiedIds);
  room.pausedRemainingMs = null;
  setDeadline(room, "vote", now);
}

function castVote(room, voterId, targetId, now = Date.now()) {
  if (room.phase !== "vote") fail("当前不在投票阶段");
  const voter = playerById(room, voterId);
  if (!voter || !voter.alive) fail("你已经不能投票");
  if (room.votes[voterId]) fail("你已经投过票了");
  if (voterId === targetId) fail("不能投自己");
  if (!room.voteCandidates.includes(targetId)) fail("投票目标无效");
  room.votes[voterId] = targetId;
  if (Object.keys(room.votes).length >= alivePlayers(room).length) {
    return resolveVote(room, now);
  }
  return { complete: false };
}

function resolveVote(room, now) {
  const tally = room.voteCandidates.map((id) => ({
    id,
    count: Object.values(room.votes).filter((target) => target === id).length
  }));
  tally.sort((a, b) => b.count - a.count);
  room.lastTally = tally;
  const max = tally[0].count;
  const top = tally.filter((item) => item.count === max);
  if (top.length > 1 && !room.revote) {
    beginVote(room, now, top.map((item) => item.id));
    return { complete: false, revote: true };
  }
  const picked = top.length === 1 ? top[0].id : top[Math.floor(Math.random() * top.length)].id;
  return eliminate(room, picked, now);
}

function eliminate(room, playerId, now) {
  const out = playerById(room, playerId);
  if (!out) fail("出局玩家不存在");
  out.alive = false;
  out.eliminatedRound = room.round;
  const undercover = undercoverPlayer(room);
  room.eliminated = { id: out.id, name: out.name, role: out.role, word: out.word };
  room.currentPlayerId = null;
  room.timerKind = null;
  room.deadlineAt = null;
  room.pausedRemainingMs = null;
  if (out.role === "undercover") {
    room.winner = "civilian";
  } else if (alivePlayers(room).length === 2 && undercover.alive) {
    room.winner = "undercover";
  }
  room.phase = room.winner ? "gameover" : "roundEnd";
  return { complete: true, winner: room.winner, eliminated: room.eliminated, now };
}

function nextRound(room, now = Date.now()) {
  if (room.phase !== "roundEnd") fail("当前不能进入下一轮");
  room.round += 1;
  beginDescribe(room, now);
}

function resetToLobby(room) {
  room.phase = "lobby";
  room.round = 1;
  room.words = null;
  room.descriptions = [];
  room.votes = {};
  room.voteCandidates = [];
  room.lastTally = null;
  room.revote = false;
  room.eliminated = null;
  room.winner = null;
  room.currentPlayerId = null;
  room.deadlineAt = null;
  room.timerKind = null;
  room.timerDuration = null;
  room.pausedRemainingMs = null;
  room.recorded = false;
  room.players.forEach((player) => {
    player.alive = true;
    player.ready = false;
    player.role = null;
    player.word = null;
    player.eliminatedRound = null;
  });
}

function expirePhase(room, now = Date.now()) {
  if (!room.timerKind || room.phase === "gameover" || room.phase === "roundEnd") {
    room.deadlineAt = null;
    return { changed: false };
  }
  if (room.timerKind === "reveal") {
    room.players.forEach((player) => { player.ready = true; });
    beginDescribe(room, now);
    return { changed: true };
  }
  if (room.timerKind === "describe") {
    const current = playerById(room, room.currentPlayerId);
    if (current) {
      room.descriptions.push({
        playerId: current.id,
        name: current.name,
        text: "（超时未描述）",
        system: true
      });
    }
    advanceDescription(room, now);
    return { changed: true };
  }
  if (room.timerKind === "vote") {
    const result = resolveVote(room, now);
    return { changed: true, ...result };
  }
  room.deadlineAt = null;
  return { changed: false };
}

const { buildPublicState, buildPrivateState, recordPayload } = require("./game-state");

module.exports = {
  startGame,
  markReady,
  submitDescription,
  castVote,
  expirePhase,
  nextRound,
  resetToLobby,
  buildPublicState,
  buildPrivateState,
  recordPayload,
  alivePlayers
};
