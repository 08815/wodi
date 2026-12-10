(function () {
  function hash(input) {
    const text = String(input == null ? "" : input);
    let value = 0;
    for (let index = 0; index < text.length; index += 1) {
      value = (value * 31 + text.charCodeAt(index)) | 0;
    }
    return Math.abs(value);
  }

  function hue(seed) {
    return hash(seed) % 360;
  }

  function initial(name) {
    const text = String(name == null ? "" : name).trim();
    return text ? text.slice(0, 1).toUpperCase() : "?";
  }

  function avatar(name, seed, options) {
    const opts = options || {};
    const node = document.createElement("span");
    node.className = "avatar" + (opts.small ? " avatar-sm" : "");
    node.textContent = initial(name);
    node.style.setProperty("--hue", hue(seed == null ? name : seed));
    node.title = name == null ? "" : String(name);
    if (opts.dead) node.classList.add("is-dead");
    return node;
  }

  function applyColor(node, seed) {
    node.style.setProperty("--hue", hue(seed));
    return node;
  }

  window.Identity = { hash, hue, initial, avatar, applyColor };
})();
