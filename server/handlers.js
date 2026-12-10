const config = require("./config");
const game = require("./game");
const rooms = require("./rooms");
const timers = require("./timers");
const { socketUser, validateDisplayName } = require("./auth");

function reply(ack, payload) {
  if (typeof ack === "function") ack(payload);
}

function createSocketHandlers({ io, store }) {
  function emitRoom(room) {
    const now = Date.now();
    const publicState = game.buildPublicState(room, now);
    for (const player of room.players) {
      if (!player.connected || !player.socketId) continue;
      const you = game.buildPrivateState(room, player.id);
      io.to(player.socketId).emit("room:state", { public: publicState, you });
    }
  }

  function syncTimer(room) {
    timers.clear(room);
    if (!room.deadlineAt) return;
    if (!room.players.some((player) => player.connected)) {
      timers.pause(room);
      return;
    }
    timers.schedule(room, (target) => expireRoom(target));
  }

  async function recordGame(room) {
    if (room.recorded || room.recording || room.phase !== "gameover") return;
    room.recording = true;
    try {
      await store.saveGame(game.recordPayload(room));
      room.recorded = true;
    } catch (error) {
      console.error("[game] 保存战绩失败：", error.message);
    } finally {
      room.recording = false;
    }
  }

  async function commit(room) {
    if (room.phase === "gameover") await recordGame(room);
    syncTimer(room);
    emitRoom(room);
  }

  async function expireRoom(room) {
    try {
      game.expirePhase(room, Date.now());
      await commit(room);
    } catch (error) {
      console.error("[timer] 推进阶段失败：", error.message);
    }
  }

  function context(socket) {
    if (!socket.data.roomCode) throw new Error("你还没有加入房间");
    const room = rooms.getRoom(socket.data.roomCode);
    if (!room) throw new Error("房间已关闭");
    const player = rooms.findPlayer(room, socket.data.playerId);
    if (!player) throw new Error("你已不在房间中");
    return { room, player };
  }

  function requireHost(room, player) {
    if (room.hostId !== player.id) throw new Error("只有房主可以执行这个操作");
  }

  function resolveName(socket, rawName) {
    if (socket.data.user) return socket.data.user.displayName;
    const result = validateDisplayName(rawName);
    if (!result.ok) throw new Error(result.error);
    return result.value;
  }

  function enterRoom(socket, room, player) {
    socket.data.roomCode = room.code;
    socket.data.playerId = player.id;
    socket.join(room.code);
  }

  function run(ack, work) {
    Promise.resolve()
      .then(work)
      .catch((error) => {
        reply(ack, { ok: false, error: error.message || "操作失败" });
      });
  }

  io.use(async (socket, next) => {
    try {
      socket.data.user = await socketUser(store, socket);
      next();
    } catch (error) {
      next(error);
    }
  });

  io.on("connection", (socket) => {
    socket.on("room:create", (payload, ack) => run(ack, async () => {
      if (socket.data.roomCode) throw new Error("你已经在一个房间里");
      const name = resolveName(socket, payload && payload.name);
      const created = rooms.createRoom(socket.data.user, name, socket.id);
      enterRoom(socket, created.room, created.player);
      emitRoom(created.room);
      reply(ack, { ok: true, roomCode: created.room.code, token: created.player.token });
    }));

    socket.on("room:join", (payload, ack) => run(ack, async () => {
      if (socket.data.roomCode) throw new Error("你已经在一个房间里");
      const name = resolveName(socket, payload && payload.name);
      const joined = rooms.joinRoom(payload && payload.code, socket.data.user, name, socket.id);
      enterRoom(socket, joined.room, joined.player);
      emitRoom(joined.room);
      reply(ack, { ok: true, roomCode: joined.room.code, token: joined.player.token });
    }));

    socket.on("room:resume", (payload, ack) => run(ack, async () => {
      const resumed = rooms.resumeRoom(payload && payload.code, payload && payload.token, socket.id);
      enterRoom(socket, resumed.room, resumed.player);
      if (resumed.room.pausedRemainingMs != null) timers.resume(resumed.room);
      await commit(resumed.room);
      reply(ack, { ok: true, roomCode: resumed.room.code, token: resumed.player.token });
    }));

    socket.on("room:leave", (payload, ack) => run(ack, async () => {
      const { room, player } = context(socket);
      if (!rooms.canLeave(room)) throw new Error("游戏进行中不能离开房间");
      rooms.leaveRoom(room, player.id);
      socket.leave(room.code);
      socket.data.roomCode = null;
      socket.data.playerId = null;
      if (rooms.getRoom(room.code)) emitRoom(room);
      reply(ack, { ok: true });
    }));

    socket.on("game:start", (payload, ack) => run(ack, async () => {
      const { room, player } = context(socket);
      requireHost(room, player);
      if (room.phase !== "lobby") throw new Error("游戏已经开始");
      rooms.pruneOffline(room);
      if (room.players.length < config.minPlayers || room.players.length > config.maxPlayers) {
        throw new Error("需要 " + config.minPlayers + " 到 " + config.maxPlayers + " 名在线玩家");
      }
      game.startGame(room);
      await commit(room);
      reply(ack, { ok: true });
    }));

    socket.on("game:setTimerPreset", (payload, ack) => run(ack, async () => {
      const { room, player } = context(socket);
      requireHost(room, player);
      if (room.phase !== "lobby") throw new Error("游戏开始后不能修改对局节奏");
      const preset = payload && payload.preset;
      if (!config.timerPresets[preset]) throw new Error("无效的节奏预设");
      room.timerPreset = preset;
      await commit(room);
      reply(ack, { ok: true });
    }));

    socket.on("game:ready", (payload, ack) => run(ack, async () => {
      const { room, player } = context(socket);
      game.markReady(room, player.id);
      await commit(room);
      reply(ack, { ok: true });
    }));

    socket.on("game:describe", (payload, ack) => run(ack, async () => {
      const { room, player } = context(socket);
      game.submitDescription(room, player.id, payload && payload.text);
      await commit(room);
      reply(ack, { ok: true });
    }));

    socket.on("game:vote", (payload, ack) => run(ack, async () => {
      const { room, player } = context(socket);
      game.castVote(room, player.id, payload && payload.targetId);
      await commit(room);
      reply(ack, { ok: true });
    }));

    socket.on("game:nextRound", (payload, ack) => run(ack, async () => {
      const { room, player } = context(socket);
      requireHost(room, player);
      game.nextRound(room);
      await commit(room);
      reply(ack, { ok: true });
    }));

    socket.on("game:rematch", (payload, ack) => run(ack, async () => {
      const { room, player } = context(socket);
      requireHost(room, player);
      if (room.phase !== "gameover") throw new Error("本局还没有结束");
      rooms.pruneOffline(room);
      if (room.players.length < config.minPlayers || room.players.length > config.maxPlayers) {
        game.resetToLobby(room);
        await commit(room);
        throw new Error("在线人数不足，已返回大厅");
      }
      game.startGame(room);
      await commit(room);
      reply(ack, { ok: true });
    }));

    socket.on("game:toLobby", (payload, ack) => run(ack, async () => {
      const { room, player } = context(socket);
      requireHost(room, player);
      if (room.phase !== "gameover") throw new Error("本局还没有结束");
      rooms.pruneOffline(room);
      game.resetToLobby(room);
      await commit(room);
      reply(ack, { ok: true });
    }));

    socket.on("disconnect", () => {
      if (!socket.data.roomCode || !socket.data.playerId) return;
      const room = rooms.getRoom(socket.data.roomCode);
      if (!room) return;
      rooms.disconnect(room, socket.data.playerId);
      syncTimer(room);
      emitRoom(room);
    });
  });

  rooms.setChangeHandler(emitRoom);
  const cleanup = setInterval(() => rooms.cleanupRooms(), 60000);
  if (cleanup.unref) cleanup.unref();

  return {
    emitRoom,
    stop() {
      clearInterval(cleanup);
      rooms.setChangeHandler(null);
    }
  };
}

module.exports = { createSocketHandlers };
