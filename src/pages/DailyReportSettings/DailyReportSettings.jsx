import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  CircularProgress,
} from "@mui/material";
import Swal from "sweetalert2";
import { toast } from "react-toastify";
import {
  fetchDailyReportSettings,
  fetchDailyReportStaff,
  saveDailyReportSettings,
  previewDailyReport,
  sendDailyReportNow,
} from "../../services/dailyReportApi";

const pad2 = (n) => String(Number(n) || 0).padStart(2, "0");

const formatDateTime = (raw) => {
  if (!raw) return "Never";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const isAdminOrSubAdminRole = () => {
  const role = (localStorage.getItem("Role") || localStorage.getItem("role") || "")
    .trim()
    .toLowerCase();
  return (
    role === "admin" ||
    role === "sub-admin" ||
    role === "sub admin" ||
    role === "subadmin"
  );
};

export default function DailyReportSettings() {
  const allowed = useMemo(() => isAdminOrSubAdminRole(), []);

  const [loading, setLoading] = useState(true);
  const [staffLoading, setStaffLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [sendingNow, setSendingNow] = useState(false);

  const [enabled, setEnabled] = useState(false);
  const [sendTimeHour, setSendTimeHour] = useState(8);
  const [sendTimeMinute, setSendTimeMinute] = useState(0);
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [includeEmail, setIncludeEmail] = useState(true);
  const [includeWhatsApp, setIncludeWhatsApp] = useState(true);

  // Map of userId -> { userId, sendEmail, sendWhatsApp }
  const [recipientMap, setRecipientMap] = useState({});
  const [staffList, setStaffList] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState("");

  const [lastRunAt, setLastRunAt] = useState(null);
  const [lastRunStatus, setLastRunStatus] = useState(null);
  const [lastDeliverySummary, setLastDeliverySummary] = useState(null);
  const [allRoles, setAllRoles] = useState([]);

  const [previewModal, setPreviewModal] = useState({
    open: false,
    data: null,
  });

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchDailyReportSettings();
      const data = res?.data ?? res ?? {};
      setEnabled(Boolean(data.enabled));
      setSendTimeHour(
        data.sendTimeHour !== undefined && data.sendTimeHour !== null
          ? Number(data.sendTimeHour)
          : 8,
      );
      setSendTimeMinute(
        data.sendTimeMinute !== undefined && data.sendTimeMinute !== null
          ? Number(data.sendTimeMinute)
          : 0,
      );
      setTimezone(data.timezone || "Asia/Kolkata");
      const emailChannel =
        data.channels?.email !== undefined
          ? data.channels.email
          : data.includeEmail;
      const whatsappChannel =
        data.channels?.whatsapp !== undefined
          ? data.channels.whatsapp
          : data.includeWhatsApp;
      setIncludeEmail(emailChannel !== undefined ? Boolean(emailChannel) : true);
      setIncludeWhatsApp(
        whatsappChannel !== undefined ? Boolean(whatsappChannel) : true,
      );
      setLastRunAt(data.lastRunAt || null);
      setLastRunStatus(data.lastRunStatus || null);
      setLastDeliverySummary(data.lastDeliverySummary || null);

      const nextMap = {};
      if (Array.isArray(data.recipients)) {
        data.recipients.forEach((rec) => {
          const uid = rec.userId || rec._id || rec.id;
          if (!uid) return;
          nextMap[uid] = {
            userId: uid,
            sendEmail: Boolean(rec.sendEmail),
            sendWhatsApp: Boolean(rec.sendWhatsApp),
          };
        });
      }
      setRecipientMap(nextMap);
    } catch (err) {
      console.error("Failed to load daily report settings:", err);
      toast.error(
        err.response?.data?.message ||
          err.message ||
          "Failed to load Daily AI Report settings",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadStaff = useCallback(async (search = "", role = "") => {
    setStaffLoading(true);
    try {
      const res = await fetchDailyReportStaff({ search, role });
      const list = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
        ? res
        : [];
      setStaffList(list);
      if (!search && !role) {
        const rolesSet = new Set();
        list.forEach((s) => {
          if (s.role) rolesSet.add(s.role);
        });
        setAllRoles(Array.from(rolesSet).sort());
      }
    } catch (err) {
      console.error("Failed to load staff list:", err);
      toast.error(
        err.response?.data?.message || err.message || "Failed to load staff list",
      );
    } finally {
      setStaffLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!allowed) {
      setLoading(false);
      return;
    }
    loadSettings();
    loadStaff("", "");
  }, [allowed, loadSettings, loadStaff]);

  useEffect(() => {
    if (!allowed) return undefined;
    const timer = setTimeout(() => {
      loadStaff(searchTerm, roleFilter);
    }, 300);
    return () => clearTimeout(timer);
  }, [allowed, searchTerm, roleFilter, loadStaff]);

  const availableRoles = useMemo(() => {
    if (allRoles.length > 0) return allRoles;
    const roles = new Set();
    staffList.forEach((s) => {
      if (s.role) roles.add(s.role);
    });
    return Array.from(roles).sort();
  }, [allRoles, staffList]);

  const selectedRecipientsPayload = useMemo(() => {
    return Object.values(recipientMap).filter(
      (r) => r.sendEmail || r.sendWhatsApp,
    );
  }, [recipientMap]);

  const handleToggleRecipientChannel = (staff, channel, checked) => {
    const uid = staff.userId || staff._id || staff.id;
    if (!uid) return;
    setRecipientMap((prev) => {
      const existing = prev[uid] || {
        userId: uid,
        sendEmail: false,
        sendWhatsApp: false,
      };
      const updated = {
        ...existing,
        [channel]: checked,
      };
      if (!updated.sendEmail && !updated.sendWhatsApp) {
        const copy = { ...prev };
        delete copy[uid];
        return copy;
      }
      return {
        ...prev,
        [uid]: updated,
      };
    });
  };

  const handleSelectAllChannel = (channel, flagKey, checked) => {
    setRecipientMap((prev) => {
      const next = { ...prev };
      staffList.forEach((staff) => {
        const uid = staff.userId || staff._id || staff.id;
        if (!uid) return;
        if (checked && !staff[flagKey]) return;
        const existing = next[uid] || {
          userId: uid,
          sendEmail: false,
          sendWhatsApp: false,
        };
        const updated = {
          ...existing,
          [channel]: checked ? Boolean(staff[flagKey]) : false,
        };
        if (!updated.sendEmail && !updated.sendWhatsApp) {
          delete next[uid];
        } else {
          next[uid] = updated;
        }
      });
      return next;
    });
  };

  const handleTimeChange = (value) => {
    if (!value || !value.includes(":")) return;
    const [hh, mm] = value.split(":").map((v) => Number(v));
    if (!Number.isNaN(hh)) setSendTimeHour(hh);
    if (!Number.isNaN(mm)) setSendTimeMinute(mm);
  };

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      const payload = {
        enabled,
        sendTimeHour,
        sendTimeMinute,
        timezone: timezone || "Asia/Kolkata",
        includeEmail,
        includeWhatsApp,
        channels: {
          email: includeEmail,
          whatsapp: includeWhatsApp,
        },
        recipients: selectedRecipientsPayload,
      };
      const res = await saveDailyReportSettings(payload);
      if (res?.data) {
        setLastRunAt(res.data.lastRunAt ?? lastRunAt);
        setLastRunStatus(res.data.lastRunStatus ?? lastRunStatus);
        setLastDeliverySummary(
          res.data.lastDeliverySummary ?? lastDeliverySummary,
        );
      }
      Swal.fire(
        "Settings Saved!",
        `Daily AI Report schedule (${pad2(sendTimeHour)}:${pad2(sendTimeMinute)} ${timezone}) updated successfully.`,
        "success",
      );
    } catch (err) {
      console.error("Failed to save settings:", err);
      toast.error(
        err.response?.data?.message ||
          err.message ||
          "Failed to save settings",
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewReport = async () => {
    setPreviewLoading(true);
    try {
      const res = await previewDailyReport();
      const data = res?.data ?? res ?? {};
      setPreviewModal({
        open: true,
        data,
      });
    } catch (err) {
      console.error("Failed to preview daily report:", err);
      toast.error(
        err.response?.data?.message ||
          err.message ||
          "Failed to load report preview",
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleSendNow = async (specificUserIds = null) => {
    const isTestSingle =
      Array.isArray(specificUserIds) && specificUserIds.length > 0;
    const confirm = await Swal.fire({
      title: isTestSingle
        ? "Send Test Report to Selected User?"
        : "Send Daily AI Report Now?",
      text: isTestSingle
        ? "This will immediately send the Daily AI Report to the selected staff member."
        : `This will immediately send the Daily AI Report to all saved recipients (${selectedRecipientsPayload.length} configured).`,
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Yes, Send Now",
      confirmButtonColor: "#0d6efd",
    });
    if (!confirm.isConfirmed) return;

    setSendingNow(true);
    try {
      const res = await sendDailyReportNow(specificUserIds);
      if (res?.status) {
        setLastRunStatus(res.status);
        setLastRunAt(new Date().toISOString());
      }
      if (res?.summary) {
        setLastDeliverySummary(res.summary);
      }
      Swal.fire(
        "Report Sent!",
        res?.message || "Daily AI Report dispatched successfully.",
        "success",
      );
      await loadSettings();
    } catch (err) {
      console.error("Failed to send report now:", err);
      toast.error(
        err.response?.data?.message ||
          err.message ||
          "Failed to send Daily AI Report",
      );
    } finally {
      setSendingNow(false);
    }
  };

  if (!allowed) {
    return (
      <div className="page-wrapper">
        <div className="content">
          <div className="card border-0 shadow-sm mt-3">
            <div className="card-body text-center py-5">
              <i className="fa fa-lock text-danger mb-3" style={{ fontSize: "38px" }} />
              <h5 className="fw-bold mb-1">Admin Access Required</h5>
              <p className="text-muted mb-0">
                Only Admin and Sub-Admin users can access Daily AI Report Settings.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const timeInputValue = `${pad2(sendTimeHour)}:${pad2(sendTimeMinute)}`;
  const deliveryResults = Array.isArray(lastDeliverySummary?.results)
    ? lastDeliverySummary.results
    : [];

  return (
    <div className="page-wrapper">
      <div className="content">
        {/* Page Header */}
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
          <div>
            <h4 className="fw-bold mb-1">
              <i className="fa fa-magic text-primary me-2" />
              Daily AI Report Settings
            </h4>
            <p className="text-muted mb-0" style={{ fontSize: "13px" }}>
              Configure automated daily CRM AI summary delivery via Email &amp; WhatsApp
            </p>
          </div>
          <div className="d-flex flex-wrap align-items-center gap-2">
            <button
              type="button"
              className="btn btn-outline-info btn-sm"
              onClick={handlePreviewReport}
              disabled={previewLoading || loading}
            >
              <i className={`fa ${previewLoading ? "fa-spinner fa-spin" : "fa-eye"} me-1`} />
              {previewLoading ? "Loading Preview..." : "Preview Report"}
            </button>
            <button
              type="button"
              className="btn btn-outline-warning btn-sm text-dark fw-semibold"
              onClick={() => handleSendNow(null)}
              disabled={sendingNow || loading}
            >
              <i className={`fa ${sendingNow ? "fa-spinner fa-spin" : "fa-paper-plane"} me-1`} />
              {sendingNow ? "Sending..." : "Send Report Now"}
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm fw-semibold"
              onClick={handleSaveSettings}
              disabled={saving || loading}
            >
              <i className={`fa ${saving ? "fa-spinner fa-spin" : "fa-save"} me-1`} />
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="card border-0 shadow-sm">
            <div className="card-body text-center py-5">
              <CircularProgress size={32} />
              <div className="text-muted mt-2">Loading Daily AI Report settings...</div>
            </div>
          </div>
        ) : (
          <div className="row g-3">
            {/* Schedule & Master Controls Card */}
            <div className="col-lg-12">
              <div className="card border-0 shadow-sm">
                <div className="card-body">
                  <div className="row g-3 align-items-center">
                    <div className="col-md-3">
                      <div className="p-3 rounded border h-100 d-flex align-items-center justify-content-between" style={{ background: enabled ? "#ecfdf5" : "#f8fafc" }}>
                        <div>
                          <div className="fw-bold" style={{ fontSize: "14px" }}>
                            Enable Daily AI Report
                          </div>
                          <div className="text-muted" style={{ fontSize: "12px" }}>
                            {enabled ? "Cron schedule active" : "Currently paused"}
                          </div>
                        </div>
                        <div className="form-check form-switch m-0">
                          <input
                            className="form-check-input"
                            type="checkbox"
                            role="switch"
                            id="daily-report-enabled"
                            checked={enabled}
                            onChange={(e) => setEnabled(e.target.checked)}
                            style={{ width: "44px", height: "22px", cursor: "pointer" }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="col-md-3">
                      <label htmlFor="daily-report-time" className="form-label fw-semibold mb-1" style={{ fontSize: "13px" }}>
                        Schedule Time
                      </label>
                      <div className="input-group input-group-sm">
                        <input
                          id="daily-report-time"
                          type="time"
                          className="form-control"
                          value={timeInputValue}
                          onChange={(e) => handleTimeChange(e.target.value)}
                        />
                        <span className="input-group-text bg-light fw-semibold">
                          {timezone || "Asia/Kolkata"}
                        </span>
                      </div>
                    </div>

                    <div className="col-md-3">
                      <div className="fw-semibold mb-1" style={{ fontSize: "13px" }}>
                        Delivery Channels
                      </div>
                      <div className="d-flex align-items-center gap-3">
                        <div className="form-check form-switch">
                          <input
                            className="form-check-input"
                            type="checkbox"
                            id="include-email-toggle"
                            checked={includeEmail}
                            onChange={(e) => setIncludeEmail(e.target.checked)}
                          />
                          <label className="form-check-label" htmlFor="include-email-toggle" style={{ fontSize: "13px" }}>
                            <i className="fa fa-envelope-o me-1 text-primary" /> Email
                          </label>
                        </div>
                        <div className="form-check form-switch">
                          <input
                            className="form-check-input"
                            type="checkbox"
                            id="include-whatsapp-toggle"
                            checked={includeWhatsApp}
                            onChange={(e) => setIncludeWhatsApp(e.target.checked)}
                          />
                          <label className="form-check-label" htmlFor="include-whatsapp-toggle" style={{ fontSize: "13px" }}>
                            <i className="fa-brands fa-whatsapp me-1 text-success" /> WhatsApp
                          </label>
                        </div>
                      </div>
                    </div>

                    <div className="col-md-3">
                      <div className="p-2 rounded border bg-light" style={{ fontSize: "12.5px" }}>
                        <div className="d-flex justify-content-between">
                          <span className="text-muted">Recipients Configured:</span>
                          <strong>{selectedRecipientsPayload.length}</strong>
                        </div>
                        <div className="d-flex justify-content-between mt-1">
                          <span className="text-muted">Last Run:</span>
                          <strong>{formatDateTime(lastRunAt)}</strong>
                        </div>
                        {lastRunStatus && (
                          <div className="d-flex justify-content-between mt-1">
                            <span className="text-muted">Last Status:</span>
                            <span
                              className={`badge ${
                                String(lastRunStatus).toLowerCase().includes("success") ||
                                String(lastRunStatus).toLowerCase() === "sent"
                                  ? "bg-success"
                                  : String(lastRunStatus).toLowerCase().includes("fail")
                                  ? "bg-danger"
                                  : "bg-info text-dark"
                              }`}
                            >
                              {lastRunStatus}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Staff & Admin Selector Table */}
            <div className="col-lg-12">
              <div className="card border-0 shadow-sm" style={{ overflow: "hidden" }}>
                <div className="card-header bg-white d-flex flex-wrap align-items-center justify-content-between gap-2 py-3">
                  <div>
                    <h6 className="fw-bold mb-0">
                      Recipients ({selectedRecipientsPayload.length} selected)
                    </h6>
                    <small className="text-muted">
                      Select Admin &amp; Staff members and their Email / WhatsApp delivery preferences
                    </small>
                  </div>
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Search staff by name, email, phone..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      style={{ width: "230px" }}
                    />
                    <select
                      className="form-select form-select-sm"
                      value={roleFilter}
                      onChange={(e) => setRoleFilter(e.target.value)}
                      style={{ width: "160px" }}
                    >
                      <option value="">All Roles</option>
                      {availableRoles.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-outline-primary btn-sm"
                      onClick={() => handleSelectAllChannel("sendEmail", "hasEmail", true)}
                    >
                      All Email
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-success btn-sm"
                      onClick={() => handleSelectAllChannel("sendWhatsApp", "hasWhatsApp", true)}
                    >
                      All WhatsApp
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-secondary btn-sm"
                      onClick={() => setRecipientMap({})}
                    >
                      Clear All
                    </button>
                  </div>
                </div>

                <div className="card-body p-0">
                  {staffLoading ? (
                    <div className="text-center py-4 text-muted">
                      <CircularProgress size={24} className="me-2" /> Loading staff...
                    </div>
                  ) : staffList.length === 0 ? (
                    <div className="text-center py-4 text-muted">
                      No active staff or admin users found.
                    </div>
                  ) : (
                    <div
                      className="table-responsive"
                      style={{
                        maxHeight: "420px",
                        overflowY: "auto",
                        overflowX: "auto",
                        position: "relative",
                      }}
                    >
                      <table className="table table-hover align-middle mb-0">
                        <thead className="table-light" style={{ position: "sticky", top: 0, zIndex: 1 }}>
                          <tr>
                            <th>Staff / Admin</th>
                            <th>Role</th>
                            <th>Email</th>
                            <th>Phone / WhatsApp</th>
                            <th className="text-center">Send Email</th>
                            <th className="text-center">Send WhatsApp</th>
                            <th className="text-end">Test</th>
                          </tr>
                        </thead>
                        <tbody>
                          {staffList.map((staff) => {
                            const uid = staff.userId || staff._id || staff.id;
                            const rec = recipientMap[uid] || {
                              sendEmail: false,
                              sendWhatsApp: false,
                            };
                            const hasEmail = Boolean(staff.hasEmail);
                            const hasWhatsApp = Boolean(staff.hasWhatsApp);
                            return (
                              <tr key={uid}>
                                <td>
                                  <div className="fw-semibold" style={{ fontSize: "13.5px" }}>
                                    {staff.name || "—"}
                                  </div>
                                </td>
                                <td>
                                  <span className="badge bg-light text-dark border">
                                    {staff.role || "Staff"}
                                  </span>
                                </td>
                                <td style={{ fontSize: "12.5px" }}>
                                  {staff.email || <span className="text-muted">Not set</span>}
                                </td>
                                <td style={{ fontSize: "12.5px" }}>
                                  {staff.phone || <span className="text-muted">Not set</span>}
                                </td>
                                <td className="text-center">
                                  <input
                                    type="checkbox"
                                    className="form-check-input"
                                    checked={Boolean(rec.sendEmail)}
                                    disabled={!hasEmail}
                                    title={
                                      hasEmail
                                        ? "Toggle Email delivery"
                                        : "Staff member has no email address"
                                    }
                                    onChange={(e) =>
                                      handleToggleRecipientChannel(
                                        staff,
                                        "sendEmail",
                                        e.target.checked,
                                      )
                                    }
                                    style={{
                                      position: "static",
                                      margin: 0,
                                      width: "16px",
                                      height: "16px",
                                      cursor: hasEmail ? "pointer" : "not-allowed",
                                    }}
                                  />
                                </td>
                                <td className="text-center">
                                  <input
                                    type="checkbox"
                                    className="form-check-input"
                                    checked={Boolean(rec.sendWhatsApp)}
                                    disabled={!hasWhatsApp}
                                    title={
                                      hasWhatsApp
                                        ? "Toggle WhatsApp delivery"
                                        : "Staff member has no WhatsApp/phone number"
                                    }
                                    onChange={(e) =>
                                      handleToggleRecipientChannel(
                                        staff,
                                        "sendWhatsApp",
                                        e.target.checked,
                                      )
                                    }
                                    style={{
                                      position: "static",
                                      margin: 0,
                                      width: "16px",
                                      height: "16px",
                                      cursor: hasWhatsApp ? "pointer" : "not-allowed",
                                    }}
                                  />
                                </td>
                                <td className="text-end">
                                  <button
                                    type="button"
                                    className="btn btn-outline-secondary btn-sm"
                                    disabled={sendingNow || (!hasEmail && !hasWhatsApp)}
                                    onClick={() => handleSendNow([uid])}
                                    title="Send test report to this user only"
                                    style={{ fontSize: "11.5px" }}
                                  >
                                    <i className="fa fa-paper-plane-o me-1" />
                                    Test Send
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Last Run Delivery Status Card */}
            <div className="col-lg-12">
              <div className="card border-0 shadow-sm">
                <div className="card-header bg-white d-flex flex-wrap align-items-center justify-content-between gap-2 py-3">
                  <h6 className="fw-bold mb-0">
                    <i className="fa fa-history text-primary me-2" />
                    Last Run Delivery Status
                  </h6>
                  <div className="d-flex align-items-center gap-3" style={{ fontSize: "12.5px" }}>
                    <span>
                      Run At: <strong>{formatDateTime(lastRunAt)}</strong>
                    </span>
                    {lastRunStatus && (
                      <span className="badge bg-secondary">{lastRunStatus}</span>
                    )}
                  </div>
                </div>
                <div className="card-body">
                  {!lastDeliverySummary && deliveryResults.length === 0 ? (
                    <div className="text-muted text-center py-3" style={{ fontSize: "13px" }}>
                      No delivery history recorded yet. Use <strong>Send Report Now</strong> to run a manual test.
                    </div>
                  ) : (
                    <>
                      {lastDeliverySummary && (
                        <div className="d-flex flex-wrap gap-2 mb-3" style={{ fontSize: "13px" }}>
                          {lastDeliverySummary.reportDate && (
                            <span className="badge bg-light text-dark border px-3 py-2">
                              Report Date: {lastDeliverySummary.reportDate}
                            </span>
                          )}
                          {lastDeliverySummary.generatedBy && (
                            <span className="badge bg-info-subtle text-info-emphasis border px-3 py-2">
                              Model: {lastDeliverySummary.generatedBy}
                            </span>
                          )}
                          {(lastDeliverySummary.totalRecipients !== undefined ||
                            lastDeliverySummary.total !== undefined) && (
                            <span className="badge bg-light text-dark border px-3 py-2">
                              Total Recipients:{" "}
                              {lastDeliverySummary.totalRecipients ?? lastDeliverySummary.total}
                            </span>
                          )}
                          {lastDeliverySummary.emailSentCount !== undefined && (
                            <span className="badge bg-primary-subtle text-primary border px-3 py-2">
                              Emails Sent: {lastDeliverySummary.emailSentCount}
                            </span>
                          )}
                          {lastDeliverySummary.whatsappSentCount !== undefined && (
                            <span className="badge bg-success-subtle text-success border px-3 py-2">
                              WhatsApp Sent: {lastDeliverySummary.whatsappSentCount}
                            </span>
                          )}
                        </div>
                      )}

                      {deliveryResults.length > 0 && (
                        <div className="table-responsive">
                          <table className="table table-sm table-bordered align-middle mb-0">
                            <thead className="table-light">
                              <tr>
                                <th>Recipient</th>
                                <th>Contact</th>
                                <th>Email Status</th>
                                <th>WhatsApp Status</th>
                              </tr>
                            </thead>
                            <tbody>
                              {deliveryResults.map((item, idx) => (
                                <tr key={`${item.userId || item.email || idx}-${idx}`}>
                                  <td className="fw-semibold" style={{ fontSize: "13px" }}>
                                    {item.name || item.userId || "—"}
                                  </td>
                                  <td style={{ fontSize: "12px" }}>
                                    <div>{item.email || "—"}</div>
                                    <div className="text-muted">{item.phone || "—"}</div>
                                  </td>
                                  <td>
                                    {item.emailSent ? (
                                      <span className="badge bg-success">Sent</span>
                                    ) : item.emailError ? (
                                      <div>
                                        <span className="badge bg-danger">Failed</span>
                                        <div className="text-danger mt-1" style={{ fontSize: "11.5px" }}>
                                          {item.emailError}
                                        </div>
                                      </div>
                                    ) : (
                                      <span className="badge bg-secondary">Not Sent</span>
                                    )}
                                  </td>
                                  <td>
                                    {item.whatsappSent ? (
                                      <span className="badge bg-success">Sent</span>
                                    ) : item.whatsappError ? (
                                      <div>
                                        <span className="badge bg-danger">Failed</span>
                                        <div className="text-danger mt-1" style={{ fontSize: "11.5px" }}>
                                          {item.whatsappError}
                                        </div>
                                      </div>
                                    ) : (
                                      <span className="badge bg-secondary">Not Sent</span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Preview Report Modal */}
      <Dialog
        open={previewModal.open}
        onClose={() => setPreviewModal({ open: false, data: null })}
        maxWidth="lg"
        fullWidth
        PaperProps={{
          sx: {
            maxHeight: "90vh",
            display: "flex",
            flexDirection: "column",
          },
        }}
      >
        <DialogTitle className="d-flex flex-wrap align-items-center justify-content-between gap-2 py-2 px-3">
          <div className="d-flex align-items-center gap-2">
            <i className="fa fa-envelope-open-o text-primary" />
            <span>Daily AI Report Preview</span>
            {previewModal.data?.recipientsCount !== undefined && (
              <span className="badge bg-info text-dark" style={{ fontSize: "12px" }}>
                Recipients: {previewModal.data.recipientsCount}
              </span>
            )}
          </div>
          <button
            type="button"
            className="btn-close"
            aria-label="Close"
            onClick={() => setPreviewModal({ open: false, data: null })}
          />
        </DialogTitle>
        <DialogContent dividers style={{ overflowY: "auto", flex: 1 }}>
          {previewModal.data?.subject && (
            <div className="mb-3 p-2 rounded bg-light border d-flex flex-wrap align-items-center justify-content-between gap-2" style={{ fontSize: "13px" }}>
              <div>
                <strong>Subject:</strong> {previewModal.data.subject}
              </div>
              {previewModal.data?.aiReport?.generatedBy && (
                <span className="badge bg-secondary">
                  {previewModal.data.aiReport.generatedBy}
                </span>
              )}
            </div>
          )}
          {(previewModal.data?.aiReport?.whatsappSummary ||
            previewModal.data?.aiReport?.whatsappAlerts) && (
            <div
              className="mb-3 p-3 rounded border"
              style={{ background: "#ecfdf5", borderColor: "#a7f3d0", fontSize: "13px" }}
            >
              <div className="fw-bold text-success mb-1">
                <i className="fa-brands fa-whatsapp me-1" />
                WhatsApp Message Preview
              </div>
              {previewModal.data.aiReport.whatsappSummary && (
                <div className="mb-1 text-dark">
                  {previewModal.data.aiReport.whatsappSummary}
                </div>
              )}
              {previewModal.data.aiReport.whatsappAlerts && (
                <div className="text-danger fw-semibold" style={{ fontSize: "12.5px" }}>
                  <i className="fa fa-exclamation-triangle me-1" />
                  {previewModal.data.aiReport.whatsappAlerts}
                </div>
              )}
            </div>
          )}
          {previewModal.data?.html ? (
            <iframe
              title="Daily AI Report Email Preview"
              srcDoc={previewModal.data.html}
              style={{
                width: "100%",
                height: "52vh",
                border: "1px solid #e2e8f0",
                borderRadius: "8px",
                background: "#ffffff",
              }}
            />
          ) : (
            <div className="text-muted py-4 text-center">
              No HTML preview returned from server.
            </div>
          )}
        </DialogContent>
        <DialogActions className="px-3 py-2">
          <Button onClick={() => setPreviewModal({ open: false, data: null })}>
            Close
          </Button>
          <Button
            variant="contained"
            color="primary"
            disabled={sendingNow}
            onClick={() => {
              setPreviewModal({ open: false, data: null });
              handleSendNow(null);
            }}
          >
            Send Report Now
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
