const { Pool } = require("pg");
const config = require("./config");

function createPool() {
  if (!config.databaseUrl) return null;
  const pool = new Pool({
    connectionString: config.databaseUrl,
    ssl: config.databaseSsl ? { rejectUnauthorized: false } : false,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000
  });
  pool.on("error", (error) => {
    console.error("[db] 空闲连接异常：", error.message);
  });
  return pool;
}

module.exports = { createPool };
