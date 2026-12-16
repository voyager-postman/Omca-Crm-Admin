import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Pagination, CircularProgress } from "@mui/material";
import { baseurl } from "../../Basurl/Baseurl";

const formatDate = (val) => {
  if (!val) return "—";
  try {
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    return d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return String(val);
  }
};

export default function StaffAssignedPatientsModal({ staffRow, onClose }) {
  const navigate = useNavigate();
  const staffId = staffRow?._id || staffRow?.id || "";

  const [staffInfo, setStaffInfo] = useState(staffRow || null);
  const [patients, setPatients] = useState([]);
  const [pagination, setPagination] = useState({
    totalRecords: 0,
    currentPage: 1,
    totalPages: 1,
    perPage: 25,
  });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [assignedRole, setAssignedRole] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadAssignedPatients = useCallback(async () => {
    if (!staffId) return;
    setLoading(true);
    setError("");
    try {
      const token = localStorage.getItem("token");
      const params = {
        page,
        limit: 25,
      };
      if (search.trim()) params.search = search.trim();
      if (assignedRole) params.assignedRole = assignedRole;

      const res = await axios.get(
        `${baseurl}user/staff_assigned_patients/${encodeURIComponent(staffId)}`,
        {
          params,
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        },
      );

      if (res.data?.staff) {
        setStaffInfo(res.data.staff);
      }
      setPatients(Array.isArray(res.data?.patients) ? res.data.patients : []);
      if (res.data?.pagination) {
        setPagination({
          totalRecords: res.data.pagination.totalRecords ?? 0,
          currentPage: res.data.pagination.currentPage ?? page,
          totalPages: Math.max(1, res.data.pagination.totalPages ?? 1),
          perPage: res.data.pagination.perPage ?? 25,
        });
      }
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to fetch assigned patients",
      );
      setPatients([]);
    } finally {
      setLoading(false);
    }
  }, [staffId, page, search, assignedRole]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadAssignedPatients();
    }, 200);
    return () => clearTimeout(t);
  }, [loadAssignedPatients]);

  if (!staffRow) return null;

  const openPatientDetail = (pt) => {
    navigate("/Admin/Patient-Detail", {
      state: {
        patientId: pt.patientId || pt._id,
        patientNumber: pt.patientNumber,
        id: pt._id,
        createdAt: pt.createdAt,
      },
    });
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.55)",
        zIndex: 1300,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
      onClick={onClose}
      role="presentation"
    >
      <div
        className="bg-white rounded-3 shadow-lg d-flex flex-column"
        style={{
          width: "100%",
          maxWidth: "1040px",
          maxHeight: "88vh",
          overflow: "hidden",
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div
          className="d-flex flex-wrap align-items-center justify-content-between gap-2 px-4 py-3 border-bottom"
          style={{ background: "#f8fafc" }}
        >
          <div>
            <div className="d-flex align-items-center gap-2 flex-wrap">
              <h5 className="mb-0 fw-bold text-dark" style={{ fontSize: "16px" }}>
                Assigned Patients — {staffInfo?.name || "Staff"}
              </h5>
              {staffInfo?.role && (
                <span className="badge bg-primary">{staffInfo.role}</span>
              )}
              <span className="badge bg-info-subtle text-info-emphasis border">
                {pagination.totalRecords} Patients
              </span>
            </div>
            <div className="text-muted small mt-1">
              {[
                staffInfo?.email,
                staffInfo?.phone_no
                  ? `${staffInfo?.phoneCode || ""} ${staffInfo.phone_no}`.trim()
                  : "",
              ]
                .filter(Boolean)
                .join(" • ")}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={onClose}
            aria-label="Close"
          >
            <i className="fa fa-times" />
          </button>
        </div>

        {/* Filters */}
        <div className="px-4 py-3 border-bottom bg-white">
          <div className="row g-2 align-items-center">
            <div className="col-md-6">
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="Search by patient name, ID, email, or phone..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="col-md-4">
              <select
                className="form-select form-select-sm"
                value={assignedRole}
                onChange={(e) => {
                  setAssignedRole(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Assigned Roles</option>
                <option value="Coordinator">Coordinator</option>
                <option value="Manager">Manager</option>
                <option value="Supervisor">Supervisor</option>
                <option value="Doctor">Doctor</option>
                <option value="Nurse">Nurse</option>
                <option value="Physiotherapist">Physiotherapist</option>
              </select>
            </div>
            <div className="col-md-2 d-grid">
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={() => {
                  setSearch("");
                  setAssignedRole("");
                  setPage(1);
                }}
              >
                Reset
              </button>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-3 overflow-auto" style={{ flex: 1 }}>
          {loading ? (
            <div className="text-center py-5">
              <CircularProgress size={28} />
              <div className="text-muted small mt-2">Loading assigned patients...</div>
            </div>
          ) : error ? (
            <div className="alert alert-danger mb-0">{error}</div>
          ) : patients.length === 0 ? (
            <div className="text-center py-5 text-muted">
              No patients assigned to this staff member.
            </div>
          ) : (
            <div className="table-responsive border rounded">
              <table className="table table-hover table-sm align-middle mb-0" style={{ fontSize: "12.5px" }}>
                <thead className="table-light">
                  <tr>
                    <th>#</th>
                    <th>Patient</th>
                    <th>Contact</th>
                    <th>Status / Stage</th>
                    <th>Assigned Roles</th>
                    <th>Last Activity</th>
                    <th className="text-end">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {patients.map((pt, idx) => (
                    <tr key={pt._id || pt.patientId || idx}>
                      <td className="text-muted">
                        {(page - 1) * pagination.perPage + idx + 1}
                      </td>
                      <td>
                        <div
                          className="fw-bold"
                          style={{ color: "#0284c7", cursor: "pointer" }}
                          onClick={() => openPatientDetail(pt)}
                        >
                          {pt.patient_name || "—"}
                        </div>
                        <div className="text-muted" style={{ fontSize: "11px" }}>
                          {[pt.patientNumber || pt.patientId, pt.country, pt.town]
                            .filter(Boolean)
                            .join(" • ")}
                        </div>
                      </td>
                      <td>
                        <div>
                          {pt.emergency_contact_no
                            ? `${pt.phoneCode || ""} ${pt.emergency_contact_no}`.trim()
                            : "—"}
                        </div>
                        {pt.email && (
                          <div className="text-muted" style={{ fontSize: "11px" }}>
                            {pt.email}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className="badge bg-light text-dark border me-1">
                          {pt.p_status || pt.patient_status || "—"}
                        </span>
                        {pt.currentStage && (
                          <div className="text-muted mt-1" style={{ fontSize: "11px" }}>
                            {pt.currentStage}
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="d-flex flex-wrap gap-1">
                          {Array.isArray(pt.assignedRoles) && pt.assignedRoles.length > 0 ? (
                            pt.assignedRoles.map((r, rIdx) => (
                              <span
                                key={rIdx}
                                className="badge bg-primary-subtle text-primary-emphasis border"
                                style={{ fontSize: "10.5px" }}
                              >
                                {r}
                              </span>
                            ))
                          ) : (
                            "—"
                          )}
                        </div>
                      </td>
                      <td className="text-muted">
                        {formatDate(pt.lastActivityAt || pt.createdAt)}
                      </td>
                      <td className="text-end">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary py-0 px-2"
                          style={{ fontSize: "11.5px" }}
                          onClick={() => openPatientDetail(pt)}
                        >
                          <i className="fa fa-eye me-1" /> View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer Pagination */}
        {pagination.totalPages > 1 && (
          <div className="d-flex justify-content-between align-items-center px-4 py-2 border-top bg-light">
            <span className="small text-muted">
              Page {pagination.currentPage} of {pagination.totalPages} ({pagination.totalRecords} total)
            </span>
            <Pagination
              count={pagination.totalPages}
              page={page}
              onChange={(_, val) => setPage(val)}
              size="small"
              color="primary"
            />
          </div>
        )}
      </div>
    </div>
  );
}
