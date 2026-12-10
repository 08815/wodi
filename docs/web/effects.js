(function () {
  const THEME_KEY = "undercover.theme";
  const SOUND_KEY = "undercover.sound";
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let audioContext = null;
  let confettiFrame = null;
  let confettiCanvas = null;

  function reducedMotion() {
    return motionQuery.matches;
  }

  function currentTheme() {
    return document.documentElement.getAttribute("data-theme") || "dark";
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const color = theme === "light" ? "#eef4fb" : "#05070f";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", color);
    document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
      button.setAttribute("aria-pressed", theme === "light" ? "true" : "false");
      button.dataset.state = theme;
    });
  }

  function toggleTheme() {
    const next = currentTheme() === "light" ? "dark" : "light";
    applyTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch (error) { /* ignore */ }
    return next;
  }

  function soundEnabled() {
    try { return localStorage.getItem(SOUND_KEY) !== "off"; } catch (error) { return true; }
  }

  function syncSound() {
    document.querySelectorAll("[data-sound-toggle]").forEach((button) => {
      const on = soundEnabled();
      button.setAttribute("aria-pressed", on ? "true" : "false");
      button.dataset.state = on ? "on" : "off";
    });
  }

  function toggleSound() {
    const next = soundEnabled() ? "off" : "on";
    try { localStorage.setItem(SOUND_KEY, next); } catch (error) { /* ignore */ }
    syncSound();
    if (next === "on") play("click");
    return next === "on";
  }

  function ensureAudio() {
    if (!audioContext) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (Ctor) audioContext = new Ctor();
    }
    return audioContext;
  }

  const TONES = {
    click: [[520, 0.05, 0.05]],
    turn: [[660, 0.1, 0.08], [880, 0.12, 0.1]],
    vote: [[440, 0.1, 0.07], [360, 0.12, 0.06]],
    reveal: [[523, 0.1, 0.07], [659, 0.1, 0.08], [784, 0.16, 0.08]],
    win: [[523, 0.12, 0.08], [659, 0.12, 0.08], [784, 0.12, 0.09], [1047, 0.24, 0.1]],
    lose: [[392, 0.16, 0.08], [311, 0.24, 0.08]],
    error: [[200, 0.14, 0.07]]
  };

  function play(name) {
    if (!soundEnabled()) return;
    const pattern = TONES[name];
    if (!pattern) return;
    const context = ensureAudio();
    if (!context) return;
    if (context.state === "suspended") context.resume();
    const start = context.currentTime;
    pattern.forEach(([freq, duration, gain]) => {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = freq;
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(gain, start + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(envelope).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.02);
    });
  }

  function confetti(options) {
    if (reducedMotion()) return;
    const opts = options || {};
    const colors = opts.colors || ["#d79a4e", "#a9362b", "#677355", "#f0c07a", "#f0e3c9"];
    if (confettiFrame) cancelAnimationFrame(confettiFrame);
    if (confettiCanvas) confettiCanvas.remove();
    const canvas = document.createElement("canvas");
    canvas.className = "fx-canvas";
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    document.body.appendChild(canvas);
    confettiCanvas = canvas;
    const ctx = canvas.getContext("2d");
    const count = opts.count || 140;
    const originX = canvas.width / 2;
    const originY = canvas.height * 0.36;
    const pieces = Array.from({ length: count }, () => ({
      x: originX + (Math.random() - 0.5) * 60,
      y: originY + (Math.random() - 0.5) * 20,
      vx: (Math.random() - 0.5) * 9,
      vy: Math.random() * -11 - 3,
      size: 5 + Math.random() * 7,
      rotation: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.3,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 1
    }));
    let ticks = 0;

    function frame() {
      ticks += 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      pieces.forEach((piece) => {
        piece.vy += 0.28;
        piece.vx *= 0.99;
        piece.x += piece.vx;
        piece.y += piece.vy;
        piece.rotation += piece.spin;
        piece.life = Math.max(0, 1 - ticks / 150);
        ctx.save();
        ctx.globalAlpha = piece.life;
        ctx.translate(piece.x, piece.y);
        ctx.rotate(piece.rotation);
        ctx.fillStyle = piece.color;
        ctx.fillRect(-piece.size / 2, -piece.size / 2, piece.size, piece.size * 0.6);
        ctx.restore();
      });
      if (ticks < 150) {
        confettiFrame = requestAnimationFrame(frame);
      } else {
        canvas.remove();
        confettiFrame = null;
        if (confettiCanvas === canvas) confettiCanvas = null;
      }
    }
    frame();
  }

  function init() {
    let saved = "dark";
    try { saved = localStorage.getItem(THEME_KEY) || "dark"; } catch (error) { saved = "dark"; }
    applyTheme(saved);
    syncSound();
    document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
      button.addEventListener("click", () => { toggleTheme(); play("click"); });
    });
    document.querySelectorAll("[data-sound-toggle]").forEach((button) => {
      button.addEventListener("click", () => { toggleSound(); });
    });
  }

  window.Effects = { init, play, confetti, reducedMotion, toggleTheme, toggleSound, currentTheme };
  init();
})();
