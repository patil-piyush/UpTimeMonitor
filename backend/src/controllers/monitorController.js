const crypto = require("crypto");
const Monitor = require("../models/Monitor");
const HealthCheck = require("../models/HealthCheck");
const { parseMonitorsCsv } = require("../services/csvService");
const config = require("../config");

/**
 * POST /api/monitors/upload-csv
 * Primary ingestion path: user uploads a CSV of up to a few dozen URLs.
 * Each row is validated independently; valid rows are inserted, invalid
 * rows are reported back with the specific reason -- partial success is
 * expected and normal, not treated as a fatal failure of the whole batch.
 */
async function uploadCsv(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No CSV file uploaded. Field name must be 'file'." });
    }

    const csvText = req.file.buffer.toString("utf-8");
    const { valid, rejected, fatalError } = parseMonitorsCsv(csvText, {
      intervalSeconds: config.defaultIntervalSeconds,
      timeoutMs: config.defaultPingTimeoutMs,
    });

    if (fatalError) {
      return res.status(400).json({ error: fatalError });
    }

    const batchId = crypto.randomUUID();
    const inserted = [];
    const duplicatesAgainstDb = [];

    // Insert one at a time (not insertMany) so a single duplicate-URL
    // collision against existing data doesn't abort the whole batch --
    // each row's outcome is independent and reported individually.
    for (const row of valid) {
      try {
        const doc = await Monitor.create({
          name: row.name,
          url: row.url,
          method: row.method,
          intervalSeconds: row.intervalSeconds,
          timeoutMs: row.timeoutMs,
          expectedStatusCodes: row.expectedStatusCodes,
          headers: row.headers,
          isActive: row.isActive,
          sourceBatchId: batchId,
        });
        inserted.push(doc);
      } catch (err) {
        if (err.code === 11000) {
          duplicatesAgainstDb.push({ url: row.url, errors: ["URL already exists in the system"] });
        } else {
          duplicatesAgainstDb.push({ url: row.url, errors: [err.message] });
        }
      }
    }

    res.status(201).json({
      batchId,
      summary: {
        totalRows: valid.length + rejected.length,
        inserted: inserted.length,
        rejected: rejected.length + duplicatesAgainstDb.length,
      },
      inserted: inserted.map((m) => ({ id: m._id, name: m.name, url: m.url })),
      rejectedRows: [...rejected, ...duplicatesAgainstDb],
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/monitors
 * Main dashboard query -- flat read, no joins, sorted by most recently checked.
 */
async function listMonitors(req, res, next) {
  try {
    const monitors = await Monitor.find().sort({ createdAt: -1 }).lean();
    res.json({ count: monitors.length, monitors });
  } catch (err) {
    next(err);
  }
}

async function getMonitor(req, res, next) {
  try {
    const monitor = await Monitor.findById(req.params.id).lean();
    if (!monitor) return res.status(404).json({ error: "Monitor not found" });
    res.json({ monitor });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/monitors/:id/history?limit=50
 */
async function getMonitorHistory(req, res, next) {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 500);
    const monitor = await Monitor.findById(req.params.id).lean();
    if (!monitor) return res.status(404).json({ error: "Monitor not found" });

    const history = await HealthCheck.find({ monitorId: monitor._id })
      .sort({ checkedAt: -1 })
      .limit(limit)
      .lean();

    res.json({ monitorId: monitor._id, count: history.length, history });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/monitors/:id
 * Used for pause/resume (isActive toggle) and editing interval/name.
 */
async function updateMonitor(req, res, next) {
  try {
    const allowedFields = ["name", "intervalSeconds", "timeoutMs", "expectedStatusCodes", "headers", "isActive"];
    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }

    const monitor = await Monitor.findByIdAndUpdate(req.params.id, { $set: updates }, {
      new: true,
      runValidators: true,
    });
    if (!monitor) return res.status(404).json({ error: "Monitor not found" });

    res.json({ monitor });
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/monitors/:id
 * Cascade deletes associated history -- orphaned health checks serve no
 * purpose once the monitor itself is gone.
 */
async function deleteMonitor(req, res, next) {
  try {
    const monitor = await Monitor.findByIdAndDelete(req.params.id);
    if (!monitor) return res.status(404).json({ error: "Monitor not found" });

    await HealthCheck.deleteMany({ monitorId: monitor._id });
    res.json({ message: "Monitor and its history deleted", id: monitor._id });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/monitors/template
 * Serves the CSV template so the frontend can offer a "Download template" link.
 */
function downloadTemplate(req, res) {
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", "attachment; filename=monitors_template.csv");
  res.sendFile(require("path").join(__dirname, "../../templates/monitors_template.csv"));
}

module.exports = {
  uploadCsv,
  listMonitors,
  getMonitor,
  getMonitorHistory,
  updateMonitor,
  deleteMonitor,
  downloadTemplate,
};
