import React, { useMemo, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
} from "@mui/material";
import "../../pages/Patient/components/FlightTravelCalendar.css";

const toLocalIsoDate = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const normalizeDateKey = (raw) => {
  if (!raw) return "";
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) return toLocalIsoDate(parsed);
  return "";
};

const formatReadableDate = (iso) => {
  if (!iso) return "—";
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getReminderTheme = (dateKey, todayIso, tomorrowIso) => {
  if (!dateKey) {
    return { bg: "#f1f5f9", color: "#334155", border: "#94a3b8", badge: "Scheduled" };
  }
  if (dateKey < todayIso) {
    return { bg: "#fef2f2", color: "#b91c1c", border: "#ef4444", badge: "Overdue" };
  }
  if (dateKey === todayIso) {
    return { bg: "#ecfdf5", color: "#065f46", border: "#10b981", badge: "Today" };
  }
  if (dateKey === tomorrowIso) {
    return { bg: "#fffbeb", color: "#b45309", border: "#f59e0b", badge: "Tomorrow" };
  }
  return { bg: "#eff6ff", color: "#1e40af", border: "#3b82f6", badge: "Upcoming" };
};

export default function ReminderCalendar({
  reminders = [],
  onOpenPatient,
  onReschedule,
  onOpenWhatsApp,
}) {
  const [selectedReminder, setSelectedReminder] = useState(null);
  const [dayModalState, setDayModalState] = useState({
    open: false,
    dateKey: "",
    items: [],
  });

  const todayIso = useMemo(() => toLocalIsoDate(new Date()), []);
  const tomorrowIso = useMemo(() => {
    const t = new Date();
    t.setDate(t.getDate() + 1);
    return toLocalIsoDate(t);
  }, []);

  const events = useMemo(() => {
    return reminders
      .map((item) => {
        const dateKey = normalizeDateKey(item.reminderDate);
        if (!dateKey) return null;
        const theme = getReminderTheme(dateKey, todayIso, tomorrowIso);
        return {
          id: `${item.patientId || item.id}-${dateKey}`,
          title: item.name || item.patientId || "Patient",
          start: dateKey,
          allDay: true,
          backgroundColor: theme.bg,
          borderColor: theme.border,
          textColor: theme.color,
          extendedProps: {
            reminder: item,
            dateKey,
            theme,
          },
        };
      })
      .filter(Boolean);
  }, [reminders, todayIso, tomorrowIso]);

  const handleEventClick = (info) => {
    const rem = info?.event?.extendedProps?.reminder;
    if (rem) {
      setSelectedReminder(rem);
    }
  };

  const handleMoreLinkClick = (info) => {
    info.jsEvent?.preventDefault();
    const dateKey = toLocalIsoDate(info.date);
    const items = reminders.filter(
      (r) => normalizeDateKey(r.reminderDate) === dateKey,
    );
    setDayModalState({
      open: true,
      dateKey,
      items,
    });
    return "none";
  };

  return (
    <div className="ftc-calendar-wrapper">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div className="d-flex flex-wrap align-items-center gap-3" style={{ fontSize: "12px" }}>
          <span className="d-inline-flex align-items-center gap-1">
            <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#ef4444", display: "inline-block" }} />
            Overdue
          </span>
          <span className="d-inline-flex align-items-center gap-1">
            <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#10b981", display: "inline-block" }} />
            Today ({formatReadableDate(todayIso)})
          </span>
          <span className="d-inline-flex align-items-center gap-1">
            <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#f59e0b", display: "inline-block" }} />
            Tomorrow ({formatReadableDate(tomorrowIso)})
          </span>
          <span className="d-inline-flex align-items-center gap-1">
            <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#3b82f6", display: "inline-block" }} />
            Upcoming
          </span>
        </div>
        <span className="text-muted" style={{ fontSize: "12px" }}>
          Total Scheduled Reminders: <strong>{events.length}</strong>
        </span>
      </div>

      <FullCalendar
        plugins={[dayGridPlugin]}
        initialView="dayGridMonth"
        headerToolbar={{
          left: "prev,next today",
          center: "title",
          right: "dayGridMonth,dayGridWeek",
        }}
        events={events}
        dayMaxEvents={3}
        eventClick={handleEventClick}
        moreLinkClick={handleMoreLinkClick}
        height="auto"
        eventContent={(arg) => {
          const { theme } = arg.event.extendedProps || {};
          return (
            <div
              className="px-1 py-0.5 text-truncate"
              style={{
                fontSize: "11px",
                fontWeight: 600,
                color: theme?.color || "#0f172a",
                borderLeft: `3px solid ${theme?.border || "#3b82f6"}`,
                paddingLeft: "4px",
              }}
              title={arg.event.title}
            >
              <i className="fa fa-bell-o me-1" style={{ fontSize: "10px" }} />
              {arg.event.title}
            </div>
          );
        }}
      />

      {/* Single Reminder Detail Modal */}
      <Dialog
        open={Boolean(selectedReminder)}
        onClose={() => setSelectedReminder(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle className="d-flex align-items-center justify-content-between">
          <span>
            <i className="fa fa-bell text-warning me-2" />
            Reminder Call Details
          </span>
        </DialogTitle>
        {selectedReminder && (
          <DialogContent dividers>
            <div className="mb-2">
              <div className="text-muted" style={{ fontSize: "11px" }}>Patient Name</div>
              <div className="fw-bold">{selectedReminder.name || "—"}</div>
            </div>
            <div className="row g-2 mb-2">
              <div className="col-6">
                <div className="text-muted" style={{ fontSize: "11px" }}>Patient ID</div>
                <div className="fw-semibold">{selectedReminder.patientId || selectedReminder.enquiryId || "—"}</div>
              </div>
              <div className="col-6">
                <div className="text-muted" style={{ fontSize: "11px" }}>Phone</div>
                <div className="fw-semibold">{selectedReminder.phone || "—"}</div>
              </div>
            </div>
            <div className="row g-2 mb-2">
              <div className="col-6">
                <div className="text-muted" style={{ fontSize: "11px" }}>Reminder Date</div>
                <div className="fw-bold text-primary">
                  {formatReadableDate(normalizeDateKey(selectedReminder.reminderDate))}
                </div>
              </div>
              <div className="col-6">
                <div className="text-muted" style={{ fontSize: "11px" }}>Current Stage</div>
                <div>{selectedReminder.stage || "—"}</div>
              </div>
            </div>
            {selectedReminder.reminderNote && (
              <div className="mt-2 p-2 rounded" style={{ background: "#fffbeb", border: "1px solid #fde68a", fontSize: "12.5px" }}>
                <div className="text-muted mb-1" style={{ fontSize: "11px" }}>Reminder Note</div>
                {selectedReminder.reminderNote}
              </div>
            )}
          </DialogContent>
        )}
        <DialogActions className="px-3 py-2 flex-wrap gap-1">
          {selectedReminder && onOpenWhatsApp && (
            <Button
              size="small"
              color="success"
              variant="outlined"
              onClick={() => {
                const rem = selectedReminder;
                setSelectedReminder(null);
                onOpenWhatsApp(rem);
              }}
            >
              <i className="fa-brands fa-whatsapp me-1" /> WhatsApp
            </Button>
          )}
          {selectedReminder && onReschedule && (
            <Button
              size="small"
              color="warning"
              variant="outlined"
              onClick={() => {
                const rem = selectedReminder;
                setSelectedReminder(null);
                onReschedule(rem);
              }}
            >
              <i className="fa fa-calendar me-1" /> Reschedule
            </Button>
          )}
          {selectedReminder && onOpenPatient && (
            <Button
              size="small"
              variant="contained"
              onClick={() => {
                const rem = selectedReminder;
                setSelectedReminder(null);
                onOpenPatient(rem);
              }}
            >
              View Patient
            </Button>
          )}
          <Button size="small" onClick={() => setSelectedReminder(null)}>
            Close
          </Button>
        </DialogActions>
      </Dialog>

      {/* Day All Reminders Modal (when clicking +more) */}
      <Dialog
        open={dayModalState.open}
        onClose={() => setDayModalState({ open: false, dateKey: "", items: [] })}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          <i className="fa fa-calendar-check-o text-primary me-2" />
          Reminders on {formatReadableDate(dayModalState.dateKey)} ({dayModalState.items.length})
        </DialogTitle>
        <DialogContent dividers style={{ maxHeight: "65vh", overflowY: "auto" }}>
          {dayModalState.items.length === 0 ? (
            <div className="text-center text-muted py-3">No reminders on this date.</div>
          ) : (
            <div className="d-flex flex-column gap-2">
              {dayModalState.items.map((item) => (
                <div
                  key={item.patientId || item.id}
                  className="p-2 rounded border d-flex align-items-center justify-content-between gap-2"
                  style={{ background: "#f8fafc" }}
                >
                  <div>
                    <div className="fw-bold" style={{ fontSize: "13px" }}>
                      {item.name || "—"}
                    </div>
                    <div className="text-muted" style={{ fontSize: "11.5px" }}>
                      {item.patientId || item.enquiryId} {item.phone ? `• ${item.phone}` : ""}
                    </div>
                    {item.reminderNote && (
                      <div className="text-dark mt-1" style={{ fontSize: "12px" }}>
                        <i className="fa fa-sticky-note-o me-1 text-warning" />
                        {item.reminderNote}
                      </div>
                    )}
                  </div>
                  <div className="d-flex align-items-center gap-1">
                    {onReschedule && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-warning"
                        onClick={() => {
                          setDayModalState({ open: false, dateKey: "", items: [] });
                          onReschedule(item);
                        }}
                        title="Reschedule"
                      >
                        <i className="fa fa-calendar" />
                      </button>
                    )}
                    {onOpenPatient && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={() => {
                          setDayModalState({ open: false, dateKey: "", items: [] });
                          onOpenPatient(item);
                        }}
                      >
                        View
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDayModalState({ open: false, dateKey: "", items: [] })}>
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
