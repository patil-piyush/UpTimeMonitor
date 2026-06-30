require("dotenv").config();

module.exports = {
  port: parseInt(process.env.PORT, 10) || 5000,
  mongoUri: process.env.MONGO_URI || "mongodb://localhost:27017/uptime_monitor",
  cronTickSeconds: parseInt(process.env.CRON_TICK_SECONDS, 10) || 15,
  pingConcurrency: parseInt(process.env.PING_CONCURRENCY, 10) || 15,
  defaultPingTimeoutMs: parseInt(process.env.DEFAULT_PING_TIMEOUT_MS, 10) || 8000,
  defaultIntervalSeconds: parseInt(process.env.DEFAULT_INTERVAL_SECONDS, 10) || 60,
};
