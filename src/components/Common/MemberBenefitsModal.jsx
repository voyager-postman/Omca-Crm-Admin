import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  CircularProgress,
} from "@mui/material";

const todayYmd = () => new Date().toISOString().slice(0, 10);
const currentYm = () => new Date().toISOString().slice(0, 7);

const getDefaultOfficer = () =>
  localStorage.getItem("name") ||
  localStorage.getItem("username") ||
  localStorage.getItem("Role") ||
  "CRM Admin";

const formatLabel = (val) =>
  String(val || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

export default function MemberBenefitsModal({
  open,
  onClose,
  identifier,
  memberPreview = null,
  api,
  onUpdated,
}) {
  const [loading, setLoading] = useState(false);
  const [matrix, setMatrix] = useState(null);
  const [activeTab, setActiveTab] = useState("benefits"); // "benefits" | "history"
  const [eligibilityFilter, setEligibilityFilter] = useState("all"); // "all" | "eligible" | "locked"
  const [historyBenefitFilter, setHistoryBenefitFilter] = useState("all");

  // Record Usage / Override Sub-Modal
  const [usageModalOpen, setUsageModalOpen] = useState(false);
  const [activeBenefit, setActiveBenefit] = useState(null);
  const [editingUsage, setEditingUsage] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [usageForm, setUsageForm] = useState({
    beneficiary_name: "",
    action_type: "redeemed",
    status: "completed",
    benefit_period: currentYm(),
    discount_or_value: "",
    service_date: todayYmd(),
    notes: "",
    handled_by: getDefaultOfficer(),
  });

  const loadMatrix = useCallback(async () => {
    if (!open || !identifier || !api?.fetchBenefits) return;
    setLoading(true);
    try {
      const res = await api.fetchBenefits(identifier);
      const data = res?.data || res;
      setMatrix(data || null);
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to load member package benefits",
      );
      setMatrix(null);
    } finally {
      setLoading(false);
    }
  }, [open, identifier, api]);

  useEffect(() => {
    if (open) {
      setActiveTab("benefits");
      setEligibilityFilter("all");
      setHistoryBenefitFilter("all");
      loadMatrix();
    }
  }, [open, loadMatrix]);

  const member = useMemo(
    () => matrix?.member || memberPreview || {},
    [matrix, memberPreview],
  );
  const summary = matrix?.summary || {};
  const benefits = useMemo(
    () => (Array.isArray(matrix?.benefits) ? matrix.benefits : []),
    [matrix],
  );
  const allowedActionTypes = Array.isArray(matrix?.allowed_action_types)
    ? matrix.allowed_action_types
    : ["redeemed", "scheduled", "approved", "rejected", "override_unlock", "override_lock"];
  const allowedStatuses = Array.isArray(matrix?.allowed_statuses)
    ? matrix.allowed_statuses
    : ["pending", "approved", "completed", "cancelled", "rejected"];

  const beneficiaryOptions = useMemo(() => {
    const names = [];
    if (member?.full_name) names.push(member.full_name);
    if (Array.isArray(member?.family_members)) {
      member.family_members.forEach((fm) => {
        if (fm?.name && !names.includes(fm.name)) {
          names.push(fm.name);
        }
      });
    }
    return names;
  }, [member]);

  const groupedBenefits = useMemo(() => {
    const filtered = benefits.filter((b) => {
      if (eligibilityFilter === "eligible") return Boolean(b.is_eligible);
      if (eligibilityFilter === "locked") return !b.is_eligible;
      return true;
    });
    const groups = {};
    filtered.forEach((b) => {
      const cat = b.category || "General Benefits";
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(b);
    });
    return Object.entries(groups);
  }, [benefits, eligibilityFilter]);

  const allUsages = useMemo(() => {
    const rows = [];
    benefits.forEach((b) => {
      const list = Array.isArray(b.usages) ? b.usages : [];
      list.forEach((u) => {
        rows.push({
          ...u,
          _benefit: b,
          _benefitTitle: u.benefit_title || b.title,
          _benefitCategory: u.benefit_category || b.category,
          _benefitKey: u.benefit_key || b.benefit_key,
        });
      });
    });
    return rows.sort((a, b) =>
      String(b.service_date || b.created_at || "").localeCompare(
        String(a.service_date || a.created_at || ""),
      ),
    );
  }, [benefits]);

  const filteredUsages = useMemo(() => {
    if (historyBenefitFilter === "all") return allUsages;
    return allUsages.filter((u) => u._benefitKey === historyBenefitFilter);
  }, [allUsages, historyBenefitFilter]);

  const openRecordUsage = (benefit, presetAction = "redeemed") => {
    setActiveBenefit(benefit);
    setEditingUsage(null);
    setUsageForm({
      beneficiary_name: member?.full_name || "",
      action_type: presetAction,
      status:
        presetAction === "override_unlock" || presetAction === "override_lock"
          ? "approved"
          : "completed",
      benefit_period: currentYm(),
      discount_or_value: "",
      service_date: todayYmd(),
      notes: "",
      handled_by: getDefaultOfficer(),
    });
    setUsageModalOpen(true);
  };

  const openEditUsage = (benefit, usage) => {
    setActiveBenefit(benefit);
    setEditingUsage(usage);
    setUsageForm({
      beneficiary_name: usage.beneficiary_name || member?.full_name || "",
      action_type: usage.action_type || "redeemed",
      status: usage.status || "completed",
      benefit_period: usage.benefit_period || currentYm(),
      discount_or_value: usage.discount_or_value || "",
      service_date: usage.service_date || todayYmd(),
      notes: usage.notes || "",
      handled_by: usage.handled_by || getDefaultOfficer(),
    });
    setUsageModalOpen(true);
  };

  const handleQuickOverride = async (benefit, actionType) => {
    if (!identifier || !api?.recordUsage) return;
    setSubmitting(true);
    try {
      const res = await api.recordUsage(identifier, {
        benefit_key: benefit.benefit_key,
        action_type: actionType,
        notes:
          actionType === "override_unlock"
            ? "Manual CRM override unlock"
            : "Manual CRM override lock",
        handled_by: getDefaultOfficer(),
      });
      toast.success(res?.message || `Benefit ${formatLabel(actionType)} saved`);
      if (res?.data) {
        setMatrix(res.data);
      } else {
        await loadMatrix();
      }
      if (onUpdated) onUpdated();
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to update benefit override",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitUsage = async (e) => {
    e.preventDefault();
    if (!identifier || !activeBenefit) return;
    setSubmitting(true);
    try {
      let res;
      if (editingUsage?.id) {
        res = await api.updateUsage(identifier, editingUsage.id, {
          status: usageForm.status,
          service_date: usageForm.service_date || undefined,
          discount_or_value: usageForm.discount_or_value || undefined,
          notes: usageForm.notes || undefined,
          handled_by: usageForm.handled_by || getDefaultOfficer(),
        });
      } else {
        res = await api.recordUsage(identifier, {
          benefit_key: activeBenefit.benefit_key,
          beneficiary_name: usageForm.beneficiary_name || member?.full_name || "",
          action_type: usageForm.action_type,
          status: usageForm.status,
          benefit_period: usageForm.benefit_period || undefined,
          discount_or_value: usageForm.discount_or_value || undefined,
          service_date: usageForm.service_date || undefined,
          notes: usageForm.notes || undefined,
          handled_by: usageForm.handled_by || getDefaultOfficer(),
        });
      }
      toast.success(res?.message || "Benefit usage saved successfully");
      setUsageModalOpen(false);
      if (res?.data) {
        setMatrix(res.data);
      } else {
        await loadMatrix();
      }
      if (onUpdated) onUpdated();
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to save benefit usage",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteUsage = async (usage) => {
    if (!identifier || !usage?.id || !api?.deleteUsage) return;
    if (!window.confirm("Delete this benefit usage record?")) return;
    setSubmitting(true);
    try {
      const res = await api.deleteUsage(identifier, usage.id, getDefaultOfficer());
      toast.success(res?.message || "Benefit usage deleted");
      if (res?.data) {
        setMatrix(res.data);
      } else {
        await loadMatrix();
      }
      if (onUpdated) onUpdated();
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to delete benefit usage",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        maxWidth="lg"
        fullWidth
        scroll="paper"
        sx={{ zIndex: 1400 }}
        PaperProps={{
          sx: {
            borderRadius: "16px",
            maxHeight: "88vh",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            margin: "16px",
          },
        }}
      >
        {/* Modal Header */}
        <DialogTitle
          className="d-flex align-items-center justify-content-between gap-2"
          style={{
            background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
            color: "#ffffff",
            padding: "14px 20px",
            flexShrink: 0,
          }}
        >
          <div className="d-flex align-items-center gap-3 min-w-0">
            <div
              style={{
                width: "38px",
                height: "38px",
                borderRadius: "10px",
                background: "rgba(34, 199, 184, 0.2)",
                color: "#22c7b8",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "17px",
                flexShrink: 0,
              }}
            >
              <i className="fa fa-gift" />
            </div>
            <div className="min-w-0">
              <div className="fw-bold text-truncate" style={{ fontSize: "15px" }}>
                {member?.full_name || "Member"} — Package Benefits
              </div>
              <div style={{ fontSize: "12px", color: "#cbd5e1" }}>
                {member?.application_no || member?.membership_id || identifier}
                {member?.package_name ? ` · ${member.package_name}` : ""}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={loadMatrix}
            disabled={loading}
            style={{
              background: "rgba(255,255,255,0.12)",
              color: "#ffffff",
              border: "1px solid rgba(255,255,255,0.2)",
              fontSize: "12px",
            }}
          >
            <i className={`fa fa-refresh me-1 ${loading ? "fa-spin" : ""}`} />
            Refresh
          </button>
        </DialogTitle>

        <DialogContent
          dividers
          sx={{
            overflowY: "auto",
            flex: "1 1 auto",
            maxHeight: "calc(88vh - 125px)",
            padding: "18px 20px",
            backgroundColor: "#f8fafc",
          }}
        >
          {loading && !matrix ? (
            <div className="text-center py-5">
              <CircularProgress size={32} />
              <p className="text-muted small mt-2 mb-0">
                Loading package benefits matrix...
              </p>
            </div>
          ) : !matrix ? (
            <div className="text-center py-4 text-muted">
              No benefits data found for this member.
            </div>
          ) : (
            <div className="d-flex flex-column gap-3">
              {/* Top Member Eligibility Strip + KPIs */}
              <div className="row g-2">
                <div className="col-lg-5 col-12">
                  <div className="bg-white rounded-3 border p-3 h-100 d-flex flex-column justify-content-between">
                    <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                      <span className="small text-muted fw-semibold">
                        Eligibility Overview
                      </span>
                      <span className="badge bg-primary-subtle text-primary border border-primary-subtle">
                        {member.consecutive_paid_months ?? 0} Paid Month(s)
                      </span>
                    </div>
                    <div className="d-flex flex-wrap gap-2">
                      <span
                        className="badge px-2 py-1"
                        style={{
                          background: member.general_consultation_eligible
                            ? "#dcfce7"
                            : "#fef3c7",
                          color: member.general_consultation_eligible
                            ? "#15803d"
                            : "#b45309",
                          fontSize: "11px",
                        }}
                      >
                        <i
                          className={`fa ${
                            member.general_consultation_eligible
                              ? "fa-check-circle"
                              : "fa-lock"
                          } me-1`}
                        />
                        General Consultation:{" "}
                        {member.general_consultation_eligible ? "Eligible" : "Locked"}
                      </span>
                      <span
                        className="badge px-2 py-1"
                        style={{
                          background: member.full_benefits_eligible
                            ? "#dcfce7"
                            : "#f1f5f9",
                          color: member.full_benefits_eligible
                            ? "#15803d"
                            : "#475569",
                          fontSize: "11px",
                        }}
                      >
                        <i
                          className={`fa ${
                            member.full_benefits_eligible ? "fa-unlock" : "fa-clock-o"
                          } me-1`}
                        />
                        Full Benefits (6m+):{" "}
                        {member.full_benefits_eligible ? "Unlocked" : "Waiting Period"}
                      </span>
                    </div>
                  </div>
                </div>

                {[
                  {
                    label: "Total Benefits",
                    val: summary.total_benefits ?? benefits.length,
                    color: "#0284c7",
                    bg: "#eff6ff",
                    icon: "fa-list-ul",
                  },
                  {
                    label: "Eligible",
                    val: summary.eligible_benefits ?? 0,
                    color: "#16a34a",
                    bg: "#ecfdf5",
                    icon: "fa-check-circle",
                  },
                  {
                    label: "Locked",
                    val: summary.locked_benefits ?? 0,
                    color: "#d97706",
                    bg: "#fffbeb",
                    icon: "fa-lock",
                  },
                  {
                    label: "Total Usages",
                    val: summary.total_usages ?? allUsages.length,
                    color: "#7c3aed",
                    bg: "#faf5ff",
                    icon: "fa-history",
                  },
                ].map((kpi) => (
                  <div key={kpi.label} className="col-lg col-sm-3 col-6">
                    <div
                      className="bg-white rounded-3 border p-3 h-100 d-flex align-items-center justify-content-between"
                      style={{ borderLeft: `4px solid ${kpi.color}` }}
                    >
                      <div>
                        <div className="small text-muted fw-semibold">{kpi.label}</div>
                        <div className="fs-4 fw-bold" style={{ color: kpi.color }}>
                          {kpi.val}
                        </div>
                      </div>
                      <div
                        style={{
                          width: "34px",
                          height: "34px",
                          borderRadius: "8px",
                          background: kpi.bg,
                          color: kpi.color,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <i className={`fa ${kpi.icon}`} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Clean Section Tabs + Filter Pills */}
              <div className="bg-white rounded-3 border p-2 px-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
                <div className="d-flex align-items-center gap-2">
                  <button
                    type="button"
                    className={`btn btn-sm fw-semibold ${
                      activeTab === "benefits"
                        ? "btn-primary"
                        : "btn-outline-secondary"
                    }`}
                    onClick={() => setActiveTab("benefits")}
                  >
                    <i className="fa fa-medkit me-1" />
                    Package Benefits ({benefits.length})
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm fw-semibold ${
                      activeTab === "history"
                        ? "btn-primary"
                        : "btn-outline-secondary"
                    }`}
                    onClick={() => setActiveTab("history")}
                  >
                    <i className="fa fa-history me-1" />
                    Usage History ({allUsages.length})
                  </button>
                </div>

                {activeTab === "benefits" ? (
                  <div className="d-flex align-items-center gap-1">
                    {[
                      { key: "all", label: "All" },
                      { key: "eligible", label: "Eligible Only" },
                      { key: "locked", label: "Locked Only" },
                    ].map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => setEligibilityFilter(f.key)}
                        className={`btn btn-sm ${
                          eligibilityFilter === f.key
                            ? "btn-dark"
                            : "btn-light border text-muted"
                        }`}
                        style={{ fontSize: "11px", padding: "3px 10px" }}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="d-flex align-items-center gap-2">
                    <select
                      className="form-select form-select-sm"
                      style={{ minWidth: "220px", fontSize: "12px" }}
                      value={historyBenefitFilter}
                      onChange={(e) => setHistoryBenefitFilter(e.target.value)}
                    >
                      <option value="all">All Benefits ({allUsages.length})</option>
                      {benefits.map((b) => (
                        <option key={b.benefit_key} value={b.benefit_key}>
                          {b.title} ({b.usage_count_total ?? 0})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* TAB 1: GROUPED BENEFIT CARDS */}
              {activeTab === "benefits" && (
                <div className="d-flex flex-column gap-3">
                  {groupedBenefits.length === 0 ? (
                    <div className="bg-white rounded-3 border p-4 text-center text-muted small">
                      No benefits match the selected filter.
                    </div>
                  ) : (
                    groupedBenefits.map(([category, items]) => (
                      <div key={category} className="bg-white rounded-3 border overflow-hidden">
                        <div
                          className="px-3 py-2 border-bottom d-flex align-items-center justify-content-between"
                          style={{ background: "#f1f5f9" }}
                        >
                          <span className="fw-bold text-dark" style={{ fontSize: "13px" }}>
                            {category}
                          </span>
                          <span className="badge bg-white text-secondary border">
                            {items.length} benefit{items.length > 1 ? "s" : ""}
                          </span>
                        </div>
                        <div className="p-3">
                          <div className="row g-2">
                            {items.map((b) => {
                              const usagesCount = Array.isArray(b.usages)
                                ? b.usages.length
                                : b.usage_count_total ?? 0;
                              return (
                                <div key={b.benefit_key} className="col-md-6 col-12">
                                  <div
                                    className="h-100 rounded-3 border p-3 d-flex flex-column justify-content-between gap-2"
                                    style={{
                                      background: b.is_eligible ? "#ffffff" : "#fafafa",
                                      borderLeft: `4px solid ${
                                        b.is_eligible ? "#16a34a" : "#f59e0b"
                                      }`,
                                    }}
                                  >
                                    <div>
                                      <div className="d-flex align-items-start justify-content-between gap-2">
                                        <div className="fw-bold text-dark" style={{ fontSize: "13px" }}>
                                          {b.title}
                                        </div>
                                        <span
                                          className="badge flex-shrink-0"
                                          style={{
                                            background: b.is_eligible ? "#dcfce7" : "#fef3c7",
                                            color: b.is_eligible ? "#15803d" : "#b45309",
                                            fontSize: "11px",
                                          }}
                                        >
                                          {b.is_eligible
                                            ? "Eligible"
                                            : `Locked (${b.required_months || 6}m)`}
                                        </span>
                                      </div>
                                      <div className="text-muted small mt-1">
                                        {b.benefit_text}
                                      </div>
                                      {b.eligibility_note && (
                                        <div
                                          className="text-muted mt-1"
                                          style={{ fontSize: "11px" }}
                                        >
                                          {b.eligibility_note}
                                        </div>
                                      )}
                                    </div>

                                    <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pt-2 border-top">
                                      <div className="d-flex align-items-center gap-2 small text-muted">
                                        <span>
                                          Used: <strong className="text-dark">{b.usage_count_total ?? 0}</strong>
                                        </span>
                                        <span>·</span>
                                        <span>Month: {b.usage_count_this_month ?? 0}</span>
                                        <span>·</span>
                                        <span>Year: {b.usage_count_this_year ?? 0}</span>
                                      </div>

                                      <div className="d-flex flex-wrap gap-1">
                                        <button
                                          type="button"
                                          className="btn btn-primary btn-sm"
                                          style={{ fontSize: "11px", padding: "3px 9px" }}
                                          onClick={() => openRecordUsage(b, "redeemed")}
                                          disabled={submitting}
                                        >
                                          <i className="fa fa-plus me-1" />
                                          Record
                                        </button>
                                        {!b.is_eligible ? (
                                          <button
                                            type="button"
                                            className="btn btn-outline-success btn-sm"
                                            style={{ fontSize: "11px", padding: "3px 9px" }}
                                            onClick={() =>
                                              handleQuickOverride(b, "override_unlock")
                                            }
                                            disabled={submitting}
                                          >
                                            <i className="fa fa-unlock me-1" />
                                            Unlock
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            className="btn btn-outline-warning btn-sm"
                                            style={{ fontSize: "11px", padding: "3px 9px" }}
                                            onClick={() =>
                                              handleQuickOverride(b, "override_lock")
                                            }
                                            disabled={submitting}
                                          >
                                            <i className="fa fa-lock me-1" />
                                            Lock
                                          </button>
                                        )}
                                        {usagesCount > 0 && (
                                          <button
                                            type="button"
                                            className="btn btn-outline-secondary btn-sm"
                                            style={{ fontSize: "11px", padding: "3px 9px" }}
                                            onClick={() => {
                                              setHistoryBenefitFilter(b.benefit_key);
                                              setActiveTab("history");
                                            }}
                                          >
                                            History ({usagesCount})
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB 2: CLEAN STANDALONE USAGE HISTORY */}
              {activeTab === "history" && (
                <div className="bg-white rounded-3 border overflow-hidden">
                  {filteredUsages.length === 0 ? (
                    <div className="p-5 text-center text-muted small">
                      <i className="fa fa-history fa-2x mb-2 d-block opacity-50" />
                      No usage history recorded yet.
                    </div>
                  ) : (
                    <div className="table-responsive">
                      <table className="table table-hover align-middle mb-0">
                        <thead className="table-light">
                          <tr>
                            <th>Date / Period</th>
                            <th>Benefit</th>
                            <th>Beneficiary</th>
                            <th>Action &amp; Status</th>
                            <th>Discount / Value</th>
                            <th>Notes &amp; Handled By</th>
                            <th className="text-end">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredUsages.map((u) => (
                            <tr key={u.id}>
                              <td className="small">
                                <div className="fw-semibold text-dark">
                                  {u.service_date || "—"}
                                </div>
                                <div className="text-muted" style={{ fontSize: "11px" }}>
                                  Period: {u.benefit_period || "—"}
                                </div>
                              </td>
                              <td className="small" style={{ whiteSpace: "normal" }}>
                                <div className="fw-semibold text-dark">
                                  {u._benefitTitle}
                                </div>
                                <div className="text-muted" style={{ fontSize: "11px" }}>
                                  {u._benefitCategory}
                                </div>
                              </td>
                              <td className="small">{u.beneficiary_name || "—"}</td>
                              <td className="small">
                                <span className="badge bg-info-subtle text-info-emphasis border border-info-subtle me-1">
                                  {formatLabel(u.action_type)}
                                </span>
                                <span className="badge bg-secondary-subtle text-secondary-emphasis border border-secondary-subtle">
                                  {formatLabel(u.status)}
                                </span>
                              </td>
                              <td className="small fw-semibold">
                                {u.discount_or_value || "—"}
                              </td>
                              <td className="small" style={{ whiteSpace: "normal" }}>
                                <div>{u.notes || "—"}</div>
                                {u.handled_by && (
                                  <div className="text-muted" style={{ fontSize: "11px" }}>
                                    By: {u.handled_by}
                                  </div>
                                )}
                              </td>
                              <td className="text-end">
                                <div className="d-inline-flex gap-1">
                                  <button
                                    type="button"
                                    className="btn btn-outline-primary btn-sm"
                                    onClick={() => openEditUsage(u._benefit, u)}
                                    disabled={submitting}
                                    title="Edit usage"
                                  >
                                    <i className="fa fa-edit" />
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-outline-danger btn-sm"
                                    onClick={() => handleDeleteUsage(u)}
                                    disabled={submitting}
                                    title="Delete usage"
                                  >
                                    <i className="fa fa-trash" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </DialogContent>

        <DialogActions style={{ flexShrink: 0, background: "#ffffff" }}>
          <Button onClick={onClose} variant="outlined" size="small">
            Close
          </Button>
        </DialogActions>
      </Dialog>

      {/* Record / Edit Usage Sub-Modal */}
      <Dialog
        open={usageModalOpen}
        onClose={() => !submitting && setUsageModalOpen(false)}
        maxWidth="xs"
        fullWidth
        sx={{ zIndex: 1450 }}
      >
        <form onSubmit={handleSubmitUsage}>
          <DialogTitle>
            {editingUsage ? "Update Benefit Usage" : "Record Benefit Usage"}
          </DialogTitle>
          <DialogContent dividers className="d-flex flex-column gap-3">
            <div className="small text-muted">
              Benefit: <strong>{activeBenefit?.title}</strong>
            </div>

            {!editingUsage && (
              <>
                <div>
                  <label className="form-label small fw-semibold mb-1">
                    Beneficiary Name
                  </label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    list="beneficiary-name-options"
                    value={usageForm.beneficiary_name}
                    onChange={(e) =>
                      setUsageForm((p) => ({ ...p, beneficiary_name: e.target.value }))
                    }
                    placeholder="Member or family member name"
                  />
                  <datalist id="beneficiary-name-options">
                    {beneficiaryOptions.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="form-label small fw-semibold mb-1">
                    Action Type
                  </label>
                  <select
                    className="form-select form-select-sm"
                    value={usageForm.action_type}
                    onChange={(e) =>
                      setUsageForm((p) => ({ ...p, action_type: e.target.value }))
                    }
                  >
                    {allowedActionTypes.map((at) => (
                      <option key={at} value={at}>
                        {formatLabel(at)}
                      </option>
                    ))}
                  </select>
                </div>

                <TextField
                  label="Benefit Period (YYYY-MM)"
                  size="small"
                  fullWidth
                  value={usageForm.benefit_period}
                  onChange={(e) =>
                    setUsageForm((p) => ({ ...p, benefit_period: e.target.value }))
                  }
                />
              </>
            )}

            <div>
              <label className="form-label small fw-semibold mb-1">Status</label>
              <select
                className="form-select form-select-sm"
                value={usageForm.status}
                onChange={(e) =>
                  setUsageForm((p) => ({ ...p, status: e.target.value }))
                }
              >
                {allowedStatuses.map((st) => (
                  <option key={st} value={st}>
                    {formatLabel(st)}
                  </option>
                ))}
              </select>
            </div>

            <TextField
              label="Service Date"
              type="date"
              size="small"
              fullWidth
              InputLabelProps={{ shrink: true }}
              value={usageForm.service_date}
              onChange={(e) =>
                setUsageForm((p) => ({ ...p, service_date: e.target.value }))
              }
            />

            <TextField
              label="Discount / Value (e.g. 100% Free, 50% Off)"
              size="small"
              fullWidth
              value={usageForm.discount_or_value}
              onChange={(e) =>
                setUsageForm((p) => ({ ...p, discount_or_value: e.target.value }))
              }
            />

            <TextField
              label="Handled By"
              size="small"
              fullWidth
              value={usageForm.handled_by}
              onChange={(e) =>
                setUsageForm((p) => ({ ...p, handled_by: e.target.value }))
              }
            />

            <TextField
              label="Notes"
              size="small"
              fullWidth
              multiline
              rows={2}
              value={usageForm.notes}
              onChange={(e) =>
                setUsageForm((p) => ({ ...p, notes: e.target.value }))
              }
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setUsageModalOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={submitting}>
              {submitting ? "Saving..." : editingUsage ? "Update" : "Save Usage"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </>
  );
}
