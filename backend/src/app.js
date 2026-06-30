const express = require("express");
const cors = require("cors");

const monitorRoutes = require("./routes/monitorRoutes");
const healthRoutes = require("./routes/healthRoutes");
const { notFoundHandler, errorHandler } = require("./middlewares/errorHandler");

function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.use("/api/monitors", monitorRoutes);
  app.use("/api/health", healthRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
