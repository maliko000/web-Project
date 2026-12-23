import { useCallback, useEffect, useState } from "react";
import {
  X,
  MapPin,
  Calendar,
  User,
  Tag,
  AlertCircle,
  CheckCircle2,
  Clock,
  XCircle,
  Pencil,
  Trash2,
  MessageSquare,
  Send,
  History,
  Upload,
} from "lucide-react";
import {
  apiRequest,
  formatDate,
  getFriendlyErrorMessage,
  normalizeStatus,
} from "../utils/api";
import { ImageGallery } from "./ProtectedImage";
import StatusBadge from "./StatusBadge";
import ReportProgress from "./ReportProgress";

export default function ReportDetailsModal({
  report,
  user,
  token,
  isAdmin,
  onClose,
  onEdit,
  onDelete,
  onDataChanged,
}) {
  const [history, setHistory] = useState([]);
  const [comments, setComments] = useState([]);
  const [loadingExtras, setLoadingExtras] = useState(true);
  const [commentText, setCommentText] = useState("");
  const [commentSaving, setCommentSaving] = useState(false);

  const [completionFiles, setCompletionFiles] = useState([]);
  const [statusRemarks, setStatusRemarks] = useState("");
  const [statusSaving, setStatusSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");

  const reportId = report?.id;

  const loadExtras = useCallback(async () => {
    if (!reportId || !token) return;
    try {
      const [histData, commData] = await Promise.all([
        apiRequest(`/reports/${reportId}/history`, token),
        apiRequest(`/reports/${reportId}/comments`, token),
      ]);
      setHistory(Array.isArray(histData) ? histData : []);
      setComments(Array.isArray(commData) ? commData : []);
    } catch {
      setHistory([]);
      setComments([]);
    } finally {
      setLoadingExtras(false);
    }
  }, [reportId, token]);

  useEffect(() => {
    if (!reportId || !token) return;
    let cancelled = false;
    Promise.all([
      apiRequest(`/reports/${reportId}/history`, token),
      apiRequest(`/reports/${reportId}/comments`, token),
    ])
      .then(([histData, commData]) => {
        if (cancelled) return;
        setHistory(Array.isArray(histData) ? histData : []);
        setComments(Array.isArray(commData) ? commData : []);
      })
      .catch(() => {
        if (cancelled) return;
        setHistory([]);
        setComments([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingExtras(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reportId, token]);

  if (!report) return null;

  const currentStatus = normalizeStatus(report.status);
  const canManage =
    isAdmin ||
    (Number(report.user_id) === Number(user?.id) && currentStatus === "Pending");

  async function handleStatusTransition(newStatus) {
    setActionError("");
    setActionSuccess("");
    setStatusSaving(true);

    try {
      if (newStatus === "Completed") {
        if (!completionFiles || completionFiles.length === 0) {
          throw new Error(
            "Please select at least one completion proof picture before completing."
          );
        }
        if (completionFiles.length > 5) {
          throw new Error("You can upload a maximum of 5 proof pictures.");
        }
        for (const file of completionFiles) {
          if (file.size > 5 * 1024 * 1024) {
            throw new Error(`${file.name} is larger than 5 MB.`);
          }
        }

        const form = new FormData();
        completionFiles.forEach((file) => form.append("files", file));
        await apiRequest(
          `/reports/${report.id}/images?image_type=completion`,
          token,
          { method: "POST", body: form }
        );
      }

      await apiRequest(`/reports/${report.id}/status`, token, {
        method: "PUT",
        body: JSON.stringify({
          status: newStatus,
          remarks: statusRemarks.trim() || null,
          note: statusRemarks.trim() || null,
        }),
      });

      setCompletionFiles([]);
      setStatusRemarks("");
      setActionSuccess(`Report #${report.id} status changed to ${newStatus}.`);
      await loadExtras();
      if (onDataChanged) await onDataChanged();
    } catch (err) {
      setActionError(getFriendlyErrorMessage(err, "status"));
    } finally {
      setStatusSaving(false);
    }
  }

  async function handleAddComment(e) {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) return;
    setCommentSaving(true);
    setActionError("");
    try {
      await apiRequest(`/reports/${report.id}/comments`, token, {
        method: "POST",
        body: JSON.stringify({ comment: trimmed }),
      });
      setCommentText("");
      await loadExtras();
    } catch (err) {
      setActionError(err.message || "Could not post update.");
    } finally {
      setCommentSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-detail-title"
      onClick={onClose}
    >
      <div
        className="modal-card modal-card-large"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <span className="report-id">REPORT #{report.id}</span>
            <h2 id="report-detail-title">{report.title}</h2>
          </div>

          <div className="modal-header-actions">
            <StatusBadge status={report.status} />
            <button
              type="button"
              className="icon-close-btn"
              onClick={onClose}
              aria-label="Close details"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="modal-body">
          {actionError && (
            <div className="app-alert app-alert-error" role="alert">
              <AlertCircle size={16} />
              <span>{actionError}</span>
            </div>
          )}

          {actionSuccess && (
            <div className="app-alert app-alert-success" role="status">
              <CheckCircle2 size={16} />
              <span>{actionSuccess}</span>
            </div>
          )}

          <div className="detail-section report-progress-section">
            <h4>Report Progress</h4>
            <ReportProgress status={report.status} variant="full" />
          </div>

          <div className="detail-meta-grid">
            <div className="detail-meta-item">
              <Tag size={15} />
              <div>
                <small>Category</small>
                <strong>{report.category_name || "Uncategorized"}</strong>
              </div>
            </div>
            <div className="detail-meta-item">
              <AlertCircle size={15} />
              <div>
                <small>Priority</small>
                <strong>{report.priority || "Medium"}</strong>
              </div>
            </div>
            <div className="detail-meta-item">
              <User size={15} />
              <div>
                <small>Reporter</small>
                <strong>{report.reporter_name || user?.full_name || "—"}</strong>
              </div>
            </div>
            <div className="detail-meta-item">
              <MapPin size={15} />
              <div>
                <small>Location</small>
                <strong>{report.location || "Not provided"}</strong>
              </div>
            </div>
            <div className="detail-meta-item">
              <Calendar size={15} />
              <div>
                <small>Submitted</small>
                <strong>{formatDate(report.created_at)}</strong>
              </div>
            </div>
            <div className="detail-meta-item">
              <Clock size={15} />
              <div>
                <small>Coordinates</small>
                <strong>
                  {report.latitude != null && report.longitude != null
                    ? `${Number(report.latitude).toFixed(5)}, ${Number(
                        report.longitude
                      ).toFixed(5)}`
                    : "Not set"}
                </strong>
              </div>
            </div>
          </div>

          <div className="detail-section">
            <h4>Description</h4>
            <p className="detail-description">
              {report.description || "No description provided."}
            </p>
          </div>

          <div className="detail-section">
            <h4>Issue Pictures</h4>
            <ImageGallery
              images={report.images || []}
              token={token}
              imageType="issue"
            />
          </div>

          <div className="detail-section">
            <h4>Completion Proof Pictures</h4>
            <ImageGallery
              images={report.images || []}
              token={token}
              imageType="completion"
            />
          </div>

          {isAdmin && (
            <div className="admin-status-control">
              <h4>Admin Status Workflow</h4>
              <p>
                Current status: <StatusBadge status={report.status} />
              </p>

              {currentStatus !== "Completed" && currentStatus !== "Rejected" ? (
                <>
                  <div className="form-group" style={{ marginTop: 12 }}>
                    <label>Remarks / Admin Note (optional)</label>
                    <textarea
                      rows={2}
                      value={statusRemarks}
                      onChange={(e) => setStatusRemarks(e.target.value)}
                      placeholder="Add context for this status update (recorded in history & notifications)..."
                    />
                  </div>

                  {currentStatus === "In Progress" && (
                    <div className="form-group">
                      <label>
                        <Upload size={13} style={{ verticalAlign: "middle" }} />{" "}
                        Completion Proof Pictures (required to complete)
                      </label>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        onChange={(e) =>
                          setCompletionFiles(Array.from(e.target.files || []))
                        }
                      />
                      <small>
                        {completionFiles.length} file(s) selected. Max 5
                        images, 5 MB each.
                      </small>
                    </div>
                  )}

                  <div className="status-action-buttons">
                    {currentStatus === "Pending" && (
                      <button
                        type="button"
                        className="status-action-button"
                        disabled={statusSaving}
                        onClick={() => handleStatusTransition("Approved")}
                      >
                        <CheckCircle2 size={15} />
                        Approve Report
                      </button>
                    )}

                    {currentStatus === "Approved" && (
                      <button
                        type="button"
                        className="status-action-button"
                        disabled={statusSaving}
                        onClick={() => handleStatusTransition("In Progress")}
                      >
                        <Clock size={15} />
                        Start Work (In Progress)
                      </button>
                    )}

                    {currentStatus === "In Progress" && (
                      <button
                        type="button"
                        className="status-action-button complete-action"
                        disabled={statusSaving}
                        onClick={() => handleStatusTransition("Completed")}
                      >
                        <CheckCircle2 size={15} />
                        Upload Proof &amp; Complete
                      </button>
                    )}

                    <button
                      type="button"
                      className="status-action-button reject-action"
                      disabled={statusSaving}
                      onClick={() => handleStatusTransition("Rejected")}
                    >
                      <XCircle size={15} />
                      Reject Report
                    </button>
                  </div>
                </>
              ) : (
                <p className="completed-message">
                  {currentStatus === "Completed"
                    ? "This report has been completed."
                    : "This report was rejected."}
                </p>
              )}
            </div>
          )}

          <div className="detail-section report-timeline">
            <h4>
              <History size={15} /> Report Status History
            </h4>
            {loadingExtras ? (
              <p className="muted-text">Loading status history...</p>
            ) : history.length === 0 ? (
              <div className="timeline-item">
                <span className="timeline-dot" />
                <div>
                  <strong>Current status: {currentStatus}</strong>
                  <small>
                    Last updated:{" "}
                    {formatDate(report.updated_at || report.created_at)}
                  </small>
                </div>
              </div>
            ) : (
              history.map((entry) => (
                <div className="timeline-item" key={entry.id}>
                  <span className="timeline-dot" />
                  <div>
                    <strong>
                      {entry.previous_status
                        ? `${normalizeStatus(
                            entry.previous_status
                          )} → ${normalizeStatus(entry.new_status)}`
                        : `Submitted (${normalizeStatus(entry.new_status)})`}
                    </strong>
                    {entry.remarks && <p>{entry.remarks}</p>}
                    <small>
                      By {entry.changed_by_name || "System"} (
                      {entry.changed_by_role || "user"}) ·{" "}
                      {formatDate(entry.created_at)}
                    </small>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="detail-section">
            <h4>
              <MessageSquare size={15} /> Updates &amp; Comments (
              {comments.length})
            </h4>

            <form className="comment-form" onSubmit={handleAddComment}>
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment or update on this report..."
                maxLength={1000}
              />
              <button
                type="submit"
                className="btn-primary"
                disabled={commentSaving || !commentText.trim()}
              >
                <Send size={14} />
                {commentSaving ? "Posting..." : "Post"}
              </button>
            </form>

            {comments.length === 0 ? (
              <p className="muted-text" style={{ marginTop: 10 }}>
                No updates posted yet.
              </p>
            ) : (
              <div className="comments-list">
                {comments.map((item) => (
                  <div className="comment-item" key={item.id}>
                    <div className="comment-header">
                      <strong>
                        {item.author_name || "User"}{" "}
                        <span className="comment-role">
                          ({item.author_role || "citizen"})
                        </span>
                      </strong>
                      <small>{formatDate(item.created_at)}</small>
                    </div>
                    <p>{item.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <div className="modal-footer-left">
            {canManage && onEdit && (
              <button
                type="button"
                className="edit-button"
                onClick={() => {
                  onClose();
                  onEdit(report);
                }}
              >
                <Pencil size={14} />
                Edit Report
              </button>
            )}
            {canManage && onDelete && (
              <button
                type="button"
                className="delete-button"
                onClick={() => onDelete(report)}
              >
                <Trash2 size={14} />
                Delete Report
              </button>
            )}
            {!canManage && !isAdmin && (
              <span className="muted-text">
                Only Pending reports can be edited or deleted by citizens.
              </span>
            )}
          </div>

          <button type="button" className="btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
