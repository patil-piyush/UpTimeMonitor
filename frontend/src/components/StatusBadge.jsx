import "./StatusBadge.css";

const LABELS = { up: "Up", down: "Down", pending: "Pending" };

export default function StatusBadge({ status }) {
  const safe = LABELS[status] ? status : "pending";
  return (
    <span className={`status-badge status-badge--${safe}`}>
      <span className="status-badge__dot" />
      {LABELS[safe]}
    </span>
  );
}
