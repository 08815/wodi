(function () {
  const $ = (id) => document.getElementById(id);
  let selectedCount = 4;
  const nameDraft = ["", "", "", "", "", "", "", ""];

  function defaultName(index) {
    return "玩家 " + (index + 1);
  }

  function pickPair(lastPair) {
    const pool = WORD_PAIRS.filter((pair) => pair !== lastPair);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function buildNameEditor(count) {
    const editor = $("name-editor");
    editor.textContent = "";
    for (let index = 0; index < count; index += 1) {
      const field = document.createElement("label");
      field.className = "name-field";
      let preview = window.Identity.avatar(nameDraft[index] || defaultName(index), index, { small: true });
      const input = document.createElement("input");
      input.type = "text";
      input.maxLength = 12;
      input.value = nameDraft[index];
      input.placeholder = defaultName(index);
      input.setAttribute("aria-label", "玩家 " + (index + 1) + " 昵称");
      input.addEventListener("input", () => {
        nameDraft[index] = input.value;
        const next = window.Identity.avatar(input.value || defaultName(index), index, { small: true });
        preview.replaceWith(next);
        preview = next;
      });
      field.append(preview, input);
      editor.appendChild(field);
    }
  }

  function selectCount(count) {
    selectedCount = count;
    document.querySelectorAll(".count-btn").forEach((button) => {
      const active = Number(button.dataset.count) === count;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    $("count-hint").textContent = "本局 " + count + " 人，其中隐藏着 1 名卧底。";
    buildNameEditor(count);
  }

  function buildCountPicker() {
    const picker = $("count-picker");
    for (let count = 3; count <= 8; count += 1) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "count-btn";
      button.textContent = count;
      button.dataset.count = String(count);
      button.setAttribute("aria-pressed", "false");
      button.addEventListener("click", () => selectCount(count));
      picker.appendChild(button);
    }
    selectCount(selectedCount);
  }

  function startData(lastPair) {
    const pair = pickPair(lastPair);
    const flip = Math.random() < 0.5;
    const civilianWord = flip ? pair.wordA : pair.wordB;
    const undercoverWord = flip ? pair.wordB : pair.wordA;
    const undercoverId = Math.floor(Math.random() * selectedCount);
    const players = Array.from({ length: selectedCount }, (_, id) => ({
      id,
      name: (nameDraft[id] || "").trim() || defaultName(id),
      alive: true,
      role: id === undercoverId ? "undercover" : "civilian",
      word: id === undercoverId ? undercoverWord : civilianWord
    }));
    return { pair, civilianWord, undercoverWord, players };
  }

  function count() { return selectedCount; }
  function refresh() { buildNameEditor(selectedCount); }

  window.LocalSetup = {
    defaultName, pickPair, buildCountPicker, buildNameEditor, selectCount, startData, count, refresh
  };
})();
