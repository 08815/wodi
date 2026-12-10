const config = require("./config");
const { createStore } = require("./store");
const { createUndercoverServer } = require("./app");

(async () => {
  const store = await createStore();
  const app = createUndercoverServer({ store });
  const address = await app.listen(config.port);
  console.log("[server] 谁是卧底已启动：http://localhost:" + address.port);
  console.log("[server] 存储驱动：" + store.driver);

  let closing = false;
  async function shutdown(signal) {
    if (closing) return;
    closing = true;
    console.log("\n[server] 收到 " + signal + "，正在关闭...");
    try {
      await app.close();
    } finally {
      process.exit(0);
    }
  }

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
})().catch((error) => {
  console.error("[server] 启动失败：" + error.message);
  process.exitCode = 1;
});
