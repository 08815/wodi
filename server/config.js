const path = require("node:path");

try {
  process.loadEnvFile(path.join(__dirname, "..", ".env"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

function readSeconds(name, fallback) {
  const value = Number.parseInt(process.env[name] || "", 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

const isProduction = process.env.NODE_ENV === "production";

const renderHost = process.env.RENDER_EXTERNAL_HOSTNAME;
const appOrigin = (
  process.env.APP_ORIGIN ||
  process.env.RENDER_EXTERNAL_URL ||
  (renderHost ? "https://" + renderHost : "")
).replace(/\/$/, "");

const timers = {
  reveal: readSeconds("REVEAL_SECONDS", 60) * 1000,
  describe: readSeconds("DESCRIBE_SECONDS", 60) * 1000,
  vote: readSeconds("VOTE_SECONDS", 60) * 1000
};

const timerPresets = {
  fast: { reveal: 20000, describe: 45000, vote: 30000 },
  normal: timers,
  relaxed: { reveal: 120000, describe: 120000, vote: 90000 }
};

module.exports = {
  rootDir: path.join(__dirname, ".."),
  port: Number.parseInt(process.env.PORT || "3000", 10),
  isProduction,
  databaseUrl: process.env.DATABASE_URL || "",
  databaseSsl: process.env.DATABASE_SSL === "true",
  appOrigin,
  cookieName: "undercover_sid",
  sessionDays: 30,
  minPlayers: 3,
  maxPlayers: 8,
  maxDescription: 100,
  maxDisplayName: 12,
  timers,
  timerPresets
};
