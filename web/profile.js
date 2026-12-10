(function () {
  const $ = (id) => document.getElementById(id);
  let toastTimer = null;
  let currentUser = null;

  function setText(id, text) {
    const node = $(id);
    if (node) node.textContent = text;
  }

  function announce(message) {
    const node = $("sr-status");
    if (!node) return;
    node.textContent = "";
    window.requestAnimationFrame(() => { node.textContent = message; });
  }

  function setBar(id, value) {
    const node = $(id);
    if (node) node.style.width = Math.max(0, Math.min(100, value)) + "%";
  }

  function toast(message, isError) {
    const node = $("toast");
    clearTimeout(toastTimer);
    node.textContent = message;
    node.className = "toast" + (isError ? " error" : "");
    node.hidden = false;
    toastTimer = setTimeout(() => { node.hidden = true; }, 2800);
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  const api = window.OnlineNet.api;

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "未知时间";
    return date.toLocaleString("zh-CN", {
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit"
    });
  }

  function showGuest() {
    $("profile-loading").hidden = true;
    $("profile-content").hidden = true;
    $("profile-guest").hidden = false;
  }

  function showLoadError(message) {
    const panel = $("profile-loading").querySelector(".loading-panel");
    if (panel) panel.textContent = "档案加载失败：" + message;
    toast(message, true);
  }

  function renderUser(user) {
    const name = user.displayName || user.username;
    setText("profile-name", name);
    setText("profile-username", "@" + user.username);
    setText("profile-joined", "注册时间：" + formatDate(user.createdAt));
    $("rename-input").value = name;
    const avatar = $("profile-avatar");
    if (avatar && window.Identity) {
      avatar.textContent = window.Identity.initial(name);
      window.Identity.applyColor(avatar, user.username || name);
    }
  }

  function renderStats(stats) {
    setText("stat-games", String(stats.games || 0));
    setText("stat-wins", String(stats.wins || 0));
    setText("stat-winrate", (stats.winRate || 0) + "%");
    setText("stat-civilian", (stats.civilianGames || 0) + " 场 / " + (stats.civilianWins || 0) + " 胜");
    setText("stat-civilian-rate", "胜率 " + (stats.civilianWinRate || 0) + "%");
    setText("stat-undercover", (stats.undercoverGames || 0) + " 场 / " + (stats.undercoverWins || 0) + " 胜");
    setText("stat-undercover-rate", "胜率 " + (stats.undercoverWinRate || 0) + "%");
    const winRate = stats.winRate || 0;
    const ring = $("rank-ring");
    if (ring) ring.style.setProperty("--value", winRate);
    setText("rank-value", winRate + "%");
    setBar("meter-civilian", stats.civilianWinRate || 0);
    setBar("meter-undercover", stats.undercoverWinRate || 0);
    setText("meter-civilian-value", (stats.civilianWinRate || 0) + "%");
    setText("meter-undercover-value", (stats.undercoverWinRate || 0) + "%");
  }

  function renderHistory(history) {
    const list = $("history-list");
    list.textContent = "";
    $("history-empty").hidden = history.length > 0;
    history.forEach((game) => {
      const item = element("article", "history-item");
      const top = element("div", "history-top");
      const outcome = element("span", "outcome " + (game.won ? "win" : "lose"), game.won ? "胜利" : "失败");
      const date = element("span", "history-date", formatDate(game.endedAt));
      top.append(date, outcome);
      const main = element("div", "history-main");
      const role = element("strong", "", game.role === "undercover" ? "卧底" : "平民");
      const word = element("span", "", "你的词：" + game.word);
      main.append(role, word);
      const meta = element("div", "history-meta");
      meta.append(
        element("span", "", "房间 " + game.roomCode),
        element("span", "", game.playerCount + " 人局"),
        element("span", "", game.eliminatedRound == null ? "存活至结束" : "第 " + game.eliminatedRound + " 轮出局"),
        element("span", "", "平民词 " + game.civilianWord + " / 卧底词 " + game.undercoverWord)
      );
      item.append(top, main, meta);
      list.appendChild(item);
    });
    renderTrend(history);
  }

  function renderTrend(history) {
    const trend = $("history-trend");
    if (!trend) return;
    trend.textContent = "";
    if (!history.length) {
      trend.appendChild(element("span", "trend-empty", "完成一局后这里会出现胜负趋势。"));
      return;
    }
    history.slice().reverse().forEach((game) => {
      const bar = element("span", "trend-bar" + (game.won ? "" : " lose"));
      bar.style.height = (game.won ? 100 : 52) + "%";
      bar.title = (game.won ? "胜利" : "失败") + " · " + formatDate(game.endedAt);
      trend.appendChild(bar);
    });
  }

  async function rename(event) {
    event.preventDefault();
    const input = $("rename-input");
    const error = $("rename-error");
    const button = event.currentTarget.querySelector("button[type=submit]");
    error.textContent = "";
    button.disabled = true;
    button.textContent = "保存中...";
    try {
      const data = await api("/me", {
        method: "PATCH",
        body: { displayName: input.value.trim() }
      });
      currentUser = data.user;
      renderUser(currentUser);
      toast("昵称已更新");
    } catch (problem) {
      error.textContent = problem.message;
    } finally {
      button.disabled = false;
      button.textContent = "保存";
    }
  }

  async function init() {
    try {
      const data = await api("/me");
      currentUser = data.user;
    } catch (error) {
      showLoadError(error.message);
      return;
    }
    if (!currentUser) {
      showGuest();
      return;
    }
    renderUser(currentUser);
    $("profile-loading").hidden = true;
    $("profile-content").hidden = false;
    const results = await Promise.all([
      api("/me/stats").catch(() => null),
      api("/me/history?limit=20").catch(() => null)
    ]);
    if (results[0]) renderStats(results[0].stats);
    if (results[1]) renderHistory(results[1].history);
    if (!results[0] || !results[1]) toast("部分战绩加载失败，请刷新重试", true);
    announce("档案已加载");
  }

  $("rename-form").addEventListener("submit", rename);
  $("profile-logout").addEventListener("click", async () => {
    try {
      await api("/logout", { method: "POST" });
      window.location.href = "/online";
    } catch (error) {
      toast(error.message, true);
    }
  });
  init();
})();
