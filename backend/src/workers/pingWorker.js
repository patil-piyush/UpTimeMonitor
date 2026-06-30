const cron = require("node-cron");
const pLimit = require("p-limit");
const Monitor = require("../models/Monitor");
const HealthCheck = require("../models/HealthCheck");
const { pingMonitor } = require("../services/pingService");
const config = require("../config");

let tickInProgress = false;

/**
 * Finds monitors that are due for a check right now:
 * active, not currently mid-check, and either never checked
 * or past their own intervalSeconds since lastCheckedAt.
 */
async function getDueMonitors() {
  const now = Date.now();
  const candidates = await Monitor.find({ isActive: true, checkInProgress: false }).lean();

  return candidates.filter((m) => {
    if (!m.lastCheckedAt) return true;
    const dueAt = new Date(m.lastCheckedAt).getTime() + m.intervalSeconds * 1000;
    return now >= dueAt;
  });
}

async function runTick() {
  if (tickInProgress) {
    console.warn("[worker] previous tick still running, skipping this tick");
    return;
  }
  tickInProgress = true;

  try {
    const due = await getDueMonitors();
    if (due.length === 0) return;

    const dueIds = due.map((m) => m._id);
    // Mark in-progress immediately so an overlapping tick (or a very slow
    // batch) can't fire a second ping at the same monitor.
    await Monitor.updateMany({ _id: { $in: dueIds } }, { $set: { checkInProgress: true } });

    const limit = pLimit(config.pingConcurrency);
    const results = await Promise.allSettled(
      due.map((monitor) => limit(() => pingMonitor(monitor).then((result) => ({ monitor, result }))))
    );

    const healthCheckDocs = [];
    const bulkMonitorOps = [];
    const checkedAt = new Date();

    for (const settled of results) {
      if (settled.status !== "fulfilled") continue;
      const { monitor, result } = settled.value;

      healthCheckDocs.push({
        monitorId: monitor._id,
        status: result.status,
        statusCode: result.statusCode,
        responseTimeMs: result.responseTimeMs,
        errorMessage: result.errorMessage,
        checkedAt,
      });

      bulkMonitorOps.push({
        updateOne: {
          filter: { _id: monitor._id },
          update: {
            $set: {
              lastStatus: result.status,
              lastStatusCode: result.statusCode,
              lastResponseTimeMs: result.responseTimeMs,
              lastErrorMessage: result.errorMessage,
              lastCheckedAt: checkedAt,
              checkInProgress: false,
            },
          },
        },
      });
    }

    // Batched writes instead of one write per URL.
    if (healthCheckDocs.length > 0) {
      await HealthCheck.insertMany(healthCheckDocs, { ordered: false });
    }
    if (bulkMonitorOps.length > 0) {
      await Monitor.bulkWrite(bulkMonitorOps, { ordered: false });
    }

    // Safety net: clear checkInProgress for any monitor whose promise
    // never settled cleanly (shouldn't normally happen since pingService
    // never throws, but guards against an unexpected crash mid-ping).
    await Monitor.updateMany({ _id: { $in: dueIds }, checkInProgress: true }, { $set: { checkInProgress: false } });

    console.log(`[worker] tick complete: ${healthCheckDocs.length}/${due.length} monitors checked`);
  } catch (err) {
    console.error("[worker] tick failed:", err.message);
  } finally {
    tickInProgress = false;
  }
}

function startWorker() {
  const cronExpr = `*/${config.cronTickSeconds} * * * * *`;
  console.log(`[worker] starting cron worker, tick every ${config.cronTickSeconds}s`);
  cron.schedule(cronExpr, runTick);
}

module.exports = { startWorker, runTick };
