import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Users,
  Clock,
  CheckCircle2,
  XCircle,
  Activity,
  RefreshCw,
  Search,
  Eye,
  Shield,
  UserCheck,
  UserX,
  X,
  AlertCircle,
} from "lucide-react";
import {
  apiRequest,
  formatDate,
  getStatusColor,
  normalizeStatus,
} from "../utils/api";
import StatusBadge from "../components/StatusBadge";

export default function AdminDashboard({
  user,
  token,
  reports = [],
  view = "dashboard",
  onSelectReport,
}) {
  const [users, setUsers] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState("");

  const [selectedUser, setSelectedUser] = useState(null);
  const [selectedUserReports, setSelectedUserReports] = useState([]);
  const [userReportsLoading, setUserReportsLoading] = useState(false);

  const [confirmAction, setConfirmAction] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [updatingId, setUpdatingId] = useState(null);

  const queue = useMemo(() => {
    const rank = { Pending: 0, Approved: 1, "In Progress": 2 };
    return [...reports]
      .filter((r) => rank[normalizeStatus(r.status)] !== undefined)
      .sort((a, b) => {
        const ra = rank[normalizeStatus(a.status)] ?? 9;
        const rb = rank[normalizeStatus(b.status)] ?? 9;
        if (ra !== rb) return ra - rb;
        return new Date(b.created_at || 0) - new Date(a.created_at || 0);
      })
      .slice(0, 6);
  }, [reports]);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/admin/analytics", token);
      setAnalytics(data);
    } catch (err) {
      setError(err.message || "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  }, [token]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.append("search", search.trim());
      if (roleFilter) params.append("role", roleFilter);
      if (activeFilter) params.append("active", activeFilter);

      const queryStr = params.toString();
      const data = await apiRequest(
        `/admin/users${queryStr ? `?${queryStr}` : ""}`,
        token
      );
      setUsers(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Users loading failed");
    } finally {
      setLoading(false);
    }
  }, [token, search, roleFilter, activeFilter]);

  useEffect(() => {
    let cancelled = false;
    async function syncViewData() {
      try {
        if (view === "users") {
          const params = new URLSearchParams();
          if (search.trim()) params.append("search", search.trim());
          if (roleFilter) params.append("role", roleFilter);
          if (activeFilter) params.append("active", activeFilter);
          const queryStr = params.toString();
          const data = await apiRequest(
            `/admin/users${queryStr ? `?${queryStr}` : ""}`,
            token
          );
          if (!cancelled) setUsers(Array.isArray(data) ? data : []);
        } else {
          const data = await apiRequest("/admin/analytics", token);
          if (!cancelled) setAnalytics(data);
        }
      } catch (err) {
        if (!cancelled) setError(err.message || "Failed to load data");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    syncViewData();
    return () => {
      cancelled = true;
    };
  }, [view, token, search, roleFilter, activeFilter]);

  async function openUserDetails(targetUser) {
    setSelectedUser(targetUser);
    setUserReportsLoading(true);
    setSelectedUserReports([]);
    try {
      const data = await apiRequest(
        `/admin/users/${targetUser.id}/reports`,
        token
      );
      setSelectedUserReports(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Could not load user reports.");
    } finally {
      setUserReportsLoading(false);
    }
  }

  async function executeRoleChange(targetUser, newRole) {
    setUpdatingId(targetUser.id);
    setError("");
    setSuccess("");
    try {
      const data = await apiRequest(
        `/admin/users/${targetUser.id}/role`,
        token,
        {
          method: "PUT",
          body: JSON.stringify({ role: newRole }),
        }
      );

      setUsers((prev) =>
        prev.map((item) =>
          item.id === targetUser.id ? { ...item, ...data.user } : item
        )
      );
      setSuccess(
        `Updated ${targetUser.full_name}'s role to ${newRole.toUpperCase()}.`
      );
    } catch (err) {
      setError(err.message || "Role update failed");
    } finally {
      setUpdatingId(null);
      setConfirmAction(null);
    }
  }

  async function executeActiveToggle(targetUser, nextActive) {
    setUpdatingId(targetUser.id);
    setError("");
    setSuccess("");
    try {
      const data = await apiRequest(
        `/admin/users/${targetUser.id}/status`,
        token,
        {
          method: "PUT",
          body: JSON.stringify({ is_active: nextActive }),
        }
      );

      setUsers((prev) =>
        prev.map((item) =>
          item.id === targetUser.id ? { ...item, ...data.user } : item
        )
      );
      if (selectedUser?.id === targetUser.id) {
        setSelectedUser((prev) => ({ ...prev, ...data.user }));
      }
      setSuccess(data.message || "User status updated.");
    } catch (err) {
      setError(err.message || "Could not update user status.");
    } finally {
      setUpdatingId(null);
      setConfirmAction(null);
    }
  }

  if (view === "users") {
    return (
      <div className="page-stack">
        <section className="welcome-section">
          <div>
            <h2>User Management</h2>
            <p>
              Search registered accounts, inspect user reports, manage roles,
              and control account access.
            </p>
          </div>
          <span className="live-label">
            <Users size={13} /> {users.length} USER{users.length === 1 ? "" : "S"}
          </span>
        </section>

        {error && (
          <div className="app-alert app-alert-error" role="alert">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="app-alert app-alert-success" role="status">
            <CheckCircle2 size={16} />
            <span>{success}</span>
          </div>
        )}

        <section className="panel">
          <div className="panel-heading">
            <div>
              <h3>Registered Accounts</h3>
              <p>Real-time user directory from PostgreSQL</p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={loadUsers}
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
                placeholder="Search by full name or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter users by role"
            >
              <option value="">All Roles</option>
              <option value="citizen">Citizen</option>
              <option value="admin">Admin</option>
              <option value="super_admin">Super Admin</option>
            </select>

            <select
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value)}
              aria-label="Filter users by account status"
            >
              <option value="">All Account States</option>
              <option value="active">Active Only</option>
              <option value="inactive">Deactivated Only</option>
            </select>
          </div>

          {loading ? (
            <p className="muted-text">Loading registered users...</p>
          ) : users.length === 0 ? (
            <div className="empty-state">
              <h4>No matching users found</h4>
              <p>Try adjusting your search or filter criteria.</p>
            </div>
          ) : (
            <div className="table-wrapper">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>User</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Account</th>
                    <th>Reports</th>
                    <th>Joined</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((item) => {
                    const isSelf = Number(item.id) === Number(user.id);
                    const isTargetSuper = item.role === "super_admin";
                    const canChangeRole =
                      user.role === "super_admin" && !isSelf && !isTargetSuper;
                    const canToggleActive =
                      !isSelf &&
                      !isTargetSuper &&
                      (user.role === "super_admin" || item.role === "citizen");
                    const isActive = item.is_active !== false;

                    return (
                      <tr key={item.id}>
                        <td>#{item.id}</td>
                        <td>
                          <strong>{item.full_name}</strong>
                          {isSelf && (
                            <span className="self-badge"> (You)</span>
                          )}
                        </td>
                        <td>{item.email}</td>
                        <td>
                          {canChangeRole ? (
                            <select
                              className="inline-select"
                              value={item.role}
                              disabled={updatingId === item.id}
                              onChange={(e) => {
                                const nextRole = e.target.value;
                                if (nextRole === item.role) return;
                                setConfirmAction({
                                  type: "role",
                                  user: item,
                                  newRole: nextRole,
                                });
                              }}
                            >
                              <option value="citizen">citizen</option>
                              <option value="admin">admin</option>
                            </select>
                          ) : (
                            <span className={`role-pill role-${item.role}`}>
                              {item.role}
                            </span>
                          )}
                        </td>
                        <td>
                          <span
                            className={`account-state-pill ${
                              isActive ? "active" : "inactive"
                            }`}
                          >
                            {isActive ? "Active" : "Deactivated"}
                          </span>
                        </td>
                        <td>{item.report_count ?? 0}</td>
                        <td>
                          {item.created_at
                            ? new Date(item.created_at).toLocaleDateString()
                            : "—"}
                        </td>
                        <td>
                          <div className="report-actions">
                            <button
                              type="button"
                              className="details-button"
                              onClick={() => openUserDetails(item)}
                            >
                              <Eye size={13} />
                              Details
                            </button>

                            {canToggleActive && (
                              <button
                                type="button"
                                className={
                                  isActive ? "delete-button" : "activate-button"
                                }
                                disabled={updatingId === item.id}
                                onClick={() =>
                                  setConfirmAction({
                                    type: "status",
                                    user: item,
                                    nextActive: !isActive,
                                  })
                                }
                              >
                                {isActive ? (
                                  <>
                                    <UserX size={13} /> Deactivate
                                  </>
                                ) : (
                                  <>
                                    <UserCheck size={13} /> Activate
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* USER DETAILS MODAL */}
        {selectedUser && (
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            onClick={() => setSelectedUser(null)}
          >
            <div
              className="modal-card"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <div>
                  <span className="report-id">USER #{selectedUser.id}</span>
                  <h2>{selectedUser.full_name}</h2>
                </div>
                <button
                  type="button"
                  className="icon-close-btn"
                  onClick={() => setSelectedUser(null)}
                  aria-label="Close user details"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="modal-body">
                <div className="account-info-row">
                  <span>Email</span>
                  <strong>{selectedUser.email}</strong>
                </div>
                <div className="account-info-row">
                  <span>Role</span>
                  <strong>{selectedUser.role}</strong>
                </div>
                <div className="account-info-row">
                  <span>Account Status</span>
                  <strong>
                    {selectedUser.is_active !== false
                      ? "Active"
                      : "Deactivated"}
                  </strong>
                </div>
                <div className="account-info-row">
                  <span>Joined</span>
                  <strong>{formatDate(selectedUser.created_at)}</strong>
                </div>

                <h4 style={{ marginTop: 20, marginBottom: 10 }}>
                  Submitted Reports ({selectedUserReports.length})
                </h4>

                {userReportsLoading ? (
                  <p className="muted-text">Loading user reports...</p>
                ) : selectedUserReports.length === 0 ? (
                  <p className="muted-text">
                    This user has not submitted any reports yet.
                  </p>
                ) : (
                  <div className="table-wrapper">
                    <table className="reports-table">
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th>Title</th>
                          <th>Category</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedUserReports.map((r) => (
                          <tr key={r.id}>
                            <td>#{r.id}</td>
                            <td>{r.title}</td>
                            <td>{r.category_name || "—"}</td>
                            <td>
                              <StatusBadge status={r.status} />
                            </td>
                            <td>
                              {onSelectReport && (
                                <button
                                  type="button"
                                  className="details-button"
                                  onClick={() => {
                                    setSelectedUser(null);
                                    onSelectReport(r);
                                  }}
                                >
                                  <Eye size={13} /> Open
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="modal-footer">
                <div />
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setSelectedUser(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* CONFIRMATION MODAL */}
        {confirmAction && (
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            onClick={() => setConfirmAction(null)}
          >
            <div
              className="modal-card modal-card-small"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <div className="confirm-title-row">
                  <Shield size={18} />
                  <h3>Confirm Account Action</h3>
                </div>
                <button
                  type="button"
                  className="icon-close-btn"
                  onClick={() => setConfirmAction(null)}
                >
                  <X size={16} />
                </button>
              </div>
              <div className="modal-body">
                {confirmAction.type === "role" ? (
                  <p>
                    Are you sure you want to change{" "}
                    <strong>{confirmAction.user.full_name}</strong>&apos;s role
                    from <strong>{confirmAction.user.role}</strong> to{" "}
                    <strong>{confirmAction.newRole}</strong>?
                  </p>
                ) : (
                  <p>
                    Are you sure you want to{" "}
                    <strong>
                      {confirmAction.nextActive ? "activate" : "deactivate"}
                    </strong>{" "}
                    the account for{" "}
                    <strong>{confirmAction.user.full_name}</strong> (
                    {confirmAction.user.email})?
                  </p>
                )}
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setConfirmAction(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={updatingId !== null}
                  onClick={() => {
                    if (confirmAction.type === "role") {
                      executeRoleChange(
                        confirmAction.user,
                        confirmAction.newRole
                      );
                    } else {
                      executeActiveToggle(
                        confirmAction.user,
                        confirmAction.nextActive
                      );
                    }
                  }}
                >
                  Confirm
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ANALYTICS DASHBOARD VIEW
  const summary = analytics?.summary || {
    total_reports: reports.length,
    pending_reports: 0,
    approved_reports: 0,
    in_progress_reports: 0,
    completed_reports: 0,
    rejected_reports: 0,
    total_users: 0,
    active_users: 0,
  };

  const byCategory = analytics?.by_category || [];
  const byStatus = analytics?.by_status || [];
  const maxCategoryCount = Math.max(
    1,
    ...byCategory.map((item) => item.count || 0)
  );
  const totalForPercent = Math.max(1, summary.total_reports || 0);

  const actionCards = [
    {
      key: "Pending",
      label: "Needs approval",
      hint: "Waiting for your decision",
      count: summary.pending_reports,
      tone: "amber",
      icon: <Clock size={18} />,
    },
    {
      key: "In Progress",
      label: "Work in progress",
      hint: "Teams are on it",
      count: summary.in_progress_reports,
      tone: "orange",
      icon: <Activity size={18} />,
    },
    {
      key: "Completed",
      label: "Completed",
      hint: "Issue resolved & closed",
      count: summary.completed_reports,
      tone: "green",
      icon: <CheckCircle2 size={18} />,
    },
    {
      key: "Rejected",
      label: "Rejected",
      hint: "Flagged or duplicate",
      count: summary.rejected_reports,
      tone: "red",
      icon: <XCircle size={18} />,
    },
  ];

  return (
    <div className="page-stack">
      <section className="welcome-section">
        <div>
          <h2>Command Center</h2>
          <p>
            Everything that needs your attention at a glance — approve, track,
            and close civic reports.
          </p>
        </div>

        <button
          type="button"
          className="btn-secondary"
          onClick={loadAnalytics}
          disabled={loading}
        >
          <RefreshCw size={14} className={loading ? "spin" : ""} />
          Refresh
        </button>
      </section>

      {error && (
        <div className="app-alert app-alert-error" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* ACTION CENTER */}
      <section className="action-center">
        {actionCards.map((card) => (
          <div className={`action-card action-${card.tone}`} key={card.key}>
            <div className="action-card-top">
              <span className="action-card-icon">{card.icon}</span>
              <span className="action-card-label">{card.label}</span>
            </div>
            <h2 className="action-card-count">{card.count}</h2>
            <small className="action-card-hint">{card.hint}</small>
          </div>
        ))}
      </section>

      {/* ACTION QUEUE */}
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h3>Action queue</h3>
            <p>Latest reports that need a decision</p>
          </div>
        </div>

        {queue.length === 0 ? (
          <div className="empty-state">
            <h4>All caught up</h4>
            <p>No reports are waiting for action right now.</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="reports-table">
              <thead>
                <tr>
                  <th>Report</th>
                  <th>Category</th>
                  <th>Location</th>
                  <th>Stage</th>
                  <th>Submitted</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {queue.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>#{r.id}</strong> {r.title}
                    </td>
                    <td>{r.category_name || "—"}</td>
                    <td>{r.location || "—"}</td>
                    <td>
                      <StatusBadge status={r.status} />
                    </td>
                    <td>
                      {r.created_at
                        ? new Date(r.created_at).toLocaleDateString()
                        : "—"}
                    </td>
                    <td>
                      {onSelectReport && (
                        <button
                          type="button"
                          className="details-button"
                          onClick={() => onSelectReport(r)}
                        >
                          <Eye size={13} /> Review
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* STATUS + CATEGORY */}
      <section className="middle-grid">
        <div className="panel">
          <div className="panel-heading">
            <div>
              <h3>Reports by status</h3>
              <p>Share of total issues per workflow stage</p>
            </div>
          </div>

          <div className="stacked-bar" aria-label="Status distribution bar">
            {byStatus.map((item) => {
              const pct = (item.count / totalForPercent) * 100;
              return (
                <div
                  key={item.status}
                  style={{
                    width: `${pct}%`,
                    backgroundColor: getStatusColor(item.status),
                  }}
                  title={`${item.status}: ${item.count}`}
                />
              );
            })}
          </div>

          <div className="status-breakdown-list">
            {[
              "Pending",
              "Approved",
              "In Progress",
              "Completed",
              "Rejected",
            ].map((statusName) => {
              const found = byStatus.find((s) => s.status === statusName);
              const count = found ? found.count : 0;
              const pct = Math.round((count / totalForPercent) * 100);
              return (
                <div className="status-item" key={statusName}>
                  <span
                    className="status-dot"
                    style={{ backgroundColor: getStatusColor(statusName) }}
                  />
                  <span>{statusName}</span>
                  <strong>
                    {count}{" "}
                    <span className="muted-text">({pct}%)</span>
                  </strong>
                </div>
              );
            })}
          </div>
        </div>

        <div className="panel">
          <div className="panel-heading">
            <div>
              <h3>Reports by category</h3>
              <p>Issue volume across municipal departments</p>
            </div>
          </div>

          {byCategory.length === 0 ? (
            <p className="muted-text">No categories found.</p>
          ) : (
            <div className="hbar-list">
              {byCategory.map((cat) => {
                const widthPct = Math.round(
                  (cat.count / maxCategoryCount) * 100
                );
                return (
                  <div className="hbar-item" key={cat.category_id}>
                    <div className="hbar-label-row">
                      <span>{cat.category_name}</span>
                      <strong>{cat.count}</strong>
                    </div>
                    <div className="hbar-track">
                      <div
                        className="hbar-fill"
                        style={{ width: `${Math.max(cat.count > 0 ? 6 : 0, widthPct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
