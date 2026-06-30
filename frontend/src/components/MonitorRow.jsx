import { Link } from "react-router-dom";
import StatusBadge from "./StatusBadge";
import { timeAgo, formatResponseTime } from "../utils/format";

export default function MonitorRow({ monitor, onToggleActive, onDelete }) {
  return (
    <tr className={!monitor.isActive ? "monitor-row monitor-row--paused" : "monitor-row"}>
      <td>
        <StatusBadge status={monitor.isActive ? monitor.lastStatus : "pending"} />
      </td>
      <td>
        <Link className="monitor-row__name" to={`/monitors/${monitor._id}`}>
          {monitor.name}
        </Link>
        <div className="monitor-row__url">{monitor.url}</div>
      </td>
      <td className="monitor-row__mono">
        {monitor.lastStatusCode ?? "—"}
      </td>
      <td className="monitor-row__mono">{formatResponseTime(monitor.lastResponseTimeMs)}</td>
      <td className="monitor-row__mono">{timeAgo(monitor.lastCheckedAt)}</td>
      <td className="monitor-row__mono">{monitor.intervalSeconds}s</td>
      <td className="monitor-row__error">{monitor.lastErrorMessage || ""}</td>
      <td className="monitor-row__actions">
        <button className="btn btn--ghost btn--small" onClick={() => onToggleActive(monitor)}>
          {monitor.isActive ? "Pause" : "Resume"}
        </button>
        <button className="btn btn--ghost btn--small btn--danger" onClick={() => onDelete(monitor)}>
          Delete
        </button>
      </td>
    </tr>
  );
}
