import { normalizeStatus } from "../utils/api";

// The database status workflow (Pending -> Approved -> In Progress -> Completed)
// mapped to citizen-friendly stage names.
const STAGES = [
  { key: "Pending", label: "Submitted" },
  { key: "Approved", label: "Approved" },
  { key: "In Progress", label: "Working" },
  { key: "Completed", label: "Complete" },
];

const STAGE_ORDER = STAGES.map((stage) => stage.key);

export default function ReportProgress({ status, variant = "bar" }) {
  const current = normalizeStatus(status);

  if (current === "Rejected") {
    return (
      <div className={`cp-progress cp-progress-rejected cp-progress-${variant}`}>
        <span className="cp-progress-label">Rejected</span>
      </div>
    );
  }

  const currentIndex = Math.max(0, STAGE_ORDER.indexOf(current));

  if (variant === "full") {
    return (
      <ol className="cp-stepper">
        {STAGES.map((stage, index) => {
          const state =
            index < currentIndex
              ? "done"
              : index === currentIndex
              ? "current"
              : "todo";
          return (
            <li key={stage.key} className={`cp-step cp-step-${state}`}>
              <span className="cp-step-dot">
                {index < currentIndex ? "\u2713" : index + 1}
              </span>
              <span className="cp-step-label">{stage.label}</span>
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <div
      className="cp-progress"
      title={`Stage: ${STAGES[currentIndex]?.label || current}`}
    >
      <div className="cp-progress-bar" aria-hidden="true">
        {STAGES.map((stage, index) => (
          <span
            key={stage.key}
            className={`cp-progress-seg ${
              index <= currentIndex ? "filled" : ""
            }${index === currentIndex ? " current" : ""}`}
          />
        ))}
      </div>
      <span className="cp-progress-label">
        {STAGES[currentIndex]?.label || current}
      </span>
    </div>
  );
}
