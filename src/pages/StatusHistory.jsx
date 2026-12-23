import { useCallback, useEffect, useMemo, useState } from "react";
import { History, Search, RefreshCw, Eye, ArrowRight } from "lucide-react";
import { apiRequest, formatDate, normalizeStatus } from "../utils/api";
import StatusBadge from "../components/StatusBadge";

export default function StatusHistory({
  token,
  isAdmin,
  reports = [],
  onSelectReport,
}) {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/status-history", token);
      setEntries(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Could not load status history.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    let cancelled = false;
    apiRequest("/status-history", token)
      .then((data) => {
        if (!cancelled) setEntries(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || "Could not load status history.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((item) => {
      const normalizedNew = normalizeStatus(item.new_status);
      if (statusFilter !== "All" && normalizedNew !== statusFilter) {
        return false;
      }
      if (q) {
        const hay = [
          String(item.report_id),
          item.report_title,
          item.report_location,
          item.category_name,
          item.changed_by_name,
          item.remarks,
          item.previous_status,
          item.new_status,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [entries, search, statusFilter]);

  function openReport(reportId) {
    const match = reports.find((r) => Number(r.id) === Number(reportId));
    if (match && onSelectReport) {
      onSelectReport(match);
    }
  }

  return (
    <div className="page-stack">
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h3>
              <History size={18} style={{ verticalAlign: "text-bottom" }} />{" "}
              Report Status History
            </h3>
            <p>
              {isAdmin
                ? "Complete audit log of status changes across all city reports."
                : "Audit trail of status changes for your submitted reports."}
            </p>
          </div>

          <button
            type="button"
            className="btn-secondary"
            onClick={loadHistory}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? "spin" : ""} />
            Refresh
          </button>
        </div>

        <div className="filter-toolbar">
          <div className="search-input-wrap">
            <Search size={15} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by report ID, title, admin name, or remarks..."
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter history by status"
          >
            <option value="All">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>

        {error && (
          <div className="app-alert app-alert-error" role="alert">
            {error}
          </div>
        )}

        {loading ? (
          <p className="muted-text">Loading status history...</p>
        ) : filteredEntries.length === 0 ? (
          <div className="empty-state">
            <h4>No status history records yet</h4>
            <p>
              Status changes made by administrators and new report submissions
              will appear here.
            </p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="reports-table">
              <thead>
                <tr>
                  <th>Report</th>
                  <th>Previous Status</th>
                  <th></th>
                  <th>New Status</th>
                  <th>Changed By</th>
                  <th>Remarks</th>
                  <th>Date &amp; Time</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredEntries.map((item) => {
                  const hasMatch = reports.some(
                    (r) => Number(r.id) === Number(item.report_id)
                  );
                  return (
                    <tr key={item.id}>
                      <td>
                        <strong>#{item.report_id}</strong>{" "}
                        {item.report_title || "Untitled"}
                        {item.report_location && (
                          <div className="table-subtext">
                            {item.report_location}
                          </div>
                        )}
                      </td>
                      <td>
                        {item.previous_status ? (
                          <StatusBadge status={item.previous_status} />
                        ) : (
                          <span className="muted-text">Initial</span>
                        )}
                      </td>
                      <td>
                        <ArrowRight size={14} className="muted-icon" />
                      </td>
                      <td>
                        <StatusBadge status={item.new_status} />
                      </td>
                      <td>
                        {item.changed_by_name || "System"}
                        <div className="table-subtext">
                          {item.changed_by_role || "user"}
                        </div>
                      </td>
                      <td className="wrap-cell">{item.remarks || "—"}</td>
                      <td>{formatDate(item.created_at)}</td>
                      <td>
                        <button
                          type="button"
                          className="details-button"
                          disabled={!hasMatch}
                          onClick={() => openReport(item.report_id)}
                        >
                          <Eye size={13} />
                          Details
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
