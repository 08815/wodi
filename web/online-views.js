(function () {
  const $ = (id) => document.getElementById(id);
  const screens = Array.from(document.querySelectorAll(".screen"));
  const PHASE_LABELS = {
    lobby: "房间大厅", reveal: "私密发词", describe: "轮流描述",
    vote: "匿名投票", roundEnd: "本轮结果", gameover: "本局结束"
  };
  const PRESET_LABELS = { fast: "闪电", normal: "标准", relaxed: "悠闲" };
  let lastTurnId = null;
  let lastPhase = null;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function showScreen(name) {
    screens.forEach((screen) => { screen.hidden = screen.id !== "screen-" + name; });
  }

  function setText(id, text) {
    const node = $(id);
    if (node) node.textContent = text;
  }

  function setError(id, message) { setText(id, message || ""); }

  function playerName(publicState, id) {
    const player = publicState.players.find((item) => item.id === id);
    return player ? player.name : "未知玩家";
  }

  function avatarName(name, seed, options) {
    const wrap = element("span", "avatar-name");
    wrap.appendChild(window.Identity.avatar(name, seed, options));
    wrap.appendChild(element("span", "avatar-name-text", name));
    return wrap;
  }

  function addTag(container, text, className) {
    container.appendChild(element("span", "tag" + (className ? " " + className : ""), text));
  }

  function renderPlayerList(target, players, you, options) {
    const opts = options || {};
    target.textContent = "";
    players.forEach((player) => {
      const item = element("li");
      const left = avatarName(player.name, player.id, { small: true, dead: !player.alive && opts.dimDead });
      left.classList.add("player-name");
      const tags = element("span", "player-tags");
      if (player.id === you.playerId) addTag(tags, "你");
      if (player.isHost) addTag(tags, "房主", "host");
      if (opts.showReady && player.ready) addTag(tags, "已准备", "ready");
      if (opts.showAlive === false && !player.alive) addTag(tags, "已出局", "offline");
      if (!player.connected) addTag(tags, "离线", "offline");
      tags.appendChild(element("span", "dot" + (player.connected ? "" : " offline")));
      item.append(left, tags);
      target.appendChild(item);
    });
  }

  function formatMs(ms) {
    return Math.round(ms / 1000) + "s";
  }

  function renderPresets(publicState, you) {
    const group = $("preset-group");
    if (!group) return;
    group.textContent = "";
    const presets = publicState.timerPresets || {};
    const keys = Object.keys(presets);
    if (!keys.length) {
      setText("preset-hint", "房主可在开局前调整节奏。");
      return;
    }
    keys.forEach((key) => {
      const preset = presets[key];
      const active = publicState.timerPreset === key;
      const button = element("button", "preset-btn" + (active ? " is-active" : ""));
      button.type = "button";
      button.disabled = !you.isHost;
      button.setAttribute("aria-pressed", active ? "true" : "false");
      button.append(
        element("strong", "", PRESET_LABELS[key] || key),
        element("span", "", formatMs(preset.reveal) + " / " + formatMs(preset.describe) + " / " + formatMs(preset.vote))
      );
      if (you.isHost) {
        button.addEventListener("click", () => {
          document.dispatchEvent(new CustomEvent("online:preset", { detail: { preset: key } }));
        });
      }
      group.appendChild(button);
    });
    setText("preset-hint", you.isHost
      ? "揭晓 / 描述 / 投票 的时长，仅房主可调整。"
      : "房主可调整对局节奏。");
  }

  function renderLobby(publicState, you) {
    showScreen("lobby");
    setText("lobby-code", publicState.code);
    setText("lobby-count", publicState.players.length + " / " + publicState.maxPlayers);
    renderPlayerList($("lobby-players"), publicState.players, you, { showReady: false, dimDead: true });
    renderPresets(publicState, you);
    const connected = publicState.players.filter((player) => player.connected).length;
    const ready = connected >= publicState.minPlayers && connected <= publicState.maxPlayers;
    const startBtn = $("start-game-btn");
    startBtn.hidden = !you.isHost;
    startBtn.disabled = !ready;
    startBtn.textContent = ready
      ? "开始游戏"
      : "还需 " + Math.max(0, publicState.minPlayers - connected) + " 名在线玩家";
    setText("lobby-status", you.isHost
      ? (ready ? "人数已满足，可以开始游戏。" : "至少需要 " + publicState.minPlayers + " 名在线玩家。")
      : "等待房主开始游戏。");
  }

  function myStatus(publicState, you) {
    if (!you.alive) return "你已出局，仍可旁观";
    if (you.role) return "身份：" + (you.role === "undercover" ? "卧底" : "平民");
    if (publicState.phase === "reveal") return you.ready ? "已准备" : "等待你确认";
    if (publicState.phase === "describe" && publicState.currentPlayerId === you.playerId) return "轮到你发言";
    if (publicState.phase === "vote" && you.voteTarget) return "已投票";
    if (publicState.phase === "vote") return "等待你投票";
    if (publicState.phase === "roundEnd") return "等待下一轮";
    return "";
  }

  function renderGame(publicState, you) {
    showScreen("game");
    setText("game-phase", PHASE_LABELS[publicState.phase] || publicState.phase);
    setText("game-round", String(publicState.round || 1));
    setText("game-room", "房间 " + publicState.code);
    setText("my-name", you.name);
    setText("my-status", myStatus(publicState, you));
    $("my-word-btn").hidden = !you.word;
    if (!you.word) window.OnlineUI.closeWord();
    window.OnlineClock.sync(publicState);
    window.OnlineClock.render();
    const phase = publicState.phase;
    if (phase === "reveal") lastTurnId = null;
    $("phase-reveal").hidden = phase !== "reveal";
    $("phase-describe").hidden = phase !== "describe";
    $("phase-vote").hidden = phase !== "vote";
    $("phase-result").hidden = phase !== "roundEnd" && phase !== "gameover";
    if (phase === "reveal") renderReveal(publicState, you);
    if (phase === "describe") renderDescribe(publicState, you);
    if (phase === "vote") renderVote(publicState, you);
    if (phase === "roundEnd" || phase === "gameover") renderResult(publicState, you);
    if (phase !== lastPhase) {
      lastPhase = phase;
      if (phase === "vote") window.Effects.play("vote");
      if (phase === "gameover") {
        window.Effects.play(publicState.winner === "civilian" ? "win" : "lose");
        window.Effects.confetti();
      }
    }
  }

  function renderReveal(publicState, you) {
    $("ready-btn").hidden = you.ready;
    setText("ready-status", you.ready ? "已准备，等待其他玩家..." : "查看身份词后确认准备。");
    renderPlayerList($("reveal-players"), publicState.players, you, { showReady: true });
  }

  function renderDescribe(publicState, you) {
    const current = publicState.players.find((player) => player.id === publicState.currentPlayerId);
    const isMine = Boolean(current && current.id === you.playerId);
    setText("turn-name", current ? current.name : "等待中");
    setText("turn-hint", isMine ? "轮到你描述。不要直接说出你拿到的词。" : "等待 " + (current ? current.name : "其他玩家") + " 描述。");
    $("describe-form").hidden = !isMine || !you.alive;
    if (publicState.currentPlayerId !== lastTurnId) {
      $("describe-input").value = "";
      setError("describe-error", "");
      lastTurnId = publicState.currentPlayerId;
      if (isMine) { $("describe-input").focus(); window.Effects.play("turn"); }
    }
    const log = $("description-log");
    log.textContent = "";
    publicState.descriptions.forEach((entry) => {
      const item = element("li", entry.system ? "system" : "");
      const name = element("strong", "", entry.system ? "旁白" : entry.name);
      const text = element("span", "", entry.text);
      item.append(name, text);
      log.appendChild(item);
    });
    $("description-empty").hidden = publicState.descriptions.length > 0;
  }

  function renderVote(publicState, you) {
    const vote = publicState.vote;
    setText("vote-title", vote.revote ? "平票重投：谁最像卧底？" : "谁最像卧底？");
    setText("vote-progress", "已投票 " + vote.votedCount + " / " + vote.totalVoters +
      (you.voteTarget ? " · 你已投票，等待其他人" : ""));
    $("vote-progress-fill").style.width = Math.round((vote.votedCount / Math.max(1, vote.totalVoters)) * 100) + "%";
    const options = $("vote-options");
    options.textContent = "";
    vote.candidates.forEach((id) => {
      const player = publicState.players.find((item) => item.id === id);
      if (!player) return;
      const button = element("button", "vote-option" + (you.voteTarget === id ? " is-chosen" : ""));
      button.type = "button";
      button.disabled = !you.alive || Boolean(you.voteTarget) || id === you.playerId;
      button.appendChild(avatarName(player.name, player.id, { small: true, dead: !player.alive }));
      button.addEventListener("click", () => {
        document.dispatchEvent(new CustomEvent("online:vote", { detail: { targetId: id } }));
      });
      options.appendChild(button);
    });
    if (!you.alive) setText("vote-progress", "你已出局，等待本轮投票结束。");
    const tally = $("vote-tally");
    tally.textContent = "";
    if (vote.tally && vote.tally.length) {
      const max = Math.max(1, vote.tally[0].count);
      vote.tally.forEach((row) => {
        const line = element("div", "tally-row");
        const name = avatarName(playerName(publicState, row.id), row.id, { small: true });
        name.classList.add("tally-name");
        const bar = element("span", "tally-bar");
        const fill = element("i");
        fill.style.width = Math.round((row.count / max) * 100) + "%";
        bar.appendChild(fill);
        line.append(name, bar, element("b", "", row.count + " 票"));
        tally.appendChild(line);
      });
    }
    setText("vote-note", vote.revote
      ? "首轮平票，本轮只能在平票玩家中选择；再次平票将随机放逐。"
      : "投票私密，超时未投视为弃票。");
  }

  function renderResult(publicState, you) {
    const out = publicState.eliminated;
    $("eliminated-panel").hidden = !out;
    if (out) {
      setText("result-name", out.name);
      setText("result-role", "身份：" + (out.role === "undercover" ? "卧底" : "平民"));
      setText("result-word", out.word);
    }
    const over = Boolean(publicState.winner);
    $("winner-panel").hidden = !over;
    if (over) {
      const undercover = publicState.players.find((player) => publicState.roles[player.id] === "undercover");
      setText("winner-title", publicState.winner === "civilian" ? "平民胜利" : "卧底胜利");
      setText("winner-desc", publicState.winner === "civilian"
        ? "卧底 " + (undercover ? undercover.name : "？") + " 被成功找出，档案结案。"
        : "卧底 " + (undercover ? undercover.name : "？") + " 坚持到了最后。");
      setText("civilian-word", publicState.words ? publicState.words.civilian : "？？");
      setText("undercover-word", publicState.words ? publicState.words.undercover : "？？");
      const list = $("role-list");
      list.textContent = "";
      publicState.players.forEach((player) => {
        const role = publicState.roles[player.id];
        const item = element("div", "role-item" + (role === "undercover" ? " undercover" : ""));
        item.append(avatarName(player.name, player.id, { small: true }), element("b", "", role === "undercover" ? "卧底" : "平民"));
        list.appendChild(item);
      });
    }
    const host = you.isHost;
    $("next-round-btn").hidden = !(host && publicState.phase === "roundEnd");
    $("rematch-btn").hidden = !(host && over);
    $("to-lobby-btn").hidden = !(host && over);
    $("leave-game-btn").hidden = !over;
    setText("result-wait", host
      ? (over ? "房主可以再来一局，或带大家返回大厅。" : "房主可以进入下一轮。")
      : "等待房主操作...");
  }

  function render(nextState) {
    if (!nextState.public) { showScreen("entry"); return; }
    if (nextState.public.phase === "lobby") renderLobby(nextState.public, nextState.you);
    else renderGame(nextState.public, nextState.you);
  }

  window.OnlineViews = { render };
})();
