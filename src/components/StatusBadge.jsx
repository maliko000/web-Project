import { normalizeStatus, getStatusClass } from "../utils/api";

export default function StatusBadge({ status }) {
  const value = normalizeStatus(status);

  return (
    <span className={`report-status ${getStatusClass(value)}`}>
      {value || "Pending"}
    </span>
  );
}
