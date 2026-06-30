const mongoose = require("mongoose");

const monitorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true, unique: true },
    method: {
      type: String,
      enum: ["GET", "HEAD", "POST"],
      default: "GET",
    },
    intervalSeconds: { type: Number, default: 60, min: 15 },
    timeoutMs: { type: Number, default: 8000, min: 1000 },
    // Comma-separated ranges/values as entered by the user, e.g. "200-299" or "200,201,204"
    expectedStatusCodes: { type: String, default: "200-299" },
    headers: { type: mongoose.Schema.Types.Mixed, default: {} },
    isActive: { type: Boolean, default: true },

    // Denormalized "latest state" fields so the dashboard list endpoint
    // never needs to join/aggregate against HealthCheck.
    lastStatus: {
      type: String,
      enum: ["up", "down", "pending"],
      default: "pending",
    },
    lastStatusCode: { type: Number, default: null },
    lastResponseTimeMs: { type: Number, default: null },
    lastCheckedAt: { type: Date, default: null },
    lastErrorMessage: { type: String, default: null },

    // Set by the worker while a check is in flight, to prevent overlapping
    // pings against the same monitor on a slow/hanging target.
    checkInProgress: { type: Boolean, default: false },

    // Tracks which CSV upload batch this monitor came from, for traceability.
    sourceBatchId: { type: String, default: null },
  },
  { timestamps: true }
);

monitorSchema.index({ isActive: 1 });

module.exports = mongoose.model("Monitor", monitorSchema);
