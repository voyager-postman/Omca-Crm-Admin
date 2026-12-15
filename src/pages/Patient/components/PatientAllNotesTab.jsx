import React, { useCallback, useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import { addPatientNotes, fetchPatientAllNotes } from "../../../services/dashboardApi";

const SOURCE_TABS = [
  { key: "all", label: "All" },
  { key: "lead", label: "Lead" },
  { key: "enquiry", label: "Enquiry" },
  { key: "doctor_review", label: "Doctor Review" },
  { key: "dashboard", label: "Dashboard" },
  { key: "patient", label: "Patient" },
  { key: "treatment_plan", label: "Treatment Plan" },
  { key: "treatment", label: "Treatment" },
  { key: "guest_house", label: "Guest House" },
];

const getTodayInputDate = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const formatNoteDate = (val) => {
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

export default function PatientAllNotesTab({ patient, patientId, isActive }) {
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

  const [notes, setNotes] = useState([]);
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

  const [newNote, setNewNote] = useState("");
  const [newNoteDate, setNewNoteDate] = useState(getTodayInputDate);
  const [saving, setSaving] = useState(false);

  const loadNotes = useCallback(
    async ({ source = "all", search = "", page = 1 } = {}) => {
      if (candidates.length === 0) return;
      setLoading(true);
      try {
        let res = null;
        for (const cId of candidates) {
          try {
            res = await fetchPatientAllNotes(cId, {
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
          setNotes(Array.isArray(res.data) ? res.data : []);
          if (res.countsBySource && typeof res.countsBySource === "object") {
            setCountsBySource(res.countsBySource);
          }
          if (res.pagination && typeof res.pagination === "object") {
            setPagination(res.pagination);
          }
        }
      } catch (err) {
        console.error("Failed to fetch patient all-notes:", err);
      } finally {
        setLoading(false);
      }
    },
    [candidates],
  );

  useEffect(() => {
    if (isActive && candidates.length > 0) {
      loadNotes({
        source: sourceFilter,
        search: searchQuery,
        page: 1,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive, primaryId, altId]);

  const handleAddNote = async (e) => {
    e.preventDefault();
    const trimmed = newNote.trim();
    if (!trimmed) {
      Swal.fire("Required", "Please enter a note.", "warning");
      return;
    }
    const targetId = altId || primaryId;
    if (!targetId) {
      Swal.fire("Error", "Patient ID missing — notes cannot be added.", "error");
      return;
    }

    setSaving(true);
    try {
      await addPatientNotes(targetId, {
        note: trimmed,
        date: newNoteDate || getTodayInputDate(),
        source: "patient",
      });
      setNewNote("");
      setSourceFilter("all");
      setSearchQuery("");
      await loadNotes({ source: "all", search: "", page: 1 });
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "success",
        title: "Note added",
        showConfirmButton: false,
        timer: 1800,
      });
    } catch (err) {
      Swal.fire(
        "Error",
        err?.response?.data?.message || err?.message || "Failed to add note",
        "error",
      );
    } finally {
      setSaving(false);
    }
  };

  const allCount =
    sourceFilter === "all" && !searchQuery.trim()
      ? Math.max(
          Number(countsBySource?.all) || 0,
          Number(pagination?.total) || 0,
          notes.length,
        )
      : countsBySource?.all ?? notes.length;

  return (
    <div className="p-2">
      {/* Add Note Form */}
      <form
        onSubmit={handleAddNote}
        className="card border mb-3"
        style={{ borderRadius: "10px", background: "#f8fafc" }}
      >
        <div className="card-body p-3">
          <div className="row g-2 align-items-end">
            <div className="col-md-8">
              <label className="form-label fw-semibold small mb-1">
                Add Note <span className="text-danger">*</span>
              </label>
              <textarea
                rows={2}
                className="form-control form-control-sm"
                placeholder="Write patient note..."
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                disabled={saving}
              />
            </div>
            <div className="col-md-2 col-sm-6">
              <label className="form-label fw-semibold small mb-1">
                Date <span className="text-danger">*</span>
              </label>
              <input
                type="date"
                className="form-control form-control-sm"
                value={newNoteDate}
                onChange={(e) => setNewNoteDate(e.target.value)}
                disabled={saving}
              />
            </div>
            <div className="col-md-2 col-sm-6 d-grid">
              <button
                type="submit"
                className="btn btn-sm btn-primary fw-semibold"
                disabled={saving || candidates.length === 0}
              >
                {saving ? (
                  <>
                    <i className="fa fa-spinner fa-spin me-1"></i> Saving...
                  </>
                ) : (
                  <>
                    <i className="fa fa-plus me-1"></i> Add Note
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Header & Source Filters */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
        <h6 className="mb-0 fw-bold text-dark">
          All Notes {countsBySource?.all != null ? `(${allCount})` : ""}
        </h6>
        <div style={{ minWidth: "260px", maxWidth: "360px", flex: "1 1 260px" }}>
          <input
            type="text"
            className="form-control form-control-sm"
            placeholder="Search notes, staff, or stage..."
            value={searchQuery}
            onChange={(e) => {
              const val = e.target.value;
              setSearchQuery(val);
              loadNotes({ source: sourceFilter, search: val, page: 1 });
            }}
          />
        </div>
      </div>

      {/* Source Filter Pills */}
      <div className="d-flex flex-wrap gap-1 mb-3">
        {SOURCE_TABS.map((src) => {
          const cnt =
            src.key === "all" ? allCount : countsBySource?.[src.key] ?? 0;
          const active = sourceFilter === src.key;
          if (src.key !== "all" && cnt === 0 && !active) return null;
          return (
            <button
              key={src.key}
              type="button"
              className={`btn btn-sm py-1 px-2 ${
                active ? "btn-primary" : "btn-outline-secondary"
              }`}
              style={{ fontSize: "11.5px", borderRadius: "14px" }}
              onClick={() => {
                setSourceFilter(src.key);
                loadNotes({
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

      {/* Notes List */}
      {loading ? (
        <div className="text-center py-4 text-muted">
          <i className="fa fa-spinner fa-spin me-2"></i> Loading notes...
        </div>
      ) : notes.length === 0 ? (
        <div className="text-center py-4 text-muted border rounded bg-light">
          No notes found for this patient.
        </div>
      ) : (
        <div className="d-flex flex-column gap-2">
          {notes.map((item, idx) => (
            <div
              key={item.id || item._id || `${item.createdAt || item.date}-${idx}`}
              className="border rounded p-3 bg-white shadow-sm"
              style={{ borderLeft: "3px solid #0284c7" }}
            >
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-1">
                <div className="d-flex align-items-center gap-2 flex-wrap">
                  <strong style={{ fontSize: "13.5px", color: "#0f172a" }}>
                    {item.stageLabel || item.sourceLabel || `Note-${idx + 1}`}
                  </strong>
                  {item.sourceLabel && (
                    <span
                      className="badge bg-info-subtle text-info-emphasis border"
                      style={{ fontSize: "10.5px" }}
                    >
                      {item.sourceLabel}
                    </span>
                  )}
                </div>
                <span className="text-muted" style={{ fontSize: "12px" }}>
                  {formatNoteDate(item.createdAt || item.date)}
                  {item.addedBy ? ` | ${item.addedBy}` : ""}
                </span>
              </div>
              <p
                className="mb-0 text-secondary"
                style={{ fontSize: "13px", whiteSpace: "pre-wrap" }}
              >
                {item.note || "—"}
              </p>
            </div>
          ))}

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
                    loadNotes({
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
                    loadNotes({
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
