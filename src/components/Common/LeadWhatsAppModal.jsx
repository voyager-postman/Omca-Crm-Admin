import React, { useState, useEffect } from "react";
import {
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  TextField,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import { toast } from "react-toastify";
import {
  sendLeadWhatsApp,
  fetchLeadWhatsAppMessages,
} from "../../services/leadsApi";

const resolveLeadPhone = (lead) => {
  if (!lead) return "";
  const raw =
    lead.phone_number ||
    lead.fullPhone ||
    lead.full_phone ||
    lead.phoneNumber ||
    lead.phone ||
    lead.custom_fields?.whatsapp_number ||
    lead.custom_fields?.whatsaap_number ||
    "";
  const str = String(raw).trim();
  if (!str) return "";
  const code = String(
    lead.countryCode || lead.phoneCode || lead.country_code || ""
  ).trim();
  if (str.startsWith("+")) return str;
  if (code) {
    const cleanCode = code.startsWith("+") ? code : `+${code}`;
    const cleanDigits = cleanCode.replace(/^\+/, "");
    if (str.startsWith(cleanDigits)) return `+${str}`;
    return `${cleanCode}${str.replace(/^0+/, "")}`;
  }
  return `+${str}`;
};

export default function LeadWhatsAppModal({
  open,
  onClose,
  lead,
  source = "facebook", // "facebook" | "campaign" | "chatbot"
  onSent,
  onCustomSubmit,
  skipHistory = false,
}) {
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const leadName =
    lead?.full_name ||
    lead?.name ||
    lead?.patient_name ||
    "Lead";
  const leadId = lead?.id || lead?.enquiryId || lead?.lead_id || "";

  useEffect(() => {
    if (open && lead) {
      setPhone(resolveLeadPhone(lead));
      setMessage("");
      setHistory([]);
      if (leadId && !skipHistory && !onCustomSubmit) {
        setHistoryLoading(true);
        fetchLeadWhatsAppMessages({ source, leadId, limit: 10 })
          .then((res) => {
            if (Array.isArray(res?.data)) {
              setHistory(res.data);
            }
          })
          .catch(() => {})
          .finally(() => setHistoryLoading(false));
      }
    }
  }, [open, lead, source, leadId, skipHistory, onCustomSubmit]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!message.trim()) {
      toast.warning("Please enter a WhatsApp message");
      return;
    }
    if (!phone.trim()) {
      toast.warning("WhatsApp phone number is required");
      return;
    }

    if (onCustomSubmit) {
      setSending(true);
      try {
        const res = await onCustomSubmit({
          phone: phone.trim(),
          message: message.trim(),
          lead,
        });
        if (res !== false) {
          if (onSent) onSent(res);
          if (onClose) onClose();
        }
      } catch (err) {
        toast.error(
          err?.response?.data?.message ||
            err?.response?.data?.error ||
            err?.message ||
            "Failed to send WhatsApp message"
        );
      } finally {
        setSending(false);
      }
      return;
    }

    if (!leadId) {
      toast.error("Lead ID is missing");
      return;
    }

    setSending(true);
    try {
      const res = await sendLeadWhatsApp({
        source,
        leadId,
        message: message.trim(),
        phone: phone.trim(),
        countryCode: lead?.countryCode || lead?.phoneCode || lead?.country_code,
        name: leadName,
        mode: "message",
      });
      if (res?.success) {
        toast.success(res.message || "WhatsApp message sent successfully");
        if (onSent) onSent(res);
        if (onClose) onClose();
      } else {
        toast.error(res?.message || "Failed to send WhatsApp message");
      }
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          err?.response?.data?.error ||
          "Failed to send WhatsApp message"
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onClose={sending ? undefined : onClose} maxWidth="xs" fullWidth>
      <form onSubmit={handleSubmit}>
        <DialogTitle className="d-flex justify-content-between align-items-center border-bottom py-2">
          <span className="d-inline-flex align-items-center gap-2 fw-bold" style={{ fontSize: "16px" }}>
            <WhatsAppIcon sx={{ color: "#25D366", fontSize: 22 }} />
            <span>Send WhatsApp Message</span>
          </span>
          <IconButton onClick={onClose} size="small" disabled={sending}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent className="pt-3 d-flex flex-column gap-3">
          <div className="small text-muted">
            Recipient: <strong className="text-dark">{leadName}</strong>
          </div>
          <TextField
            label="WhatsApp Number"
            size="small"
            fullWidth
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+263773611992"
            disabled={sending}
          />
          <TextField
            label="Message"
            size="small"
            fullWidth
            multiline
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Type your WhatsApp message here..."
            disabled={sending}
            autoFocus
          />
          {historyLoading ? (
            <div className="small text-muted d-flex align-items-center gap-2">
              <CircularProgress size={14} />
              <span>Loading message history...</span>
            </div>
          ) : history.length > 0 ? (
            <div className="border rounded p-2 bg-light" style={{ maxHeight: "150px", overflowY: "auto" }}>
              <div className="small fw-semibold text-dark mb-1" style={{ fontSize: "11.5px" }}>
                Recent WhatsApp Messages ({history.length})
              </div>
              <div className="d-flex flex-column gap-2">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white border rounded p-2"
                    style={{ fontSize: "11.5px" }}
                  >
                    <div className="d-flex justify-content-between align-items-center text-muted mb-1" style={{ fontSize: "10.5px" }}>
                      <strong className="text-dark">{item.sentBy?.name || "Staff"}</strong>
                      <span>
                        {item.sentAt
                          ? new Date(item.sentAt).toLocaleString("en-IN", {
                              day: "2-digit",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : ""}
                      </span>
                    </div>
                    <div className="text-dark" style={{ wordBreak: "break-word" }}>
                      {item.message}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </DialogContent>
        <DialogActions className="border-top px-3 py-2">
          <Button onClick={onClose} size="small" disabled={sending}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            size="small"
            disabled={sending}
            startIcon={
              sending ? (
                <CircularProgress size={14} color="inherit" />
              ) : (
                <WhatsAppIcon sx={{ fontSize: 16 }} />
              )
            }
            sx={{
              backgroundColor: "#25D366",
              "&:hover": { backgroundColor: "#1ebe57" },
            }}
          >
            {sending ? "Sending..." : "Send Message"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
