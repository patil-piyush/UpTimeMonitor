const mongoose = require("mongoose");

const healthCheckSchema = new mongoose.Schema(
  {
    monitorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Monitor",
      required: true,
      index: true,
    },
    status: { type: String, enum: ["up", "down"], required: true },
    statusCode: { type: Number, default: null },
    responseTimeMs: { type: Number, default: null },
    errorMessage: { type: String, default: null },
    checkedAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false }
);

// Most common query: latest N checks for a given monitor, newest first.
healthCheckSchema.index({ monitorId: 1, checkedAt: -1 });

module.exports = mongoose.model("HealthCheck", healthCheckSchema);
