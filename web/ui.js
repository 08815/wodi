const $ = (id) => document.getElementById(id);
const screens = Array.from(document.querySelectorAll(".screen"));

function announce(message) {
  const node = $("sr-status");
  if (!node) return;
  node.textContent = "";
  window.requestAnimationFrame(() => { node.textContent = message; });
}

function showScreen(name) {
  screens.forEach((screen) => {
    const active = screen.id === "screen-" + name;
    screen.hidden = !active;
    if (active) {
      if (!screen.hasAttribute("tabindex")) screen.setAttribute("tabindex", "-1");
      window.requestAnimationFrame(() => screen.focus({ preventScroll: true }));
    }
  });
  const smooth = !(window.Effects && window.Effects.reducedMotion());
  window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" });
  const exit = $("exit-btn");
  if (exit) exit.hidden = name === "start";
}

function renderAliveStrip(players, currentId) {
  const strip = $("alive-strip");
  if (!strip) return;
  strip.textContent = "";
  players.forEach((item) => {
    const chip = document.createElement("span");
    chip.className = "player-chip";
    if (!item.alive) chip.classList.add("is-dead");
    if (item.id === currentId) chip.classList.add("is-current");
    chip.appendChild(window.Identity.avatar(item.name, item.id, { small: true, dead: !item.alive }));
    const name = document.createElement("span");
    name.className = "player-chip-name";
    name.textContent = item.name;
    chip.appendChild(name);
    strip.appendChild(chip);
  });
}

function renderDescriptions(descriptions) {
  const log = $("describe-log");
  log.textContent = "";
  descriptions.forEach((entry) => {
    const item = document.createElement("li");
    const name = document.createElement("strong");
    const text = document.createElement("span");
    name.textContent = entry.player;
    text.textContent = entry.text;
    item.append(name, text);
    log.appendChild(item);
  });
  $("describe-empty").hidden = descriptions.length > 0;
  if (descriptions.length) {
    const last = descriptions[descriptions.length - 1];
    announce(last.player + "：" + last.text);
  }
}

function renderTally(tally) {
  const list = $("vote-tally-list");
  list.textContent = "";
  const max = tally[0].count || 1;
  tally.forEach((item) => {
    const target = player(item.id);
    const row = document.createElement("div");
    const name = document.createElement("span");
    const bar = document.createElement("span");
    const fill = document.createElement("i");
    const count = document.createElement("b");
    row.className = "tally-row";
    name.className = "tally-name";
    name.appendChild(window.Identity.avatar(target.name, target.id, { small: true }));
    const label = document.createElement("span");
    label.textContent = target.name;
    name.appendChild(label);
    bar.className = "tally-bar";
    fill.style.width = Math.round((item.count / max) * 100) + "%";
    bar.appendChild(fill);
    count.textContent = item.count + " 票";
    row.append(name, bar, count);
    list.appendChild(row);
  });
}

function renderElimination(out, winner, undercover, civilianWord, undercoverWord) {
  $("result-name").textContent = out.name + " 被淘汰";
  $("result-role").textContent = "身份：" + (out.role === "undercover" ? "卧底" : "平民");
  $("result-word").textContent = out.word;
  $("winner-panel").hidden = !winner;
  $("result-continue-btn").hidden = Boolean(winner);
  $("result-restart-btn").hidden = !winner;
  announce(out.name + " 被淘汰，身份是" + (out.role === "undercover" ? "卧底" : "平民"));
  if (!winner) return;
  const isCivilianWin = winner === "civilian";
  $("winner-title").textContent = isCivilianWin ? "平民胜利" : "卧底胜利";
  $("winner-desc").textContent = isCivilianWin
    ? "卧底 " + out.name + " 被成功找出，档案结案。"
    : "卧底 " + undercover.name + " 坚持到了最后两人。";
  $("civilian-word").textContent = civilianWord;
  $("undercover-word").textContent = undercoverWord;
  announce(isCivilianWin ? "平民胜利" : "卧底胜利");
}
