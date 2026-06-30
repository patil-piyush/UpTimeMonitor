const axios = require("axios");
const http = require("http");
const https = require("https");
const { statusMatchesSpec } = require("../utils/statusMatcher");

// Reuse TCP connections across repeated pings to the same hosts --
// meaningful speedup once we're hitting the same set of domains every minute.
const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 50 });
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 50 });

/**
 * Pings a single monitor and returns a normalized result.
 * Never throws -- all failure modes (timeout, DNS failure, connection
 * refused, TLS error, non-matching status) are captured into the result
 * so the caller can persist it uniformly.
 */
async function pingMonitor(monitor) {
  const start = Date.now();

  try {
    const response = await axios.request({
      url: monitor.url,
      method: monitor.method || "GET",
      timeout: monitor.timeoutMs || 8000,
      maxRedirects: 5,
      headers: monitor.headers || {},
      httpAgent,
      httpsAgent,
      // We classify the result ourselves based on expectedStatusCodes,
      // so let axios resolve on any status instead of throwing on 4xx/5xx.
      validateStatus: () => true,
    });

    const responseTimeMs = Date.now() - start;
    const matches = statusMatchesSpec(response.status, monitor.expectedStatusCodes);

    return {
      status: matches ? "up" : "down",
      statusCode: response.status,
      responseTimeMs,
      errorMessage: matches
        ? null
        : `Received status ${response.status}, expected ${monitor.expectedStatusCodes || "200-299"}`,
    };
  } catch (err) {
    const responseTimeMs = Date.now() - start;
    return {
      status: "down",
      statusCode: null,
      responseTimeMs,
      errorMessage: classifyError(err),
    };
  }
}

function classifyError(err) {
  if (err.code === "ECONNABORTED" || err.message?.includes("timeout")) {
    return "Request timed out";
  }
  if (err.code === "ENOTFOUND") {
    return "DNS lookup failed (host not found)";
  }
  if (err.code === "ECONNREFUSED") {
    return "Connection refused";
  }
  if (err.code === "ECONNRESET") {
    return "Connection reset by peer";
  }
  if (err.code === "CERT_HAS_EXPIRED" || err.message?.toLowerCase().includes("certificate")) {
    return `TLS/certificate error: ${err.message}`;
  }
  if (err.message?.includes("Max redirects")) {
    return "Too many redirects";
  }
  return err.message || "Unknown error during ping";
}

module.exports = { pingMonitor };
