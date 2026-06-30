const config = require("./config");
const connectDB = require("./config/db");
const createApp = require("./app");
const { startWorker } = require("./workers/pingWorker");

async function main() {
  await connectDB();

  const app = createApp();
  app.listen(config.port, () => {
    console.log(`[server] listening on port ${config.port}`);
  });

  startWorker();
}

main().catch((err) => {
  console.error("[server] fatal startup error:", err);
  process.exit(1);
});
