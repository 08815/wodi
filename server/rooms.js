const crypto = require("node:crypto");
const config = require("./config");
const timers = require("./timers");

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const OFFLINE_GRACE_MS = 60000;
const ROOM_IDLE_MS = 30 * 60000;
const rooms = new Map();
let changeHandler = () => {};

function setChangeHandler(handler) {
  changeHandler = typeof handler === "function" ? handler : () => {};
}

function generateCode() {
  let code = "";
  do {
    code = "";
    for (let index = 0; index < 6; index += 1) {
      code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
    }
  } while (rooms.has(code));
  return code;
}

function makePlayer(user, name, socketId) {
  return {
    id: crypto.randomUUID(),
    token: crypto.randomBytes(32).toString("base64url"),
    userId: user ? user.id : null,
    name,
    socketId,
    connected: true,
    alive: true,
    ready: false,
    role: null,
    word: null,
    eliminatedRound: null,
    disconnectTimer: null
  };
}

function touch(room) {
  room.updatedAt = Date.now();
}

function findPlayer(room, playerId) {
  return room.players.find((player) => player.id === playerId) || null;
}

function findPlayerByToken(room, token) {
  return room.players.find((player) => player.token === token) || null;
}

function nameTaken(room, name) {
  const target = name.toLowerCase();
  return room.players.some((player) => player.name.toLowerCase() === target);
}

function transferHost(room) {
  const host = findPlayer(room, room.hostId);
  if (host && host.connected) return;
  const next = room.players.find((player) => player.connected);
  if (next) room.hostId = next.id;
}

function clearDisconnectTimer(player) {
  if (player.disconnectTimer) {
    clearTimeout(player.disconnectTimer);
    player.disconnectTimer = null;
  }
}

function removePlayer(room, playerId) {
  const index = room.players.findIndex((player) => player.id === playerId);
  if (index < 0) return false;
  const [player] = room.players.splice(index, 1);
  clearDisconnectTimer(player);
  if (room.hostId === playerId) transferHost(room);
  touch(room);
  if (!room.players.length) {
    timers.clear(room);
    rooms.delete(room.code);
  }
  return true;
}

function scheduleOfflineRemoval(room, player) {
  clearDisconnectTimer(player);
  if (room.phase !== "lobby" && room.phase !== "gameover") return;
  player.disconnectTimer = setTimeout(() => {
    const current = rooms.get(room.code);
    const target = current && findPlayer(current, player.id);
    if (target && !target.connected && (current.phase === "lobby" || current.phase === "gameover")) {
      removePlayer(current, player.id);
      changeHandler(current);
    }
  }, OFFLINE_GRACE_MS);
  if (player.disconnectTimer.unref) player.disconnectTimer.unref();
}

function createRoom(user, name, socketId) {
  const room = {
    code: generateCode(),
    hostId: null,
    phase: "lobby",
    players: [],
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
    timerDuration: null,
    timerPreset: "normal",
    pausedRemainingMs: null,
    recorded: false,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  const player = makePlayer(user, name, socketId);
  room.hostId = player.id;
  room.players.push(player);
  rooms.set(room.code, room);
  return { room, player };
}

function joinRoom(code, user, name, socketId) {
  const room = rooms.get(String(code || "").toUpperCase());
  if (!room) throw new Error("房间不存在，请检查房间码");
  if (room.phase !== "lobby") throw new Error("游戏已经开始，暂时不能加入");
  if (room.players.length >= config.maxPlayers) throw new Error("房间已满");
  if (nameTaken(room, name)) throw new Error("这个昵称已经被使用了");
  if (user && room.players.some((player) => player.userId === user.id)) {
    throw new Error("该账号已在房间中，请使用原来的设备继续");
  }
  const player = makePlayer(user, name, socketId);
  room.players.push(player);
  touch(room);
  return { room, player };
}

function resumeRoom(code, token, socketId) {
  const room = rooms.get(String(code || "").toUpperCase());
  if (!room) throw new Error("房间已关闭或不存在");
  const player = findPlayerByToken(room, token);
  if (!player) throw new Error("房间身份已失效，请重新加入");
  clearDisconnectTimer(player);
  player.socketId = socketId;
  player.connected = true;
  transferHost(room);
  touch(room);
  return { room, player };
}

function disconnect(room, playerId) {
  const player = findPlayer(room, playerId);
  if (!player) return null;
  player.connected = false;
  player.socketId = null;
  if (room.hostId === player.id) transferHost(room);
  scheduleOfflineRemoval(room, player);
  touch(room);
  return player;
}

function canLeave(room) {
  return room.phase === "lobby" || room.phase === "gameover";
}

function leaveRoom(room, playerId) {
  const removed = removePlayer(room, playerId);
  return removed;
}

function pruneOffline(room) {
  for (const player of room.players.slice()) {
    if (!player.connected) removePlayer(room, player.id);
  }
  return room.players.length;
}

function getRoom(code) {
  return rooms.get(String(code || "").toUpperCase()) || null;
}

function connectedPlayers(room) {
  return room.players.filter((player) => player.connected);
}

function cleanupRooms() {
  const now = Date.now();
  for (const [code, room] of rooms) {
    const anyOnline = room.players.some((player) => player.connected);
    if (!room.players.length || (!anyOnline && now - room.updatedAt > ROOM_IDLE_MS)) {
      room.players.forEach(clearDisconnectTimer);
      timers.clear(room);
      rooms.delete(code);
    }
  }
}

function roomCount() {
  return rooms.size;
}

function clearAll() {
  for (const room of rooms.values()) {
    timers.clear(room);
    room.players.forEach(clearDisconnectTimer);
  }
  rooms.clear();
}

module.exports = {
  createRoom,
  joinRoom,
  resumeRoom,
  disconnect,
  leaveRoom,
  pruneOffline,
  canLeave,
  getRoom,
  connectedPlayers,
  findPlayer,
  transferHost,
  cleanupRooms,
  roomCount,
  clearAll,
  setChangeHandler
};
