(function () {
  const $ = (id) => document.getElementById(id);
  let state = { user: null, public: null, you: null, roomCode: null };
  let toastTimer = null;

  function setText(id, text) {
    const node = $(id);
    if (node) node.textContent = text;
  }

  function setError(id, message) { setText(id, message || ""); }

  function announce(message) {
    const node = $("sr-status");
    if (!node) return;
    node.textContent = "";
    window.requestAnimationFrame(() => { node.textContent = message; });
  }

  function toast(message, isError) {
    const node = $("toast");
    if (!node) return;
    clearTimeout(toastTimer);
    node.textContent = message;
    node.className = "toast" + (isError ? " error" : "");
    node.hidden = false;
    toastTimer = setTimeout(() => { node.hidden = true; }, 2800);
  }

  function renderAuth(user) {
    $("signed-user").hidden = !user;
    $("guest-entry").hidden = Boolean(user);
    $("auth-box").hidden = Boolean(user);
    if (user) setText("signed-name", user.displayName || user.username);
  }

  function render(nextState) {
    state = nextState;
    renderAuth(nextState.user);
    window.OnlineViews.render(nextState);
  }

  function openWord() {
    if (!state.you || !state.you.word) return;
    setText("modal-word", state.you.word);
    $("word-card-modal").classList.remove("is-open");
    $("word-modal").hidden = false;
    window.requestAnimationFrame(() => $("word-card-modal").focus({ preventScroll: true }));
    announce("身份词已打开，点击卡片揭晓");
  }

  function revealWordCard() {
    const card = $("word-card-modal");
    if (!card.classList.contains("is-open")) {
      card.classList.add("is-open");
      window.Effects.play("reveal");
    }
  }

  function closeWord() {
    $("word-modal").hidden = true;
    $("word-card-modal").classList.remove("is-open");
  }

  function setBusy(button, busy, text) {
    if (!button) return;
    if (busy) {
      button.dataset.label = button.textContent;
      button.textContent = text || "处理中...";
      button.disabled = true;
    } else {
      if (button.dataset.label) button.textContent = button.dataset.label;
      button.disabled = false;
    }
  }

  $("word-card-modal").addEventListener("click", (event) => {
    if (event.target.closest("#close-word-btn")) return;
    revealWordCard();
  });
  $("word-card-modal").setAttribute("tabindex", "-1");

  window.OnlineUI = {
    render, renderAuth, toast, setError, setBusy, announce,
    openWord, closeWord, showEntry: () => window.OnlineViews.render(state),
    getState: () => state
  };
})();
