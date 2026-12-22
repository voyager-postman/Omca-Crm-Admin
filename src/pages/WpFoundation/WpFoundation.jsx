import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
} from "@mui/material";
import {
  syncWpFoundationOrders,
  fetchWpFoundationDashboard,
  fetchWpFoundationList,
  fetchWpFoundationDetail,
  updateWpFoundationStatus,
  fetchWpFoundationStatuses,
  fetchWpFoundationBenefits,
  recordWpFoundationBenefitUsage,
  updateWpFoundationBenefitUsage,
  deleteWpFoundationBenefitUsage,
} from "../../services/wpFoundationApi";
import MemberBenefitsModal from "../../components/Common/MemberBenefitsModal";
import "../OmcafMembers/OmcafMembers.css";

const DEFAULT_WORKFLOW_STATUSES = [
  "new_application",
  "pending_verification",
  "kyc_verified",
  "pending_payment",
  "payment_confirmed",
  "foundation_approval",
  "active",
  "rejected",
  "suspended",
  "expired",
  "pending_renewal",
  "overdue",
];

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
    case "completed":
    case "kyc_verified":
    case "approved":
      return { color: "#15803d", background: "#dcfce7", borderColor: "#bbf7d0" };
    case "rejected":
    case "cancelled":
    case "failed":
    case "suspended":
    case "overdue":
    case "expired":
      return { color: "#b91c1c", background: "#fee2e2", borderColor: "#fecaca" };
    case "foundation_approval":
    case "pending_verification":
    case "pending_payment":
    case "pending_renewal":
    case "pending":
    case "on-hold":
    case "processing":
      return { color: "#b45309", background: "#fef3c7", borderColor: "#fde68a" };
    default:
      return { color: "#1d4ed8", background: "#eff6ff", borderColor: "#bfdbfe" };
  }
};

const getInitials = (name) =>
  String(name || "W")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "W";

const getDefaultOfficerName = () =>
  localStorage.getItem("name") ||
  localStorage.getItem("username") ||
  localStorage.getItem("Role") ||
  "CRM Officer";

export default function WpFoundation({ embedded = false }) {
  const navigate = useNavigate();
  const userRole = (localStorage.getItem("Role") || "").toLowerCase();
  const permissionsRaw = localStorage.getItem("permissionArray") || "";
  const permissionsList = permissionsRaw
    .split(",")
    .map((p) => p.trim().toLowerCase().replace(/[\s-]+/g, "_"));

  const canAccess =
    userRole === "admin" ||
    permissionsList.includes("/wp_foundation") ||
    permissionsList.includes("wp_foundation") ||
    permissionsList.includes("/omcaf_members") ||
    permissionsList.includes("omcaf_members");

  useEffect(() => {
    if (!canAccess) {
      navigate("/Admin/no-permission", { replace: true });
    }
  }, [canAccess, navigate]);

  // Dashboard & Status Options
  const [dashboard, setDashboard] = useState(null);
  const [workflowStatuses, setWorkflowStatuses] = useState(DEFAULT_WORKFLOW_STATUSES);
  const [wpStatuses, setWpStatuses] = useState([]);

  // List & Filters
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [pagination, setPagination] = useState({
    page: 1,
    per_page: 20,
    total: 0,
    total_pages: 1,
  });

  const [searchInput, setSearchInput] = useState("");
  const [filters, setFilters] = useState({
    search: "",
    workflow_status: "all",
    wp_status: "all",
    contribution_frequency: "all",
    date_from: "",
    date_to: "",
    per_page: 20,
    page: 1,
  });

  // Detail Modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [showRawMeta, setShowRawMeta] = useState(false);

  // Update Status Modal
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [statusForm, setStatusForm] = useState({
    workflow_status: "active",
    officer_name: getDefaultOfficerName(),
    crm_notes: "",
  });
  const [statusSubmitting, setStatusSubmitting] = useState(false);
  const [benefitsModal, setBenefitsModal] = useState({
    open: false,
    identifier: null,
    member: null,
  });

  const wpBenefitsApi = React.useMemo(
    () => ({
      fetchBenefits: fetchWpFoundationBenefits,
      recordUsage: recordWpFoundationBenefitUsage,
      updateUsage: updateWpFoundationBenefitUsage,
      deleteUsage: deleteWpFoundationBenefitUsage,
    }),
    [],
  );

  const loadDashboardAndStatuses = useCallback(async () => {
    try {
      const [dashRes, statusRes] = await Promise.all([
        fetchWpFoundationDashboard().catch(() => null),
        fetchWpFoundationStatuses().catch(() => null),
      ]);
      if (dashRes?.success !== false && dashRes) {
        setDashboard(dashRes.data || dashRes);
      }
      if (statusRes) {
        const wf = statusRes.workflow_statuses || statusRes.data?.workflow_statuses;
        const wp = statusRes.wp_statuses || statusRes.data?.wp_statuses;
        if (Array.isArray(wf) && wf.length > 0) setWorkflowStatuses(wf);
        if (Array.isArray(wp)) setWpStatuses(wp);
      }
    } catch (err) {
      console.error("Failed to load WP Foundation metadata:", err);
    }
  }, []);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchWpFoundationList(filters);
      const list = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.orders)
        ? res.orders
        : [];
      setOrders(list);
      const pg = res?.pagination || {};
      setPagination({
        page: Number(pg.page || pg.current_page || filters.page || 1),
        per_page: Number(pg.per_page || filters.per_page || 20),
        total: Number(pg.total ?? res?.total ?? list.length),
        total_pages: Number(
          pg.total_pages ||
            pg.last_page ||
            Math.max(1, Math.ceil((pg.total ?? list.length) / (filters.per_page || 20)))
        ),
      });
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to load WP Foundation orders"
      );
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadDashboardAndStatuses();
  }, [loadDashboardAndStatuses]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((prev) =>
        prev.search === searchInput.trim()
          ? prev
          : { ...prev, search: searchInput.trim(), page: 1 }
      );
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const refreshAll = () => {
    loadDashboardAndStatuses();
    loadOrders();
  };

  const handleSyncOrders = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const res = await syncWpFoundationOrders(500);
      const sum = res?.summary || {};
      const detailText =
        sum.total_fetched !== undefined
          ? `Fetched ${sum.total_fetched}: ${sum.inserted ?? 0} inserted, ${sum.status_updated ?? 0} updated, ${sum.unchanged ?? 0} unchanged`
          : res?.message || "WordPress Foundation orders synced successfully.";
      toast.success(detailText);
      refreshAll();
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to sync WordPress Foundation orders"
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleOpenDetail = async (order) => {
    const identifier = order?.id || order?.wp_order_id || order?.application_no;
    setDetailData(order);
    setShowRawMeta(false);
    setDetailOpen(true);
    if (!identifier) return;
    setDetailLoading(true);
    try {
      const res = await fetchWpFoundationDetail(identifier);
      const full = res?.data || res;
      if (full && typeof full === "object") {
        setDetailData((prev) => ({ ...prev, ...full }));
      }
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to fetch order details"
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const handleOpenStatusModal = (order) => {
    setSelectedOrder(order);
    setStatusForm({
      workflow_status: order?.workflow_status || "active",
      officer_name: getDefaultOfficerName(),
      crm_notes: order?.crm_notes || "",
    });
    setStatusModalOpen(true);
  };

  const handleSubmitStatus = async (e) => {
    e.preventDefault();
    const identifier =
      selectedOrder?.id || selectedOrder?.wp_order_id || selectedOrder?.application_no;
    if (!identifier) return;
    setStatusSubmitting(true);
    try {
      const res = await updateWpFoundationStatus(identifier, statusForm);
      toast.success(res?.message || "Order status updated successfully");
      setStatusModalOpen(false);
      refreshAll();
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to update order status"
      );
    } finally {
      setStatusSubmitting(false);
    }
  };

  const handleResetFilters = () => {
    setSearchInput("");
    setFilters({
      search: "",
      workflow_status: "all",
      wp_status: "all",
      contribution_frequency: "all",
      date_from: "",
      date_to: "",
      per_page: 20,
      page: 1,
    });
  };

  const stats = dashboard?.stats || {};

  const bodyContent = (
    <div className={embedded ? "mt-1" : "omcaf-page"}>
      {/* Header */}
          <div className="omcaf-header">
            <div>
              <h2 className="omcaf-title">
                <i className="fa fa-globe text-primary me-2" />
                WP Foundation Orders
              </h2>
              <p className="omcaf-subtitle">
                WordPress Foundation Membership orders synced from{" "}
                <code>membership.omcafoundation.org/checkout</code>
              </p>
            </div>
            <div className="omcaf-header-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleSyncOrders}
                disabled={syncing}
              >
                <i className={`fa fa-refresh me-1 ${syncing ? "fa-spin" : ""}`} />
                {syncing ? "Syncing WP..." : "Sync WP Foundation Orders"}
              </button>
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm"
                onClick={refreshAll}
                disabled={loading}
              >
                <i className={`fa fa-rotate-right me-1 ${loading ? "fa-spin" : ""}`} />
                Refresh
              </button>
            </div>
          </div>

          {/* Dashboard KPI Cards */}
          <div className="row g-3 mb-3">
            {[
              {
                key: "orders",
                title: "Total WP Orders",
                value: formatAmount(stats.total_orders ?? pagination.total ?? 0),
                subtitle: `Incl. Family: ${formatAmount(stats.total_members_including_family ?? 0)} members`,
                gradient: "linear-gradient(135deg, #0d6efd 0%, #0a58ca 100%)",
                icon: "fa-shopping-bag",
              },
              {
                key: "active",
                title: "Active Members",
                value: formatAmount(stats.active_members ?? 0),
                subtitle: `Confirmed: ${formatAmount(stats.payment_confirmed ?? 0)}`,
                gradient: "linear-gradient(135deg, #16a34a 0%, #15803d 100%)",
                icon: "fa-check-circle",
              },
              {
                key: "pending",
                title: "Pending Payment",
                value: formatAmount(stats.pending_payment ?? 0),
                subtitle: `Rejected/Cancelled: ${formatAmount(stats.rejected_or_cancelled ?? 0)}`,
                gradient: "linear-gradient(135deg, #f59e0b 0%, #d97706 100%)",
                icon: "fa-clock-o",
              },
              {
                key: "frequency",
                title: "Monthly / Annual",
                value: `${formatAmount(stats.monthly_orders ?? 0)} / ${formatAmount(stats.annual_orders ?? 0)}`,
                subtitle: "Order frequency split",
                gradient: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
                icon: "fa-calendar",
              },
              {
                key: "amount",
                title: "Total Amount",
                value: formatAmount(stats.total_amount ?? 0),
                subtitle: "Total WP checkout value",
                gradient: "linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)",
                icon: "fa-money",
              },
            ].map((card) => (
              <div key={card.key} className="col-xl col-lg-4 col-md-4 col-sm-6 col-12">
                <div
                  className="h-100 d-flex flex-column justify-content-between"
                  style={{
                    background: card.gradient,
                    color: "#ffffff",
                    borderRadius: "12px",
                    padding: "14px 16px",
                    boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
                  }}
                >
                  <div className="d-flex align-items-center justify-content-between mb-1">
                    <span style={{ fontSize: "12px", fontWeight: 600, opacity: 0.92 }}>
                      {card.title}
                    </span>
                    <i className={`fa ${card.icon}`} style={{ fontSize: "15px", opacity: 0.85 }} />
                  </div>
                  <div style={{ fontSize: "22px", fontWeight: 700, lineHeight: 1.15 }}>
                    {card.value}
                  </div>
                  <div style={{ fontSize: "11px", opacity: 0.85, marginTop: "4px" }}>
                    {card.subtitle}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Filter Card */}
          <div className="omcaf-filter-card mb-3">
            <div className="row g-2 align-items-end">
              <div className="col-lg-3 col-md-6">
                <label className="form-label small fw-semibold text-muted mb-1">
                  Search
                </label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Name, email, phone, WP Order ID, App No..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
              </div>

              <div className="col-lg-2 col-md-3 col-sm-6">
                <label className="form-label small fw-semibold text-muted mb-1">
                  Workflow Status
                </label>
                <select
                  className="form-select form-select-sm"
                  value={filters.workflow_status}
                  onChange={(e) =>
                    setFilters((p) => ({ ...p, workflow_status: e.target.value, page: 1 }))
                  }
                >
                  <option value="all">All Workflow</option>
                  {workflowStatuses.map((st) => (
                    <option key={st} value={st}>
                      {formatLabel(st)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-lg-2 col-md-3 col-sm-6">
                <label className="form-label small fw-semibold text-muted mb-1">
                  WP Status
                </label>
                <select
                  className="form-select form-select-sm"
                  value={filters.wp_status}
                  onChange={(e) =>
                    setFilters((p) => ({ ...p, wp_status: e.target.value, page: 1 }))
                  }
                >
                  <option value="all">All WP Statuses</option>
                  {wpStatuses.map((st) => (
                    <option key={st} value={st}>
                      {formatLabel(st)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-lg-1 col-md-3 col-sm-6">
                <label className="form-label small fw-semibold text-muted mb-1">
                  Frequency
                </label>
                <select
                  className="form-select form-select-sm"
                  value={filters.contribution_frequency}
                  onChange={(e) =>
                    setFilters((p) => ({
                      ...p,
                      contribution_frequency: e.target.value,
                      page: 1,
                    }))
                  }
                >
                  <option value="all">All</option>
                  <option value="monthly">Monthly</option>
                  <option value="annual">Annual</option>
                </select>
              </div>

              <div className="col-lg-1 col-md-3 col-sm-6">
                <label className="form-label small fw-semibold text-muted mb-1">
                  From
                </label>
                <input
                  type="date"
                  className="form-control form-control-sm"
                  value={filters.date_from}
                  onChange={(e) =>
                    setFilters((p) => ({ ...p, date_from: e.target.value, page: 1 }))
                  }
                />
              </div>

              <div className="col-lg-1 col-md-3 col-sm-6">
                <label className="form-label small fw-semibold text-muted mb-1">
                  To
                </label>
                <input
                  type="date"
                  className="form-control form-control-sm"
                  value={filters.date_to}
                  onChange={(e) =>
                    setFilters((p) => ({ ...p, date_to: e.target.value, page: 1 }))
                  }
                />
              </div>

              <div className="col-lg-2 col-md-6 d-flex gap-2">
                <select
                  className="form-select form-select-sm"
                  value={filters.per_page}
                  onChange={(e) =>
                    setFilters((p) => ({ ...p, per_page: Number(e.target.value), page: 1 }))
                  }
                >
                  <option value={10}>10 / page</option>
                  <option value={20}>20 / page</option>
                  <option value={50}>50 / page</option>
                  <option value={100}>100 / page</option>
                </select>
                <button
                  type="button"
                  className="btn btn-light btn-sm border text-danger"
                  onClick={handleResetFilters}
                  title="Reset filters"
                >
                  <i className="fa fa-undo" />
                </button>
              </div>
            </div>
          </div>

          {/* Orders Table */}
          <div className="omcaf-table-card">
            <div className="d-flex align-items-center justify-content-between px-3 py-2 border-bottom bg-light">
              <div className="fw-semibold text-dark" style={{ fontSize: "14px" }}>
                WP Foundation Checkout Orders ({pagination.total})
              </div>
              <div className="small text-muted">
                Page {pagination.page} of {pagination.total_pages}
              </div>
            </div>

            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Application / WP Order</th>
                    <th>Member Info</th>
                    <th>Package & Family</th>
                    <th>Contribution</th>
                    <th>Status</th>
                    <th>Order / Synced Date</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="text-center py-5">
                        <i className="fa fa-spinner fa-spin fa-2x text-primary mb-2" />
                        <p className="text-muted small mb-0">Loading WP Foundation orders...</p>
                      </td>
                    </tr>
                  ) : orders.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-5 text-muted">
                        <i className="fa fa-inbox fa-2x mb-2 d-block" />
                        No WordPress Foundation orders found. Click{" "}
                        <strong>Sync WP Foundation Orders</strong> to fetch latest orders.
                      </td>
                    </tr>
                  ) : (
                    orders.map((item, idx) => {
                      const wfStyle = getStatusStyle(item.workflow_status);
                      const familyCount = Array.isArray(item.family_members)
                        ? item.family_members.length
                        : 0;
                      return (
                        <tr key={item.id || item.wp_order_id || idx}>
                          <td>
                            <div className="fw-bold text-primary">
                              {item.application_no || `WP-OMCAF-${item.wp_order_id}`}
                            </div>
                            <div className="small text-muted">
                              WP Order #{item.wp_order_id || "—"}
                            </div>
                          </td>
                          <td>
                            <div className="d-flex align-items-center gap-2">
                              <div className="omcaf-avatar">
                                {getInitials(item.full_name)}
                              </div>
                              <div>
                                <div className="fw-semibold text-dark">
                                  {item.full_name || "—"}
                                </div>
                                <div className="small text-muted">
                                  {item.email || "—"}
                                </div>
                                <div className="small text-muted">
                                  {item.phone_number || "—"}
                                  {item.country ? ` · ${item.country}` : ""}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <div className="fw-semibold text-dark">
                              {item.package_name || "—"}
                            </div>
                            <div className="small text-muted">
                              Members: {item.member_count ?? familyCount + 1}
                              {familyCount > 0 ? ` (${familyCount} family)` : ""}
                            </div>
                          </td>
                          <td>
                            <div className="fw-semibold text-dark">
                              {item.currency || "MUR"} {formatAmount(item.contribution_amount)}
                            </div>
                            <div className="small text-muted">
                              {formatLabel(item.contribution_frequency || "—")}
                              {item.payment_method ? ` · ${item.payment_method}` : ""}
                            </div>
                          </td>
                          <td>
                            <span
                              className="badge"
                              style={{
                                color: wfStyle.color,
                                background: wfStyle.background,
                                border: `1px solid ${wfStyle.borderColor}`,
                                fontWeight: 600,
                              }}
                            >
                              {item.workflow_label || formatLabel(item.workflow_status)}
                            </span>
                            {item.wp_status && (
                              <div className="small text-muted mt-1" style={{ fontSize: "11px" }}>
                                WP: {formatLabel(item.wp_status)}
                              </div>
                            )}
                          </td>
                          <td>
                            <div className="small text-dark">
                              Order: {formatDate(item.wp_order_date || item.created_at)}
                            </div>
                            <div className="small text-muted">
                              Synced: {formatDate(item.synced_at)}
                            </div>
                          </td>
                          <td className="text-end">
                            <div className="d-inline-flex gap-1">
                              <button
                                type="button"
                                className="btn btn-outline-primary btn-sm"
                                onClick={() => handleOpenDetail(item)}
                                title="View Order Details & Family Members"
                              >
                                <i className="fa fa-eye" />
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline-success btn-sm"
                                onClick={() => handleOpenStatusModal(item)}
                                title="Update Status & Notes"
                              >
                                <i className="fa fa-edit" />
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline-info btn-sm"
                                onClick={() =>
                                  setBenefitsModal({
                                    open: true,
                                    identifier:
                                      item.id || item.wp_order_id || item.application_no,
                                    member: item,
                                  })
                                }
                                title="Package Benefits & Usage"
                              >
                                <i className="fa fa-gift" />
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
            {pagination.total_pages > 1 && (
              <div className="d-flex align-items-center justify-content-between px-3 py-2 border-top">
                <span className="small text-muted">
                  Showing page {pagination.page} of {pagination.total_pages} ({pagination.total} total)
                </span>
                <div className="d-flex gap-1">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    disabled={pagination.page <= 1 || loading}
                    onClick={() =>
                      setFilters((p) => ({ ...p, page: Math.max(1, p.page - 1) }))
                    }
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    disabled={pagination.page >= pagination.total_pages || loading}
                    onClick={() =>
                      setFilters((p) => ({
                        ...p,
                        page: Math.min(pagination.total_pages, p.page + 1),
                      }))
                    }
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
    </div>
  );

  return (
    <>
      {embedded ? (
        bodyContent
      ) : (
        <div className="page-wrapper">
          <div className="content">{bodyContent}</div>
        </div>
      )}

      {/* Order Detail Modal */}
      <Dialog
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        maxWidth="md"
        fullWidth
        scroll="paper"
        sx={{ zIndex: 1400 }}
        PaperProps={{
          sx: {
            borderRadius: "14px",
            maxHeight: "82vh",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            margin: "16px",
          },
        }}
      >
        <DialogTitle
          className="d-flex align-items-center justify-content-between"
          style={{
            background: "#f8fafc",
            borderBottom: "1px solid #e2e8f0",
            fontSize: "16px",
            fontWeight: 700,
            flexShrink: 0,
          }}
        >
          <span>
            <i className="fa fa-globe text-primary me-2" />
            WP Order Details —{" "}
            {detailData?.application_no || `WP-OMCAF-${detailData?.wp_order_id || ""}`}
          </span>
          {detailLoading && <i className="fa fa-spinner fa-spin text-primary fs-6" />}
        </DialogTitle>
        <DialogContent
          dividers
          sx={{
            overflowY: "auto",
            flex: "1 1 auto",
            maxHeight: "calc(82vh - 125px)",
            padding: "18px 20px",
          }}
        >
          {detailData && (
            <div className="d-flex flex-column gap-3">
              <div
                className="row g-3 m-0"
                style={{
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  borderRadius: "10px",
                  padding: "12px 14px",
                }}
              >
                <div className="col-md-4">
                  <div className="small text-muted">Full Name</div>
                  <div className="fw-semibold text-dark">{detailData.full_name || "—"}</div>
                </div>
                <div className="col-md-4">
                  <div className="small text-muted">Email</div>
                  <div className="fw-semibold text-dark text-break">{detailData.email || "—"}</div>
                </div>
                <div className="col-md-4">
                  <div className="small text-muted">Phone & Country</div>
                  <div className="fw-semibold text-dark">
                    {detailData.phone_number || "—"}{" "}
                    {detailData.country ? `(${detailData.country})` : ""}
                  </div>
                </div>
                <div className="col-md-4">
                  <div className="small text-muted">Package</div>
                  <div className="fw-semibold text-dark">
                    {detailData.package_name || detailData.package?.name || "—"}
                  </div>
                </div>
                <div className="col-md-4">
                  <div className="small text-muted">Contribution</div>
                  <div className="fw-semibold text-dark">
                    {detailData.currency || "MUR"}{" "}
                    {formatAmount(detailData.contribution_amount)} (
                    {formatLabel(detailData.contribution_frequency || "—")})
                  </div>
                </div>
                <div className="col-md-4">
                  <div className="small text-muted">Payment Method / WP Status</div>
                  <div className="fw-semibold text-dark">
                    {detailData.payment_method || "—"} ·{" "}
                    {formatLabel(detailData.wp_status || "—")}
                  </div>
                </div>
                <div className="col-md-4">
                  <div className="small text-muted">Workflow & Approval</div>
                  <div className="fw-semibold text-dark">
                    {detailData.workflow_label || formatLabel(detailData.workflow_status)}
                    {detailData.approval_status ? ` · ${formatLabel(detailData.approval_status)}` : ""}
                  </div>
                </div>
                <div className="col-md-4">
                  <div className="small text-muted">Declaration Accepted</div>
                  <div className="fw-semibold text-dark">
                    {detailData.declaration_accepted ? "Yes" : "No"}
                  </div>
                </div>
                <div className="col-md-4">
                  <div className="small text-muted">Officer Name</div>
                  <div className="fw-semibold text-dark">{detailData.officer_name || "—"}</div>
                </div>
                <div className="col-md-12">
                  <div className="small text-muted">CRM Notes</div>
                  <div className="fw-semibold text-dark">{detailData.crm_notes || "—"}</div>
                </div>
              </div>

              {/* Package Benefits (if returned by detail API) */}
              {Array.isArray(detailData.package?.benefits) &&
                detailData.package.benefits.length > 0 && (
                  <div>
                    <h6 className="fw-bold mb-2">
                      Package Benefits ({detailData.package.name || detailData.package_name})
                    </h6>
                    <div className="table-responsive" style={{ overflowX: "hidden" }}>
                      <table
                        className="table table-sm table-bordered mb-0"
                        style={{ tableLayout: "fixed", width: "100%" }}
                      >
                        <thead className="table-light">
                          <tr>
                            <th style={{ width: "26%", whiteSpace: "normal" }}>Category</th>
                            <th style={{ width: "42%", whiteSpace: "normal" }}>Benefit</th>
                            <th style={{ width: "32%", whiteSpace: "normal" }}>Details</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detailData.package.benefits.map((b, i) => (
                            <tr key={i}>
                              <td className="small" style={{ whiteSpace: "normal", wordBreak: "break-word" }}>
                                {b.category || "—"}
                              </td>
                              <td className="small fw-semibold" style={{ whiteSpace: "normal", wordBreak: "break-word" }}>
                                {b.title || "—"}
                              </td>
                              <td className="small" style={{ whiteSpace: "normal", wordBreak: "break-word" }}>
                                {b.benefit_text || "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {detailData.package.eligibility_note && (
                      <div
                        className="small text-muted mt-2 p-2 rounded"
                        style={{ background: "#f8fafc", border: "1px solid #e2e8f0" }}
                      >
                        <strong>Eligibility:</strong> {detailData.package.eligibility_note}
                      </div>
                    )}
                  </div>
                )}

              {/* Family Members */}
              <div>
                <h6 className="fw-bold mb-2">
                  Family Members (
                  {Array.isArray(detailData.family_members)
                    ? detailData.family_members.length
                    : 0}
                  )
                </h6>
                {Array.isArray(detailData.family_members) &&
                detailData.family_members.length > 0 ? (
                  <div className="table-responsive">
                    <table
                      className="table table-sm table-bordered mb-0"
                      style={{ tableLayout: "fixed", width: "100%" }}
                    >
                      <thead className="table-light">
                        <tr>
                          <th style={{ width: "48px" }}>#</th>
                          <th style={{ whiteSpace: "normal" }}>Name</th>
                          <th style={{ whiteSpace: "normal" }}>Relation</th>
                          <th style={{ whiteSpace: "normal" }}>DOB</th>
                          <th style={{ whiteSpace: "normal" }}>Phone</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detailData.family_members.map((fm, i) => (
                          <tr key={i}>
                            <td>{i + 1}</td>
                            <td style={{ whiteSpace: "normal", wordBreak: "break-word" }}>{fm.name || "—"}</td>
                            <td style={{ whiteSpace: "normal", wordBreak: "break-word" }}>{fm.relation || "—"}</td>
                            <td style={{ whiteSpace: "normal", wordBreak: "break-word" }}>{fm.dob || "—"}</td>
                            <td style={{ whiteSpace: "normal", wordBreak: "break-word" }}>{fm.phone || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="small text-muted">No family members listed.</div>
                )}
              </div>

              {/* Activity Logs */}
              {Array.isArray(detailData.activity_logs) &&
                detailData.activity_logs.length > 0 && (
                  <div>
                    <h6 className="fw-bold mb-2">Activity Logs</h6>
                    <ul className="list-group list-group-flush border rounded">
                      {detailData.activity_logs.map((log, i) => (
                        <li key={i} className="list-group-item small">
                          <div className="d-flex justify-content-between">
                            <strong>{log.action || log.title || "Update"}</strong>
                            <span className="text-muted">
                              {formatDate(log.created_at || log.date)}
                            </span>
                          </div>
                          {(log.notes || log.description) && (
                            <div className="text-muted">{log.notes || log.description}</div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

              {/* WP Raw Meta */}
              {detailData.wp_raw_meta && (
                <div>
                  <button
                    type="button"
                    className="btn btn-link btn-sm p-0 text-decoration-none"
                    onClick={() => setShowRawMeta((s) => !s)}
                  >
                    {showRawMeta ? "Hide" : "Show"} WordPress Raw Meta
                  </button>
                  {showRawMeta && (
                    <pre
                      className="bg-light p-2 rounded border small mt-2 mb-0"
                      style={{ maxHeight: "220px", overflow: "auto" }}
                    >
                      {JSON.stringify(detailData.wp_raw_meta, null, 2)}
                    </pre>
                  )}
                </div>
              )}
            </div>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetailOpen(false)}>Close</Button>
          {detailData && (
            <>
              <Button
                variant="outlined"
                onClick={() => {
                  setDetailOpen(false);
                  setBenefitsModal({
                    open: true,
                    identifier:
                      detailData.id || detailData.wp_order_id || detailData.application_no,
                    member: detailData,
                  });
                }}
              >
                Package Benefits
              </Button>
              <Button
                variant="contained"
                onClick={() => {
                  setDetailOpen(false);
                  handleOpenStatusModal(detailData);
                }}
              >
                Update Status
              </Button>
            </>
          )}
        </DialogActions>
      </Dialog>

      {/* Update Status Modal */}
      <Dialog
        open={statusModalOpen}
        onClose={() => !statusSubmitting && setStatusModalOpen(false)}
        maxWidth="xs"
        fullWidth
      >
        <form onSubmit={handleSubmitStatus}>
          <DialogTitle>Update WP Order Status</DialogTitle>
          <DialogContent dividers className="d-flex flex-column gap-3">
            <div className="small text-muted">
              Order:{" "}
              <strong>
                {selectedOrder?.application_no ||
                  `WP-OMCAF-${selectedOrder?.wp_order_id || ""}`}
              </strong>{" "}
              — {selectedOrder?.full_name}
            </div>
            <div>
              <label className="form-label small fw-semibold mb-1">
                Workflow Status
              </label>
              <select
                className="form-select form-select-sm"
                value={statusForm.workflow_status}
                onChange={(e) =>
                  setStatusForm((p) => ({ ...p, workflow_status: e.target.value }))
                }
                required
              >
                {workflowStatuses.map((st) => (
                  <option key={st} value={st}>
                    {formatLabel(st)}
                  </option>
                ))}
              </select>
            </div>
            <TextField
              label="Officer Name"
              size="small"
              fullWidth
              value={statusForm.officer_name}
              onChange={(e) =>
                setStatusForm((p) => ({ ...p, officer_name: e.target.value }))
              }
            />
            <TextField
              label="CRM Notes"
              size="small"
              fullWidth
              multiline
              rows={3}
              value={statusForm.crm_notes}
              onChange={(e) =>
                setStatusForm((p) => ({ ...p, crm_notes: e.target.value }))
              }
            />
          </DialogContent>
          <DialogActions>
            <Button
              onClick={() => setStatusModalOpen(false)}
              disabled={statusSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={statusSubmitting}>
              {statusSubmitting ? "Saving..." : "Save Status"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      <MemberBenefitsModal
        open={benefitsModal.open}
        onClose={() => setBenefitsModal({ open: false, identifier: null, member: null })}
        identifier={benefitsModal.identifier}
        memberPreview={benefitsModal.member}
        api={wpBenefitsApi}
        onUpdated={refreshAll}
      />
    </>
  );
}
