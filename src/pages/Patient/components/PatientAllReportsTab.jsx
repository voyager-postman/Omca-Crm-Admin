import React, { useCallback, useEffect, useMemo, useState } from "react";
import { fetchPatientAllReports } from "../../../services/dashboardApi";

const REPORT_SOURCE_TABS = [
  { key: "all", label: "All" },
  { key: "enquiry", label: "Enquiry" },
  { key: "doctor_review", label: "Doctor Review" },
  { key: "patient", label: "Manage Patients" },
  { key: "treatment_plan", label: "Treatment Plan" },
  { key: "treatment", label: "Treatment" },
  { key: "travel", label: "Patient Travel" },
];

const formatReportDate = (val) => {
  if (!val) return "—";
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return String(val);
    return d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return String(val);
  }
};

const getFileBadge = (fileType, fileName) => {
  const ext = String(fileType || fileName?.split(".").pop() || "").toLowerCase();
  if (ext === "pdf") {
    return (
      <div
        className="d-flex align-items-center justify-content-center flex-shrink-0"
        style={{
          width: "38px",
          height: "38px",
          borderRadius: "10px",
          background: "#fef2f2",
          border: "1px solid #fecaca",
          color: "#dc2626",
        }}
      >
        <i className="fa-solid fa-file-pdf" style={{ fontSize: "17px" }} />
      </div>
    );
  }
  if (["jpg", "jpeg", "png", "gif", "webp", "bmp", "jfif", "image"].includes(ext)) {
    return (
      <div
        className="d-flex align-items-center justify-content-center flex-shrink-0"
        style={{
          width: "38px",
          height: "38px",
          borderRadius: "10px",
          background: "#eff6ff",
          border: "1px solid #bfdbfe",
          color: "#2563eb",
        }}
      >
        <i className="fa-solid fa-file-image" style={{ fontSize: "17px" }} />
      </div>
    );
  }
  return (
    <div
      className="d-flex align-items-center justify-content-center flex-shrink-0"
      style={{
        width: "38px",
        height: "38px",
        borderRadius: "10px",
        background: "#f8fafc",
        border: "1px solid #e2e8f0",
        color: "#475569",
      }}
    >
      <i className="fa-solid fa-file-lines" style={{ fontSize: "17px" }} />
    </div>
  );
};

export default function PatientAllReportsTab({ patient, patientId, isActive = true }) {
  const primaryId =
    patient?.patientId || patient?.patientNumber || patientId || "";
  const altId = patient?._id || patient?.id || "";

  const candidates = useMemo(
    () =>
      [primaryId, altId].filter(
        (v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx,
      ),
    [primaryId, altId],
  );

  const [reports, setReports] = useState([]);
  const [countsBySource, setCountsBySource] = useState(null);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 50,
    total: 0,
    totalPages: 1,
  });
  const [sourceFilter, setSourceFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);

  const loadReports = useCallback(
    async ({ source = "all", search = "", page = 1 } = {}) => {
      if (candidates.length === 0) return;
      setLoading(true);
      try {
        let res = null;
        for (const cId of candidates) {
          try {
            res = await fetchPatientAllReports(cId, {
              source,
              search,
              page,
              limit: 50,
            });
            if (res) break;
          } catch (err) {
            if (err?.response?.status === 404 && candidates.length > 1) {
              continue;
            }
            throw err;
          }
        }
        if (res) {
          setReports(Array.isArray(res.data) ? res.data : []);
          if (res.countsBySource && typeof res.countsBySource === "object") {
            setCountsBySource(res.countsBySource);
          }
          if (res.pagination && typeof res.pagination === "object") {
            setPagination(res.pagination);
          }
        }
      } catch (err) {
        console.error("Failed to fetch patient all-reports:", err);
      } finally {
        setLoading(false);
      }
    },
    [candidates],
  );

  useEffect(() => {
    if (isActive && candidates.length > 0) {
      loadReports({
        source: sourceFilter,
        search: searchQuery,
        page: 1,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive, primaryId, altId]);

  const allCount =
    sourceFilter === "all" && !searchQuery.trim()
      ? Math.max(
          Number(countsBySource?.all) || 0,
          Number(pagination?.total) || 0,
          reports.length,
        )
      : countsBySource?.all ?? reports.length;

  return (
    <div className="p-2">
      {/* Header & Search */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div className="d-flex align-items-center gap-2">
          <h6 className="mb-0 fw-bold text-dark" style={{ fontSize: "15px" }}>
            All Reports
          </h6>
          {countsBySource?.all != null && (
            <span
              className="badge rounded-pill"
              style={{
                background: "#e0f2fe",
                color: "#0369a1",
                fontSize: "12px",
                fontWeight: 700,
              }}
            >
              {allCount}
            </span>
          )}
        </div>
        <div style={{ minWidth: "240px", maxWidth: "340px", flex: "1 1 240px" }}>
          <div className="position-relative">
            <i
              className="fa fa-search text-muted position-absolute"
              style={{ left: "10px", top: "50%", transform: "translateY(-50%)", fontSize: "12px" }}
            />
            <input
              type="text"
              className="form-control form-control-sm ps-4"
              style={{ borderRadius: "8px" }}
              placeholder="Search by title, file name, stage, or staff..."
              value={searchQuery}
              onChange={(e) => {
                const val = e.target.value;
                setSearchQuery(val);
                loadReports({ source: sourceFilter, search: val, page: 1 });
              }}
            />
          </div>
        </div>
      </div>

      {/* Source Filter Pills */}
      <div className="d-flex flex-wrap gap-1 mb-3">
        {REPORT_SOURCE_TABS.map((src) => {
          const cnt =
            src.key === "all" ? allCount : countsBySource?.[src.key] ?? 0;
          const active = sourceFilter === src.key;
          if (src.key !== "all" && cnt === 0 && !active) return null;
          return (
            <button
              key={src.key}
              type="button"
              className={`btn btn-sm py-1 px-3 ${
                active ? "btn-primary" : "btn-outline-secondary"
              }`}
              style={{
                fontSize: "11.5px",
                borderRadius: "999px",
                fontWeight: active ? 600 : 500,
              }}
              onClick={() => {
                setSourceFilter(src.key);
                loadReports({
                  source: src.key,
                  search: searchQuery,
                  page: 1,
                });
              }}
            >
              {src.label} ({cnt})
            </button>
          );
        })}
      </div>

      {/* Reports Card List (Zero Horizontal Scroll) */}
      {loading ? (
        <div className="text-center py-4 text-muted">
          <i className="fa fa-spinner fa-spin me-2"></i> Loading reports...
        </div>
      ) : reports.length === 0 ? (
        <div className="text-center py-4 text-muted border rounded bg-light">
          No reports found for this patient.
        </div>
      ) : (
        <div className="d-flex flex-column gap-2">
          {reports.map((item, idx) => {
            const metaLine = [item.metadata?.hospitalName, item.entityId]
              .filter(Boolean)
              .join(" • ");
            return (
              <div
                key={item.id || `${item.fileName || "rep"}-${idx}`}
                className="border rounded-3 p-3 bg-white shadow-sm d-flex flex-wrap align-items-center justify-content-between gap-3"
                style={{ borderColor: "#e2e8f0" }}
              >
                {/* Left: File Icon + Title + Truncated File Name */}
                <div
                  className="d-flex align-items-start gap-3"
                  style={{ flex: "1 1 280px", minWidth: 0 }}
                >
                  {getFileBadge(item.fileType, item.fileName)}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="d-flex align-items-center gap-2 flex-wrap">
                      <span
                        className="fw-bold text-dark"
                        style={{ fontSize: "13.5px", lineHeight: 1.3 }}
                      >
                        {item.title || item.fileName || "Report"}
                      </span>
                      {item.sourceLabel && (
                        <span
                          className="badge"
                          style={{
                            background: "#e0f2fe",
                            color: "#0369a1",
                            fontSize: "10.5px",
                            fontWeight: 600,
                          }}
                        >
                          {item.sourceLabel}
                        </span>
                      )}
                      {item.stageLabel && (
                        <span
                          className="badge bg-light text-secondary border"
                          style={{ fontSize: "10.5px", fontWeight: 500 }}
                        >
                          {item.stageLabel}
                        </span>
                      )}
                    </div>

                    {item.fileName && (
                      <div
                        className="text-muted text-truncate mt-1"
                        style={{ fontSize: "11.5px", maxWidth: "100%" }}
                        title={item.fileName}
                      >
                        {item.fileName}
                        {item.fileType
                          ? ` • ${String(item.fileType).toUpperCase()}`
                          : ""}
                      </div>
                    )}

                    <div
                      className="d-flex flex-wrap align-items-center gap-2 mt-1 text-muted"
                      style={{ fontSize: "11.5px" }}
                    >
                      {item.addedBy && (
                        <span>
                          <i className="fa fa-user-circle me-1 opacity-75" />
                          {item.addedBy}
                        </span>
                      )}
                      {item.createdAt && (
                        <span>
                          <i className="fa fa-calendar me-1 opacity-75" />
                          {formatReportDate(item.createdAt)}
                        </span>
                      )}
                      {metaLine && (
                        <span className="text-secondary">• {metaLine}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Open / Download Actions */}
                <div className="d-flex align-items-center gap-2 flex-shrink-0 ms-auto">
                  {item.fileUrl ? (
                    <>
                      <a
                        href={item.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
                        style={{
                          fontSize: "12px",
                          borderRadius: "8px",
                          padding: "5px 12px",
                          fontWeight: 600,
                        }}
                        title="Open Report"
                      >
                        <i className="fa fa-external-link" /> Open
                      </a>
                      <a
                        href={item.fileUrl}
                        download={item.fileName || true}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-sm btn-light border d-inline-flex align-items-center justify-content-center"
                        style={{
                          fontSize: "12px",
                          borderRadius: "8px",
                          padding: "5px 10px",
                          color: "#334155",
                        }}
                        title="Download Report"
                      >
                        <i className="fa fa-download" />
                      </a>
                    </>
                  ) : (
                    <span className="text-muted small">No file URL</span>
                  )}
                </div>
              </div>
            );
          })}

          {pagination.totalPages > 1 && (
            <div className="d-flex justify-content-between align-items-center mt-2 pt-2 border-top small text-muted">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </span>
              <div className="d-flex gap-1">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary py-0 px-2"
                  disabled={pagination.page <= 1 || loading}
                  onClick={() =>
                    loadReports({
                      source: sourceFilter,
                      search: searchQuery,
                      page: pagination.page - 1,
                    })
                  }
                >
                  Prev
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary py-0 px-2"
                  disabled={pagination.page >= pagination.totalPages || loading}
                  onClick={() =>
                    loadReports({
                      source: sourceFilter,
                      search: searchQuery,
                      page: pagination.page + 1,
                    })
                  }
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
