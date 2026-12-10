const { createStore } = require("./store");

(async () => {
  const store = await createStore();
  await store.health();
  console.log("[db] 数据库初始化完成，驱动：" + store.driver);
  await store.close();
})().catch((error) => {
  console.error("[db] 初始化失败：" + error.message);
  process.exitCode = 1;
});
