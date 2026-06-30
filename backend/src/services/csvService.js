const { parse } = require("csv-parse/sync");

const REQUIRED_COLUMNS = ["url"];
const KNOWN_COLUMNS = [
  "name",
  "url",
  "interval_seconds",
  "method",
  "expected_status_codes",
  "timeout_ms",
  "headers",
  "is_active",
];

function isValidUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function parseBoolean(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  const v = String(value).trim().toLowerCase();
  if (["true", "1", "yes", "y"].includes(v)) return true;
  if (["false", "0", "no", "n"].includes(v)) return false;
  return fallback;
}

function parseHeaders(value, rowErrors) {
  if (!value || String(value).trim() === "") return {};
  try {
    const parsed = JSON.parse(value);
    if (typeof parsed !== "object" || Array.isArray(parsed) || parsed === null) {
      rowErrors.push("headers must be a JSON object, e.g. {\"Accept\":\"application/json\"}");
      return {};
    }
    return parsed;
  } catch {
    rowErrors.push("headers column is not valid JSON, ignoring it");
    return {};
  }
}

/**
 * Parses raw CSV text into validated monitor row objects.
 * Never throws on row-level problems -- instead returns both
 * the valid rows and a list of rejected rows with reasons, so
 * the caller can report a full per-row summary back to the user.
 */
function parseMonitorsCsv(csvText, defaults) {
  let records;
  try {
    records = parse(csvText, {
      columns: (header) => header.map((h) => h.trim().toLowerCase()),
      skip_empty_lines: true,
      trim: true,
    });
  } catch (err) {
    return {
      valid: [],
      rejected: [],
      fatalError: `Could not parse CSV file: ${err.message}`,
    };
  }

  if (records.length === 0) {
    return { valid: [], rejected: [], fatalError: "CSV file has no data rows." };
  }

  const headerCols = Object.keys(records[0]);
  const missingRequired = REQUIRED_COLUMNS.filter((c) => !headerCols.includes(c));
  if (missingRequired.length > 0) {
    return {
      valid: [],
      rejected: [],
      fatalError: `CSV is missing required column(s): ${missingRequired.join(", ")}. Expected columns: ${KNOWN_COLUMNS.join(", ")}`,
    };
  }

  const valid = [];
  const rejected = [];
  const seenUrlsInFile = new Set();

  records.forEach((row, idx) => {
    const rowNum = idx + 2; // +1 for 0-index, +1 for header row
    const errors = [];

    const url = (row.url || "").trim();
    if (!url) {
      errors.push("url is required");
    } else if (!isValidUrl(url)) {
      errors.push(`"${url}" is not a valid http/https URL`);
    } else if (seenUrlsInFile.has(url)) {
      errors.push(`duplicate url within this CSV file: ${url}`);
    }

    if (errors.length > 0) {
      rejected.push({ row: rowNum, url: row.url || "", errors });
      return;
    }

    seenUrlsInFile.add(url);

    const intervalSeconds = row.interval_seconds
      ? parseInt(row.interval_seconds, 10)
      : defaults.intervalSeconds;
    const timeoutMs = row.timeout_ms ? parseInt(row.timeout_ms, 10) : defaults.timeoutMs;

    if (Number.isNaN(intervalSeconds) || intervalSeconds < 15) {
      rejected.push({
        row: rowNum,
        url,
        errors: ["interval_seconds must be a number >= 15"],
      });
      return;
    }
    if (Number.isNaN(timeoutMs) || timeoutMs < 1000) {
      rejected.push({ row: rowNum, url, errors: ["timeout_ms must be a number >= 1000"] });
      return;
    }

    const headerErrors = [];
    const headers = parseHeaders(row.headers, headerErrors);

    valid.push({
      name: (row.name || "").trim() || new URL(url).hostname,
      url,
      method: (row.method || "GET").trim().toUpperCase(),
      intervalSeconds,
      timeoutMs,
      expectedStatusCodes: (row.expected_status_codes || "200-299").trim(),
      headers,
      isActive: parseBoolean(row.is_active, true),
      warnings: headerErrors,
    });
  });

  return { valid, rejected, fatalError: null };
}

module.exports = { parseMonitorsCsv, isValidUrl, KNOWN_COLUMNS };
