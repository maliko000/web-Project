export const API =
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

export async function apiRequest(path, token, options = {}) {
  const headers = { ...(options.headers || {}) };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (options.body && !(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${API}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(
      data.detail || data.message || `Request failed (${response.status})`
    );
    error.status = response.status;
    throw error;
  }

  return data;
}

export function getFriendlyErrorMessage(error, action) {
  if (error?.status === 403) {
    if (action === "delete") {
      return error.message || "You cannot delete this report.";
    }
    return error.message || "You do not have permission to perform this action.";
  }

  return error?.message || "Something went wrong. Please try again.";
}

export function normalizeStatus(status) {
  return status === "Resolved" ? "Completed" : status || "Pending";
}

export function getStatusColor(status) {
  const normalized = normalizeStatus(status);
  if (normalized === "Completed") return "#16a34a";
  if (normalized === "In Progress") return "#ea580c";
  if (normalized === "Approved") return "#2563eb";
  if (normalized === "Rejected") return "#dc2626";
  return "#d97706";
}

export function getStatusClass(status) {
  return normalizeStatus(status).toLowerCase().replaceAll(" ", "-");
}

export function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
}
