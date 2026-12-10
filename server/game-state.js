const config = require("./config");

function alivePlayers(room) {
  return room.players.filter((player) => player.alive);
}

function buildPublicState(room, now = Date.now()) {
  const over = room.phase === "gameover";
  const alive = alivePlayers(room);
  const roles = over
    ? Object.fromEntries(room.players.map((player) => [player.id, player.role]))
    : null;
  return {
    code: room.code,
    phase: room.phase,
    hostId: room.hostId,
    round: room.round,
    minPlayers: config.minPlayers,
    maxPlayers: config.maxPlayers,
    players: room.players.map((player) => ({
      id: player.id,
      name: player.name,
      connected: player.connected,
      alive: player.alive,
      ready: player.ready,
      isHost: player.id === room.hostId
    })),
    descriptions: room.descriptions,
    currentPlayerId: room.currentPlayerId,
    vote: {
      revote: room.revote,
      candidates: room.voteCandidates,
      votedCount: Object.keys(room.votes).length,
      totalVoters: alive.length,
      tally: room.lastTally
    },
    eliminated: room.eliminated,
    winner: room.winner,
    words: over ? room.words : null,
    roles,
    deadlineAt: room.deadlineAt,
    timerKind: room.timerKind,
    timerDuration: room.timerDuration || null,
    timerPaused: room.pausedRemainingMs != null,
    timerPreset: room.timerPreset || "normal",
    timerPresets: config.timerPresets,
    serverNow: now
  };
}

function buildPrivateState(room, playerId) {
  const player = room.players.find((item) => item.id === playerId);
  if (!player) return null;
  const roleVisible = room.phase === "gameover" || player.eliminatedRound !== null;
  return {
    playerId: player.id,
    name: player.name,
    isHost: player.id === room.hostId,
    alive: player.alive,
    ready: player.ready,
    word: room.phase === "lobby" ? null : player.word,
    role: roleVisible ? player.role : null,
    voteTarget: room.votes[player.id] || null
  };
}

function recordPayload(room) {
  return {
    roomCode: room.code,
    playerCount: room.players.length,
    winner: room.winner,
    civilianWord: room.words.civilian,
    undercoverWord: room.words.undercover,
    players: room.players.map((player, index) => ({
      seatNo: index + 1,
      userId: player.userId || null,
      guestName: player.userId ? null : player.name,
      role: player.role,
      word: player.word,
      won: player.role === room.winner,
      eliminatedRound: player.eliminatedRound
    }))
  };
}

module.exports = { buildPublicState, buildPrivateState, recordPayload };
