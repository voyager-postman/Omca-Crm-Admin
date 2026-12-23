import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Swal from "sweetalert2";
import { toast } from "react-toastify";
import {
  approveCrmDoctor,
  fetchCrmDoctorDetail,
  fetchCrmDoctors,
  updateCrmDoctorStatus,
} from "../../services/doctorsApi";
import { hasDoctorsPermission } from "../../utils/sosPermissions";

const STATUS_BADGE_MAP = {
  "1": { label: "Active", bg: "#dcfce7", color: "#15803d", border: "#bbf7d0" },
  "0": {
    label: "Pending Approval",
    bg: "#fef3c7",
    color: "#b45309",
    border: "#fde68a",
  },
  "3": { label: "Inactive", bg: "#fee2e2", color: "#b91c1c", border: "#fecaca" },
};

const getDoctorStatusBadge = (status, statusLabel) => {
  const key = String(status ?? "");
  const mapped = STATUS_BADGE_MAP[key];
  if (mapped) {
    return { ...mapped, label: statusLabel || mapped.label };
  }
  return {
    label: statusLabel || "Unknown",
    bg: "#f1f5f9",
    color: "#334155",
    border: "#e2e8f0",
  };
};

const getDoctorName = (doc) => doc?.doc_name || doc?.name || "—";
const getDoctorEmail = (doc) => doc?.doc_email || doc?.email || "—";
const getDoctorPhone = (doc) => {
  const rawCode = doc?.doc_phone_code ? String(doc.doc_phone_code).trim() : "";
  const code = rawCode ? `+${rawCode.replace(/^\++/, "")}` : "";
  const num = String(doc?.doc_number || doc?.phone || "").trim();
  if (code && num) {
    if (num.startsWith("+")) return `+${num.replace(/^\++/, "")}`;
    return `${code} ${num}`;
  }
  return num ? (num.startsWith("+") ? `+${num.replace(/^\++/, "")}` : num) : code || "—";
};

const getInitials = (name = "Dr") =>
  String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "DR";

const renderSpecialities = (specialities) => {
  if (!specialities) return [];
  if (Array.isArray(specialities)) {
    return specialities
      .map((s) => (typeof s === "object" && s !== null ? s.name || s.title || s.speciality : s))
      .filter(Boolean);
  }
  return String(specialities)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
};

export default function Doctors() {
  const navigate = useNavigate();
  const canAccessDoctors = hasDoctorsPermission();

  useEffect(() => {
    if (!canAccessDoctors) {
      navigate("/Admin/no-permission", { replace: true });
    }
  }, [canAccessDoctors, navigate]);

  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [countsByStatus, setCountsByStatus] = useState({
    all: 0,
    pending: 0,
    active: 0,
    inactive: 0,
    omca_certified: 0,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    per_page: 20,
    total: 0,
    last_page: 1,
  });

  const [filters, setFilters] = useState({
    status: "all",
    search: "",
    is_omca_doctor: "",
    hosp_id: "",
    page: 1,
    per_page: 20,
  });

  const [actionId, setActionId] = useState(null);

  // Detail modal state
  const [detailModal, setDetailModal] = useState({
    open: false,
    loading: false,
    doctor: null,
  });

  const loadDoctors = useCallback(async (activeFilters) => {
    setLoading(true);
    try {
      const res = await fetchCrmDoctors(activeFilters);
      const rows = Array.isArray(res?.data) ? res.data : [];
      setDoctors(rows);
      if (res?.counts_by_status) {
        setCountsByStatus((prev) => ({ ...prev, ...res.counts_by_status }));
      }
      const pg = res?.pagination || {};
      setPagination({
        page: Number(pg.current_page || pg.page || activeFilters.page || 1),
        per_page: Number(pg.per_page || activeFilters.per_page || 20),
        total: Number(pg.total ?? rows.length),
        last_page: Number(pg.last_page || pg.total_pages || 1),
      });
    } catch (err) {
      toast.error(
        err?.response?.data?.message || err?.message || "Failed to load doctors",
      );
      setDoctors([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadDoctors(filters);
    }, 250);
    return () => clearTimeout(timer);
  }, [filters, loadDoctors]);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({
      ...prev,
      [key]: value,
      page: key === "page" ? value : 1,
    }));
  };

  const resetFilters = () => {
    setFilters({
      status: "all",
      search: "",
      is_omca_doctor: "",
      hosp_id: "",
      page: 1,
      per_page: 20,
    });
  };

  const openDoctorDetail = async (doc) => {
    const id = doc?.id || doc?._id;
    if (!id) return;
    setDetailModal({ open: true, loading: true, doctor: doc });
    try {
      const res = await fetchCrmDoctorDetail(id);
      const fullDoc = res?.data || res;
      setDetailModal({ open: true, loading: false, doctor: fullDoc });
    } catch (err) {
      setDetailModal((prev) => ({ ...prev, loading: false }));
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to load doctor details",
      );
    }
  };

  const handleApproveDoctor = async (doc) => {
    const id = doc?.id || doc?._id;
    if (!id || actionId) return;
    const confirm = await Swal.fire({
      title: `Approve ${getDoctorName(doc)}?`,
      text: "This will activate the doctor account (Status -> Active).",
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#16a34a",
      confirmButtonText: "Yes, Approve",
    });
    if (!confirm.isConfirmed) return;

    setActionId(id);
    try {
      const res = await approveCrmDoctor(id);
      toast.success(res?.message || "Doctor approved successfully");
      loadDoctors(filters);
      if (detailModal.open && (detailModal.doctor?.id || detailModal.doctor?._id) === id) {
        openDoctorDetail(doc);
      }
    } catch (err) {
      toast.error(
        err?.response?.data?.message || err?.message || "Failed to approve doctor",
      );
    } finally {
      setActionId(null);
    }
  };

  const handleToggleStatus = async (doc) => {
    const id = doc?.id || doc?._id;
    if (!id || actionId) return;
    const isActive = Number(doc.status) === 1;
    setActionId(id);
    try {
      const res = await updateCrmDoctorStatus(id);
      toast.success(
        res?.message ||
          (isActive ? "Doctor marked Inactive" : "Doctor marked Active"),
      );
      loadDoctors(filters);
      if (detailModal.open && (detailModal.doctor?.id || detailModal.doctor?._id) === id) {
        openDoctorDetail(doc);
      }
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to update doctor status",
      );
    } finally {
      setActionId(null);
    }
  };

  return (
    <div className="page-wrapper">
      <div className="content container-fluid">
        {/* Header */}
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h4 className="mb-0 fw-bold" style={{ color: "#0f172a" }}>
              Doctors
            </h4>
            <div className="small text-muted">
              Manage CRM doctors, approvals, active/inactive status, and profiles
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => loadDoctors(filters)}
            disabled={loading}
          >
            <i
              className={`fa fa-refresh me-1 ${loading ? "fa-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </button>
        </div>

        {/* KPI Cards */}
        <div className="row g-3 mb-3">
          {[
            {
              label: "TOTAL DOCTORS",
              value: countsByStatus.all ?? 0,
              gradient: "linear-gradient(135deg, #0284c7 0%, #0ea5e9 100%)",
            },
            {
              label: "ACTIVE / APPROVED",
              value: countsByStatus.active ?? 0,
              gradient: "linear-gradient(135deg, #15803d 0%, #22c55e 100%)",
            },
            {
              label: "PENDING APPROVAL",
              value: countsByStatus.pending ?? 0,
              gradient: "linear-gradient(135deg, #d97706 0%, #f59e0b 100%)",
            },
            {
              label: "INACTIVE",
              value: countsByStatus.inactive ?? 0,
              gradient: "linear-gradient(135deg, #be123c 0%, #f43f5e 100%)",
            },
            {
              label: "OMCA CERTIFIED",
              value: countsByStatus.omca_certified ?? 0,
              gradient: "linear-gradient(135deg, #6d28d9 0%, #8b5cf6 100%)",
            },
          ].map((kpi) => (
            <div key={kpi.label} className="col-xl col-lg-4 col-md-4 col-sm-6 col-12">
              <div
                className="h-100 d-flex flex-column justify-content-between"
                style={{
                  background: kpi.gradient,
                  borderRadius: "12px",
                  padding: "14px 16px",
                  color: "#ffffff",
                }}
              >
                <div className="small fw-semibold opacity-75" style={{ fontSize: "11px" }}>
                  {kpi.label}
                </div>
                <div className="fs-4 fw-bold mt-1">{kpi.value}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Status Quick Tabs */}
        <div className="d-flex flex-wrap gap-2 mb-3">
          {[
            { value: "all", label: "All", count: countsByStatus.all ?? 0 },
            { value: "0", label: "Pending Approval", count: countsByStatus.pending ?? 0 },
            { value: "1", label: "Active", count: countsByStatus.active ?? 0 },
            { value: "3", label: "Inactive", count: countsByStatus.inactive ?? 0 },
          ].map((tab) => {
            const active = String(filters.status) === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                className={`btn btn-sm ${active ? "btn-primary" : "btn-outline-secondary"}`}
                onClick={() => updateFilter("status", tab.value)}
              >
                {tab.label}{" "}
                <span
                  className={`badge ms-1 ${
                    active ? "bg-white text-primary" : "bg-light text-dark border"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Filters */}
        <div className="card border-0 shadow-sm mb-3">
          <div className="card-body py-2 px-3">
            <div className="row g-2 align-items-end">
              <div className="col-md-5 col-sm-6">
                <label className="form-label small fw-semibold mb-1">Search</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Name, email, phone, designation, qualification..."
                  value={filters.search}
                  onChange={(e) => updateFilter("search", e.target.value)}
                />
              </div>
              <div className="col-md-3 col-sm-6">
                <label className="form-label small fw-semibold mb-1">
                  OMCA Certified
                </label>
                <select
                  className="form-select form-select-sm"
                  value={filters.is_omca_doctor}
                  onChange={(e) => updateFilter("is_omca_doctor", e.target.value)}
                >
                  <option value="">All Doctors</option>
                  <option value="1">OMCA Certified Only</option>
                  <option value="0">Non-OMCA Only</option>
                </select>
              </div>
              <div className="col-md-2 col-sm-6">
                <label className="form-label small fw-semibold mb-1">Per Page</label>
                <select
                  className="form-select form-select-sm"
                  value={filters.per_page}
                  onChange={(e) => updateFilter("per_page", Number(e.target.value))}
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
              <div className="col-md-2 col-sm-6 d-flex gap-2">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary w-100"
                  onClick={resetFilters}
                >
                  Reset
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="card border-0 shadow-sm">
          <div className="card-body p-0">
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0" style={{ fontSize: "13px" }}>
                <thead className="table-light">
                  <tr>
                    <th
                      className="ps-3 py-2 text-uppercase small text-muted fw-bold"
                      style={{ fontSize: "11px", width: "260px", maxWidth: "260px" }}
                    >
                      Doctor
                    </th>
                    <th className="py-2 text-uppercase small text-muted fw-bold" style={{ fontSize: "11px" }}>
                      Hospital &amp; Consultation
                    </th>
                    <th className="py-2 text-uppercase small text-muted fw-bold" style={{ fontSize: "11px" }}>
                      Contact
                    </th>
                    <th className="py-2 text-uppercase small text-muted fw-bold" style={{ fontSize: "11px" }}>
                      OMCA
                    </th>
                    <th className="py-2 text-uppercase small text-muted fw-bold" style={{ fontSize: "11px" }}>
                      Status
                    </th>
                    <th className="pe-3 py-2 text-end text-uppercase small text-muted fw-bold" style={{ fontSize: "11px" }}>
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="text-center py-5 text-muted">
                        <CircularProgress size={24} className="me-2" />
                        Loading doctors...
                      </td>
                    </tr>
                  ) : doctors.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-5 text-muted">
                        No doctors found matching your filters.
                      </td>
                    </tr>
                  ) : (
                    doctors.map((doc) => {
                      const docId = doc.id || doc._id;
                      const docName = getDoctorName(doc);
                      const docEmail = getDoctorEmail(doc);
                      const docPhone = getDoctorPhone(doc);
                      const badge = getDoctorStatusBadge(doc.status, doc.status_label);
                      const specs = renderSpecialities(doc.specialities);
                      const isPending = Number(doc.status) === 0;
                      const isActive = Number(doc.status) === 1;
                      const busy = actionId === docId;

                      const docSub = [
                        doc.designation,
                        doc.qualification,
                        doc.experience ? `${doc.experience} yrs` : null,
                      ]
                        .filter(Boolean)
                        .join(" • ");

                      return (
                        <tr key={docId}>
                          <td className="ps-3 py-2" style={{ width: "260px", maxWidth: "260px" }}>
                            <div className="d-flex align-items-center gap-2" style={{ minWidth: 0 }}>
                              {doc.doc_image_url ? (
                                <img
                                  src={doc.doc_image_url}
                                  alt={docName}
                                  style={{
                                    width: "38px",
                                    height: "38px",
                                    borderRadius: "50%",
                                    objectFit: "cover",
                                    border: "1px solid #e2e8f0",
                                    flexShrink: 0,
                                  }}
                                />
                              ) : (
                                <div
                                  style={{
                                    width: "38px",
                                    height: "38px",
                                    borderRadius: "50%",
                                    backgroundColor: "#e0f2fe",
                                    color: "#0369a1",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    fontWeight: 700,
                                    fontSize: "13px",
                                    flexShrink: 0,
                                  }}
                                >
                                  {getInitials(docName)}
                                </div>
                              )}
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div
                                  className="fw-semibold text-dark text-truncate"
                                  title={docName}
                                >
                                  {docName}
                                </div>
                                {docSub ? (
                                  <div
                                    className="small text-muted"
                                    title={docSub}
                                    style={{
                                      display: "-webkit-box",
                                      WebkitLineClamp: 2,
                                      WebkitBoxOrient: "vertical",
                                      overflow: "hidden",
                                      whiteSpace: "normal",
                                      lineHeight: "1.3",
                                      fontSize: "11.5px",
                                    }}
                                  >
                                    {docSub}
                                  </div>
                                ) : (
                                  <div className="text-muted" style={{ fontSize: "11px" }}>
                                    ID: #{docId}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-2">
                            {doc.hospital_name && (
                              <div className="small fw-semibold text-dark mb-1">
                                {doc.hospital_name}
                              </div>
                            )}
                            <div className="d-flex flex-wrap align-items-center gap-1">
                              {doc.apt_type_label && (
                                <span
                                  className="badge bg-info-subtle text-dark border"
                                  style={{ fontSize: "10.5px", fontWeight: 600 }}
                                >
                                  {doc.apt_type_label}
                                </span>
                              )}
                              {doc.apt_fees && (
                                <span
                                  className="badge bg-light text-dark border"
                                  style={{ fontSize: "10.5px", fontWeight: 500 }}
                                >
                                  Fee: {doc.apt_fees}
                                </span>
                              )}
                              {!doc.hospital_name &&
                                !doc.apt_type_label &&
                                !doc.apt_fees &&
                                specs.length === 0 && (
                                  <span className="small text-muted">—</span>
                                )}
                            </div>
                            {specs.length > 0 && (
                              <div className="d-flex flex-wrap gap-1 mt-1">
                                {specs.slice(0, 3).map((sp, i) => (
                                  <span
                                    key={`${sp}-${i}`}
                                    className="badge bg-light text-dark border"
                                    style={{ fontSize: "10.5px", fontWeight: 500 }}
                                  >
                                    {sp}
                                  </span>
                                ))}
                                {specs.length > 3 && (
                                  <span className="small text-muted">
                                    +{specs.length - 3}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="small">
                            <div>{docEmail}</div>
                            <div className="text-muted">
                              {docPhone}
                              {doc.country ? ` · ${doc.country}` : ""}
                            </div>
                          </td>
                          <td>
                            {Number(doc.is_omca_doctor) === 1 || doc.is_omca_doctor === true ? (
                              <span className="badge bg-primary-subtle text-primary border">
                                OMCA Certified
                              </span>
                            ) : (
                              <span className="small text-muted">—</span>
                            )}
                          </td>
                          <td>
                            <span
                              className="badge border"
                              style={{
                                backgroundColor: badge.bg,
                                color: badge.color,
                                borderColor: badge.border,
                              }}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="pe-3 py-2 text-end">
                            <div className="d-inline-flex gap-1 align-items-center">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary"
                                title="View Doctor Profile"
                                onClick={() => openDoctorDetail(doc)}
                              >
                                <i className="fa fa-eye" aria-hidden="true" />
                              </button>
                              {isPending && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-success"
                                  title="Approve Doctor"
                                  disabled={busy}
                                  onClick={() => handleApproveDoctor(doc)}
                                >
                                  <i className="fa fa-check me-1" aria-hidden="true" />
                                  Approve
                                </button>
                              )}
                              {!isPending && (
                                <button
                                  type="button"
                                  className={`btn btn-sm ${
                                    isActive ? "btn-outline-danger" : "btn-outline-success"
                                  }`}
                                  title={isActive ? "Mark Inactive" : "Mark Active"}
                                  disabled={busy}
                                  onClick={() => handleToggleStatus(doc)}
                                >
                                  {busy ? (
                                    <i className="fa fa-spinner fa-spin" />
                                  ) : isActive ? (
                                    "Deactivate"
                                  ) : (
                                    "Activate"
                                  )}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {pagination.last_page > 1 && (
              <div className="d-flex justify-content-between align-items-center p-3 border-top small text-muted">
                <span>
                  Page {pagination.page} of {pagination.last_page} ({pagination.total}{" "}
                  doctors)
                </span>
                <div className="btn-group btn-group-sm">
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    disabled={pagination.page <= 1 || loading}
                    onClick={() => updateFilter("page", Math.max(1, pagination.page - 1))}
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    disabled={pagination.page >= pagination.last_page || loading}
                    onClick={() =>
                      updateFilter(
                        "page",
                        Math.min(pagination.last_page, pagination.page + 1),
                      )
                    }
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Doctor Detail Modal */}
      <Dialog
        open={detailModal.open}
        onClose={() => setDetailModal({ open: false, loading: false, doctor: null })}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle className="fw-bold border-bottom py-2 d-flex justify-content-between align-items-center">
          <span>Doctor Profile</span>
          {detailModal.doctor && (
            <span
              className="badge border"
              style={{
                backgroundColor: getDoctorStatusBadge(
                  detailModal.doctor.status,
                  detailModal.doctor.status_label,
                ).bg,
                color: getDoctorStatusBadge(
                  detailModal.doctor.status,
                  detailModal.doctor.status_label,
                ).color,
              }}
            >
              {
                getDoctorStatusBadge(
                  detailModal.doctor.status,
                  detailModal.doctor.status_label,
                ).label
              }
            </span>
          )}
        </DialogTitle>
        <DialogContent dividers>
          {detailModal.loading ? (
            <div className="text-center py-5">
              <CircularProgress size={26} />
              <div className="small text-muted mt-2">Loading doctor profile...</div>
            </div>
          ) : detailModal.doctor ? (
            (() => {
              const d = detailModal.doctor;
              const dName = getDoctorName(d);
              const dEmail = getDoctorEmail(d);
              const dPhone = getDoctorPhone(d);
              const specs = renderSpecialities(d.specialities);
              const hasCoords = d.lat && d.long;
              return (
                <div className="d-flex flex-column gap-3">
                  <div className="d-flex align-items-center gap-3">
                    {d.doc_image_url ? (
                      <img
                        src={d.doc_image_url}
                        alt={dName}
                        style={{
                          width: "68px",
                          height: "68px",
                          borderRadius: "50%",
                          objectFit: "cover",
                          border: "2px solid #e2e8f0",
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: "68px",
                          height: "68px",
                          borderRadius: "50%",
                          backgroundColor: "#e0f2fe",
                          color: "#0369a1",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontWeight: 700,
                          fontSize: "20px",
                        }}
                      >
                        {getInitials(dName)}
                      </div>
                    )}
                    <div>
                      <h5 className="mb-1 fw-bold">{dName}</h5>
                      <div className="small text-muted">
                        {[d.designation, d.qualification, d.experience ? `${d.experience} yrs exp` : null]
                          .filter(Boolean)
                          .join(" • ") || "—"}
                      </div>
                      <div className="small fw-semibold text-primary mt-1">
                        {d.hospital_name || "No Hospital Linked"}
                      </div>
                    </div>
                  </div>

                  <div className="row g-2">
                    <div className="col-md-6">
                      <div className="border rounded p-2 bg-light h-100">
                        <div className="small text-muted">Email</div>
                        <div className="small fw-semibold">{dEmail}</div>
                      </div>
                    </div>
                    <div className="col-md-6">
                      <div className="border rounded p-2 bg-light h-100">
                        <div className="small text-muted">Phone</div>
                        <div className="small fw-semibold">
                          {dPhone}
                          {d.country ? ` · ${d.country}` : ""}
                        </div>
                      </div>
                    </div>
                    {(d.apt_type_label || d.apt_fees) && (
                      <div className="col-md-6">
                        <div className="border rounded p-2 bg-light h-100">
                          <div className="small text-muted">Consultation</div>
                          <div className="small fw-semibold">
                            {[d.apt_type_label, d.apt_fees ? `Fee: ${d.apt_fees}` : null]
                              .filter(Boolean)
                              .join(" • ")}
                          </div>
                        </div>
                      </div>
                    )}
                    <div className="col-md-6">
                      <div className="border rounded p-2 bg-light h-100">
                        <div className="small text-muted">Present Working</div>
                        <div className="small fw-semibold">
                          {d.present_working || "—"}
                        </div>
                      </div>
                    </div>
                    <div className="col-md-6">
                      <div className="border rounded p-2 bg-light h-100">
                        <div className="small text-muted">Cases Managed</div>
                        <div className="small fw-semibold">{d.casemanaged ?? "—"}</div>
                      </div>
                    </div>
                    <div className="col-12">
                      <div className="border rounded p-2 bg-light">
                        <div className="small text-muted">Address</div>
                        <div className="small fw-semibold">
                          {d.address || "—"}{" "}
                          {hasCoords && (
                            <a
                              href={`https://www.google.com/maps?q=${d.lat},${d.long}`}
                              target="_blank"
                              rel="noreferrer"
                              className="ms-2 text-primary"
                            >
                              <i className="fa fa-map-marker me-1" />
                              View on Map
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {specs.length > 0 && (
                    <div>
                      <div className="small fw-semibold text-muted mb-1">
                        Specialities
                      </div>
                      <div className="d-flex flex-wrap gap-1">
                        {specs.map((sp, i) => (
                          <span key={`${sp}-${i}`} className="badge bg-light text-dark border">
                            {sp}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {d.about && (
                    <div>
                      <div className="small fw-semibold text-muted mb-1">About</div>
                      <div className="small border rounded p-2 bg-light">{d.about}</div>
                    </div>
                  )}

                  {d.terms && (
                    <div>
                      <div className="small fw-semibold text-muted mb-1">Terms</div>
                      <div className="small border rounded p-2 bg-light">{d.terms}</div>
                    </div>
                  )}

                  {d.doctor_details_file_url && (
                    <div>
                      <a
                        href={d.doctor_details_file_url}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-sm btn-outline-primary"
                      >
                        <i className="fa fa-file-pdf-o me-1" />
                        View Doctor Details Document
                      </a>
                    </div>
                  )}
                </div>
              );
            })()
          ) : null}
        </DialogContent>
        <DialogActions className="border-top px-3 py-2">
          {detailModal.doctor && Number(detailModal.doctor.status) === 0 && (
            <Button
              size="small"
              variant="contained"
              color="success"
              disabled={actionId === (detailModal.doctor.id || detailModal.doctor._id)}
              onClick={() => handleApproveDoctor(detailModal.doctor)}
            >
              Approve Doctor
            </Button>
          )}
          {detailModal.doctor && Number(detailModal.doctor.status) !== 0 && (
            <Button
              size="small"
              variant="outlined"
              color={Number(detailModal.doctor.status) === 1 ? "error" : "success"}
              disabled={actionId === (detailModal.doctor.id || detailModal.doctor._id)}
              onClick={() => handleToggleStatus(detailModal.doctor)}
            >
              {Number(detailModal.doctor.status) === 1 ? "Deactivate" : "Activate"}
            </Button>
          )}
          <Button
            size="small"
            onClick={() =>
              setDetailModal({ open: false, loading: false, doctor: null })
            }
          >
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
