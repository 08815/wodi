(function () {
  const SESSION_KEY = "undercover.online.session";
  const GUEST_KEY = "undercover.online.guestName";

  function loadSaved() {
    try {
      const value = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
      return value && value.code && value.token ? value : null;
    } catch (error) {
      return null;
    }
  }

  function saveSession(code, token) {
    const saved = { code, token };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(saved));
    return saved;
  }

  function clearSession() {
    sessionStorage.removeItem(SESSION_KEY);
  }

  function updateUrl(code) {
    const target = code ? "/online?room=" + encodeURIComponent(code) : "/online";
    if (window.location.pathname + window.location.search !== target) {
      history.replaceState(null, "", target);
    }
  }

  function loadGuestName() {
    return localStorage.getItem(GUEST_KEY) || "";
  }

  function saveGuestName(name) {
    localStorage.setItem(GUEST_KEY, name);
  }

  async function api(path, options) {
    const opts = options || {};
    const init = { method: opts.method || "GET", credentials: "same-origin", headers: {} };
    if (opts.body) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opts.body);
    }
    let response;
    try {
      response = await fetch("/api" + path, init);
    } catch (error) {
      throw new Error("网络连接失败，请稍后再试");
    }
    let data = null;
    try {
      data = await response.json();
    } catch (error) {
      data = null;
    }
    if (!response.ok || !data || data.ok === false) {
      throw new Error((data && data.error) || "请求失败（" + response.status + "）");
    }
    return data;
  }

  function emitAck(socket, event, payload) {
    return new Promise((resolve, reject) => {
      if (!socket || !socket.connected) {
        reject(new Error("网络尚未连接，请稍后再试"));
        return;
      }
      socket.timeout(10000).emit(event, payload || {}, (error, response) => {
        if (error) {
          reject(new Error("请求超时，请检查网络"));
        } else if (!response || response.ok === false) {
          reject(new Error((response && response.error) || "操作失败"));
        } else {
          resolve(response);
        }
      });
    });
  }

  function fallbackCopy(text) {
    return new Promise((resolve, reject) => {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand("copy");
        resolve();
      } catch (error) {
        reject(new Error("复制失败"));
      } finally {
        area.remove();
      }
    });
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    return fallbackCopy(text);
  }

  window.OnlineNet = {
    api,
    emitAck,
    loadSaved,
    saveSession,
    clearSession,
    updateUrl,
    loadGuestName,
    saveGuestName,
    copyText
  };
})();
