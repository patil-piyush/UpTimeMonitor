/**
 * Checks whether a given HTTP status code matches a spec string like
 * "200-299" or "200,201,204" or a mix "200-204,301".
 * Falls back to treating any 2xx/3xx as a match if the spec is malformed.
 */
function statusMatchesSpec(statusCode, spec) {
  if (!spec || typeof statusCode !== "number") {
    return statusCode >= 200 && statusCode < 400;
  }

  const parts = spec.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) {
    return statusCode >= 200 && statusCode < 400;
  }

  for (const part of parts) {
    if (part.includes("-")) {
      const [startStr, endStr] = part.split("-").map((s) => s.trim());
      const start = parseInt(startStr, 10);
      const end = parseInt(endStr, 10);
      if (!Number.isNaN(start) && !Number.isNaN(end) && statusCode >= start && statusCode <= end) {
        return true;
      }
    } else {
      const exact = parseInt(part, 10);
      if (!Number.isNaN(exact) && statusCode === exact) {
        return true;
      }
    }
  }
  return false;
}

module.exports = { statusMatchesSpec };
