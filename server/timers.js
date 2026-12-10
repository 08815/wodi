const handles = new Map();

function clear(room) {
  const handle = handles.get(room.code);
  if (handle) clearTimeout(handle);
  handles.delete(room.code);
  room.timerHandle = null;
}

function schedule(room, onExpire) {
  clear(room);
  if (!room.deadlineAt) return;
  if (room.phase === "lobby" || room.phase === "roundEnd" || room.phase === "gameover") return;
  const delay = Math.max(0, room.deadlineAt - Date.now());
  const handle = setTimeout(() => {
    handles.delete(room.code);
    room.timerHandle = null;
    onExpire(room);
  }, delay);
  if (handle.unref) handle.unref();
  room.timerHandle = handle;
  handles.set(room.code, handle);
}

function pause(room) {
  if (!room.deadlineAt) return;
  room.pausedRemainingMs = Math.max(0, room.deadlineAt - Date.now());
  room.deadlineAt = null;
  clear(room);
}

function resume(room) {
  if (room.pausedRemainingMs == null) return;
  room.deadlineAt = Date.now() + room.pausedRemainingMs;
  room.pausedRemainingMs = null;
}

module.exports = { schedule, clear, pause, resume };
