const state = {
  playerCount: 0,
  players: [],
  civilianWord: "",
  undercoverWord: "",
  round: 1,
  revealIndex: 0,
  describeIndex: 0,
  describeQueue: [],
  descriptions: [],
  voteIndex: 0,
  voteQueue: [],
  voteCandidates: [],
  votes: [],
  isRevote: false,
  pendingTie: null,
  pendingElimination: null,
  lastPair: null
};

function player(id) {
  return state.players.find((item) => item.id === id);
}

function play(name) {
  if (window.Effects) window.Effects.play(name);
}

function startGame() {
  const data = window.LocalSetup.startData(state.lastPair);
  state.lastPair = data.pair;
  state.players = data.players;
  state.playerCount = data.players.length;
  state.civilianWord = data.civilianWord;
  state.undercoverWord = data.undercoverWord;
  state.round = 1;
  state.revealIndex = 0;
  state.describeIndex = 0;
  state.voteIndex = 0;
  state.descriptions = [];
  state.votes = [];
  state.pendingTie = null;
  state.pendingElimination = null;
  showReveal();
}

function showReveal() {
  const current = state.players[state.revealIndex];
  $("reveal-name").textContent = current.name;
  $("reveal-progress").textContent = `${state.revealIndex + 1} / ${state.playerCount}`;
  $("reveal-word").textContent = "？？";
  $("reveal-flip").classList.remove("is-open");
  $("reveal-next-btn").hidden = true;
  $("reveal-handoff").hidden = false;
  $("reveal-card").hidden = true;
  showScreen("reveal");
  announce("请把设备交给 " + current.name);
}

function showRevealCard() {
  $("reveal-handoff").hidden = true;
  $("reveal-card").hidden = false;
  const flip = $("reveal-flip");
  window.requestAnimationFrame(() => flip.focus({ preventScroll: true }));
  announce("点击卡片揭晓你的身份词");
}

function openReveal() {
  const flip = $("reveal-flip");
  if (flip.classList.contains("is-open")) return;
  const current = state.players[state.revealIndex];
  $("reveal-word").textContent = current.word;
  flip.classList.add("is-open");
  $("reveal-next-btn").hidden = false;
  play("reveal");
  announce("身份词已揭晓，看完后收起并交给下一位");
}

function nextReveal() {
  state.revealIndex += 1;
  if (state.revealIndex < state.playerCount) {
    showReveal();
  } else {
    startDescribe();
  }
}

function startDescribe() {
  state.describeQueue = state.players.filter((item) => item.alive).map((item) => item.id);
  state.describeIndex = 0;
  state.descriptions = [];
  $("describe-round").textContent = state.round;
  $("describe-alive").textContent = state.describeQueue.length;
  renderDescriptions(state.descriptions);
  showScreen("describe");
  showDescribeTurn();
}

function showDescribeTurn() {
  if (state.describeIndex >= state.describeQueue.length) {
    $("describe-form").hidden = true;
    $("to-vote-btn").hidden = false;
    $("describe-player").textContent = "全员发言完毕";
    renderAliveStrip(state.players, null);
    announce("全部描述完毕，可以开始投票");
    return;
  }
  const current = player(state.describeQueue[state.describeIndex]);
  $("describe-player").textContent = current.name;
  $("describe-input").value = "";
  $("describe-error").textContent = "";
  $("describe-form").hidden = false;
  $("to-vote-btn").hidden = true;
  renderAliveStrip(state.players, current.id);
  play("turn");
  announce("轮到 " + current.name + " 描述");
  $("describe-input").focus();
}

function submitDescription(event) {
  event.preventDefault();
  const current = player(state.describeQueue[state.describeIndex]);
  const text = $("describe-input").value.trim();
  if (!text) {
    $("describe-error").textContent = "先写一句描述吧，空白可不算。";
    play("error");
    return;
  }
  if (text.toLowerCase().includes(current.word.toLowerCase())) {
    $("describe-error").textContent = "描述里不能直接包含你拿到的词，换个说法吧。";
    play("error");
    return;
  }
  state.descriptions.push({ player: current.name, text });
  state.describeIndex += 1;
  renderDescriptions(state.descriptions);
  play("click");
  showDescribeTurn();
}

function restart() {
  state.revealIndex = 0;
  state.describeIndex = 0;
  state.voteIndex = 0;
  state.descriptions = [];
  state.votes = [];
  state.pendingTie = null;
  state.pendingElimination = null;
  play("click");
  window.LocalSetup.refresh();
  showScreen("start");
  announce("已返回开始界面，可以重新开局");
}

window.LocalSetup.buildCountPicker();
$("start-btn").addEventListener("click", startGame);
$("reveal-open-btn").addEventListener("click", showRevealCard);
$("reveal-flip").addEventListener("click", openReveal);
$("reveal-flip").addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    openReveal();
  }
});
$("reveal-next-btn").addEventListener("click", nextReveal);
$("describe-form").addEventListener("submit", submitDescription);
$("to-vote-btn").addEventListener("click", () => startVote(null));
$("vote-open-btn").addEventListener("click", () => openBallot());
$("vote-continue-btn").addEventListener("click", () => continueVote());
$("result-continue-btn").addEventListener("click", () => nextRound());
$("result-restart-btn").addEventListener("click", restart);
$("exit-btn").addEventListener("click", restart);
