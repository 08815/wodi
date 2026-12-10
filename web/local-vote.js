function startVote(tiedIds) {
  state.voteQueue = state.players.filter((item) => item.alive).map((item) => item.id);
  state.voteCandidates = tiedIds ? tiedIds.slice() : state.voteQueue.slice();
  state.voteIndex = 0;
  state.votes = [];
  state.isRevote = Boolean(tiedIds);
  state.pendingTie = null;
  state.pendingElimination = null;
  $("vote-round").textContent = state.round;
  $("vote-result").hidden = true;
  play("vote");
  showVoteHandoff();
}

function showVoteHandoff() {
  const current = player(state.voteQueue[state.voteIndex]);
  $("vote-name").textContent = current.name;
  $("vote-progress").textContent = `${state.voteIndex + 1} / ${state.voteQueue.length}`;
  $("vote-handoff").hidden = false;
  $("vote-ballot").hidden = true;
  $("vote-result").hidden = true;
  showScreen("vote");
  announce("请把设备交给 " + current.name + " 投票");
}

function openBallot() {
  const voter = player(state.voteQueue[state.voteIndex]);
  $("vote-voter").textContent = voter.name;
  $("vote-error").textContent = "";
  const options = $("vote-options");
  options.textContent = "";
  state.voteCandidates.forEach((id) => {
    if (id === voter.id) return;
    const candidate = player(id);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "vote-option";
    const row = document.createElement("span");
    row.className = "vote-option-main";
    row.appendChild(window.Identity.avatar(candidate.name, candidate.id, { small: true }));
    const label = document.createElement("span");
    label.textContent = candidate.name;
    row.appendChild(label);
    button.appendChild(row);
    if (state.isRevote) {
      const tag = document.createElement("small");
      tag.textContent = "平票候选";
      button.appendChild(tag);
    }
    button.addEventListener("click", () => castVote(id));
    options.appendChild(button);
  });
  if (!options.children.length) {
    $("vote-error").textContent = "没有可投的人，请重新开始一局。";
    return;
  }
  $("vote-handoff").hidden = true;
  $("vote-ballot").hidden = false;
  announce("请选择你怀疑是卧底的玩家");
}

function castVote(targetId) {
  const voter = player(state.voteQueue[state.voteIndex]);
  state.votes.push({ voter: voter.id, target: targetId });
  state.voteIndex += 1;
  play("click");
  if (state.voteIndex < state.voteQueue.length) {
    showVoteHandoff();
  } else {
    finishVote();
  }
}

function finishVote() {
  const tally = state.voteCandidates.map((id) => {
    return { id, count: state.votes.filter((vote) => vote.target === id).length };
  });
  tally.sort((a, b) => b.count - a.count);
  const max = tally[0].count;
  const top = tally.filter((item) => item.count === max);
  if (top.length === 1) {
    state.pendingElimination = top[0].id;
    showVoteResult(tally, `${player(top[0].id).name} 得票最高。`);
  } else if (!state.isRevote) {
    state.pendingTie = top.map((item) => item.id);
    const names = state.pendingTie.map((id) => player(id).name).join("、");
    showVoteResult(tally, `出现平票：${names}。请这些玩家重投一次。`);
  } else {
    const picked = top[Math.floor(Math.random() * top.length)].id;
    state.pendingElimination = picked;
    showVoteResult(tally, `再次平票，随机淘汰 ${player(picked).name}。`);
  }
}

function showVoteResult(tally, note) {
  $("vote-handoff").hidden = true;
  $("vote-ballot").hidden = true;
  $("vote-result").hidden = false;
  $("vote-result-title").textContent = state.isRevote ? "平票重投结果" : "投票结果";
  $("vote-result-note").textContent = note;
  renderTally(tally);
  $("vote-continue-btn").textContent = state.pendingElimination !== null ? "公布出局结果" : "平票重投";
  showScreen("vote");
  announce(note);
}

function continueVote() {
  if (state.pendingElimination !== null) {
    eliminate(state.pendingElimination);
  } else if (state.pendingTie) {
    startVote(state.pendingTie);
  }
}

function eliminate(id) {
  const out = player(id);
  const undercover = state.players.find((item) => item.role === "undercover");
  out.alive = false;
  let winner = null;
  if (out.role === "undercover") {
    winner = "civilian";
  } else if (state.players.filter((item) => item.alive).length === 2 && undercover.alive) {
    winner = "undercover";
  }
  state.pendingElimination = null;
  state.pendingTie = null;
  renderElimination(out, winner, undercover, state.civilianWord, state.undercoverWord);
  showScreen("result");
  if (winner) {
    play(winner === "civilian" ? "win" : "lose");
    if (window.Effects) window.Effects.confetti();
  }
}

function nextRound() {
  state.round += 1;
  startDescribe();
}
