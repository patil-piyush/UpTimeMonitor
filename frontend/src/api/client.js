const BASE_URL = "/api";

async function handleResponse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export async function fetchMonitors() {
  const res = await fetch(`${BASE_URL}/monitors`);
  return handleResponse(res);
}

export async function fetchMonitor(id) {
  const res = await fetch(`${BASE_URL}/monitors/${id}`);
  return handleResponse(res);
}

export async function fetchMonitorHistory(id, limit = 50) {
  const res = await fetch(`${BASE_URL}/monitors/${id}/history?limit=${limit}`);
  return handleResponse(res);
}

export async function updateMonitor(id, updates) {
  const res = await fetch(`${BASE_URL}/monitors/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(updates),
  });
  return handleResponse(res);
}

export async function deleteMonitor(id) {
  const res = await fetch(`${BASE_URL}/monitors/${id}`, { method: "DELETE" });
  return handleResponse(res);
}

export async function uploadMonitorsCsv(file) {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${BASE_URL}/monitors/upload-csv`, {
    method: "POST",
    body: formData,
  });
  return handleResponse(res);
}

export function templateDownloadUrl() {
  return `${BASE_URL}/monitors/template`;
}
