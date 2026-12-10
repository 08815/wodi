const config = require("./config");
const { createPool } = require("./db");
const { createMemoryStore } = require("./store-memory");
const { createPostgresStore } = require("./store-postgres");

async function createStore() {
  const pool = createPool();
  if (pool) {
    const store = createPostgresStore(pool);
    await store.init();
    console.log("[store] 使用 PostgreSQL 存储");
    return store;
  }
  if (config.isProduction) {
    throw new Error("生产环境必须配置 DATABASE_URL");
  }
  const store = createMemoryStore();
  await store.init();
  console.warn("[store] 未配置 DATABASE_URL，账号和战绩将只保存在内存中");
  return store;
}

module.exports = { createStore };
