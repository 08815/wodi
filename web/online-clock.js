(function () {
  const $ = (id) => document.getElementById(id);
  const LABELS = { reveal: "查看身份词", describe: "发言倒计时", vote: "投票倒计时" };
  const CIRCUMFERENCE = 2 * Math.PI * 52;
  let clockOffset = 0;

  function sync(publicState) {
    if (publicState) clockOffset = publicState.serverNow - Date.now();
  }

  function resetRing() {
    const ring = $("timer-ring");
    const progress = $("ring-progress");
    if (progress) progress.style.strokeDashoffset = String(CIRCUMFERENCE);
    if (ring) ring.classList.remove("is-urgent");
  }

  function render() {
    const ui = window.OnlineUI;
    const publicState = ui && ui.getState().public;
    if (!publicState) return;
    const valueNode = $("timer-value");
    const noteNode = $("timer-note");
    const ring = $("timer-ring");
    const progress = $("ring-progress");
    if (!valueNode || !noteNode) return;
    const idleLabel = publicState.phase === "gameover" ? "本局结束" :
      (publicState.phase === "roundEnd" ? "本轮结束" : "倒计时");
    $("timer-label").textContent = LABELS[publicState.timerKind] || idleLabel;
    valueNode.classList.remove("urgent");
    if (publicState.timerPaused) {
      valueNode.textContent = "--";
      noteNode.textContent = "全员离线，倒计时已暂停";
      resetRing();
      return;
    }
    if (!publicState.deadlineAt) {
      valueNode.textContent = "--";
      noteNode.textContent = publicState.phase === "gameover" ? "本局已结束" :
        (publicState.phase === "roundEnd" ? "等待房主进入下一轮" : "等待房主操作");
      resetRing();
      return;
    }
    const remaining = Math.max(0, publicState.deadlineAt - (Date.now() + clockOffset));
    const seconds = Math.ceil(remaining / 1000);
    valueNode.textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    valueNode.classList.toggle("urgent", seconds <= 10);
    noteNode.textContent = "服务端倒计时 · 超时自动推进";
    const duration = publicState.timerDuration || 0;
    const fraction = duration > 0 ? Math.max(0, Math.min(1, remaining / duration)) : 0;
    if (progress) progress.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - fraction));
    if (ring) ring.classList.toggle("is-urgent", seconds <= 10);
  }

  setInterval(render, 250);
  window.OnlineClock = { sync, render };
})();
