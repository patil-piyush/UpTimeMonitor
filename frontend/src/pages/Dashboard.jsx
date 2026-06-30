import { useEffect, useState, useCallback, useRef } from "react";
import { fetchMonitors, updateMonitor, deleteMonitor } from "../api/client";
import CsvUploader from "../components/CsvUploader";
import MonitorRow from "../components/MonitorRow";
import "./Dashboard.css";

const POLL_INTERVAL_MS = 7000;

export default function Dashboard() {
  const [monitors, setMonitors] = useState(null);
  const [error, setError] = useState(null);
  const pollRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const data = await fetchMonitors();
      setMonitors(data.monitors);
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
    pollRef.current = setInterval(load, POLL_INTERVAL_MS);
    return () => clearInterval(pollRef.current);
  }, [load]);

  async function handleToggleActive(monitor) {
    setMonitors((prev) =>
      prev.map((m) => (m._id === monitor._id ? { ...m, isActive: !m.isActive } : m))
    );
    try {
      await updateMonitor(monitor._id, { isActive: !monitor.isActive });
    } catch {
      load(); // revert to server truth on failure
    }
  }

  async function handleDelete(monitor) {
    if (!window.confirm(`Delete "${monitor.name}" and its history? This can't be undone.`)) return;
    setMonitors((prev) => prev.filter((m) => m._id !== monitor._id));
    try {
      await deleteMonitor(monitor._id);
    } catch {
      load();
    }
  }

  const upCount = monitors?.filter((m) => m.isActive && m.lastStatus === "up").length ?? 0;
  const downCount = monitors?.filter((m) => m.isActive && m.lastStatus === "down").length ?? 0;

  return (
    <div className="dashboard">
      <header className="dashboard__header">
        <div>
          <h1>Uptime Monitor</h1>
          <p className="dashboard__subtitle">
            {monitors ? `${monitors.length} monitors` : "Loading…"}
            {monitors && monitors.length > 0 && (
              <>
                {" · "}
                <span className="dashboard__stat dashboard__stat--up">{upCount} up</span>
                {" · "}
                <span className="dashboard__stat dashboard__stat--down">{downCount} down</span>
              </>
            )}
          </p>
        </div>
      </header>

      <CsvUploader onUploaded={load} />

      {error && <div className="dashboard__error">Couldn't reach the backend: {error}</div>}

      {monitors && monitors.length === 0 && !error && (
        <div className="dashboard__empty">
          <p>No monitors yet.</p>
          <p className="dashboard__empty-hint">
            Download the CSV template above, add your URLs, and upload it to get started.
          </p>
        </div>
      )}

      {monitors && monitors.length > 0 && (
        <table className="monitor-table">
          <thead>
            <tr>
              <th>Status</th>
              <th>Monitor</th>
              <th>Code</th>
              <th>Response</th>
              <th>Last checked</th>
              <th>Interval</th>
              <th>Error</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {monitors.map((m) => (
              <MonitorRow
                key={m._id}
                monitor={m}
                onToggleActive={handleToggleActive}
                onDelete={handleDelete}
              />
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
