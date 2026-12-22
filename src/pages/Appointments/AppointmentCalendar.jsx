import React, { useCallback, useEffect, useMemo, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import axios from "axios";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  CircularProgress,
} from "@mui/material";
import { baseurl } from "../../Basurl/Baseurl";
import {
  isInsuranceUser,
  getInsuranceId,
  isReferralUser,
  getReferralId,
} from "../../utils/authStorage";
import {
  formatDisplayDate,
  formatTimeRange,
  getDateInputValue,
  parseAptOn,
} from "../../utils/appointmentHelpers";
import "../Patient/components/FlightTravelCalendar.css";

const SOURCE_THEMES = {
  CRM: {
    bg: "#ecfdf5",
    color: "#065f46",
    border: "#10b981",
    badgeBg: "#d1fae5",
    icon: "fa-hospital-o",
    label: "CRM",
  },
  APP: {
    bg: "#eff6ff",
    color: "#1e40af",
    border: "#3b82f6",
    badgeBg: "#dbeafe",
    icon: "fa-mobile",
    label: "APP",
  },
  Enquiry: {
    bg: "#faf5ff",
    color: "#6b21a8",
    border: "#a855f7",
    badgeBg: "#f3e8ff",
    icon: "fa-comments",
    label: "Enquiry",
  },
};

const STATUS_COLORS = {
  Confirmed: { bg: "#dcfce7", color: "#15803d" },
  Completed: { bg: "#dbeafe", color: "#1d4ed8" },
  "Follow-Up": { bg: "#fef3c7", color: "#b45309" },
  Rescheduled: { bg: "#ede9fe", color: "#6d28d9" },
  Cancelled: { bg: "#fee2e2", color: "#b91c1c" },
  Schedule: { bg: "#e0f2fe", color: "#0369a1" },
};

const toIsoDate = (rawDate) => {
  if (!rawDate) return "";
  const str = String(rawDate).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }
  const parsedFromHelpers = getDateInputValue(str);
  if (parsedFromHelpers && /^\d{4}-\d{2}-\d{2}$/.test(parsedFromHelpers)) {
    return parsedFromHelpers;
  }
  const aptParsed = parseAptOn(str);
  if (aptParsed?.date && /^\d{4}-\d{2}-\d{2}$/.test(aptParsed.date)) {
    return aptParsed.date;
  }
  const d = new Date(str);
  if (!Number.isNaN(d.getTime())) {
    return d.toISOString().slice(0, 10);
  }
  return "";
};

export default function AppointmentCalendar({
  activeSource = "CRM",
  crmAppointments = [],
  appAppointments = [],
  enquiryAppointments = [],
  searchQuery = "",
  loading = false,
  getCRMStatusLabel,
  getAppStatusLabel,
}) {
  const [allCrmAppointments, setAllCrmAppointments] = useState([]);
  const [crmLoading, setCrmLoading] = useState(activeSource === "CRM");
  const [crmFetched, setCrmFetched] = useState(activeSource !== "CRM");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [dayModal, setDayModal] = useState({ open: false, dateStr: "", events: [] });

  const fetchAllCrmAppointments = useCallback(async () => {
    if (activeSource !== "CRM") {
      setCrmLoading(false);
      setCrmFetched(true);
      return;
    }
    setCrmLoading(true);
    try {
      const token = localStorage.getItem("token");
      const headers = {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      };
      const baseParams = { limit: 1000 };
      if (isInsuranceUser()) {
        const insId = getInsuranceId();
        if (insId) baseParams.insurance_id = insId;
      } else if (isReferralUser()) {
        const refId = getReferralId();
        if (refId) baseParams.referral_id = refId;
      }
      const endpoint = isInsuranceUser()
        ? `${baseurl}insurance/appointments`
        : `${baseurl}all_appointment`;
      const fallbackEndpoint = `${baseurl}all_appointment`;

      const fetchPage = (pageNum) =>
        axios
          .get(endpoint, { params: { ...baseParams, page: pageNum }, headers })
          .catch((err) => {
            if (isInsuranceUser() && endpoint !== fallbackEndpoint) {
              return axios.get(fallbackEndpoint, {
                params: { ...baseParams, page: pageNum },
                headers,
              });
            }
            throw err;
          });

      const firstRes = await fetchPage(1);
      const firstData = firstRes?.data || {};
      let combined = Array.isArray(firstData.data) ? [...firstData.data] : [];
      const totalPages = Number(
        firstData.totalPages ?? firstData.pagination?.totalPages ?? 1,
      );

      if (totalPages > 1) {
        const maxPages = Math.min(totalPages, 10);
        const restResponses = await Promise.all(
          Array.from({ length: maxPages - 1 }, (_, i) =>
            fetchPage(i + 2).catch(() => null),
          ),
        );
        restResponses.forEach((res) => {
          if (Array.isArray(res?.data?.data)) {
            combined = combined.concat(res.data.data);
          }
        });
      }

      setAllCrmAppointments(combined);
      setCrmFetched(true);
    } catch (err) {
      console.error("Failed to fetch full CRM appointments for calendar:", err);
      setAllCrmAppointments(crmAppointments || []);
      setCrmFetched(true);
    } finally {
      setCrmLoading(false);
    }
  }, [activeSource, crmAppointments]);

  useEffect(() => {
    fetchAllCrmAppointments();
  }, [fetchAllCrmAppointments]);

  const effectiveCrmList =
    allCrmAppointments.length > 0
      ? allCrmAppointments
      : crmFetched
      ? crmAppointments
      : [];

  const normalizedRecords = useMemo(() => {
    const list = [];

    if (activeSource === "CRM") {
    (effectiveCrmList || []).forEach((item, idx) => {
      const dateStr = toIsoDate(
        item.appointment_Date || item.appointmentDate || item.apt_on || item.date,
      );
      if (!dateStr) return;
      const statusLabel = getCRMStatusLabel
        ? getCRMStatusLabel(item.status ?? item.appointmentStatus)
        : String(item.status || "Schedule");
      list.push({
        id: `crm-${item._id || item.id || idx}`,
        source: "CRM",
        date: dateStr,
        time: item.appointment_Time || item.appointmentTime || item.time || "",
        appointmentId: item.appointmentId || item.appointment_id || "",
        patientName:
          item.patientName ||
          item.patient_name ||
          item.patientId?.patient_name ||
          item.name ||
          "Patient",
        patientId:
          item.patientId?.patientId ||
          item.patient_id ||
          item.patientNumber ||
          "",
        phone:
          item.patient_phone ||
          item.phone ||
          item.patientId?.emergency_contact_no ||
          "",
        doctorOrHospital:
          item.hospital_name ||
          item.hospitalName ||
          item.doctor_name ||
          item.doctorName ||
          item.doctorId?.name ||
          "",
        status: statusLabel,
        notes: item.notes || item.disease_name || item.treatment_name || "",
        raw: item,
      });
    });
    }

    if (activeSource === "APP") {
    (appAppointments || []).forEach((item, idx) => {
      const rawDate =
        item.apt_on || item.appointment_Date || item.apt_date || item.date || "";
      const dateStr = toIsoDate(rawDate);
      if (!dateStr) return;
      const aptParsed = parseAptOn(rawDate);
      const timeVal =
        item.appointment_Time ||
        item.apt_time ||
        item.slot ||
        aptParsed?.time ||
        item.time ||
        "";
      const statusLabel = getAppStatusLabel
        ? getAppStatusLabel(item.status ?? item.appointment_status)
        : String(item.status || "Confirmed");
      list.push({
        id: `app-${item._id || item.id || item.apt_id || idx}`,
        source: "APP",
        date: dateStr,
        time: timeVal,
        appointmentId: item.apt_id || item.appointment_id || "",
        patientName:
          item.patient_name ||
          item.patientName ||
          item.user_name ||
          item.name ||
          "App User",
        patientId: item.patientId || item.patient_id || item.user_id || "",
        phone: item.phone || item.user_phone || item.mobile || "",
        doctorOrHospital:
          item.doc_name ||
          item.doctor_name ||
          item.hospital_name ||
          item.hosp_name ||
          "",
        status: statusLabel,
        notes: item.notes || item.reason || item.apt_type || "",
        raw: item,
      });
    });
    }

    if (activeSource === "Enquiry") {
    (enquiryAppointments || []).forEach((item, idx) => {
      const dateStr = toIsoDate(
        item.appointment_Date ||
          item.appointment_date ||
          item.apt_date ||
          item.date,
      );
      if (!dateStr) return;
      const statusLabel = getCRMStatusLabel
        ? getCRMStatusLabel(item.status ?? item.appointmentStatus ?? "Schedule")
        : String(item.status || "Schedule");
      list.push({
        id: `enq-${item._id || item.id || idx}`,
        source: "Enquiry",
        date: dateStr,
        time:
          item.appointment_Time ||
          item.appointment_time ||
          item.apt_time ||
          item.time ||
          "",
        appointmentId: item.appointmentId || item.enquiryId || "",
        patientName:
          item.patient_name || item.name || item.patientName || "Enquiry",
        patientId: item.enquiryId || item.enquiry_id || "",
        phone: item.phone || item.emergency_contact_no || "",
        doctorOrHospital:
          item.hospital_name || item.doctor_name || item.treatment_name || "",
        status: statusLabel,
        notes: item.notes || item.disease_name || "",
        raw: item,
      });
    });
    }

    return list;
  }, [
    activeSource,
    effectiveCrmList,
    appAppointments,
    enquiryAppointments,
    getCRMStatusLabel,
    getAppStatusLabel,
  ]);

  const metrics = useMemo(() => {
    return normalizedRecords.reduce(
      (acc, r) => {
        const s = String(r.status || "").toLowerCase();
        acc.total += 1;
        if (s === "confirmed" || s === "schedule") acc.confirmed += 1;
        else if (s === "follow-up" || s === "rescheduled") acc.followup += 1;
        else if (s === "completed") acc.completed += 1;
        else if (s === "cancelled") acc.cancelled += 1;
        return acc;
      },
      { total: 0, confirmed: 0, followup: 0, completed: 0, cancelled: 0 },
    );
  }, [normalizedRecords]);

  const filteredRecords = useMemo(() => {
    const q = String(searchQuery || "").trim().toLowerCase();
    return normalizedRecords.filter((rec) => {
      if (statusFilter !== "ALL") {
        const s = String(rec.status || "").toLowerCase();
        if (statusFilter === "__CONFIRMED_GROUP__") {
          if (s !== "confirmed" && s !== "schedule") return false;
        } else if (statusFilter === "__FOLLOWUP_GROUP__") {
          if (s !== "follow-up" && s !== "rescheduled") return false;
        } else if (s !== statusFilter.toLowerCase()) {
          return false;
        }
      }
      if (q) {
        const hay = `${rec.patientName} ${rec.patientId} ${rec.appointmentId} ${rec.phone} ${rec.doctorOrHospital} ${rec.status} ${rec.source}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [normalizedRecords, statusFilter, searchQuery]);

  const calendarEvents = useMemo(() => {
    return filteredRecords.map((rec) => {
      const theme = SOURCE_THEMES[rec.source] || SOURCE_THEMES.CRM;
      return {
        id: rec.id,
        title: rec.patientName,
        start: rec.date,
        allDay: true,
        backgroundColor: theme.bg,
        borderColor: theme.border,
        textColor: theme.color,
        extendedProps: rec,
      };
    });
  }, [filteredRecords]);

  const uniqueStatuses = useMemo(() => {
    const set = new Set(
      normalizedRecords.map((r) => r.status).filter((s) => s && s !== "-"),
    );
    return Array.from(set);
  }, [normalizedRecords]);

  const renderEventContent = (arg) => {
    const rec = arg.event.extendedProps || {};
    const theme = SOURCE_THEMES[rec.source] || SOURCE_THEMES.CRM;
    const formattedTime = rec.time ? formatTimeRange(rec.time) || rec.time : "";
    const subInfo = [rec.doctorOrHospital, rec.status]
      .filter((v) => v && v !== "-")
      .join(" • ");

    return (
      <div
        className="flight-event-card"
        style={{
          backgroundColor: theme.bg,
          color: theme.color,
          borderLeftColor: theme.border,
        }}
        title={`${rec.source}: ${rec.patientName}${formattedTime ? ` | ${formattedTime}` : ""}${subInfo ? ` | ${subInfo}` : ""}`}
      >
        <div className="d-flex align-items-center justify-content-between gap-1 mb-1">
          <span className="flight-event-route">
            <i className={`fa ${theme.icon} me-1`} style={{ fontSize: "10px" }} />
            {rec.source}
          </span>
          {formattedTime && (
            <span className="flight-event-time" title={formattedTime}>
              {formattedTime}
            </span>
          )}
        </div>
        <div className="flight-event-patient" title={rec.patientName}>
          {rec.patientName}
        </div>
        {subInfo && (
          <div
            style={{
              fontSize: "10px",
              opacity: 0.85,
              marginTop: "2px",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
            title={subInfo}
          >
            {subInfo}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flight-calendar-wrapper">
      {/* KPI Metrics Bar for Active Tab */}
      <div className="row g-2 mb-3">
        {[
          {
            key: "ALL",
            title: `Total ${activeSource} Appointments`,
            value: metrics.total,
            borderColor: "#0284c7",
            iconBg: "#e0f2fe",
            iconColor: "#0369a1",
            icon: "fa-calendar",
            textClass: "text-dark",
          },
          {
            key: "__CONFIRMED_GROUP__",
            title: "Confirmed / Scheduled",
            value: metrics.confirmed,
            borderColor: "#10b981",
            iconBg: "#ecfdf5",
            iconColor: "#065f46",
            icon: "fa-check-circle",
            textClass: "text-success",
          },
          {
            key: "__FOLLOWUP_GROUP__",
            title: "Follow-Up / Rescheduled",
            value: metrics.followup,
            borderColor: "#f59e0b",
            iconBg: "#fffbeb",
            iconColor: "#b45309",
            icon: "fa-clock-o",
            textClass: "text-warning",
          },
          {
            key: "Completed",
            title: "Completed",
            value: metrics.completed,
            borderColor: "#3b82f6",
            iconBg: "#eff6ff",
            iconColor: "#1e40af",
            icon: "fa-calendar-check-o",
            textClass: "text-primary",
          },
        ].map((card) => {
          const isSelected = statusFilter === card.key;
          const isInitialCountLoading =
            activeSource === "CRM" && (loading || crmLoading || !crmFetched);
          return (
            <div key={card.key} className="col-lg-3 col-sm-6 col-12">
              <div
                className="p-3 bg-white rounded border d-flex align-items-center justify-content-between shadow-sm"
                style={{
                  cursor: "pointer",
                  borderLeft: `4px solid ${card.borderColor}`,
                  boxShadow: isSelected
                    ? "0 0 0 2px rgba(34, 199, 184, 0.35)"
                    : undefined,
                }}
                onClick={() => setStatusFilter(card.key)}
              >
                <div>
                  <div className="text-muted small fw-bold">{card.title}</div>
                  <h4 className={`mb-0 fw-bold mt-1 ${card.textClass}`}>
                    {isInitialCountLoading ? "..." : card.value}
                  </h4>
                </div>
                <div
                  style={{
                    width: "40px",
                    height: "40px",
                    borderRadius: "10px",
                    backgroundColor: card.iconBg,
                    color: card.iconColor,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "18px",
                  }}
                >
                  <i className={`fa ${card.icon}`} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters Bar */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div className="small text-muted">
          {(activeSource === "CRM" && (loading || crmLoading || !crmFetched)) || loading ? (
            "Loading appointments..."
          ) : (
            <>
              Showing <strong>{filteredRecords.length}</strong> {activeSource} appointments on calendar
            </>
          )}
        </div>
        <div className="d-flex flex-wrap align-items-center gap-2">
          <select
            className="form-select form-select-sm"
            style={{ width: "185px" }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">All Statuses</option>
            {uniqueStatuses.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading || crmLoading ? (
        <div className="text-center py-5">
          <CircularProgress size={32} />
          <p className="text-muted small mt-2 mb-0">
            Loading all appointments for calendar...
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-3 border p-3">
          <FullCalendar
            plugins={[dayGridPlugin, timeGridPlugin]}
            initialView="dayGridMonth"
            headerToolbar={{
              left: "prev,next today",
              center: "title",
              right: "dayGridMonth,timeGridWeek,timeGridDay",
            }}
            events={calendarEvents}
            height="auto"
            dayMaxEvents={3}
            moreLinkClick={(info) => {
              const eventsForDay = (info.allSegs || [])
                .map((seg) => seg.event?.extendedProps)
                .filter(Boolean);
              setDayModal({
                open: true,
                dateStr: toIsoDate(info.date),
                events: eventsForDay,
              });
              return "none";
            }}
            eventClick={(info) => {
              setSelectedEvent(info.event.extendedProps);
            }}
            eventContent={renderEventContent}
          />
        </div>
      )}

      {/* Event Details Modal */}
      <Dialog
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle className="d-flex align-items-center justify-content-between">
          <span>Appointment Details</span>
          {selectedEvent && (
            <span
              className="badge"
              style={{
                background:
                  SOURCE_THEMES[selectedEvent.source]?.badgeBg || "#e2e8f0",
                color: SOURCE_THEMES[selectedEvent.source]?.color || "#0f172a",
              }}
            >
              {selectedEvent.source}
            </span>
          )}
        </DialogTitle>
        <DialogContent dividers>
          {selectedEvent && (
            <div className="row g-3">
              <div className="col-md-6">
                <div className="small text-muted">Patient Name</div>
                <div className="fw-semibold text-dark">
                  {selectedEvent.patientName}
                </div>
              </div>
              <div className="col-md-6">
                <div className="small text-muted">Patient / Appointment ID</div>
                <div className="fw-semibold text-dark">
                  {selectedEvent.appointmentId || selectedEvent.patientId || "—"}
                </div>
              </div>
              <div className="col-md-6">
                <div className="small text-muted">Date</div>
                <div className="fw-semibold text-dark">
                  {formatDisplayDate(selectedEvent.date)}
                </div>
              </div>
              <div className="col-md-6">
                <div className="small text-muted">Time</div>
                <div className="fw-semibold text-dark">
                  {selectedEvent.time
                    ? formatTimeRange(selectedEvent.time) || selectedEvent.time
                    : "—"}
                </div>
              </div>
              <div className="col-md-6">
                <div className="small text-muted">Phone</div>
                <div className="fw-semibold text-dark">
                  {selectedEvent.phone || "—"}
                </div>
              </div>
              <div className="col-md-6">
                <div className="small text-muted">Status</div>
                <span
                  className="badge"
                  style={{
                    background:
                      STATUS_COLORS[selectedEvent.status]?.bg || "#f1f5f9",
                    color:
                      STATUS_COLORS[selectedEvent.status]?.color || "#334155",
                  }}
                >
                  {selectedEvent.status}
                </span>
              </div>
              {selectedEvent.doctorOrHospital && (
                <div className="col-md-12">
                  <div className="small text-muted">Hospital / Doctor</div>
                  <div className="fw-semibold text-dark">
                    {selectedEvent.doctorOrHospital}
                  </div>
                </div>
              )}
              {selectedEvent.notes && (
                <div className="col-md-12">
                  <div className="small text-muted">Notes</div>
                  <div className="fw-semibold text-dark">
                    {selectedEvent.notes}
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSelectedEvent(null)}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* Day All Appointments Modal (replaces off-screen +more popover) */}
      <Dialog
        open={dayModal.open}
        onClose={() => setDayModal({ open: false, dateStr: "", events: [] })}
        maxWidth="sm"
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
          style={{ flexShrink: 0 }}
        >
          <span>
            Appointments on {formatDisplayDate(dayModal.dateStr)} ({dayModal.events.length})
          </span>
        </DialogTitle>
        <DialogContent
          dividers
          sx={{
            overflowY: "auto",
            flex: "1 1 auto",
            maxHeight: "calc(82vh - 125px)",
          }}
        >
          <div className="d-flex flex-column gap-2">
            {dayModal.events.map((rec) => {
              const theme = SOURCE_THEMES[rec.source] || SOURCE_THEMES.CRM;
              const formattedTime = rec.time
                ? formatTimeRange(rec.time) || rec.time
                : "";
              const subInfo = [rec.doctorOrHospital, rec.status]
                .filter((v) => v && v !== "-")
                .join(" • ");
              return (
                <div
                  key={rec.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setDayModal({ open: false, dateStr: "", events: [] });
                    setSelectedEvent(rec);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setDayModal({ open: false, dateStr: "", events: [] });
                      setSelectedEvent(rec);
                    }
                  }}
                  className="p-2 rounded border"
                  style={{
                    backgroundColor: theme.bg,
                    color: theme.color,
                    borderLeft: `4px solid ${theme.border}`,
                    cursor: "pointer",
                  }}
                >
                  <div className="d-flex align-items-center justify-content-between gap-2">
                    <span className="fw-bold" style={{ fontSize: "12px" }}>
                      <i className={`fa ${theme.icon} me-1`} />
                      {rec.source} — {rec.patientName}
                    </span>
                    {formattedTime && (
                      <span className="small fw-semibold">{formattedTime}</span>
                    )}
                  </div>
                  {subInfo && (
                    <div className="small mt-1" style={{ opacity: 0.85 }}>
                      {subInfo}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => setDayModal({ open: false, dateStr: "", events: [] })}
          >
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
