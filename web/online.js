(function () {
  const $ = (id) => document.getElementById(id);
  const UI = window.OnlineUI;
  const Net = window.OnlineNet;
  const state = { user: null, public: null, you: null, roomCode: null };
  let socket = null;
  let resuming = false;
  let saved = Net.loadSaved();
  let previousPhase = null;

  function saveSession(code, token) { saved = Net.saveSession(code, token); }
  function clearSession() { saved = null; Net.clearSession(); }
  function emitAck(event, payload) { return Net.emitAck(socket, event, payload); }
  function setBusy(button, busy, text) { UI.setBusy(button, busy, text); }
  function setConnectionOverlay(visible) {
    const node = $("conn-overlay");
    if (node) node.hidden = !visible;
  }

  function render() {
    UI.render({
      user: state.user,
      public: state.public,
      you: state.you,
      roomCode: state.roomCode
    });
  }

  async function loadUser() {
    try {
      const data = await Net.api("/me");
      state.user = data.user;
    } catch (error) {
      state.user = null;
    }
    UI.renderAuth(state.user);
    render();
  }

  function guestName() {
    const input = $("guest-name");
    return input ? input.value.trim() : "";
  }

  function rememberGuestName() { if (!state.user) Net.saveGuestName(guestName()); }

  async function tryResume() {
    if (!saved || resuming || !socket || !socket.connected) return;
    resuming = true;
    try {
      const response = await emitAck("room:resume", saved);
      saveSession(response.roomCode, response.token);
      Net.updateUrl(response.roomCode);
    } catch (error) {
      const transient = /超时|网络/.test(error.message);
      if (transient) {
        UI.toast("恢复房间失败，网络恢复后可刷新重试", true);
      } else {
        clearSession();
        UI.setError("entry-error", error.message);
        state.public = null;
        state.you = null;
        state.roomCode = null;
        render();
      }
    } finally {
      resuming = false;
    }
  }

  async function createRoom() {
    const button = $("create-btn");
    UI.setError("entry-error", "");
    setBusy(button, true);
    try {
      const response = await emitAck("room:create", { name: guestName() });
      saveSession(response.roomCode, response.token);
      rememberGuestName();
      Net.updateUrl(response.roomCode);
    } catch (error) {
      UI.setError("entry-error", error.message);
    } finally {
      setBusy(button, false);
    }
  }

  async function joinRoom() {
    const button = $("join-btn");
    const code = $("join-code").value.trim().toUpperCase();
    UI.setError("entry-error", "");
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      UI.setError("entry-error", "请输入 6 位房间码");
      return;
    }
    setBusy(button, true);
    try {
      const response = await emitAck("room:join", { code, name: guestName() });
      saveSession(response.roomCode, response.token);
      rememberGuestName();
      Net.updateUrl(response.roomCode);
    } catch (error) {
      UI.setError("entry-error", error.message);
    } finally {
      setBusy(button, false);
    }
  }

  async function leaveRoom(event) {
    const button = event && event.currentTarget ? event.currentTarget : $("leave-lobby-btn");
    UI.setError("lobby-error", "");
    setBusy(button, true);
    try {
      await emitAck("room:leave", {});
      clearSession();
      state.public = null;
      state.you = null;
      state.roomCode = null;
      previousPhase = null;
      Net.updateUrl(null);
      render();
      UI.setError("entry-error", "");
    } catch (error) {
      UI.toast(error.message, true);
    } finally {
      setBusy(button, false);
    }
  }

  async function act(button, event, payload, errorId) {
    if (errorId) UI.setError(errorId, "");
    setBusy(button, true);
    try {
      await emitAck(event, payload || {});
      return true;
    } catch (error) {
      if (errorId) UI.setError(errorId, error.message);
      else UI.toast(error.message, true);
      return false;
    } finally {
      setBusy(button, false);
    }
  }

  async function submitAuth(path, payload, button) {
    UI.setError("entry-error", "");
    setBusy(button, true);
    try {
      await Net.api(path, { method: "POST", body: payload });
      window.location.reload();
    } catch (error) {
      UI.setError("entry-error", error.message);
      setBusy(button, false);
    }
  }

  function selectAuthTab(name) {
    document.querySelectorAll("[data-auth-tab]").forEach((tab) => {
      tab.classList.toggle("is-active", tab.dataset.authTab === name);
    });
    $("login-form").hidden = name !== "login";
    $("register-form").hidden = name !== "register";
  }

  function copyInviteLink() {
    const code = (state.public && state.public.code) || state.roomCode;
    if (!code) return;
    const link = window.location.origin + "/online?room=" + code;
    Net.copyText(link)
      .then(() => UI.toast("邀请链接已复制"))
      .catch(() => UI.toast("复制失败，请手动复制：" + link, true));
  }

  function connectSocket() {
    socket = io();
    socket.on("connect", () => {
      setConnectionOverlay(false);
      if (saved) tryResume();
    });
    socket.on("disconnect", () => {
      if (state.roomCode || saved) setConnectionOverlay(true);
      UI.toast("网络断开，正在尝试重连...", true);
    });
    socket.on("connect_error", (error) => {
      if (state.roomCode || saved) setConnectionOverlay(true);
      UI.toast("连接失败：" + error.message, true);
    });
    socket.on("room:state", (payload) => {
      const nextPhase = payload.public.phase;
      const phaseChanged = nextPhase !== previousPhase;
      previousPhase = nextPhase;
      state.public = payload.public;
      state.you = payload.you;
      state.roomCode = payload.public.code;
      Net.updateUrl(payload.public.code);
      render();
      if (phaseChanged && nextPhase === "reveal") UI.openWord();
      else if (phaseChanged) UI.closeWord();
    });
  }

  function bindEvents() {
    $("create-btn").addEventListener("click", createRoom);
    $("join-btn").addEventListener("click", joinRoom);
    $("join-code").addEventListener("input", (event) => {
      event.target.value = event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    });
    $("copy-invite-btn").addEventListener("click", copyInviteLink);
    $("leave-lobby-btn").addEventListener("click", leaveRoom);
    $("leave-game-btn").addEventListener("click", leaveRoom);
    $("start-game-btn").addEventListener("click", (event) => {
      act(event.currentTarget, "game:start", {}, "lobby-error");
    });
    $("ready-btn").addEventListener("click", (event) => {
      act(event.currentTarget, "game:ready", {}, null);
    });
    $("next-round-btn").addEventListener("click", (event) => {
      act(event.currentTarget, "game:nextRound", {}, null);
    });
    $("rematch-btn").addEventListener("click", (event) => {
      act(event.currentTarget, "game:rematch", {}, null);
    });
    $("to-lobby-btn").addEventListener("click", (event) => {
      act(event.currentTarget, "game:toLobby", {}, null);
    });
    $("describe-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const text = $("describe-input").value.trim();
      if (!text) {
        UI.setError("describe-error", "描述不能为空");
        return;
      }
      const button = event.currentTarget.querySelector("button[type=submit]");
      const ok = await act(button, "game:describe", { text }, "describe-error");
      if (ok) $("describe-input").value = "";
    });
    document.addEventListener("online:vote", async (event) => {
      const targetId = event.detail && event.detail.targetId;
      if (!targetId) return;
      document.querySelectorAll(".vote-option").forEach((button) => { button.disabled = true; });
      try {
        await emitAck("game:vote", { targetId });
      } catch (error) {
        UI.setError("vote-error", error.message);
        render();
      }
    });
    document.addEventListener("online:preset", async (event) => {
      const preset = event.detail && event.detail.preset;
      if (!preset) return;
      try {
        await emitAck("game:setTimerPreset", { preset });
      } catch (error) {
        UI.toast(error.message, true);
      }
    });
    document.querySelectorAll("[data-auth-tab]").forEach((tab) => {
      tab.addEventListener("click", () => selectAuthTab(tab.dataset.authTab));
    });
    $("login-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const button = event.currentTarget.querySelector("button[type=submit]");
      submitAuth("/login", {
        username: $("login-username").value,
        password: $("login-password").value
      }, button);
    });
    $("register-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const button = event.currentTarget.querySelector("button[type=submit]");
      submitAuth("/register", {
        username: $("register-username").value,
        displayName: $("register-display").value,
        password: $("register-password").value
      }, button);
    });
    $("logout-btn").addEventListener("click", async () => {
      try {
        await Net.api("/logout", { method: "POST" });
        clearSession();
        window.location.href = "/online";
      } catch (error) {
        UI.toast(error.message, true);
      }
    });
    $("my-word-btn").addEventListener("click", UI.openWord);
    $("close-word-btn").addEventListener("click", UI.closeWord);
    $("word-modal").addEventListener("click", (event) => {
      if (event.target === $("word-modal")) UI.closeWord();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") UI.closeWord();
    });
  }

  function init() {
    const roomFromUrl = new URLSearchParams(window.location.search).get("room");
    if (roomFromUrl) {
      $("join-code").value = roomFromUrl.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
    }
    const remembered = Net.loadGuestName();
    if (remembered) $("guest-name").value = remembered;
    UI.setError("entry-error", "");
    render();
    bindEvents();
    connectSocket();
    loadUser();
  }

  init();
})();
