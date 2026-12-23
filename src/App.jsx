import React, { useCallback, useEffect, useMemo, useState } from "react";
import "./App.css";
import "./styles/theme.css";
import "leaflet/dist/leaflet.css";
import {
  Home,
  FileText,
  ClipboardList,
  PlusCircle,
  Map as MapIcon,
  Bell,
  BarChart3,
  History,
  Settings,
  Users,
  LogOut,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  Eye,
  Pencil,
  Trash2,
  Search,
  Building2,
  Upload,
  Check,
  RefreshCw,
  Boxes,
  ChevronDown,
  Clock,
  ArrowRight,
} from "lucide-react";
import heroImage from "./assets/hero.png";

import {
  API,
  apiRequest,
  getFriendlyErrorMessage,
  normalizeStatus,
  getStatusClass,
  formatDate,
} from "./utils/api";
import CityMap, { CoordinatePickerMap } from "./components/CityMap";
import City3D from "./components/City3D";
import ReportDetailsModal from "./components/ReportDetailsModal";
import ReportProgress from "./components/ReportProgress";
import AdminDashboard from "./pages/AdminDashboard";
import StatusHistory from "./pages/StatusHistory";

const emptyForm = {
  title: "",
  description: "",
  category_id: "",
  location: "",
  latitude: "33.799",
  longitude: "72.700",
  priority: "Medium",
};

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || "An unexpected UI error occurred.",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="error-boundary-screen">
          <div className="error-boundary-card">
            <AlertCircle size={32} className="stat-icon-red" />
            <h2>Something went wrong</h2>
            <p>{this.state.message}</p>
            <button
              type="button"
              className="btn-primary"
              onClick={() => this.setState({ hasError: false, message: "" })}
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function AuthPage({ onAuthenticated }) {
  const [page, setPage] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (page === "signup") {
        await apiRequest("/signup", null, {
          method: "POST",
          body: JSON.stringify({
            full_name: name.trim(),
            email: email.trim().toLowerCase(),
            password,
          }),
        });
      }

      const form = new URLSearchParams();
      form.set("username", email.trim().toLowerCase());
      form.set("password", password);

      const loginResponse = await fetch(`${API}/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form,
      });

      const loginData = await loginResponse.json().catch(() => ({}));

      if (!loginResponse.ok) {
        throw new Error(loginData.detail || "Login failed.");
      }

      localStorage.setItem("citypulse_token", loginData.access_token);
      onAuthenticated(loginData.user, loginData.access_token);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  const authEyebrow =
    page === "signup" ? "CITIZEN REGISTRATION" : "CITIZEN PORTAL";
  const authTitle =
    page === "login" ? "Welcome back" : "Create your account";
  const authDesc =
    page === "login"
      ? "Sign in to report issues and follow their progress."
      : "Join your neighbors in improving your city.";

  return (
    <div className="cp-auth">
      <aside className="cp-auth-aside">
        <div>
          <div className="cp-auth-brand">
            <span className="cp-logo">
              <Building2 size={18} />
            </span>
            CityPulse
          </div>

          <span className="cp-pill">SMART CITY INTELLIGENCE PLATFORM</span>

          <h1 className="cp-auth-headline">A better city starts with you.</h1>
          <p className="cp-auth-sub">
            Report local issues, follow the response, and see where your city is
            making progress.
          </p>

          <div className="cp-auth-image">
            <img src={heroImage} alt="City skyline at dusk" />
          </div>
          <div className="cp-auth-caption">
            <span>CITYPULSE SMART CITY NETWORK</span>
            <span>33.799&deg;N, 72.700&deg;E</span>
          </div>
        </div>
      </aside>

      <section className="cp-auth-panel">
        <div className="cp-auth-card">
          <p className="cp-auth-eyebrow">{authEyebrow}</p>
          <h2 className="cp-auth-title">{authTitle}</h2>
          <p className="cp-auth-desc">{authDesc}</p>

          <form className="cp-auth-form" onSubmit={handleSubmit} autoComplete="off">
            {page === "signup" && (
              <div className="cp-field">
                <label className="cp-label" htmlFor="auth-name">
                  Full name
                </label>
                <input
                  id="auth-name"
                  className="cp-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="off"
                  minLength={2}
                  required
                />
              </div>
            )}

            <div className="cp-field">
              <label className="cp-label" htmlFor="auth-email">
                Email address
              </label>
              <input
                id="auth-email"
                className="cp-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                required
              />
            </div>

            <div className="cp-field">
              <label className="cp-label" htmlFor="auth-password">
                Password
              </label>
              <input
                id="auth-password"
                className="cp-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="off"
                minLength={8}
                required
              />
            </div>

            {page === "login" && (
              <div className="cp-checkbox-row">
                <label className="cp-checkbox">
                  <input type="checkbox" defaultChecked /> Remember me
                </label>
              </div>
            )}

            {page === "signup" && (
              <label className="cp-checkbox">
                <input type="checkbox" required /> I agree to the Terms of
                Service and Privacy Policy.
              </label>
            )}

            {error && (
              <div className="app-alert app-alert-error" role="alert">
                <AlertCircle size={15} />
                <span>{error}</span>
              </div>
            )}

            <button
              className="cp-btn cp-btn-primary cp-btn-block"
              type="submit"
              disabled={loading}
            >
              {loading
                ? "Please wait..."
                : page === "login"
                ? "Sign in"
                : "Create account"}
              {!loading && <ArrowRight size={16} />}
            </button>
          </form>

          <div className="cp-auth-switch">
            {page === "login"
              ? "New to CityPulse?"
              : "Already have an account?"}
            <button
              type="button"
              onClick={() => {
                setError("");
                setPage(page === "login" ? "signup" : "login");
              }}
            >
              {page === "login" ? "Create an account" : "Sign in"}
            </button>
          </div>

          <div className="cp-auth-foot">
            &copy; 2026 CityPulse <span>&middot;</span> Privacy{" "}
            <span>&middot;</span> Accessibility
          </div>
        </div>
      </section>
    </div>
  );
}

function Dashboard({ user, token, onLogout, onUserUpdate }) {
  const [activePage, setActivePage] = useState("Home / Dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [reports, setReports] = useState([]);
  const [categories, setCategories] = useState([]);

  const [formData, setFormData] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [selectedImages, setSelectedImages] = useState([]);

  const [detailReportId, setDetailReportId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [reportSearch, setReportSearch] = useState("");
  const [reportStatusFilter, setReportStatusFilter] = useState("All");
  const [reportCategoryFilter, setReportCategoryFilter] = useState("All");

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotificationDropdown, setShowNotificationDropdown] =
    useState(false);
  const [notificationFilter, setNotificationFilter] = useState("all");

  const [notificationPreferences, setNotificationPreferences] = useState({
    in_app_enabled: true,
    status_updates_enabled: true,
    report_updates_enabled: true,
  });
  const [preferencesSaving, setPreferencesSaving] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [profileForm, setProfileForm] = useState({
    full_name: user.full_name || "",
    email: user.email || "",
  });

  const [passwordForm, setPasswordForm] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [settingsSaving, setSettingsSaving] = useState(false);

  const isAdmin = ["admin", "super_admin"].includes(user?.role);

  const navGroups = useMemo(() => {
    const groups = [
      {
        label: "WORKSPACE",
        items: [
          { id: "Home / Dashboard", label: "Overview", icon: Home },
          { id: "My Reports", label: "My reports", icon: FileText },
          {
            id: "Submit New Report",
            label: "Report an issue",
            icon: PlusCircle,
          },
        ],
      },
      {
        label: "EXPLORE",
        items: [
          { id: "GIS Map", label: "City map", icon: MapIcon },
          { id: "3D City View", label: "3D city view", icon: Boxes },
        ],
      },
      {
        label: "ACCOUNT",
        items: [
          {
            id: "Notifications",
            label: "Notifications",
            icon: Bell,
            badge: unreadCount > 0 ? unreadCount : null,
          },
          { id: "Report Status History", label: "Status history", icon: History },
          { id: "Settings", label: "Settings", icon: Settings },
        ],
      },
    ];

    if (isAdmin) {
      groups.push({
        label: "ADMIN",
        items: [
          { id: "All Reports", label: "Report management", icon: ClipboardList },
          { id: "Analytics", label: "Analytics", icon: BarChart3 },
          { id: "User Management", label: "User management", icon: Users },
        ],
      });
    }

    return groups;
  }, [isAdmin, unreadCount]);

  const loadNotifications = useCallback(async () => {
    try {
      const data = await apiRequest("/notifications", token);
      setNotifications(data.notifications || []);
      setUnreadCount(data.unread_count || 0);
    } catch (err) {
      if (err.status === 401) onLogout();
    }
  }, [token, onLogout]);

  const loadNotificationPreferences = useCallback(async () => {
    try {
      const data = await apiRequest("/notification-preferences", token);
      setNotificationPreferences({
        in_app_enabled: data.in_app_enabled ?? true,
        status_updates_enabled: data.status_updates_enabled ?? true,
        report_updates_enabled: data.report_updates_enabled ?? true,
      });
    } catch {
      // Keep defaults if preferences fail silently
    }
  }, [token]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [reportData, categoryData] = await Promise.all([
        apiRequest("/reports", token),
        apiRequest("/categories", token),
      ]);
      setReports(Array.isArray(reportData) ? reportData : []);
      setCategories(Array.isArray(categoryData) ? categoryData : []);

      await Promise.all([loadNotifications(), loadNotificationPreferences()]);
    } catch (err) {
      setError(err.message || "Could not load dashboard data.");
      if (err.status === 401) onLogout();
    } finally {
      setLoading(false);
    }
  }, [token, onLogout, loadNotifications, loadNotificationPreferences]);

  useEffect(() => {
    let cancelled = false;
    async function initDashboard() {
      try {
        const [reportData, categoryData] = await Promise.all([
          apiRequest("/reports", token),
          apiRequest("/categories", token),
        ]);
        if (cancelled) return;
        setReports(Array.isArray(reportData) ? reportData : []);
        setCategories(Array.isArray(categoryData) ? categoryData : []);

        const [notifData, prefData] = await Promise.all([
          apiRequest("/notifications", token).catch((err) => {
            if (err.status === 401) onLogout();
            return null;
          }),
          apiRequest("/notification-preferences", token).catch(() => null),
        ]);
        if (cancelled) return;
        if (notifData) {
          setNotifications(notifData.notifications || []);
          setUnreadCount(notifData.unread_count || 0);
        }
        if (prefData) {
          setNotificationPreferences({
            in_app_enabled: prefData.in_app_enabled ?? true,
            status_updates_enabled: prefData.status_updates_enabled ?? true,
            report_updates_enabled: prefData.report_updates_enabled ?? true,
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Could not load dashboard data.");
          if (err.status === 401) onLogout();
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    initDashboard();
    return () => {
      cancelled = true;
    };
  }, [token, onLogout]);

  const currentUserId = user?.id;
  const myReports = useMemo(
    () =>
      reports.filter(
        (report) => Number(report.user_id) === Number(currentUserId)
      ),
    [reports, currentUserId]
  );

  const detailReport = useMemo(
    () =>
      detailReportId != null
        ? reports.find((r) => Number(r.id) === Number(detailReportId)) || null
        : null,
    [reports, detailReportId]
  );

  const pendingCount = useMemo(
    () =>
      reports.filter((r) => normalizeStatus(r.status) === "Pending").length,
    [reports]
  );
  const approvedCount = useMemo(
    () =>
      reports.filter((r) => normalizeStatus(r.status) === "Approved").length,
    [reports]
  );
  const progressCount = useMemo(
    () =>
      reports.filter((r) => normalizeStatus(r.status) === "In Progress").length,
    [reports]
  );
  const completedCount = useMemo(
    () =>
      reports.filter((r) => normalizeStatus(r.status) === "Completed").length,
    [reports]
  );

  const recentReports = useMemo(() => reports.slice(0, 6), [reports]);

  function canManageReport(report) {
    return (
      isAdmin ||
      (Number(report.user_id) === Number(user?.id) &&
        normalizeStatus(report.status) === "Pending")
    );
  }

  function navigateTo(pageId) {
    setActivePage(pageId);
    setMobileMenuOpen(false);
    setShowNotificationDropdown(false);
    setError("");
    setSuccessMessage("");
    if (pageId === "Submit New Report" && editingId === null) {
      setFormData({
        ...emptyForm,
        category_id: categories[0] ? String(categories[0].id) : "",
      });
      setSelectedImages([]);
    }
    if (pageId === "Notifications") {
      loadNotifications();
    }
  }

  function openNewReportPage() {
    setEditingId(null);
    setFormData({
      ...emptyForm,
      category_id: categories[0] ? String(categories[0].id) : "",
    });
    setSelectedImages([]);
    setError("");
    setSuccessMessage("");
    setActivePage("Submit New Report");
    setMobileMenuOpen(false);
  }

  function handleEdit(report) {
    setFormData({
      title: report.title || "",
      description: report.description || "",
      category_id: String(report.category_id || ""),
      location: report.location || "",
      latitude: report.latitude == null ? "" : String(report.latitude),
      longitude: report.longitude == null ? "" : String(report.longitude),
      priority: report.priority || "Medium",
    });
    setSelectedImages([]);
    setEditingId(report.id);
    setError("");
    setSuccessMessage("");
    setActivePage("Submit New Report");
    setMobileMenuOpen(false);
  }

  function updateField(field, value) {
    setFormData((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  async function uploadImages(reportId, files, imageType = "issue") {
    if (!files || files.length === 0) return;

    const form = new FormData();
    Array.from(files).forEach((file) => {
      form.append("files", file);
    });

    await apiRequest(
      `/reports/${reportId}/images?image_type=${imageType}`,
      token,
      {
        method: "POST",
        body: form,
      }
    );
  }

  async function handleReportSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccessMessage("");

    const isUpdating = editingId !== null;
    const body = {
      title: formData.title.trim(),
      description: formData.description.trim(),
      category_id: Number(formData.category_id),
      location: formData.location.trim() || null,
      latitude: formData.latitude === "" ? null : Number(formData.latitude),
      longitude: formData.longitude === "" ? null : Number(formData.longitude),
      priority: formData.priority,
    };

    if (
      !body.category_id ||
      (body.latitude !== null && !Number.isFinite(body.latitude)) ||
      (body.longitude !== null && !Number.isFinite(body.longitude))
    ) {
      setError("Please select a category and enter valid coordinates.");
      setSaving(false);
      return;
    }

    if (selectedImages.length > 5) {
      setError("You can upload a maximum of 5 pictures at a time.");
      setSaving(false);
      return;
    }

    for (const file of selectedImages) {
      if (file.size > 5 * 1024 * 1024) {
        setError(`${file.name} is larger than 5 MB.`);
        setSaving(false);
        return;
      }
    }

    try {
      let reportId = editingId;

      if (isUpdating) {
        await apiRequest(`/reports/${editingId}`, token, {
          method: "PUT",
          body: JSON.stringify(body),
        });
      } else {
        const created = await apiRequest("/reports", token, {
          method: "POST",
          body: JSON.stringify(body),
        });
        reportId = created.report.id;
      }

      if (selectedImages.length > 0) {
        await uploadImages(reportId, selectedImages, "issue");
      }

      setEditingId(null);
      setSelectedImages([]);
      setFormData({
        ...emptyForm,
        category_id: categories[0] ? String(categories[0].id) : "",
      });

      await loadDashboard();
      setActivePage(isAdmin && isUpdating ? "All Reports" : "My Reports");
      setSuccessMessage(
        isUpdating
          ? `Report #${reportId} updated successfully.`
          : `Report #${reportId} submitted successfully.`
      );
    } catch (err) {
      setError(getFriendlyErrorMessage(err, "update"));
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeleteReport() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError("");
    setSuccessMessage("");

    try {
      await apiRequest(`/reports/${deleteTarget.id}`, token, {
        method: "DELETE",
      });

      if (Number(detailReportId) === Number(deleteTarget.id)) {
        setDetailReportId(null);
      }
      const deletedId = deleteTarget.id;
      setDeleteTarget(null);
      await loadDashboard();
      setSuccessMessage(`Report #${deletedId} deleted successfully.`);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, "delete"));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  async function markNotificationRead(notificationId) {
    try {
      await apiRequest(`/notifications/${notificationId}/read`, token, {
        method: "PUT",
      });
      await loadNotifications();
    } catch (err) {
      setError(err.message || "Could not mark notification as read.");
    }
  }

  async function markAllNotificationsRead() {
    try {
      await apiRequest("/notifications/read-all", token, {
        method: "PUT",
      });
      await loadNotifications();
    } catch (err) {
      setError(err.message || "Could not mark all notifications as read.");
    }
  }

  async function saveNotificationPreferences() {
    setPreferencesSaving(true);
    setError("");
    setSuccessMessage("");
    try {
      const result = await apiRequest("/notification-preferences", token, {
        method: "PUT",
        body: JSON.stringify(notificationPreferences),
      });
      setNotificationPreferences(result.preferences);
      setSuccessMessage("Notification preferences saved.");
    } catch (err) {
      setError(err.message || "Could not save notification preferences.");
    } finally {
      setPreferencesSaving(false);
    }
  }

  async function saveProfile(e) {
    e.preventDefault();
    setSettingsSaving(true);
    setError("");
    setSuccessMessage("");
    try {
      const data = await apiRequest("/me", token, {
        method: "PUT",
        body: JSON.stringify({
          full_name: profileForm.full_name.trim(),
          email: profileForm.email.trim().toLowerCase(),
        }),
      });
      onUserUpdate(data.user);
      setSuccessMessage("Profile updated successfully.");
    } catch (err) {
      setError(err.message || "Could not update profile.");
    } finally {
      setSettingsSaving(false);
    }
  }

  async function changePassword(e) {
    e.preventDefault();
    setError("");
    setSuccessMessage("");

    if (passwordForm.new_password !== passwordForm.confirm_password) {
      setError("New password and confirm password do not match.");
      return;
    }

    if (passwordForm.new_password.length < 8) {
      setError("New password must contain at least 8 characters.");
      return;
    }

    setSettingsSaving(true);
    try {
      await apiRequest("/change-password", token, {
        method: "PUT",
        body: JSON.stringify({
          current_password: passwordForm.current_password,
          new_password: passwordForm.new_password,
        }),
      });
      setPasswordForm({
        current_password: "",
        new_password: "",
        confirm_password: "",
      });
      setSuccessMessage("Password changed successfully.");
    } catch (err) {
      setError(err.message || "Password change failed.");
    } finally {
      setSettingsSaving(false);
    }
  }

  function filterReportList(sourceList) {
    const q = reportSearch.trim().toLowerCase();
    return sourceList.filter((report) => {
      const st = normalizeStatus(report.status);
      if (reportStatusFilter !== "All" && st !== reportStatusFilter) {
        return false;
      }
      if (
        reportCategoryFilter !== "All" &&
        (report.category_name || "Uncategorized") !== reportCategoryFilter
      ) {
        return false;
      }
      if (q) {
        const hay = [
          String(report.id),
          report.title,
          report.description,
          report.location,
          report.category_name,
          report.reporter_name,
          st,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderReportsTable(list, showReporter = false) {
    const filtered = filterReportList(list);
    const columnCount = showReporter ? 10 : 9;

    return (
      <>
        <div className="cp-filters">
          <div className="cp-search">
            <Search size={15} />
            <input
              type="text"
              value={reportSearch}
              onChange={(e) => setReportSearch(e.target.value)}
              placeholder="Search by ID, title, location, or category..."
              aria-label="Search reports"
            />
          </div>

          <select
            value={reportStatusFilter}
            onChange={(e) => setReportStatusFilter(e.target.value)}
            aria-label="Filter reports by status"
          >
            <option value="All">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
            <option value="Rejected">Rejected</option>
          </select>

          <select
            value={reportCategoryFilter}
            onChange={(e) => setReportCategoryFilter(e.target.value)}
            aria-label="Filter reports by category"
          >
            <option value="All">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.name}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        <div className="cp-table-wrap">
          <table className="cp-table">
            <thead>
              <tr>
                <th>Report ID</th>
                <th>Issue</th>
                <th>Category</th>
                {showReporter && <th>Reporter</th>}
                <th>Location</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Pictures</th>
                <th>Submitted</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((report, index) => {
                const canManage = canManageReport(report);

                return (
                  <tr key={report.id}>
                    <td className="cp-cell-id">{index + 1}</td>
                    <td className="cp-cell-title">{report.title}</td>
                    <td>{report.category_name || "—"}</td>
                    {showReporter && (
                      <td>{report.reporter_name || "Citizen"}</td>
                    )}
                    <td>{report.location || "—"}</td>
                    <td>
                      <span
                        className={`priority-pill priority-${(
                          report.priority || "medium"
                        ).toLowerCase()}`}
                      >
                        {report.priority || "Medium"}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`cp-badge badge-${getStatusClass(
                          report.status
                        )}`}
                      >
                        {normalizeStatus(report.status)}
                      </span>
                      <ReportProgress status={report.status} />
                    </td>
                    <td>{(report.images || []).length}</td>
                    <td>
                      {report.created_at
                        ? new Date(report.created_at).toLocaleDateString()
                        : "—"}
                    </td>
                    <td>
                      <div className="report-actions">
                        <button
                          type="button"
                          className="details-button"
                          onClick={() => setDetailReportId(report.id)}
                        >
                          <Eye size={13} />
                          Details
                        </button>

                        <button
                          type="button"
                          className="edit-button"
                          disabled={!canManage}
                          title={
                            canManage
                              ? "Edit report"
                              : "Only Pending reports can be edited by citizens"
                          }
                          onClick={() => handleEdit(report)}
                        >
                          <Pencil size={13} />
                          Edit
                        </button>

                        <button
                          type="button"
                          className="delete-button"
                          disabled={!canManage}
                          title={
                            canManage
                              ? "Delete report"
                              : "Only Pending reports can be deleted by citizens"
                          }
                          onClick={() => setDeleteTarget(report)}
                        >
                          <Trash2 size={13} />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={columnCount}>
                    <div className="empty-state">
                      <h4>No matching reports found</h4>
                      <p>
                        {list.length === 0
                          ? "No reports have been submitted yet."
                          : "Try clearing or changing your filters."}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </>
    );
  }

  const filteredNotifications = useMemo(() => {
    if (notificationFilter === "unread") {
      return notifications.filter((n) => !n.is_read);
    }
    return notifications;
  }, [notifications, notificationFilter]);

  return (
    <div className="cp-shell">
      {mobileMenuOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside className={`cp-sidebar ${mobileMenuOpen ? "open" : ""}`}>
        <div className="cp-sidebar-top">
          <div className="cp-sidebar-brand">
            <span className="cp-logo">
              <Building2 size={17} />
            </span>
            CityPulse
          </div>
          <button
            type="button"
            className="mobile-close-btn"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <div className="cp-portal">
          <span className="cp-portal-icon">
            <Building2 size={15} />
          </span>
          <div className="cp-portal-text">
            <strong>{isAdmin ? "City Operations" : "Citizen portal"}</strong>
            <small>CityPulse workspace</small>
          </div>
          <ChevronDown size={15} style={{ marginLeft: "auto", opacity: 0.55 }} />
        </div>

        <nav className="cp-nav" aria-label="Main navigation">
          {navGroups.map((group) => (
            <div className="cp-nav-group" key={group.label}>
              <p className="cp-nav-label">{group.label}</p>
              {group.items.map((item) => {
                const IconComponent = item.icon;
                return (
                  <button
                    key={`${group.label}-${item.id}-${item.label}`}
                    type="button"
                    className={`cp-nav-item ${
                      activePage === item.id ? "active" : ""
                    }`}
                    onClick={() => navigateTo(item.id)}
                  >
                    <IconComponent size={17} className="cp-nav-icon" />
                    <span>{item.label}</span>
                    {item.badge != null && (
                      <span className="cp-nav-badge">
                        {item.badge > 99 ? "99+" : item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="cp-sidebar-foot">
          <button type="button" className="cp-nav-item" onClick={onLogout}>
            <LogOut size={17} className="cp-nav-icon" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <main className="cp-main">
        <header className="cp-topbar">
          <div className="cp-crumbbar">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>
            <span>{isAdmin ? "Admin console" : "Citizen portal"}</span>
            <span>/</span>
            <strong>{activePage}</strong>
          </div>

          <div className="cp-topbar-actions">
            <div className="cp-search">
              <Search size={15} />
              <input
                type="search"
                value={reportSearch}
                onChange={(e) => setReportSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    navigateTo(isAdmin ? "All Reports" : "My Reports");
                  }
                }}
                placeholder="Search workspace"
                aria-label="Search workspace"
              />
              <span className="cp-search-kbd">&#8984;K</span>
            </div>

            <div className="notification-area">
              <button
                className="cp-icon-btn"
                type="button"
                onClick={() => {
                  const next = !showNotificationDropdown;
                  setShowNotificationDropdown(next);
                  if (next) loadNotifications();
                }}
                aria-label="Notifications"
              >
                <Bell size={18} />
                {unreadCount > 0 && (
                  <span className="cp-bell-dot">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </button>

              {showNotificationDropdown && (
                <div className="notification-dropdown">
                  <div className="notification-heading">
                    <div>
                      <strong>Notifications</strong>
                      <small>{unreadCount} unread</small>
                    </div>
                    <div style={{ display: "flex", gap: 10 }}>
                      <button
                        type="button"
                        className="text-button"
                        onClick={markAllNotificationsRead}
                      >
                        Mark all read
                      </button>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => navigateTo("Notifications")}
                      >
                        View all
                      </button>
                    </div>
                  </div>

                  <div className="notification-list">
                    {notifications.length === 0 ? (
                      <p className="empty-message">No notifications yet.</p>
                    ) : (
                      notifications.slice(0, 10).map((notification) => (
                        <button
                          type="button"
                          key={notification.id}
                          className={`notification-item ${
                            notification.is_read ? "" : "unread"
                          }`}
                          onClick={() => {
                            if (!notification.is_read) {
                              markNotificationRead(notification.id);
                            }
                            if (notification.report_id) {
                              setDetailReportId(notification.report_id);
                              setShowNotificationDropdown(false);
                            }
                          }}
                        >
                          <strong>{notification.title}</strong>
                          <p>{notification.message}</p>
                          <small>{formatDate(notification.created_at)}</small>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="cp-user">
              <div className="cp-avatar">
                {(user.full_name || "U").charAt(0).toUpperCase()}
              </div>
              <div className="cp-user-info">
                <strong>{user.full_name}</strong>
                <small>{user.role || "citizen"}</small>
              </div>
              <ChevronDown size={15} style={{ opacity: 0.5 }} />
            </div>
          </div>
        </header>

        <div className="cp-content">

        {error && (
          <div className="app-alert app-alert-error" role="alert">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="app-alert app-alert-success" role="status">
            <CheckCircle2 size={16} />
            <span>{successMessage}</span>
          </div>
        )}

        {loading ? (
          <section className="panel">
            <p className="muted-text">Loading CityPulse workspace...</p>
          </section>
        ) : (
          <>
            {/* 1. HOME / DASHBOARD */}
            {activePage === "Home / Dashboard" && (
              <div className="cp-stack">
                <section className="cp-page-head">
                  <div>
                    <span className="cp-eyebrow">
                      {isAdmin ? "ADMIN OVERVIEW" : "CITIZEN OVERVIEW"}
                    </span>
                    <h2 className="cp-page-title">
                      {user.full_name?.split(" ")[0] || "there"}
                    </h2>
                    <p className="cp-page-sub">
                      {isAdmin
                        ? "Track citywide civic reports, GIS locations, and operations."
                        : "Track your reports and follow their progress across the city."}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="cp-btn cp-btn-primary"
                    onClick={openNewReportPage}
                  >
                    <PlusCircle size={16} />
                    Report an issue
                  </button>
                </section>

                <section className="cp-stats">
                  <div className="cp-stat">
                    <div className="cp-stat-top">
                      <span className="cp-stat-label">
                        {isAdmin ? "All reports" : "My reports"}
                      </span>
                      <span className="cp-stat-icon tint-blue">
                        <FileText size={16} />
                      </span>
                    </div>
                    <div className="cp-stat-value">{reports.length}</div>
                    <div className="cp-stat-foot">
                      {isAdmin ? "Citywide submissions" : "Submitted by you"}
                    </div>
                  </div>

                  <div className="cp-stat">
                    <div className="cp-stat-top">
                      <span className="cp-stat-label">In progress</span>
                      <span className="cp-stat-icon tint-amber">
                        <RefreshCw size={16} />
                      </span>
                    </div>
                    <div className="cp-stat-value">
                      {progressCount + approvedCount}
                    </div>
                    <div className="cp-stat-foot">Work under way</div>
                  </div>

                  <div className="cp-stat">
                    <div className="cp-stat-top">
                      <span className="cp-stat-label">Resolved</span>
                      <span className="cp-stat-icon tint-green">
                        <CheckCircle2 size={16} />
                      </span>
                    </div>
                    <div className="cp-stat-value">{completedCount}</div>
                    <div className="cp-stat-foot">Closed to date</div>
                  </div>

                  <div className="cp-stat">
                    <div className="cp-stat-top">
                      <span className="cp-stat-label">Awaiting review</span>
                      <span className="cp-stat-icon tint-purple">
                        <Clock size={16} />
                      </span>
                    </div>
                    <div className="cp-stat-value">{pendingCount}</div>
                    <div className="cp-stat-foot">Submitted to the city</div>
                  </div>
                </section>

                <section className="cp-card cp-neighborhood">
                  <div className="cp-neighborhood-body">
                    <span className="cp-eyebrow">YOUR NEIGHBORHOOD</span>
                    <h3 className="cp-neighborhood-title">
                      See what&apos;s happening nearby
                    </h3>
                    <p className="cp-neighborhood-text">
                      Explore active reports and see where city crews are
                      working right now.
                    </p>
                    <div className="cp-neighborhood-actions">
                      <button
                        type="button"
                        className="cp-btn cp-btn-secondary"
                        onClick={() => navigateTo("GIS Map")}
                      >
                        <MapIcon size={15} />
                        Open city map
                      </button>
                      <button
                        type="button"
                        className="cp-btn cp-btn-ghost"
                        onClick={() => navigateTo("3D City View")}
                      >
                        <Boxes size={15} />
                        Explore 3D
                      </button>
                    </div>
                  </div>
                  <div className="cp-neighborhood-map">
                    <CityMap
                      reports={reports}
                      categories={categories}
                      onSelectReport={(r) => setDetailReportId(r.id)}
                      compact
                    />
                  </div>
                </section>

                <section className="cp-card">
                  <div className="cp-card-head">
                    <div>
                      <h3 className="cp-card-title">Recent reports</h3>
                      <p className="cp-card-sub">
                        Track updates on your latest submissions
                      </p>
                    </div>
                    <button
                      type="button"
                      className="cp-btn cp-btn-secondary"
                      onClick={() =>
                        navigateTo(isAdmin ? "All Reports" : "My Reports")
                      }
                    >
                      All reports
                      <ArrowRight size={15} />
                    </button>
                  </div>

                  <div className="cp-table-wrap">
                    <table className="cp-table">
                      <thead>
                        <tr>
                          <th>Report ID</th>
                          <th>Issue</th>
                          <th>Category</th>
                          <th>Status</th>
                          <th>Submitted</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recentReports.map((report, index) => (
                          <tr
                            key={report.id}
                            onClick={() => setDetailReportId(report.id)}
                            style={{ cursor: "pointer" }}
                          >
                            <td className="cp-cell-id">{index + 1}</td>
                            <td className="cp-cell-title">{report.title}</td>
                            <td>{report.category_name || "—"}</td>
                            <td>
                              <span
                                className={`cp-badge badge-${getStatusClass(
                                  report.status
                                )}`}
                              >
                                {normalizeStatus(report.status)}
                              </span>
                              <ReportProgress status={report.status} />
                            </td>
                            <td>{formatDate(report.created_at)}</td>
                          </tr>
                        ))}
                        {recentReports.length === 0 && (
                          <tr>
                            <td colSpan={5} style={{ textAlign: "center" }}>
                              No reports yet. Submit your first report to get
                              started.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}

            {/* 1b. 3D CITY VIEW */}
            {activePage === "3D City View" && (
              <div className="cp-stack">
                <section className="cp-page-head">
                  <div>
                    <span className="cp-eyebrow">EXPLORE</span>
                    <h2 className="cp-page-title">3D city view</h2>
                    <p className="cp-page-sub">
                      Interactive city structure with live status-coded report
                      markers. Click any marker to inspect the report.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="cp-btn cp-btn-primary"
                    onClick={openNewReportPage}
                  >
                    <PlusCircle size={16} />
                    Report an issue
                  </button>
                </section>

                <section className="cp-card">
                  <City3D
                    reports={reports}
                    onSelectReport={(r) => setDetailReportId(r.id)}
                  />
                </section>
              </div>
            )}

            {/* 2. MY REPORTS */}
            {activePage === "My Reports" && (
              <div className="cp-stack">
                <section className="cp-page-head">
                  <div>
                    <span className="cp-eyebrow">CITIZEN WORKSPACE</span>
                    <h2 className="cp-page-title">My reports</h2>
                    <p className="cp-page-sub">
                      Review your submissions and follow their latest updates.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="cp-btn cp-btn-primary"
                    onClick={openNewReportPage}
                  >
                    <PlusCircle size={16} />
                    Report an issue
                  </button>
                </section>

                <section className="cp-stats">
                  <div className="cp-stat">
                    <div className="cp-stat-top">
                      <span className="cp-stat-label">All reports</span>
                      <span className="cp-stat-icon tint-blue">
                        <FileText size={16} />
                      </span>
                    </div>
                    <div className="cp-stat-value">{myReports.length}</div>
                    <div className="cp-stat-foot">Submitted by you</div>
                  </div>

                  <div className="cp-stat">
                    <div className="cp-stat-top">
                      <span className="cp-stat-label">In progress</span>
                      <span className="cp-stat-icon tint-amber">
                        <RefreshCw size={16} />
                      </span>
                    </div>
                    <div className="cp-stat-value">
                      {
                        myReports.filter((r) => {
                          const s = normalizeStatus(r.status);
                          return s === "In Progress" || s === "Approved";
                        }).length
                      }
                    </div>
                    <div className="cp-stat-foot">Work under way</div>
                  </div>

                  <div className="cp-stat">
                    <div className="cp-stat-top">
                      <span className="cp-stat-label">Resolved</span>
                      <span className="cp-stat-icon tint-green">
                        <CheckCircle2 size={16} />
                      </span>
                    </div>
                    <div className="cp-stat-value">
                      {
                        myReports.filter(
                          (r) => normalizeStatus(r.status) === "Completed"
                        ).length
                      }
                    </div>
                    <div className="cp-stat-foot">Closed to date</div>
                  </div>

                  <div className="cp-stat">
                    <div className="cp-stat-top">
                      <span className="cp-stat-label">Awaiting review</span>
                      <span className="cp-stat-icon tint-purple">
                        <Clock size={16} />
                      </span>
                    </div>
                    <div className="cp-stat-value">
                      {
                        myReports.filter(
                          (r) => normalizeStatus(r.status) === "Pending"
                        ).length
                      }
                    </div>
                    <div className="cp-stat-foot">Pending review</div>
                  </div>
                </section>

                <section className="cp-card">
                  <div className="cp-card-head">
                    <div>
                      <h3 className="cp-card-title">All reports</h3>
                      <p className="cp-card-sub">
                        Search and then browse your submissions.
                      </p>
                    </div>
                  </div>

                  {renderReportsTable(myReports, false)}
                </section>
              </div>
            )}

            {/* 3. ALL REPORTS (ADMIN ONLY) */}
            {activePage === "All Reports" && isAdmin && (
              <div className="cp-stack">
                <section className="cp-page-head">
                  <div>
                    <span className="cp-eyebrow">ADMIN CONSOLE</span>
                    <h2 className="cp-page-title">Report management</h2>
                    <p className="cp-page-sub">
                      Review reports, inspect citizen pictures, update status,
                      and upload completion proof.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="cp-btn cp-btn-secondary"
                    onClick={loadDashboard}
                  >
                    <RefreshCw size={15} />
                    Refresh
                  </button>
                </section>

                <section className="cp-stats">
                  <div className="cp-stat">
                    <div className="cp-stat-top">
                      <span className="cp-stat-label">Total reports</span>
                      <span className="cp-stat-icon tint-blue">
                        <ClipboardList size={16} />
                      </span>
                    </div>
                    <div className="cp-stat-value">{reports.length}</div>
                    <div className="cp-stat-foot">Citywide submissions</div>
                  </div>

                  <div className="cp-stat">
                    <div className="cp-stat-top">
                      <span className="cp-stat-label">Pending</span>
                      <span className="cp-stat-icon tint-amber">
                        <Clock size={16} />
                      </span>
                    </div>
                    <div className="cp-stat-value">{pendingCount}</div>
                    <div className="cp-stat-foot">Awaiting review</div>
                  </div>

                  <div className="cp-stat">
                    <div className="cp-stat-top">
                      <span className="cp-stat-label">In progress</span>
                      <span className="cp-stat-icon tint-purple">
                        <RefreshCw size={16} />
                      </span>
                    </div>
                    <div className="cp-stat-value">
                      {progressCount + approvedCount}
                    </div>
                    <div className="cp-stat-foot">Work under way</div>
                  </div>

                  <div className="cp-stat">
                    <div className="cp-stat-top">
                      <span className="cp-stat-label">Completed</span>
                      <span className="cp-stat-icon tint-green">
                        <CheckCircle2 size={16} />
                      </span>
                    </div>
                    <div className="cp-stat-value">{completedCount}</div>
                    <div className="cp-stat-foot">Resolved to date</div>
                  </div>
                </section>

                <section className="cp-card">
                  <div className="cp-card-head">
                    <div>
                      <h3 className="cp-card-title">All city reports</h3>
                      <p className="cp-card-sub">
                        Filter, review, and manage every report across the city.
                      </p>
                    </div>
                  </div>

                  {renderReportsTable(reports, true)}
                </section>
              </div>
            )}

            {/* 4. SUBMIT NEW REPORT / EDIT REPORT */}
            {activePage === "Submit New Report" && (
              <div className="cp-stack">
                <section className="cp-page-head">
                  <div>
                    <span className="cp-eyebrow">
                      {editingId !== null
                        ? "MY REPORTS / EDIT REPORT"
                        : "MY REPORTS / NEW REPORT"}
                    </span>
                    <h2 className="cp-page-title">
                      {editingId !== null
                        ? `Edit report #${editingId}`
                        : "Report an issue"}
                    </h2>
                    <p className="cp-page-sub">
                      {editingId !== null
                        ? "Update report details or attach additional issue pictures."
                        : "Tell the city what happened and where to find it."}
                    </p>
                  </div>
                </section>

                <form className="cp-submit-grid" onSubmit={handleReportSubmit}>
                  <section className="cp-card">
                    <div className="cp-card-head">
                      <div>
                        <h3 className="cp-card-title">Issue details</h3>
                        <p className="cp-card-sub">
                          Fields marked * are required.
                        </p>
                      </div>
                    </div>

                    <div className="cp-form-grid">
                      <div className="cp-field">
                        <label className="cp-label">Report title *</label>
                        <input
                          className="cp-input"
                          value={formData.title}
                          onChange={(e) => updateField("title", e.target.value)}
                          minLength={3}
                          maxLength={150}
                          required
                        />
                      </div>

                      <div className="cp-field">
                        <label className="cp-label">
                          Category * — select the work to get done
                        </label>
                        <div
                          className="cp-cat-grid"
                          role="radiogroup"
                          aria-label="Report category"
                        >
                          {categories.map((cat) => {
                            const selected =
                              String(formData.category_id) === String(cat.id);
                            return (
                              <button
                                type="button"
                                key={cat.id}
                                role="radio"
                                aria-checked={selected}
                                className={`cp-cat-option ${
                                  selected ? "active" : ""
                                }`}
                                onClick={() =>
                                  updateField("category_id", String(cat.id))
                                }
                              >
                                <span className="cp-cat-name">{cat.name}</span>
                                {cat.description && (
                                  <span className="cp-cat-desc">
                                    {cat.description}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="cp-field">
                        <label className="cp-label">Description *</label>
                        <textarea
                          className="cp-textarea"
                          rows={5}
                          value={formData.description}
                          onChange={(e) =>
                            updateField("description", e.target.value)
                          }
                          minLength={5}
                          required
                        />
                      </div>

                      <div className="cp-field">
                        <label className="cp-label">Add photos</label>
                        <label className="cp-dropzone">
                          <Upload size={20} />
                          <strong>Click to upload or drag and drop</strong>
                          <small>
                            JPG, PNG or WEBP · up to 5 files, 5 MB each
                          </small>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            multiple
                            style={{ display: "none" }}
                            onChange={(e) =>
                              setSelectedImages(
                                Array.from(e.target.files || [])
                              )
                            }
                          />
                        </label>
                        {selectedImages.length > 0 && (
                          <small className="cp-hint">
                            Selected ({selectedImages.length}):{" "}
                            {selectedImages.map((f) => f.name).join(", ")}
                          </small>
                        )}
                      </div>
                    </div>
                  </section>

                  <div className="cp-stack">
                    <section className="cp-card">
                      <div className="cp-card-head">
                        <div>
                          <h3 className="cp-card-title">Location *</h3>
                          <p className="cp-card-sub">
                            Drop a pin on the map to set the issue location.
                          </p>
                        </div>
                      </div>

                      <div className="cp-form-grid">
                        <div className="cp-field">
                          <label className="cp-label">Address / area</label>
                          <input
                            className="cp-input"
                            value={formData.location}
                            onChange={(e) =>
                              updateField("location", e.target.value)
                            }
                          />
                        </div>

                        <div className="cp-field">
                          <label className="cp-label">Priority</label>
                          <select
                            className="cp-select"
                            value={formData.priority}
                            onChange={(e) =>
                              updateField("priority", e.target.value)
                            }
                          >
                            <option value="Low">Low</option>
                            <option value="Medium">Medium</option>
                            <option value="High">High</option>
                            <option value="Critical">Critical</option>
                          </select>
                        </div>

                        <div className="cp-picker-map">
                          <CoordinatePickerMap
                            latitude={formData.latitude}
                            longitude={formData.longitude}
                            onPick={(lat, lng) => {
                              updateField("latitude", String(lat));
                              updateField("longitude", String(lng));
                            }}
                          />
                        </div>

                        <div className="cp-coord-row">
                          <div className="cp-field">
                            <label className="cp-label">Latitude</label>
                            <input
                              className="cp-input cp-readonly"
                              type="number"
                              step="any"
                              value={formData.latitude}
                              onChange={(e) =>
                                updateField("latitude", e.target.value)
                              }
                            />
                          </div>
                          <div className="cp-field">
                            <label className="cp-label">Longitude</label>
                            <input
                              className="cp-input cp-readonly"
                              type="number"
                              step="any"
                              value={formData.longitude}
                              onChange={(e) =>
                                updateField("longitude", e.target.value)
                              }
                            />
                          </div>
                        </div>
                      </div>
                    </section>

                    <section className="cp-card">
                      <div className="cp-form-actions">
                        {editingId !== null && (
                          <button
                            type="button"
                            className="cp-btn cp-btn-ghost"
                            onClick={() => {
                              setEditingId(null);
                              setFormData({
                                ...emptyForm,
                                category_id: categories[0]
                                  ? String(categories[0].id)
                                  : "",
                              });
                              setSelectedImages([]);
                              navigateTo(isAdmin ? "All Reports" : "My Reports");
                            }}
                          >
                            Cancel edit
                          </button>
                        )}
                        <button
                          type="submit"
                          className="cp-btn cp-btn-primary"
                          disabled={saving}
                          style={{ marginLeft: "auto" }}
                        >
                          {saving
                            ? "Saving..."
                            : editingId !== null
                            ? "Save changes"
                            : "Submit report"}
                          <ArrowRight size={15} />
                        </button>
                      </div>
                    </section>
                  </div>
                </form>
              </div>
            )}

            {/* 5. GIS MAP */}
            {activePage === "GIS Map" && (
              <div className="cp-stack">
                <section className="cp-page-head">
                  <div>
                    <span className="cp-eyebrow">EXPLORE</span>
                    <h2 className="cp-page-title">City map</h2>
                    <p className="cp-page-sub">
                      Filter by category or status, search issues, switch map
                      layers, and inspect markers.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="cp-btn cp-btn-secondary"
                    onClick={openNewReportPage}
                  >
                    <PlusCircle size={15} />
                    Report an issue
                  </button>
                </section>

                <section className="cp-card" style={{ padding: 0, overflow: "hidden" }}>
                  <CityMap
                    reports={reports}
                    categories={categories}
                    onSelectReport={(r) => setDetailReportId(r.id)}
                  />
                </section>
              </div>
            )}

            {/* 6. NOTIFICATIONS */}
            {activePage === "Notifications" && (
              <div className="cp-stack">
                <section className="cp-page-head">
                  <div>
                    <span className="cp-eyebrow">ACCOUNT</span>
                    <h2 className="cp-page-title">Notifications</h2>
                    <p className="cp-page-sub">
                      You have {unreadCount} unread notification
                      {unreadCount === 1 ? "" : "s"}.
                    </p>
                  </div>

                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="cp-btn cp-btn-secondary"
                      onClick={loadNotifications}
                    >
                      <RefreshCw size={15} />
                      Refresh
                    </button>
                    <button
                      type="button"
                      className="cp-btn cp-btn-primary"
                      disabled={unreadCount === 0}
                      onClick={markAllNotificationsRead}
                    >
                      <Check size={15} />
                      Mark all read
                    </button>
                  </div>
                </section>

                <section className="cp-card">
                  <div className="filter-tabs">
                    <button
                      type="button"
                      className={`filter-tab ${
                        notificationFilter === "all" ? "active" : ""
                      }`}
                      onClick={() => setNotificationFilter("all")}
                    >
                      All ({notifications.length})
                    </button>
                    <button
                      type="button"
                      className={`filter-tab ${
                        notificationFilter === "unread" ? "active" : ""
                      }`}
                      onClick={() => setNotificationFilter("unread")}
                    >
                      Unread ({unreadCount})
                    </button>
                  </div>

                  {filteredNotifications.length === 0 ? (
                    <div className="empty-state">
                      <h4>No notifications to display</h4>
                      <p>
                        Status changes and report updates will appear here when
                        enabled in your preferences.
                      </p>
                    </div>
                  ) : (
                    <div className="notifications-page-list">
                      {filteredNotifications.map((notification) => {
                        const relatedExists =
                          notification.report_id != null &&
                          reports.some(
                            (r) =>
                              Number(r.id) === Number(notification.report_id)
                          );
                        return (
                          <div
                            key={notification.id}
                            className={`notification-card ${
                              notification.is_read ? "" : "unread"
                            }`}
                          >
                            <div className="notification-card-main">
                              <div className="notification-card-title">
                                <span
                                  className={`notif-dot ${
                                    notification.is_read ? "read" : "unread"
                                  }`}
                                />
                                <strong>{notification.title}</strong>
                                <small>
                                  {formatDate(notification.created_at)}
                                </small>
                              </div>
                              <p>{notification.message}</p>
                            </div>

                            <div className="notification-card-actions">
                              {!notification.is_read && (
                                <button
                                  type="button"
                                  className="btn-secondary"
                                  onClick={() =>
                                    markNotificationRead(notification.id)
                                  }
                                >
                                  <Check size={13} />
                                  Mark Read
                                </button>
                              )}
                              {relatedExists && (
                                <button
                                  type="button"
                                  className="details-button"
                                  onClick={() => {
                                    if (!notification.is_read) {
                                      markNotificationRead(notification.id);
                                    }
                                    setDetailReportId(notification.report_id);
                                  }}
                                >
                                  <Eye size={13} />
                                  View Report
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* 7. ANALYTICS (ADMIN ONLY) */}
            {activePage === "Analytics" && isAdmin && (
              <AdminDashboard
                user={user}
                token={token}
                reports={reports}
                view="dashboard"
                onSelectReport={(r) => setDetailReportId(r.id)}
              />
            )}

            {/* 8. REPORT STATUS HISTORY */}
            {activePage === "Report Status History" && (
              <StatusHistory
                token={token}
                isAdmin={isAdmin}
                reports={reports}
                onSelectReport={(r) => setDetailReportId(r.id)}
              />
            )}

            {/* 9. SETTINGS */}
            {activePage === "Settings" && (
              <section className="settings-grid">
                <div className="panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Profile Settings</h3>
                      <p>Update your personal details</p>
                    </div>
                  </div>

                  <form onSubmit={saveProfile} autoComplete="off">
                    <div className="form-group">
                      <label>Full Name</label>
                      <input
                        value={profileForm.full_name}
                        onChange={(e) =>
                          setProfileForm((prev) => ({
                            ...prev,
                            full_name: e.target.value,
                          }))
                        }
                        minLength={2}
                        required
                      />
                    </div>

                    <div className="form-group">
                      <label>Email Address</label>
                      <input
                        type="email"
                        value={profileForm.email}
                        onChange={(e) =>
                          setProfileForm((prev) => ({
                            ...prev,
                            email: e.target.value,
                          }))
                        }
                        autoComplete="off"
                        spellCheck={false}
                        required
                      />
                    </div>

                    <button
                      className="btn-primary"
                      type="submit"
                      disabled={settingsSaving}
                    >
                      {settingsSaving ? "Saving..." : "Save Profile"}
                    </button>
                  </form>
                </div>

                <div className="panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Change Password</h3>
                      <p>Use a strong password of at least 8 characters</p>
                    </div>
                  </div>

                  <form onSubmit={changePassword}>
                    <div className="form-group">
                      <label>Current Password</label>
                      <input
                        type="password"
                        value={passwordForm.current_password}
                        onChange={(e) =>
                          setPasswordForm((prev) => ({
                            ...prev,
                            current_password: e.target.value,
                          }))
                        }
                        required
                      />
                    </div>

                    <div className="form-group">
                      <label>New Password</label>
                      <input
                        type="password"
                        value={passwordForm.new_password}
                        onChange={(e) =>
                          setPasswordForm((prev) => ({
                            ...prev,
                            new_password: e.target.value,
                          }))
                        }
                        minLength={8}
                        required
                      />
                    </div>

                    <div className="form-group">
                      <label>Confirm New Password</label>
                      <input
                        type="password"
                        value={passwordForm.confirm_password}
                        onChange={(e) =>
                          setPasswordForm((prev) => ({
                            ...prev,
                            confirm_password: e.target.value,
                          }))
                        }
                        minLength={8}
                        required
                      />
                    </div>

                    <button
                      className="btn-primary"
                      type="submit"
                      disabled={settingsSaving}
                    >
                      {settingsSaving ? "Updating..." : "Change Password"}
                    </button>
                  </form>
                </div>

                <div className="panel account-information">
                  <div className="panel-heading">
                    <div>
                      <h3>Account Information</h3>
                      <p>Your CityPulse account profile</p>
                    </div>
                  </div>

                  <div className="account-info-row">
                    <span>Account ID</span>
                    <strong>#{user.id}</strong>
                  </div>
                  <div className="account-info-row">
                    <span>Full Name</span>
                    <strong>{user.full_name}</strong>
                  </div>
                  <div className="account-info-row">
                    <span>Email</span>
                    <strong>{user.email}</strong>
                  </div>
                  <div className="account-info-row">
                    <span>Role</span>
                    <strong>{user.role}</strong>
                  </div>
                  <div className="account-info-row">
                    <span>Account Status</span>
                    <strong>
                      {user.is_active !== false ? "Active" : "Deactivated"}
                    </strong>
                  </div>
                  <div className="account-info-row">
                    <span>Created At</span>
                    <strong>{formatDate(user.created_at)}</strong>
                  </div>
                </div>

                <div className="panel account-information">
                  <div className="panel-heading">
                    <div>
                      <h3>Notification Preferences</h3>
                      <p>Control how CityPulse generates alerts for you</p>
                    </div>
                  </div>

                  <p className="muted-text" style={{ marginBottom: 8 }}>
                    Unread notifications: <strong>{unreadCount}</strong>
                  </p>

                  <div className="account-info-row">
                    <div>
                      <strong>In-App Notifications</strong>
                      <p className="muted-text">
                        Master switch for all in-app notifications.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={notificationPreferences.in_app_enabled}
                      onChange={(e) =>
                        setNotificationPreferences((prev) => ({
                          ...prev,
                          in_app_enabled: e.target.checked,
                        }))
                      }
                    />
                  </div>

                  <div className="account-info-row">
                    <div>
                      <strong>Status Updates</strong>
                      <p className="muted-text">
                        Notify when report status changes (Approved, In
                        Progress, Completed, Rejected).
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      disabled={!notificationPreferences.in_app_enabled}
                      checked={notificationPreferences.status_updates_enabled}
                      onChange={(e) =>
                        setNotificationPreferences((prev) => ({
                          ...prev,
                          status_updates_enabled: e.target.checked,
                        }))
                      }
                    />
                  </div>

                  <div className="account-info-row">
                    <div>
                      <strong>Report Updates</strong>
                      <p className="muted-text">
                        Notify when administrators update details or comment on
                        your reports.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      disabled={!notificationPreferences.in_app_enabled}
                      checked={notificationPreferences.report_updates_enabled}
                      onChange={(e) =>
                        setNotificationPreferences((prev) => ({
                          ...prev,
                          report_updates_enabled: e.target.checked,
                        }))
                      }
                    />
                  </div>

                  <div className="settings-actions-row">
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={preferencesSaving}
                      onClick={saveNotificationPreferences}
                    >
                      {preferencesSaving ? "Saving..." : "Save Preferences"}
                    </button>

                    <button
                      type="button"
                      className="secondary-action-button"
                      onClick={() => navigateTo("Notifications")}
                    >
                      View Notifications
                    </button>
                  </div>
                </div>

                <div className="panel logout-panel settings-full-span">
                  <div>
                    <h3>Sign Out</h3>
                    <p>End your current CityPulse session on this browser.</p>
                  </div>
                  <button
                    type="button"
                    className="delete-button"
                    onClick={onLogout}
                  >
                    <LogOut size={15} />
                    Logout
                  </button>
                </div>
              </section>
            )}

            {/* 10. USER MANAGEMENT (ADMIN ONLY) */}
            {activePage === "User Management" && isAdmin && (
              <AdminDashboard
                user={user}
                token={token}
                reports={reports}
                view="users"
                onSelectReport={(r) => setDetailReportId(r.id)}
              />
            )}
          </>
        )}

        <footer className="footer">
          <span>&copy; 2026 CityPulse Smart City Intelligence System</span>
          <span>PostgreSQL · FastAPI · React GIS</span>
        </footer>
        </div>
      </main>

      {/* REPORT DETAILS MODAL */}
      {detailReport && (
        <ReportDetailsModal
          report={detailReport}
          user={user}
          token={token}
          isAdmin={isAdmin}
          onClose={() => setDetailReportId(null)}
          onEdit={handleEdit}
          onDelete={(r) => setDeleteTarget(r)}
          onDataChanged={loadDashboard}
        />
      )}

      {/* DELETE REPORT CONFIRMATION MODAL */}
      {deleteTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="modal-card modal-card-small"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div className="confirm-title-row">
                <Trash2 size={18} className="stat-icon-red" />
                <h3>Delete Report</h3>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                onClick={() => setDeleteTarget(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <p>
                Are you sure you want to permanently delete{" "}
                <strong>
                  Report #{deleteTarget.id}: {deleteTarget.title}
                </strong>
                ? All attached images and history for this report will also be
                removed.
              </p>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn-secondary"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-danger"
                disabled={deleting}
                onClick={confirmDeleteReport}
              >
                {deleting ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState(null);
  const [checkingSession, setCheckingSession] = useState(() =>
    Boolean(localStorage.getItem("citypulse_token"))
  );

  useEffect(() => {
    const token = localStorage.getItem("citypulse_token");
    if (!token) return;

    let cancelled = false;

    apiRequest("/me", token)
      .then((user) => {
        if (!cancelled) {
          setSession({ user, token });
        }
      })
      .catch(() => {
        localStorage.removeItem("citypulse_token");
      })
      .finally(() => {
        if (!cancelled) {
          setCheckingSession(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("citypulse_token");
    setSession(null);
  }, []);

  const updateSessionUser = useCallback((updatedUser) => {
    setSession((previous) =>
      previous ? { ...previous, user: updatedUser } : previous
    );
  }, []);

  if (checkingSession) {
    return (
      <div className="auth-page">
        <p style={{ color: "#ffffff", fontWeight: 600 }}>
          Verifying your CityPulse session...
        </p>
      </div>
    );
  }

  if (!session) {
    return (
      <AppErrorBoundary>
        <AuthPage
          onAuthenticated={(user, token) => {
            setSession({ user, token });
          }}
        />
      </AppErrorBoundary>
    );
  }

  return (
    <AppErrorBoundary>
      <Dashboard
        user={session.user}
        token={session.token}
        onLogout={logout}
        onUserUpdate={updateSessionUser}
      />
    </AppErrorBoundary>
  );
}
