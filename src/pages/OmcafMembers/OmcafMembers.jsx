import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
} from "@mui/material";
import {
  OMCAF_WORKFLOW_STATUSES,
  OMCAF_CONTRIBUTION_METHODS,
  OMCAF_CONTRIBUTION_FREQUENCIES,
  OMCAF_KYC_OPTIONS,
  fetchOmcafDashboard,
  fetchOmcafApplications,
  fetchOmcafApplicationDetail,
  verifyOmcafKyc,
  approveOmcafApplication,
  updateOmcafWorkflowStatus,
  recordOmcafPayment,
  fetchOmcafPackages,
  verifyOmcafQrToken,
} from "../../services/omcafApi";
import "./OmcafMembers.css";

const formatLabel = (val) =>
  String(val || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

const formatAmount = (val) => {
  const num = Number(val);
  if (Number.isNaN(num)) return val || "0";
  return num.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
};

const formatDate = (val) => {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getStatusStyle = (status) => {
  const s = String(status || "").toLowerCase();
  switch (s) {
    case "active":
    case "payment_confirmed":
    case "kyc_verified":
    case "yes":
    case "approved":
      return { color: "#15803d", background: "#dcfce7", borderColor: "#bbf7d0" };
    case "rejected":
    case "suspended":
    case "overdue":
    case "expired":
    case "no":
      return { color: "#b91c1c", background: "#fee2e2", borderColor: "#fecaca" };
    case "foundation_approval":
    case "pending_verification":
    case "pending_payment":
    case "pending_renewal":
    case "pending":
      return { color: "#b45309", background: "#fef3c7", borderColor: "#fde68a" };
    default:
      return { color: "#1d4ed8", background: "#eff6ff", borderColor: "#bfdbfe" };
  }
};

const getInitials = (name) =>
  String(name || "M")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "M";

const todayYmd = () => new Date().toISOString().slice(0, 10);

const getDefaultOfficerName = () =>
  localStorage.getItem("name") ||
  localStorage.getItem("username") ||
  localStorage.getItem("Role") ||
  "CRM Officer";

export default function OmcafMembers() {
  // Dashboard state
  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);

  // List & Filters state
  const [applications, setApplications] = useState([]);
  const [listLoading, setListLoading] = useState(false);
  const [countsByStatus, setCountsByStatus] = useState({});
  const [allowedStatuses, setAllowedStatuses] = useState(OMCAF_WORKFLOW_STATUSES);
  const [packagesList, setPackagesList] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    per_page: 20,
    total: 0,
    last_page: 1,
  });

  const [filters, setFilters] = useState({
    search: "",
    workflow_status: "all",
    package_id: "all",
    contribution_frequency: "",
    contribution_method: "",
    kyc_verified: "",
    date_from: "",
    date_to: "",
    per_page: 20,
    page: 1,
  });

  // Detail modal state
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [detailTab, setDetailTab] = useState("overview");
  const [actionSubmitting, setActionSubmitting] = useState(false);

  // Action form states inside detail modal
  const [kycForm, setKycForm] = useState({
    kyc_verified: "yes",
    officer_name: getDefaultOfficerName(),
    crm_notes: "",
  });
  const [approveForm, setApproveForm] = useState({
    decision: "approved",
    officer_name: getDefaultOfficerName(),
    officer_signature: getDefaultOfficerName(),
    effective_date: todayYmd(),
  });
  const [statusForm, setStatusForm] = useState({
    workflow_status: "active",
    crm_notes: "",
  });
  const [paymentForm, setPaymentForm] = useState({
    amount: "",
    gateway: "bank_transfer",
    payment_reference: "",
    months_credited: 1,
    paid_at: todayYmd(),
    notes: "",
  });

  // Packages modal
  const [packagesModalOpen, setPackagesModalOpen] = useState(false);
  const [packagesData, setPackagesData] = useState([]);
  const [packagesLoading, setPackagesLoading] = useState(false);

  // QR Verify modal
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrTokenInput, setQrTokenInput] = useState("");
  const [qrLoading, setQrLoading] = useState(false);
  const [qrResult, setQrResult] = useState(null);

  const loadDashboard = useCallback(async () => {
    setDashboardLoading(true);
    try {
      const res = await fetchOmcafDashboard();
      const payload = res?.data && !res?.stats ? res.data : res;
      setDashboard(payload || null);
      if (payload?.counts_by_status) {
        setCountsByStatus((prev) => ({ ...payload.counts_by_status, ...prev }));
      }
      if (Array.isArray(payload?.packages) && payload.packages.length > 0) {
        setPackagesList((prev) => (prev.length ? prev : payload.packages));
      }
    } catch (err) {
      console.error("OMCAF dashboard error:", err);
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  const loadApplications = useCallback(async (activeFilters) => {
    setListLoading(true);
    try {
      const res = await fetchOmcafApplications(activeFilters);
      const rows = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.applications)
          ? res.applications
          : [];
      setApplications(rows);
      if (res?.counts_by_status) setCountsByStatus(res.counts_by_status);
      if (Array.isArray(res?.allowed_statuses) && res.allowed_statuses.length) {
        setAllowedStatuses(res.allowed_statuses);
      }
      if (Array.isArray(res?.packages_list) && res.packages_list.length) {
        setPackagesList(res.packages_list);
      }
      const pg = res?.pagination || {};
      setPagination({
        page: Number(pg.current_page || pg.page || activeFilters.page || 1),
        per_page: Number(pg.per_page || activeFilters.per_page || 20),
        total: Number(pg.total ?? rows.length),
        last_page: Number(pg.last_page || pg.total_pages || 1),
      });
    } catch (err) {
      console.error("OMCAF applications error:", err);
      toast.error(err?.response?.data?.message || "Failed to load OMCAF members");
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadApplications(filters);
    }, 250);
    return () => clearTimeout(timer);
  }, [filters, loadApplications]);

  const refreshAll = () => {
    loadDashboard();
    loadApplications(filters);
  };

  const getIdentifier = (item) =>
    item?.application_no || item?.membership_id || item?.id || item?._id;

  const openMemberDetail = async (item, initialTab = "overview") => {
    const identifier = getIdentifier(item);
    if (!identifier) return;
    setDetailOpen(true);
    setDetailTab(initialTab);
    setDetailLoading(true);
    try {
      const res = await fetchOmcafApplicationDetail(identifier);
      const member = res?.data && typeof res.data === "object" ? res.data : res;
      setDetailData(member);
      setKycForm({
        kyc_verified: member?.kyc_verified === "no" ? "no" : "yes",
        officer_name: getDefaultOfficerName(),
        crm_notes: member?.crm_notes || "",
      });
      setApproveForm({
        decision: "approved",
        officer_name: getDefaultOfficerName(),
        officer_signature: getDefaultOfficerName(),
        effective_date: todayYmd(),
      });
      setStatusForm({
        workflow_status: member?.workflow_status || "active",
        crm_notes: member?.crm_notes || "",
      });
      setPaymentForm({
        amount:
          member?.contribution_amount ||
          member?.package?.monthly_amount ||
          member?.package?.annual_amount ||
          "",
        gateway: member?.contribution_method || "bank_transfer",
        payment_reference: "",
        months_credited: member?.contribution_frequency === "annual" ? 12 : 1,
        paid_at: todayYmd(),
        notes: "",
      });
      if (Array.isArray(member?.allowed_statuses) && member.allowed_statuses.length) {
        setAllowedStatuses(member.allowed_statuses);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to load member details");
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleVerifyKycSubmit = async (e) => {
    e.preventDefault();
    const id = getIdentifier(detailData);
    if (!id) return;
    setActionSubmitting(true);
    try {
      const res = await verifyOmcafKyc(id, kycForm);
      toast.success(res?.message || "KYC verification updated");
      await openMemberDetail(detailData, "overview");
      refreshAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to verify KYC");
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleApproveSubmit = async (e) => {
    e.preventDefault();
    const id = getIdentifier(detailData);
    if (!id) return;
    setActionSubmitting(true);
    try {
      const res = await approveOmcafApplication(id, approveForm);
      toast.success(
        res?.message ||
          `Application ${approveForm.decision === "approved" ? "approved" : "rejected"}`,
      );
      await openMemberDetail(detailData, "overview");
      refreshAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to submit approval decision");
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleUpdateStatusSubmit = async (e) => {
    e.preventDefault();
    const id = getIdentifier(detailData);
    if (!id) return;
    setActionSubmitting(true);
    try {
      const res = await updateOmcafWorkflowStatus(id, statusForm);
      toast.success(res?.message || "Workflow status updated");
      await openMemberDetail(detailData, "overview");
      refreshAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update workflow status");
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleRecordPaymentSubmit = async (e) => {
    e.preventDefault();
    const id = getIdentifier(detailData);
    if (!id) return;
    setActionSubmitting(true);
    try {
      const res = await recordOmcafPayment(id, {
        ...paymentForm,
        amount: Number(paymentForm.amount),
        months_credited: Number(paymentForm.months_credited || 1),
      });
      toast.success(res?.message || "Payment recorded successfully");
      await openMemberDetail(detailData, "payments");
      refreshAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to record payment");
    } finally {
      setActionSubmitting(false);
    }
  };

  const openPackagesModal = async () => {
    setPackagesModalOpen(true);
    setPackagesLoading(true);
    try {
      const res = await fetchOmcafPackages();
      const list = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.packages)
          ? res.packages
          : Array.isArray(res)
            ? res
            : [];
      setPackagesData(list);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to load packages");
    } finally {
      setPackagesLoading(false);
    }
  };

  const handleQrVerify = async (e) => {
    e?.preventDefault?.();
    const raw = qrTokenInput.trim();
    if (!raw) {
      toast.warning("Enter a QR token or verification URL");
      return;
    }
    const token = raw.includes("/verify/") ? raw.split("/verify/").pop().split(/[?#]/)[0] : raw;
    setQrLoading(true);
    setQrResult(null);
    try {
      const res = await verifyOmcafQrToken(token);
      setQrResult({ ok: true, payload: res?.data || res });
    } catch (err) {
      setQrResult({
        ok: false,
        error: err?.response?.data?.message || "Invalid or expired QR token",
      });
    } finally {
      setQrLoading(false);
    }
  };

  const stats = dashboard?.stats || {};
  const statusTabs = useMemo(
    () => ["all", ...allowedStatuses],
    [allowedStatuses],
  );

  const updateFilter = (key, value) => {
    setFilters((prev) => ({
      ...prev,
      [key]: value,
      page: key === "page" ? value : 1,
    }));
  };

  const resetFilters = () => {
    setFilters({
      search: "",
      workflow_status: "all",
      package_id: "all",
      contribution_frequency: "",
      contribution_method: "",
      kyc_verified: "",
      date_from: "",
      date_to: "",
      per_page: 20,
      page: 1,
    });
  };

  return (
    <div className="page-wrapper">
      <div className="content">
        <div className="omcaf-page">
      {/* Header */}
      <div className="omcaf-header">
        <div>
          <h2 className="omcaf-title">OMCAF Members</h2>
          <p className="omcaf-subtitle">
            OMCA Foundation Membership applications, KYC verification, approvals, payments & QR verification
          </p>
        </div>
        <div className="omcaf-header-actions">
          <button
            type="button"
            className="btn btn-outline-primary btn-sm"
            onClick={() => {
              setQrResult(null);
              setQrTokenInput("");
              setQrModalOpen(true);
            }}
          >
            <i className="fa fa-qrcode me-1" /> Verify QR Card
          </button>
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm"
            onClick={openPackagesModal}
          >
            <i className="fa fa-cubes me-1" /> Active Packages
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={refreshAll}
            disabled={dashboardLoading || listLoading}
          >
            <i className={`fa fa-refresh me-1 ${dashboardLoading || listLoading ? "fa-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Dashboard Stats */}
      <div className="omcaf-stats-grid">
        <div className="omcaf-stat-card">
          <span className="omcaf-stat-label">Total Registered</span>
          <span className="omcaf-stat-value">{stats.total_registered ?? 0}</span>
          <span className="omcaf-stat-sub">
            Monthly: {stats.monthly_contributors ?? 0} · Annual: {stats.annual_contributors ?? 0}
          </span>
        </div>
        <div className="omcaf-stat-card">
          <span className="omcaf-stat-label">Active Members</span>
          <span className="omcaf-stat-value text-success">{stats.active_members ?? 0}</span>
          <span className="omcaf-stat-sub">
            Auto-Recurring: {stats.auto_recurring_active ?? 0}
          </span>
        </div>
        <div className="omcaf-stat-card">
          <span className="omcaf-stat-label">Pending KYC</span>
          <span className="omcaf-stat-value text-warning">{stats.pending_kyc ?? 0}</span>
          <span className="omcaf-stat-sub">Awaiting verification</span>
        </div>
        <div className="omcaf-stat-card">
          <span className="omcaf-stat-label">Pending Payment</span>
          <span className="omcaf-stat-value text-primary">{stats.pending_payment ?? 0}</span>
          <span className="omcaf-stat-sub">Overdue: {stats.overdue_payments ?? 0}</span>
        </div>
        <div className="omcaf-stat-card">
          <span className="omcaf-stat-label">Expired Memberships</span>
          <span className="omcaf-stat-value text-danger">{stats.expired_memberships ?? 0}</span>
          <span className="omcaf-stat-sub">Need renewal</span>
        </div>
        <div className="omcaf-stat-card">
          <span className="omcaf-stat-label">Monthly Recurring</span>
          <span className="omcaf-stat-value">MUR {formatAmount(stats.monthly_recurring_amount)}</span>
          <span className="omcaf-stat-sub">
            Annual Recv: MUR {formatAmount(stats.annual_contributions_received)}
          </span>
        </div>
        <div className="omcaf-stat-card">
          <span className="omcaf-stat-label">Total Verified Collected</span>
          <span className="omcaf-stat-value text-success">
            MUR {formatAmount(stats.total_verified_collected)}
          </span>
          <span className="omcaf-stat-sub">Verified contributions</span>
        </div>
      </div>

      {/* Status Quick Tabs */}
      <div className="omcaf-status-tabs">
        {statusTabs.map((st) => {
          const isAll = st === "all";
          const count = isAll
            ? stats.total_registered ?? pagination.total
            : countsByStatus?.[st] ?? 0;
          return (
            <button
              key={st}
              type="button"
              className={`omcaf-status-tab ${filters.workflow_status === st ? "active" : ""}`}
              onClick={() => updateFilter("workflow_status", st)}
            >
              <span>{isAll ? "All" : formatLabel(st)}</span>
              <span className="omcaf-status-tab-count">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="omcaf-filters-card">
        <div className="omcaf-filters-grid">
          <div className="omcaf-filter-group">
            <label>Search</label>
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Name, App No, Member ID, NID, Email, Phone..."
              value={filters.search}
              onChange={(e) => updateFilter("search", e.target.value)}
            />
          </div>
          <div className="omcaf-filter-group">
            <label>Package</label>
            <select
              className="form-select form-select-sm"
              value={filters.package_id}
              onChange={(e) => updateFilter("package_id", e.target.value)}
            >
              <option value="all">All Packages</option>
              {packagesList.map((pkg) => (
                <option key={pkg.id || pkg._id} value={pkg.id || pkg._id}>
                  {pkg.name || pkg.title || `Package #${pkg.id}`}
                </option>
              ))}
            </select>
          </div>
          <div className="omcaf-filter-group">
            <label>Frequency</label>
            <select
              className="form-select form-select-sm"
              value={filters.contribution_frequency}
              onChange={(e) => updateFilter("contribution_frequency", e.target.value)}
            >
              <option value="">All Frequencies</option>
              {OMCAF_CONTRIBUTION_FREQUENCIES.map((f) => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </select>
          </div>
          <div className="omcaf-filter-group">
            <label>Payment Method</label>
            <select
              className="form-select form-select-sm"
              value={filters.contribution_method}
              onChange={(e) => updateFilter("contribution_method", e.target.value)}
            >
              <option value="">All Methods</option>
              {OMCAF_CONTRIBUTION_METHODS.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </div>
          <div className="omcaf-filter-group">
            <label>KYC Status</label>
            <select
              className="form-select form-select-sm"
              value={filters.kyc_verified}
              onChange={(e) => updateFilter("kyc_verified", e.target.value)}
            >
              <option value="">All KYC</option>
              {OMCAF_KYC_OPTIONS.map((k) => (
                <option key={k.value} value={k.value}>{k.label}</option>
              ))}
            </select>
          </div>
          <div className="omcaf-filter-group">
            <label>Date From</label>
            <input
              type="date"
              className="form-control form-control-sm"
              value={filters.date_from}
              onChange={(e) => updateFilter("date_from", e.target.value)}
            />
          </div>
          <div className="omcaf-filter-group">
            <label>Date To</label>
            <input
              type="date"
              className="form-control form-control-sm"
              value={filters.date_to}
              onChange={(e) => updateFilter("date_to", e.target.value)}
            />
          </div>
          <div className="omcaf-filter-group">
            <label>Per Page</label>
            <select
              className="form-select form-select-sm"
              value={filters.per_page}
              onChange={(e) => updateFilter("per_page", Number(e.target.value))}
            >
              {[10, 20, 50, 100].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
          <div className="omcaf-filter-group">
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm w-100"
              onClick={resetFilters}
            >
              <i className="fa fa-times me-1" /> Clear Filters
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="omcaf-table-card">
        <div className="omcaf-table-wrap">
          <table className="omcaf-table">
            <thead>
              <tr>
                <th>App / Member ID</th>
                <th>Member</th>
                <th>Package & Contribution</th>
                <th>KYC</th>
                <th>Workflow Status</th>
                <th>Applied On</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {listLoading ? (
                <tr>
                  <td colSpan={7} className="text-center py-4 text-muted">
                    <i className="fa fa-spinner fa-spin me-2" /> Loading OMCAF members...
                  </td>
                </tr>
              ) : applications.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-4 text-muted">
                    No OMCAF applications or members found.
                  </td>
                </tr>
              ) : (
                applications.map((item) => {
                  const kycStyle = getStatusStyle(item.kyc_verified);
                  const wfStyle = getStatusStyle(item.workflow_status);
                  const pkgName =
                    item.package?.name || item.package_name || `Package #${item.package_id || "—"}`;
                  return (
                    <tr key={item.id || item.application_no}>
                      <td>
                        <div className="fw-semibold text-primary">
                          {item.application_no || `#${item.id}`}
                        </div>
                        {item.membership_id && (
                          <div className="small text-success fw-semibold">
                            ID: {item.membership_id}
                          </div>
                        )}
                        {item.account_reference && (
                          <div className="small text-muted">Ref: {item.account_reference}</div>
                        )}
                      </td>
                      <td>
                        <div className="omcaf-member-cell">
                          {item.member_photo_url ? (
                            <img
                              src={item.member_photo_url}
                              alt={item.full_name}
                              className="omcaf-avatar"
                            />
                          ) : (
                            <div className="omcaf-avatar">{getInitials(item.full_name)}</div>
                          )}
                          <div>
                            <div className="fw-semibold">{item.full_name || "—"}</div>
                            <div className="small text-muted">{item.email || "—"}</div>
                            <div className="small text-muted">
                              {item.phone_number || "—"} {item.nid_number ? `· NID: ${item.nid_number}` : ""}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="fw-semibold">{pkgName}</div>
                        <div className="small text-muted">
                          {formatLabel(item.contribution_frequency)} · {formatLabel(item.contribution_method)}
                        </div>
                        {item.contribution_amount !== undefined && (
                          <div className="small fw-semibold text-dark">
                            MUR {formatAmount(item.contribution_amount)}
                          </div>
                        )}
                      </td>
                      <td>
                        <span
                          className="omcaf-badge"
                          style={{
                            color: kycStyle.color,
                            backgroundColor: kycStyle.background,
                            borderColor: kycStyle.borderColor,
                          }}
                        >
                          {formatLabel(item.kyc_verified || "pending")}
                        </span>
                      </td>
                      <td>
                        <span
                          className="omcaf-badge"
                          style={{
                            color: wfStyle.color,
                            backgroundColor: wfStyle.background,
                            borderColor: wfStyle.borderColor,
                          }}
                        >
                          {formatLabel(item.workflow_status || "new_application")}
                        </span>
                      </td>
                      <td>{formatDate(item.created_at)}</td>
                      <td>
                        <div className="omcaf-actions-cell">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            title="View Full Details"
                            onClick={() => openMemberDetail(item, "overview")}
                          >
                            <i className="fa fa-eye" />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-info"
                            title="Verify KYC"
                            onClick={() => openMemberDetail(item, "kyc")}
                          >
                            <i className="fa fa-id-card-o" />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-success"
                            title="Approve / Reject"
                            onClick={() => openMemberDetail(item, "approve")}
                          >
                            <i className="fa fa-check-circle-o" />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-warning"
                            title="Record Payment"
                            onClick={() => openMemberDetail(item, "payments")}
                          >
                            <i className="fa fa-credit-card" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="omcaf-pagination">
          <div className="small text-muted">
            Showing page <strong>{pagination.page}</strong> of{" "}
            <strong>{pagination.last_page}</strong> ({pagination.total} total)
          </div>
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              disabled={pagination.page <= 1 || listLoading}
              onClick={() => updateFilter("page", pagination.page - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              disabled={pagination.page >= pagination.last_page || listLoading}
              onClick={() => updateFilter("page", pagination.page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Member Full Details & Actions Modal */}
      <Dialog
        open={detailOpen}
        onClose={() => !actionSubmitting && setDetailOpen(false)}
        maxWidth="lg"
        fullWidth
      >
        <DialogTitle>
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
            <div>
              <strong>{detailData?.full_name || "Member Details"}</strong>
              {detailData?.application_no && (
                <span className="ms-2 badge bg-light text-primary border">
                  {detailData.application_no}
                </span>
              )}
              {detailData?.membership_id && (
                <span className="ms-2 badge bg-success">
                  {detailData.membership_id}
                </span>
              )}
            </div>
            {detailData?.workflow_status && (
              <span
                className="omcaf-badge"
                style={{
                  color: getStatusStyle(detailData.workflow_status).color,
                  backgroundColor: getStatusStyle(detailData.workflow_status).background,
                  borderColor: getStatusStyle(detailData.workflow_status).borderColor,
                }}
              >
                {formatLabel(detailData.workflow_status)}
              </span>
            )}
          </div>
        </DialogTitle>
        <DialogContent dividers>
          {detailLoading || !detailData ? (
            <div className="text-center py-5 text-muted">
              <i className="fa fa-spinner fa-spin me-2" /> Loading full member profile...
            </div>
          ) : (
            <>
              <div className="omcaf-subtabs">
                {[
                  { id: "overview", label: "Overview & Documents" },
                  { id: "kyc", label: "Verify KYC" },
                  { id: "approve", label: "Foundation Approval" },
                  { id: "status", label: "Update Status" },
                  { id: "payments", label: `Payments (${detailData.payments?.length || 0})` },
                  { id: "logs", label: `Activity Logs (${detailData.activity_logs?.length || 0})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`omcaf-status-tab ${detailTab === t.id ? "active" : ""}`}
                    onClick={() => setDetailTab(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {detailTab === "overview" && (
                <div className="d-flex flex-column gap-3">
                  <div className="omcaf-detail-grid">
                    <div className="omcaf-detail-box">
                      <div className="label">Full Name</div>
                      <div className="val">{detailData.full_name || "—"}</div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">Email</div>
                      <div className="val">{detailData.email || "—"}</div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">Phone Number</div>
                      <div className="val">{detailData.phone_number || "—"}</div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">NID Number</div>
                      <div className="val">{detailData.nid_number || "—"}</div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">Package</div>
                      <div className="val">
                        {detailData.package?.name || detailData.package_name || "—"}
                      </div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">Contribution</div>
                      <div className="val">
                        MUR {formatAmount(detailData.contribution_amount)} ·{" "}
                        {formatLabel(detailData.contribution_frequency)} (
                        {formatLabel(detailData.contribution_method)})
                      </div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">KYC Verified</div>
                      <div className="val">{formatLabel(detailData.kyc_verified || "pending")}</div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">Account Reference</div>
                      <div className="val">{detailData.account_reference || "—"}</div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">Effective / Expiry</div>
                      <div className="val">
                        {formatDate(detailData.effective_date)} → {formatDate(detailData.expiry_date)}
                      </div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">Eligibility</div>
                      <div className="val">
                        Month-1: {detailData.month_1_eligible ? "Yes" : "No"} · 6-Month:{" "}
                        {detailData.six_month_eligible ? "Yes" : "No"}
                      </div>
                    </div>
                  </div>

                  <div>
                    <h6 className="fw-bold mb-2">Documents & Digital Card</h6>
                    <div className="omcaf-doc-links">
                      {detailData.nid_document_url && (
                        <a
                          href={detailData.nid_document_url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-sm btn-outline-primary"
                        >
                          <i className="fa fa-id-card me-1" /> NID Document
                        </a>
                      )}
                      {detailData.member_photo_url && (
                        <a
                          href={detailData.member_photo_url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-sm btn-outline-primary"
                        >
                          <i className="fa fa-user me-1" /> Member Photo
                        </a>
                      )}
                      {detailData.standing_order_document_url && (
                        <a
                          href={detailData.standing_order_document_url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-sm btn-outline-primary"
                        >
                          <i className="fa fa-file-text-o me-1" /> Standing Order Doc
                        </a>
                      )}
                      {detailData.card_pdf_url && (
                        <a
                          href={detailData.card_pdf_url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-sm btn-success"
                        >
                          <i className="fa fa-download me-1" /> Membership Card PDF
                        </a>
                      )}
                      {detailData.verify_url && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-dark"
                          onClick={() => {
                            setQrTokenInput(detailData.verify_url);
                            setQrResult(null);
                            setQrModalOpen(true);
                          }}
                        >
                          <i className="fa fa-qrcode me-1" /> Verify QR URL
                        </button>
                      )}
                    </div>
                  </div>

                  {(detailData.crm_notes || detailData.admin_notes) && (
                    <div className="omcaf-detail-grid">
                      {detailData.crm_notes && (
                        <div className="omcaf-detail-box">
                          <div className="label">CRM Notes</div>
                          <div className="val">{detailData.crm_notes}</div>
                        </div>
                      )}
                      {detailData.admin_notes && (
                        <div className="omcaf-detail-box">
                          <div className="label">Admin Notes</div>
                          <div className="val">{detailData.admin_notes}</div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {detailTab === "kyc" && (
                <form onSubmit={handleVerifyKycSubmit} className="row g-3">
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">KYC Decision</label>
                    <select
                      className="form-select"
                      value={kycForm.kyc_verified}
                      onChange={(e) => setKycForm((p) => ({ ...p, kyc_verified: e.target.value }))}
                      required
                    >
                      <option value="yes">Verified (Yes)</option>
                      <option value="no">Rejected (No)</option>
                    </select>
                  </div>
                  <div className="col-md-8">
                    <label className="form-label fw-semibold">Officer Name</label>
                    <input
                      type="text"
                      className="form-control"
                      value={kycForm.officer_name}
                      onChange={(e) => setKycForm((p) => ({ ...p, officer_name: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="col-12">
                    <label className="form-label fw-semibold">CRM Notes</label>
                    <textarea
                      className="form-control"
                      rows={3}
                      placeholder="e.g. NID verified"
                      value={kycForm.crm_notes}
                      onChange={(e) => setKycForm((p) => ({ ...p, crm_notes: e.target.value }))}
                    />
                  </div>
                  <div className="col-12">
                    <button type="submit" className="btn btn-primary" disabled={actionSubmitting}>
                      {actionSubmitting ? "Saving..." : "Submit KYC Verification"}
                    </button>
                  </div>
                </form>
              )}

              {detailTab === "approve" && (
                <form onSubmit={handleApproveSubmit} className="row g-3">
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Decision</label>
                    <select
                      className="form-select"
                      value={approveForm.decision}
                      onChange={(e) => setApproveForm((p) => ({ ...p, decision: e.target.value }))}
                      required
                    >
                      <option value="approved">Approved (Generate Membership ID & Card)</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Effective Date</label>
                    <input
                      type="date"
                      className="form-control"
                      value={approveForm.effective_date}
                      onChange={(e) =>
                        setApproveForm((p) => ({ ...p, effective_date: e.target.value }))
                      }
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Officer Name</label>
                    <input
                      type="text"
                      className="form-control"
                      value={approveForm.officer_name}
                      onChange={(e) =>
                        setApproveForm((p) => ({ ...p, officer_name: e.target.value }))
                      }
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Officer Signature</label>
                    <input
                      type="text"
                      className="form-control"
                      value={approveForm.officer_signature}
                      onChange={(e) =>
                        setApproveForm((p) => ({ ...p, officer_signature: e.target.value }))
                      }
                      required
                    />
                  </div>
                  <div className="col-12">
                    <button
                      type="submit"
                      className={`btn ${approveForm.decision === "approved" ? "btn-success" : "btn-danger"}`}
                      disabled={actionSubmitting}
                    >
                      {actionSubmitting
                        ? "Processing..."
                        : approveForm.decision === "approved"
                          ? "Approve & Generate Card"
                          : "Reject Application"}
                    </button>
                  </div>
                </form>
              )}

              {detailTab === "status" && (
                <form onSubmit={handleUpdateStatusSubmit} className="row g-3">
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Workflow Status</label>
                    <select
                      className="form-select"
                      value={statusForm.workflow_status}
                      onChange={(e) =>
                        setStatusForm((p) => ({ ...p, workflow_status: e.target.value }))
                      }
                      required
                    >
                      {allowedStatuses.map((st) => (
                        <option key={st} value={st}>{formatLabel(st)}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-12">
                    <label className="form-label fw-semibold">CRM Notes</label>
                    <textarea
                      className="form-control"
                      rows={3}
                      placeholder="e.g. Activated by CRM"
                      value={statusForm.crm_notes}
                      onChange={(e) =>
                        setStatusForm((p) => ({ ...p, crm_notes: e.target.value }))
                      }
                    />
                  </div>
                  <div className="col-12">
                    <button type="submit" className="btn btn-primary" disabled={actionSubmitting}>
                      {actionSubmitting ? "Updating..." : "Update Workflow Status"}
                    </button>
                  </div>
                </form>
              )}

              {detailTab === "payments" && (
                <div className="d-flex flex-column gap-4">
                  <form onSubmit={handleRecordPaymentSubmit} className="row g-3 border rounded p-3 bg-light">
                    <div className="col-12">
                      <h6 className="fw-bold mb-0">Record Manual / Verified Payment</h6>
                    </div>
                    <div className="col-md-4">
                      <label className="form-label fw-semibold">Amount (MUR)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="1"
                        className="form-control"
                        value={paymentForm.amount}
                        onChange={(e) => setPaymentForm((p) => ({ ...p, amount: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label fw-semibold">Gateway / Method</label>
                      <select
                        className="form-select"
                        value={paymentForm.gateway}
                        onChange={(e) => setPaymentForm((p) => ({ ...p, gateway: e.target.value }))}
                      >
                        {OMCAF_CONTRIBUTION_METHODS.map((m) => (
                          <option key={m.value} value={m.value}>{m.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-4">
                      <label className="form-label fw-semibold">Payment Reference</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. TXN-2026-001"
                        value={paymentForm.payment_reference}
                        onChange={(e) =>
                          setPaymentForm((p) => ({ ...p, payment_reference: e.target.value }))
                        }
                        required
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label fw-semibold">Months Credited</label>
                      <input
                        type="number"
                        min="1"
                        max="24"
                        className="form-control"
                        value={paymentForm.months_credited}
                        onChange={(e) =>
                          setPaymentForm((p) => ({ ...p, months_credited: e.target.value }))
                        }
                        required
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label fw-semibold">Paid At</label>
                      <input
                        type="date"
                        className="form-control"
                        value={paymentForm.paid_at}
                        onChange={(e) => setPaymentForm((p) => ({ ...p, paid_at: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label fw-semibold">Notes</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Verified via bank statement"
                        value={paymentForm.notes}
                        onChange={(e) => setPaymentForm((p) => ({ ...p, notes: e.target.value }))}
                      />
                    </div>
                    <div className="col-12">
                      <button type="submit" className="btn btn-success btn-sm" disabled={actionSubmitting}>
                        {actionSubmitting ? "Recording..." : "Record Verified Payment"}
                      </button>
                    </div>
                  </form>

                  <div>
                    <h6 className="fw-bold mb-2">Payment History</h6>
                    <div className="table-responsive">
                      <table className="table table-sm table-bordered mb-0">
                        <thead className="table-light">
                          <tr>
                            <th>Date</th>
                            <th>Reference</th>
                            <th>Gateway</th>
                            <th>Amount</th>
                            <th>Months</th>
                            <th>Status</th>
                            <th>Notes</th>
                          </tr>
                        </thead>
                        <tbody>
                          {Array.isArray(detailData.payments) && detailData.payments.length > 0 ? (
                            detailData.payments.map((p, idx) => (
                              <tr key={p.id || idx}>
                                <td>{formatDate(p.paid_at || p.created_at)}</td>
                                <td>{p.payment_reference || "—"}</td>
                                <td>{formatLabel(p.gateway)}</td>
                                <td className="fw-semibold">MUR {formatAmount(p.amount)}</td>
                                <td>{p.months_credited ?? 1}</td>
                                <td>{formatLabel(p.status || "verified")}</td>
                                <td>{p.notes || "—"}</td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={7} className="text-center text-muted py-3">
                                No payments recorded yet.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {detailTab === "logs" && (
                <div className="omcaf-activity-list">
                  {Array.isArray(detailData.activity_logs) && detailData.activity_logs.length > 0 ? (
                    detailData.activity_logs.map((log, idx) => (
                      <div key={log.id || idx} className="omcaf-activity-item">
                        <div className="fw-semibold">
                          {formatLabel(log.action || log.event || "Activity")}{" "}
                          <span className="text-muted fw-normal">
                            · {formatDate(log.created_at)}
                          </span>
                        </div>
                        {log.description && <div>{log.description}</div>}
                        {log.officer_name && (
                          <div className="small text-muted">By: {log.officer_name}</div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="text-center text-muted py-3">No activity logs found.</div>
                  )}
                </div>
              )}
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetailOpen(false)} disabled={actionSubmitting}>
            Close
          </Button>
        </DialogActions>
      </Dialog>

      {/* Active Packages Modal */}
      <Dialog
        open={packagesModalOpen}
        onClose={() => setPackagesModalOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>OMCAF Active Packages</DialogTitle>
        <DialogContent dividers>
          {packagesLoading ? (
            <div className="text-center py-4 text-muted">
              <i className="fa fa-spinner fa-spin me-2" /> Loading packages...
            </div>
          ) : packagesData.length === 0 ? (
            <div className="text-center py-4 text-muted">No active packages found.</div>
          ) : (
            <div className="table-responsive">
              <table className="table table-sm table-bordered mb-0">
                <thead className="table-light">
                  <tr>
                    <th>ID</th>
                    <th>Package Name</th>
                    <th>Monthly</th>
                    <th>Annual</th>
                    <th>Members</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {packagesData.map((pkg) => {
                    const dashPkg = (dashboard?.packages || []).find(
                      (dp) => String(dp.id) === String(pkg.id),
                    );
                    return (
                      <tr key={pkg.id}>
                        <td>{pkg.id}</td>
                        <td className="fw-semibold">{pkg.name || pkg.title}</td>
                        <td>MUR {formatAmount(pkg.monthly_amount)}</td>
                        <td>MUR {formatAmount(pkg.annual_amount)}</td>
                        <td>{pkg.members_count ?? dashPkg?.members_count ?? 0}</td>
                        <td>{pkg.is_active === false ? "Inactive" : "Active"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPackagesModalOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* QR Token Verification Modal */}
      <Dialog
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Verify Member QR Card</DialogTitle>
        <DialogContent dividers>
          <form onSubmit={handleQrVerify} className="d-flex gap-2 mb-3">
            <input
              type="text"
              className="form-control"
              placeholder="Paste QR token or verify URL..."
              value={qrTokenInput}
              onChange={(e) => setQrTokenInput(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={qrLoading}>
              {qrLoading ? "Checking..." : "Verify"}
            </button>
          </form>

          {qrResult && (
            qrResult.ok ? (
              <div className="alert alert-success mb-0">
                <div className="fw-bold mb-1">
                  <i className="fa fa-check-circle me-1" /> Valid OMCAF Membership Card
                </div>
                <pre className="mb-0 small" style={{ whiteSpace: "pre-wrap" }}>
                  {JSON.stringify(qrResult.payload, null, 2)}
                </pre>
              </div>
            ) : (
              <div className="alert alert-danger mb-0">
                <i className="fa fa-times-circle me-1" /> {qrResult.error}
              </div>
            )
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setQrModalOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
        </div>
      </div>
    </div>
  );
}
