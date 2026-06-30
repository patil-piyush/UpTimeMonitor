import { useEffect, useState, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { fetchMonitor, fetchMonitorHistory } from "../api/client";
import StatusBadge from "../components/StatusBadge";
import { timeAgo, formatResponseTime } from "../utils/format";
import "./MonitorDetail.css";

export default function MonitorDetail() {
  const { id } = useParams();
  const [monitor, setMonitor] = useState(null);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const [monitorRes, historyRes] = await Promise.all([
        fetchMonitor(id),
        fetchMonitorHistory(id, 50),
      ]);
      setMonitor(monitorRes.monitor);
      setHistory(historyRes.history);
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, [id]);

  useEffect(() => {
    load();
    const interval = setInterval(load, 7000);
    return () => clearInterval(interval);
  }, [load]);

  if (error) {
    return (
      <div className="monitor-detail">
        <Link to="/" className="monitor-detail__back">
          ← Back to dashboard
        </Link>
        <div className="dashboard__error">{error}</div>
      </div>
    );
  }

  if (!monitor) return <div className="monitor-detail">Loading…</div>;

  const chartData = [...history].reverse().map((h) => ({
    time: new Date(h.checkedAt).toLocaleTimeString(),
    responseTimeMs: h.responseTimeMs,
    status: h.status,
  }));

  return (
    <div className="monitor-detail">
      <Link to="/" className="monitor-detail__back">
        ← Back to dashboard
      </Link>

      <header className="monitor-detail__header">
        <div>
          <h1>{monitor.name}</h1>
          <a className="monitor-detail__url" href={monitor.url} target="_blank" rel="noreferrer">
            {monitor.url}
          </a>
        </div>
        <StatusBadge status={monitor.isActive ? monitor.lastStatus : "pending"} />
      </header>

      <div className="monitor-detail__stats">
        <Stat label="Status code" value={monitor.lastStatusCode ?? "—"} />
        <Stat label="Response time" value={formatResponseTime(monitor.lastResponseTimeMs)} />
        <Stat label="Last checked" value={timeAgo(monitor.lastCheckedAt)} />
        <Stat label="Interval" value={`${monitor.intervalSeconds}s`} />
        <Stat label="Timeout" value={`${monitor.timeoutMs}ms`} />
        <Stat label="Expected codes" value={monitor.expectedStatusCodes} />
      </div>

      {monitor.lastErrorMessage && (
        <div className="monitor-detail__error">{monitor.lastErrorMessage}</div>
      )}

      <h2 className="monitor-detail__section-title">Response time (last {history.length} checks)</h2>
      {chartData.length > 1 ? (
        <div className="monitor-detail__chart">
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={chartData}>
              <CartesianGrid stroke="#232a25" strokeDasharray="3 3" />
              <XAxis dataKey="time" stroke="#5b665e" fontSize={11} tickLine={false} />
              <YAxis stroke="#5b665e" fontSize={11} tickLine={false} unit="ms" />
              <Tooltip
                contentStyle={{ background: "#141815", border: "1px solid #232a25", fontSize: 12 }}
                labelStyle={{ color: "#8a958d" }}
              />
              <Line
                type="monotone"
                dataKey="responseTimeMs"
                stroke="#5fe39c"
                strokeWidth={2}
                dot={{ r: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="monitor-detail__no-data">Not enough data yet — check back after a few ping cycles.</p>
      )}

      <h2 className="monitor-detail__section-title">Recent checks</h2>
      <table className="monitor-table">
        <thead>
          <tr>
            <th>Status</th>
            <th>Code</th>
            <th>Response</th>
            <th>Checked at</th>
            <th>Error</th>
          </tr>
        </thead>
        <tbody>
          {history.map((h) => (
            <tr key={h._id}>
              <td>
                <StatusBadge status={h.status} />
              </td>
              <td className="monitor-row__mono">{h.statusCode ?? "—"}</td>
              <td className="monitor-row__mono">{formatResponseTime(h.responseTimeMs)}</td>
              <td className="monitor-row__mono">{new Date(h.checkedAt).toLocaleString()}</td>
              <td className="monitor-row__error">{h.errorMessage || ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="stat">
      <div className="stat__label">{label}</div>
      <div className="stat__value">{value}</div>
    </div>
  );
}
