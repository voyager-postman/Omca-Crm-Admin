import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useSelector } from "react-redux";
import {
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  IconButton,
  Pagination,
  Paper,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  TextField,
  MenuItem,
  Tooltip,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import VisibilityIcon from "@mui/icons-material/Visibility";
import EditIcon from "@mui/icons-material/Edit";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import { toast } from "react-toastify";
import CreateEnquiryModal from "../../components/Common/CreateEnquiryModal";
import LeadWhatsAppModal from "../../components/Common/LeadWhatsAppModal";
import { fetchLeadWhatsAppMessages } from "../../services/leadsApi";
import {
  FACEBOOK_ALLOWED_STATUSES,
  fetchFacebookLeads,
  fetchFacebookLeadStatuses,
  fetchFacebookLeadById,
  updateFacebookLeadStatus,
  updateFacebookLeadDetails,
  syncFacebookLeads,
} from "../../services/facebookLeadsApi";

const BACKEND_SORT_KEYS = ["lead_created_at", "created_at", "id", "full_name"];

const FB_DIAL_CODES = [
  { code: "+237", label: "+237 (Cameroon)", country: "Cameroon" },
  { code: "+230", label: "+230 (Mauritius)", country: "Mauritius" },
  { code: "+263", label: "+263 (Zimbabwe)", country: "Zimbabwe" },
  { code: "+679", label: "+679 (Fiji)", country: "Fiji" },
  { code: "+254", label: "+254 (Kenya)", country: "Kenya" },
  { code: "+234", label: "+234 (Nigeria)", country: "Nigeria" },
  { code: "+255", label: "+255 (Tanzania)", country: "Tanzania" },
  { code: "+256", label: "+256 (Uganda)", country: "Uganda" },
  { code: "+233", label: "+233 (Ghana)", country: "Ghana" },
  { code: "+251", label: "+251 (Ethiopia)", country: "Ethiopia" },
  { code: "+27", label: "+27 (South Africa)", country: "South Africa" },
  { code: "+91", label: "+91 (India)", country: "India" },
  { code: "+971", label: "+971 (UAE)", country: "United Arab Emirates" },
  { code: "+1", label: "+1 (USA/Canada)", country: "United States" },
  { code: "+44", label: "+44 (UK)", country: "United Kingdom" },
  { code: "+90", label: "+90 (Turkey)", country: "Turkey" },
  { code: "+20", label: "+20 (Egypt)", country: "Egypt" },
  { code: "+966", label: "+966 (Saudi Arabia)", country: "Saudi Arabia" },
  { code: "+968", label: "+968 (Oman)", country: "Oman" },
  { code: "+965", label: "+965 (Kuwait)", country: "Kuwait" },
  { code: "+974", label: "+974 (Qatar)", country: "Qatar" },
  { code: "+880", label: "+880 (Bangladesh)", country: "Bangladesh" },
  { code: "+977", label: "+977 (Nepal)", country: "Nepal" },
  { code: "+94", label: "+94 (Sri Lanka)", country: "Sri Lanka" },
  { code: "+998", label: "+998 (Uzbekistan)", country: "Uzbekistan" },
];

const STATUS_BADGE_STYLE = {
  pending: { bg: "#fef3c7", color: "#92400e", border: "#fde68a", dot: "#eab308" },
  "follow-up": { bg: "#e0f2fe", color: "#075985", border: "#bae6fd", dot: "#f97316" },
  connected: { bg: "#dcfce7", color: "#166534", border: "#bbf7d0", dot: "#16a34a" },
  "not connected": { bg: "#fee2e2", color: "#991b1b", border: "#fecaca", dot: "#dc2626" },
  close: { bg: "#f1f5f9", color: "#475569", border: "#cbd5e1", dot: "#64748b" },
  donation: { bg: "#f3e8ff", color: "#6b21a8", border: "#e9d5ff", dot: "#000000" },
};

const getStatusBadgeStyle = (status) => {
  const key = String(status || "Pending").trim().toLowerCase();
  return STATUS_BADGE_STYLE[key] || STATUS_BADGE_STYLE.pending;
};

const StatusDot = ({ status, lightBorder = false }) => {
  const { dot } = getStatusBadgeStyle(status);
  return (
    <span
      style={{
        width: "8px",
        height: "8px",
        borderRadius: "50%",
        backgroundColor: dot,
        display: "inline-block",
        flexShrink: 0,
        border: lightBorder ? "1px solid rgba(255, 255, 255, 0.85)" : "none",
      }}
    />
  );
};

const formatDateTime = (val) => {
  if (!val) return "-";
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val);
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function FacebookLeadsTab({ allowEdit = true, allowExport = true }) {
  const { Countries: countriesList = [] } = useSelector((state) => state.Countries || {});

  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState(null);

  const [countsByStatus, setCountsByStatus] = useState({});
  const [campaignsList, setCampaignsList] = useState([]);
  const [statusOptions, setStatusOptions] = useState(FACEBOOK_ALLOWED_STATUSES);

  // Filters & Pagination
  const [page, setPage] = useState(1);
  const [perPage] = useState(20);
  const [pagination, setPagination] = useState({
    current_page: 1,
    per_page: 20,
    total: 0,
    last_page: 1,
    from: 0,
    to: 0,
  });

  const [statusFilter, setStatusFilter] = useState("all");
  const [campaignFilter, setCampaignFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState("lead_created_at");
  const [sortOrder, setSortOrder] = useState("desc");
  const [clientSortKey, setClientSortKey] = useState("lead_created_at");
  const [clientSortOrder, setClientSortOrder] = useState("desc");

  // Detail Modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailLead, setDetailLead] = useState(null);

  // Status Update Modal
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusTarget, setStatusTarget] = useState(null);
  const [newStatus, setNewStatus] = useState("Pending");
  const [statusNotes, setStatusNotes] = useState("");
  const [statusSaving, setStatusSaving] = useState(false);

  // Edit Lead Modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editSaving, setEditSaving] = useState(false);

  // Create Enquiry Modal
  const [createEnquiryOpen, setCreateEnquiryOpen] = useState(false);
  const [selectedLeadForEnquiry, setSelectedLeadForEnquiry] = useState(null);

  // WhatsApp Modal
  const [whatsAppModalOpen, setWhatsAppModalOpen] = useState(false);
  const [whatsAppLead, setWhatsAppLead] = useState(null);
  const [latestCommByLeadId, setLatestCommByLeadId] = useState({});

  const loadLatestCommunications = useCallback(async () => {
    try {
      const res = await fetchLeadWhatsAppMessages({ source: "facebook", limit: 200 });
      if (Array.isArray(res?.data)) {
        const map = {};
        res.data.forEach((item) => {
          const idKey = String(item?.leadId || "");
          const phoneKey = String(item?.recipientPhone || "").replace(/\D/g, "");
          const senderName = item?.sentBy?.name;
          if (senderName) {
            if (idKey && !map[idKey]) map[idKey] = senderName;
            if (phoneKey && !map[`phone:${phoneKey}`]) map[`phone:${phoneKey}`] = senderName;
          }
        });
        setLatestCommByLeadId(map);
      }
    } catch {
      // ignore non-critical communication history errors
    }
  }, []);
  const [editForm, setEditForm] = useState({
    id: null,
    full_name: "",
    dial_code: "+237",
    phone_number: "",
    email: "",
    city: "",
    country: "",
    treatment_requested: "",
    status: "Pending",
    status_notes: "",
  });

  const editDialCodes = useMemo(() => {
    const list = [...FB_DIAL_CODES];
    const currentCode = editForm.dial_code;
    if (currentCode && !list.some((d) => d.code === currentCode)) {
      const matched = (Array.isArray(countriesList) ? countriesList : []).find(
        (c) =>
          c?.dial_code === currentCode ||
          c?.dial_code === `+${String(currentCode).replace("+", "")}`
      );
      list.unshift({
        code: currentCode,
        label: matched?.name ? `${currentCode} (${matched.name})` : currentCode,
        country: matched?.name || "",
      });
    }
    return list;
  }, [editForm.dial_code, countriesList]);

  const extractFbPhoneAndCode = useCallback(
    (rawPhone, rawCode) => {
      let code = rawCode ? (String(rawCode).startsWith("+") ? String(rawCode) : `+${rawCode}`) : "";
      let number = String(rawPhone || "").trim();

      if (number.startsWith("+")) {
        const knownCodes = [
          ...FB_DIAL_CODES.map((d) => d.code),
          ...(Array.isArray(countriesList) ? countriesList : [])
            .map((c) => {
              const dc = String(c?.dial_code || "").trim();
              return dc ? (dc.startsWith("+") ? dc : `+${dc}`) : "";
            })
            .filter(Boolean),
        ];
        const uniqueCodes = Array.from(new Set(knownCodes)).sort(
          (a, b) => b.length - a.length
        );
        const matchedCode = uniqueCodes.find((c) => number.startsWith(c));
        if (matchedCode) {
          code = matchedCode;
          number = number.slice(matchedCode.length).trim();
        } else {
          const genericMatch = number.match(/^(\+\d{1,3})\s*(\d{6,})$/);
          if (genericMatch) {
            code = genericMatch[1];
            number = genericMatch[2];
          }
        }
      }

      if (!code) code = "+237";
      number = number.replace(/^[0\s-]+/, "");
      return { code, number };
    },
    [countriesList]
  );

  useEffect(() => {
    fetchFacebookLeadStatuses()
      .then((res) => {
        if (Array.isArray(res?.data) && res.data.length > 0) {
          setStatusOptions(res.data);
        }
      })
      .catch(() => {});
    loadLatestCommunications();
  }, [loadLatestCommunications]);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchFacebookLeads({
        page,
        per_page: perPage,
        status: statusFilter,
        campaign_name: campaignFilter,
        search: search.trim() || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
      });

      if (res?.success) {
        setLeads(Array.isArray(res.data) ? res.data : []);
        setCountsByStatus(res.counts_by_status || {});
        setCampaignsList(Array.isArray(res.campaigns_list) ? res.campaigns_list : []);
        if (Array.isArray(res.dropdown_options) && res.dropdown_options.length > 0) {
          setStatusOptions(res.dropdown_options.map((o) => o.value));
        }
        if (res.pagination) {
          setPagination(res.pagination);
        }
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to load Facebook Leads");
    } finally {
      setLoading(false);
    }
  }, [page, perPage, statusFilter, campaignFilter, search, dateFrom, dateTo, sortBy, sortOrder]);

  useEffect(() => {
    loadLeads();
  }, [loadLeads]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await syncFacebookLeads(100);
      const sum = res?.summary || {};
      toast.success(
        `Facebook Sync Complete: ${sum.total_fetched ?? 0} fetched, ${sum.new_inserted ?? 0} new, ${sum.already_existing_updated ?? 0} updated`
      );
      setPage(1);
      await loadLeads();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to sync Facebook Leads");
    } finally {
      setSyncing(false);
    }
  };

  const handleOpenDetail = async (lead) => {
    setDetailLead(lead);
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      const res = await fetchFacebookLeadById(lead.id);
      if (res?.success && res.data) {
        setDetailLead(res.data);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to fetch lead details");
    } finally {
      setDetailLoading(false);
    }
  };

  const handleOpenStatusModal = (lead) => {
    setStatusTarget(lead);
    setNewStatus(lead.status || "Pending");
    setStatusNotes(lead.status_notes || "");
    setStatusModalOpen(true);
  };

  const handleSaveStatus = async (e) => {
    e.preventDefault();
    if (!statusTarget?.id) return;
    setStatusSaving(true);
    try {
      const trimmedNotes = statusNotes.trim();
      const res = await updateFacebookLeadStatus(statusTarget.id, {
        status: newStatus,
        notes: trimmedNotes,
      });
      if (!trimmedNotes && statusTarget.status_notes) {
        await updateFacebookLeadDetails(statusTarget.id, {
          status: newStatus,
          status_notes: "",
        });
      }
      if (res?.success) {
        toast.success(res.message || "Status updated successfully");
        setStatusModalOpen(false);
        await loadLeads();
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update status");
    } finally {
      setStatusSaving(false);
    }
  };

  const handleOpenEditModal = (lead) => {
    const rawPhone = lead.phone_number || lead.full_phone || "";
    const { code, number } = extractFbPhoneAndCode(rawPhone, lead.country_code);
    let resolvedCountry = lead.country || "";
    if (!resolvedCountry && code) {
      const matched =
        FB_DIAL_CODES.find((d) => d.code === code) ||
        (Array.isArray(countriesList) ? countriesList : []).find(
          (c) => c?.dial_code === code
        );
      resolvedCountry = matched?.country || matched?.name || "";
    }
    setEditForm({
      id: lead.id,
      full_name: lead.full_name || "",
      dial_code: code,
      phone_number: number,
      email: lead.email || "",
      city: lead.city || "",
      country: resolvedCountry,
      treatment_requested: lead.treatment_requested || "",
      status: lead.status || "Pending",
      status_notes: lead.status_notes || "",
    });
    setEditModalOpen(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editForm.id) return;
    setEditSaving(true);
    try {
      const { id, dial_code, phone_number, ...rest } = editForm;
      const cleanNum = String(phone_number || "").replace(/\D/g, "");
      const combinedPhone = cleanNum ? `${dial_code}${cleanNum}` : "";
      const payload = {
        ...rest,
        country_code: dial_code,
        phone_number: combinedPhone,
        full_phone: combinedPhone.replace(/^\+/, ""),
      };
      const res = await updateFacebookLeadDetails(id, payload);
      if (res?.success) {
        toast.success(res.message || "Lead updated successfully");
        setEditModalOpen(false);
        await loadLeads();
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update lead");
    } finally {
      setEditSaving(false);
    }
  };

  const handleResetFilters = () => {
    setStatusFilter("all");
    setCampaignFilter("all");
    setSearch("");
    setDateFrom("");
    setDateTo("");
    setSortBy("lead_created_at");
    setSortOrder("desc");
    setClientSortKey("lead_created_at");
    setClientSortOrder("desc");
    setPage(1);
  };

  const handleRequestSort = (key) => {
    const isSame = clientSortKey === key;
    const nextOrder = isSame && clientSortOrder === "asc" ? "desc" : "asc";
    setClientSortKey(key);
    setClientSortOrder(nextOrder);
    if (BACKEND_SORT_KEYS.includes(key)) {
      setSortBy(key);
      setSortOrder(nextOrder);
      setPage(1);
    }
  };

  const sortedLeads = useMemo(() => {
    if (!Array.isArray(leads) || leads.length === 0) return [];
    if (BACKEND_SORT_KEYS.includes(clientSortKey)) return leads;

    const copy = [...leads];
    const dir = clientSortOrder === "asc" ? 1 : -1;
    copy.sort((a, b) => {
      const getVal = (item) => {
        if (clientSortKey === "location") {
          return [item.city, item.country].filter(Boolean).join(", ").toLowerCase();
        }
        if (clientSortKey === "treatment") {
          return String(item.treatment_requested || item.form_name || "").toLowerCase();
        }
        if (clientSortKey === "campaign") {
          return String(item.campaign_name || item.ad_name || "").toLowerCase();
        }
        if (clientSortKey === "status") {
          return String(item.status || "Pending").toLowerCase();
        }
        return "";
      };
      const va = getVal(a);
      const vb = getVal(b);
      if (va < vb) return -1 * dir;
      if (va > vb) return 1 * dir;
      return 0;
    });
    return copy;
  }, [leads, clientSortKey, clientSortOrder]);

  const handleInlineStatusChange = async (lead, nextStatus) => {
    if (!lead?.id || !nextStatus || nextStatus === lead.status) return;
    setUpdatingStatusId(lead.id);
    try {
      const res = await updateFacebookLeadStatus(lead.id, {
        status: nextStatus,
        notes: lead.status_notes || "",
      });
      if (res?.success) {
        toast.success(res.message || "Status updated successfully");
        await loadLeads();
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update status");
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const commonParams = {
        per_page: 100,
        status: statusFilter,
        campaign_name: campaignFilter,
        search: search.trim() || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
      };
      const firstRes = await fetchFacebookLeads({ ...commonParams, page: 1 });
      let allRows = Array.isArray(firstRes?.data) ? [...firstRes.data] : [];
      const lastPage = Number(firstRes?.pagination?.last_page || 1);

      for (let p = 2; p <= lastPage; p += 1) {
        const nextRes = await fetchFacebookLeads({ ...commonParams, page: p });
        if (Array.isArray(nextRes?.data)) {
          allRows = allRows.concat(nextRes.data);
        }
      }

      if (allRows.length === 0) {
        toast.info("No Facebook leads to export");
        return;
      }

      const csvEscape = (val) => {
        const str = String(val ?? "").replace(/\r?\n/g, " ");
        return `"${str.replace(/"/g, '""')}"`;
      };

      const headers = [
        "Sr.No.",
        "Meta Lead ID",
        "Lead Date",
        "Full Name",
        "Phone",
        "Email",
        "City",
        "Country",
        "Treatment Requested",
        "Form Name",
        "Campaign Name",
        "Ad Set",
        "Ad Name",
        "Status",
        "Status Notes",
      ];

      const csvRows = [headers.map(csvEscape).join(",")];
      allRows.forEach((lead, idx) => {
        const phone =
          lead.phone_number ||
          lead.full_phone ||
          lead.custom_fields?.whatsaap_number ||
          lead.custom_fields?.whatsapp_number ||
          "";
        csvRows.push(
          [
            idx + 1,
            lead.lead_id || lead.id || "",
            formatDateTime(lead.lead_created_at || lead.created_at),
            lead.full_name || "",
            phone,
            lead.email || "",
            lead.city || "",
            lead.country || "",
            lead.treatment_requested ? String(lead.treatment_requested).replace(/_/g, " ") : "",
            lead.form_name || "",
            lead.campaign_name ? String(lead.campaign_name).replace(/\\\|/g, "|") : "",
            lead.adset_name || "",
            lead.ad_name || "",
            lead.status || "Pending",
            lead.status_notes || "",
          ]
            .map(csvEscape)
            .join(",")
        );
      });

      const blob = new Blob(["\uFEFF" + csvRows.join("\n")], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `Facebook_Leads_${new Date().toISOString().slice(0, 10)}.csv`
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success(`Exported ${allRows.length} Facebook leads`);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to export Facebook Leads");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="col-md-12">
      {/* Status Pills with Counts */}
      <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
        <button
          type="button"
          className={`btn btn-sm ${statusFilter === "all" ? "btn-primary" : "btn-outline-secondary"}`}
          onClick={() => {
            setStatusFilter("all");
            setPage(1);
          }}
        >
          All ({countsByStatus.all ?? pagination.total ?? 0})
        </button>
        {statusOptions.map((st) => {
          const active = statusFilter === st;
          const cnt = countsByStatus[st] ?? 0;
          return (
            <button
              key={st}
              type="button"
              className={`btn btn-sm d-inline-flex align-items-center gap-2 ${active ? "btn-primary" : "btn-outline-secondary"}`}
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
            >
              <StatusDot status={st} lightBorder={active} />
              <span>{st} ({cnt})</span>
            </button>
          );
        })}
      </div>

      {/* Filters & Actions Bar */}
      <div className="card p-3 mb-3 border-0 shadow-sm" style={{ borderRadius: "10px" }}>
        <div className="row g-2 align-items-end">
          <div className="col-md-3">
            <label className="form-label small fw-semibold mb-1">Search</label>
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Name, phone, email, city, treatment, ID..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold mb-1">Campaign</label>
            <select
              className="form-select form-select-sm"
              value={campaignFilter}
              onChange={(e) => {
                setCampaignFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Campaigns</option>
              {campaignsList.map((c) => (
                <option key={c} value={c}>
                  {String(c).replace(/\\\|/g, "|")}
                </option>
              ))}
            </select>
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold mb-1">From Date</label>
            <input
              type="date"
              className="form-control form-control-sm"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold mb-1">To Date</label>
            <input
              type="date"
              className="form-control form-control-sm"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="col-md-3 d-flex flex-wrap gap-2 justify-content-md-end">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={handleResetFilters}
            >
              Reset
            </button>
            {allowExport && (
              <button
                type="button"
                className="btn btn-sm btn-success"
                disabled={exporting}
                onClick={handleExportCsv}
              >
                <i className={`fa ${exporting ? "fa-spinner fa-spin" : "fa-file-excel-o"} me-1`} />
                {exporting ? "Exporting..." : "Export"}
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={syncing}
              onClick={handleSync}
            >
              <i className={`fa fa-refresh me-1 ${syncing ? "fa-spin" : ""}`} />
              {syncing ? "Syncing..." : "Sync Facebook Leads"}
            </button>
          </div>
        </div>
      </div>

      {/* Leads Table */}
      <div className="main_content">
        <div className="table-responsive">
          <TableContainer component={Paper} style={{ overflowX: "auto" }}>
            <Table
              stickyHeader
              size="small"
              aria-label="facebook leads table"
              sx={{
                "& .MuiTableCell-root": {
                  padding: "7px 8px",
                  fontSize: "12px",
                  lineHeight: 1.35,
                },
                "& .MuiTableHead-root .MuiTableCell-root": {
                  padding: "9px 8px",
                  fontSize: "12px",
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                },
              }}
            >
              <TableHead>
                <TableRow>
                  <TableCell>
                    <TableSortLabel
                      active={clientSortKey === "full_name"}
                      direction={clientSortKey === "full_name" ? clientSortOrder : "asc"}
                      onClick={() => handleRequestSort("full_name")}
                    >
                      Patient Name
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>
                    <TableSortLabel
                      active={clientSortKey === "lead_created_at"}
                      direction={clientSortKey === "lead_created_at" ? clientSortOrder : "asc"}
                      onClick={() => handleRequestSort("lead_created_at")}
                    >
                      Date
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>Contact</TableCell>
                  <TableCell>
                    <TableSortLabel
                      active={clientSortKey === "location"}
                      direction={clientSortKey === "location" ? clientSortOrder : "asc"}
                      onClick={() => handleRequestSort("location")}
                    >
                      Location
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>
                    <TableSortLabel
                      active={clientSortKey === "treatment"}
                      direction={clientSortKey === "treatment" ? clientSortOrder : "asc"}
                      onClick={() => handleRequestSort("treatment")}
                    >
                      Treatment
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>
                    <TableSortLabel
                      active={clientSortKey === "campaign"}
                      direction={clientSortKey === "campaign" ? clientSortOrder : "asc"}
                      onClick={() => handleRequestSort("campaign")}
                    >
                      Campaign / Ad
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>
                    <TableSortLabel
                      active={clientSortKey === "status"}
                      direction={clientSortKey === "status" ? clientSortOrder : "asc"}
                      onClick={() => handleRequestSort("status")}
                    >
                      Status
                    </TableSortLabel>
                  </TableCell>
                  <TableCell>Notes</TableCell>
                  <TableCell>Action</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={9} align="center" style={{ padding: "28px" }}>
                      <CircularProgress size={26} />
                      <div className="small text-muted mt-2">Loading Facebook Leads...</div>
                    </TableCell>
                  </TableRow>
                ) : sortedLeads.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} align="center" style={{ padding: "24px" }}>
                      No Facebook leads found.
                    </TableCell>
                  </TableRow>
                ) : (
                  sortedLeads.map((lead) => {
                    const st = lead.status || "Pending";
                    const stStyle = getStatusBadgeStyle(st);
                    return (
                      <TableRow key={lead.id || lead.lead_id} hover>
                        <TableCell style={{ maxWidth: "150px" }}>
                          <div className="fw-semibold text-truncate" title={lead.full_name || ""}>
                            {lead.full_name || "-"}
                          </div>
                          <div
                            className="text-muted text-truncate"
                            style={{ fontSize: "11px" }}
                            title={`ID: ${lead.lead_id || lead.id}`}
                          >
                            ID: {lead.lead_id || lead.id}
                          </div>
                        </TableCell>
                        <TableCell style={{ whiteSpace: "nowrap", fontSize: "11.5px" }}>
                          {(() => {
                            const rawDate = lead.lead_created_at || lead.created_at;
                            if (!rawDate) return "-";
                            const d = new Date(rawDate);
                            if (isNaN(d.getTime())) return String(rawDate);
                            return (
                              <>
                                <div>
                                  {d.toLocaleDateString("en-IN", {
                                    day: "2-digit",
                                    month: "short",
                                    year: "numeric",
                                  })}
                                </div>
                                <div className="text-muted" style={{ fontSize: "11px" }}>
                                  {d.toLocaleTimeString("en-IN", {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </div>
                              </>
                            );
                          })()}
                        </TableCell>
                        <TableCell style={{ fontSize: "12px", maxWidth: "160px" }}>
                          <div className="text-truncate">
                            {lead.phone_number ||
                              lead.full_phone ||
                              lead.custom_fields?.whatsaap_number ||
                              lead.custom_fields?.whatsapp_number ||
                              "-"}
                          </div>
                          <div
                            className="text-muted text-truncate"
                            style={{ fontSize: "11px" }}
                            title={lead.email || ""}
                          >
                            {lead.email || "-"}
                          </div>
                        </TableCell>
                        <TableCell style={{ fontSize: "12px", maxWidth: "105px" }}>
                          <div
                            className="text-truncate"
                            title={[lead.city, lead.country].filter(Boolean).join(", ") || ""}
                          >
                            {[lead.city, lead.country].filter(Boolean).join(", ") || "-"}
                          </div>
                        </TableCell>
                        <TableCell style={{ fontSize: "12px", maxWidth: "135px" }}>
                          <div className="text-truncate" title={lead.treatment_requested || ""}>
                            {lead.treatment_requested
                              ? String(lead.treatment_requested).replace(/_/g, " ")
                              : "-"}
                          </div>
                          {lead.form_name && (
                            <div
                              className="text-muted text-truncate"
                              style={{ fontSize: "11px" }}
                              title={lead.form_name}
                            >
                              {lead.form_name}
                            </div>
                          )}
                        </TableCell>
                        <TableCell style={{ fontSize: "12px", maxWidth: "145px" }}>
                          <div className="fw-semibold text-truncate" title={lead.campaign_name}>
                            {lead.campaign_name
                              ? String(lead.campaign_name).replace(/\\\|/g, "|")
                              : "-"}
                          </div>
                          {lead.ad_name && (
                            <div
                              className="text-muted text-truncate"
                              style={{ fontSize: "11px" }}
                              title={lead.ad_name}
                            >
                              {lead.ad_name}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <FormControl size="small" sx={{ minWidth: 112 }}>
                            <Select
                              value={st}
                              disabled={!allowEdit || updatingStatusId === lead.id}
                              onChange={(e) => handleInlineStatusChange(lead, e.target.value)}
                              renderValue={(selected) => (
                                <span className="d-inline-flex align-items-center gap-1">
                                  <StatusDot status={selected} />
                                  <span>{selected}</span>
                                </span>
                              )}
                              sx={{
                                height: 28,
                                fontSize: "11.5px",
                                fontWeight: 600,
                                borderRadius: "999px",
                                backgroundColor: stStyle.bg,
                                color: stStyle.color,
                                "& .MuiSelect-select": {
                                  paddingLeft: "10px",
                                  paddingRight: "26px !important",
                                },
                                "& .MuiOutlinedInput-notchedOutline": {
                                  borderColor: stStyle.border,
                                },
                              }}
                            >
                              {statusOptions.map((opt) => (
                                <MenuItem key={opt} value={opt} sx={{ fontSize: "12px" }}>
                                  <span className="d-inline-flex align-items-center gap-2">
                                    <StatusDot status={opt} />
                                    <span>{opt}</span>
                                  </span>
                                </MenuItem>
                              ))}
                            </Select>
                          </FormControl>
                          {(() => {
                            const cleanPhone = String(
                              lead.phone_number || lead.full_phone || ""
                            ).replace(/\D/g, "");
                            const commName =
                              lead.latest_communication_name ||
                              lead.last_communicated_by ||
                              lead.communicated_by ||
                              lead.status_updated_by ||
                              latestCommByLeadId[String(lead.id)] ||
                              latestCommByLeadId[String(lead.lead_id)] ||
                              (cleanPhone ? latestCommByLeadId[`phone:${cleanPhone}`] : "");
                            if (!commName) return null;
                            return (
                              <div
                                className="text-muted text-truncate mt-1"
                                style={{ fontSize: "10.5px", maxWidth: "120px" }}
                                title={`Last communicated by: ${commName}`}
                              >
                                By: {commName}
                              </div>
                            );
                          })()}
                        </TableCell>
                        <TableCell style={{ fontSize: "12px", maxWidth: "120px" }}>
                          <Tooltip title={lead.status_notes || "Add / Edit Notes"} arrow>
                            <div
                              className="d-flex align-items-center gap-1"
                              style={{ cursor: allowEdit ? "pointer" : "default" }}
                              onClick={() => allowEdit && handleOpenStatusModal(lead)}
                            >
                              <span
                                className={`text-truncate ${lead.status_notes ? "text-dark" : "text-muted"}`}
                                style={{ maxWidth: "95px", display: "inline-block" }}
                              >
                                {lead.status_notes || "No notes"}
                              </span>
                              {allowEdit && (
                                <i className="fa fa-pencil text-muted" style={{ fontSize: "11px" }} />
                              )}
                            </div>
                          </Tooltip>
                        </TableCell>
                        <TableCell style={{ whiteSpace: "nowrap" }}>
                          <div className="d-flex align-items-center">
                            <Tooltip title="View Lead Details">
                              <IconButton size="small" sx={{ p: "4px" }} onClick={() => handleOpenDetail(lead)}>
                                <VisibilityIcon sx={{ fontSize: "17px" }} color="primary" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Edit Lead">
                              <IconButton size="small" sx={{ p: "4px" }} onClick={() => handleOpenEditModal(lead)}>
                                <EditIcon sx={{ fontSize: "17px" }} color="action" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Send WhatsApp Message">
                              <IconButton
                                size="small"
                                sx={{ p: "4px", color: "#25D366" }}
                                onClick={() => {
                                  setWhatsAppLead(lead);
                                  setWhatsAppModalOpen(true);
                                }}
                              >
                                <WhatsAppIcon sx={{ fontSize: "17px" }} />
                              </IconButton>
                            </Tooltip>
                            {allowEdit && (
                              <Tooltip title="Create Enquiry">
                                <IconButton
                                  size="small"
                                  sx={{ p: "4px", color: "#16a34a" }}
                                  onClick={() => {
                                    setSelectedLeadForEnquiry(lead);
                                    setCreateEnquiryOpen(true);
                                  }}
                                >
                                  <i className="fa fa-user-plus" style={{ fontSize: "14px" }} />
                                </IconButton>
                              </Tooltip>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </div>

        {/* Pagination Footer */}
        <div className="d-flex flex-wrap justify-content-between align-items-center mt-3 px-2">
          <div className="small text-muted">
            Showing {pagination.from || 0}–{pagination.to || 0} of {pagination.total || 0} leads
          </div>
          <Stack spacing={2}>
            <Pagination
              count={Math.max(1, pagination.last_page || 1)}
              page={pagination.current_page || page}
              onChange={(_, val) => setPage(val)}
              color="primary"
              size="small"
            />
          </Stack>
        </div>
      </div>

      {/* 1. LEAD DETAIL MODAL */}
      <Dialog open={detailOpen} onClose={() => setDetailOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle className="d-flex justify-content-between align-items-center border-bottom">
          <span className="fw-bold">Facebook Lead Details</span>
          <IconButton onClick={() => setDetailOpen(false)} size="small">
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent className="pt-3">
          {detailLoading && !detailLead ? (
            <div className="text-center py-4">
              <CircularProgress size={26} />
            </div>
          ) : detailLead ? (
            <div className="row g-2 small">
              <div className="col-6"><strong>Full Name:</strong> {detailLead.full_name || "-"}</div>
              <div className="col-6 d-flex align-items-center gap-2">
                <strong>Status:</strong>
                <span className="d-inline-flex align-items-center gap-1">
                  <StatusDot status={detailLead.status || "Pending"} />
                  <span>{detailLead.status || "Pending"}</span>
                </span>
              </div>
              <div className="col-6">
                <strong>Phone:</strong>{" "}
                {detailLead.phone_number ||
                  detailLead.full_phone ||
                  detailLead.custom_fields?.whatsaap_number ||
                  detailLead.custom_fields?.whatsapp_number ||
                  "-"}
              </div>
              <div className="col-6"><strong>Email:</strong> {detailLead.email || "-"}</div>
              <div className="col-6"><strong>City:</strong> {detailLead.city || "-"}</div>
              <div className="col-6"><strong>Country:</strong> {detailLead.country || "-"}</div>
              <div className="col-12"><strong>Treatment Requested:</strong> {detailLead.treatment_requested || "-"}</div>
              <div className="col-12"><strong>Campaign:</strong> {detailLead.campaign_name || "-"}</div>
              <div className="col-6"><strong>Ad Set:</strong> {detailLead.adset_name || "-"}</div>
              <div className="col-6"><strong>Ad Name:</strong> {detailLead.ad_name || "-"}</div>
              <div className="col-12"><strong>Form Name:</strong> {detailLead.form_name || "-"}</div>
              <div className="col-6"><strong>Meta Lead ID:</strong> {detailLead.lead_id || "-"}</div>
              <div className="col-6"><strong>Lead Source:</strong> {detailLead.lead_source || "Facebook Lead Ad"}</div>
              <div className="col-12"><strong>Lead Created:</strong> {formatDateTime(detailLead.lead_created_at || detailLead.created_at)}</div>
              {detailLead.status_notes && (
                <div className="col-12">
                  <strong>Status Notes:</strong>
                  <div className="p-2 bg-light rounded mt-1">{detailLead.status_notes}</div>
                </div>
              )}
              {detailLead.custom_fields && typeof detailLead.custom_fields === "object" && (
                <div className="col-12 mt-2">
                  <strong>Form Answers / Custom Fields:</strong>
                  <div className="border rounded p-2 bg-light mt-1 d-flex flex-column gap-1">
                    {Object.entries(detailLead.custom_fields).map(([k, v]) => {
                      const label = String(k).replace(/_/g, " ").replace(/\?\*/g, "?");
                      const isUrl = typeof v === "string" && /^https?:\/\//i.test(v);
                      return (
                        <div key={k} style={{ fontSize: "12px", wordBreak: "break-word" }}>
                          <span className="text-muted text-capitalize">{label}: </span>
                          {isUrl ? (
                            <a href={v} target="_blank" rel="noreferrer" className="text-primary fw-semibold">
                              Open Facebook Thread
                            </a>
                          ) : (
                            <span className="fw-semibold">{String(v ?? "-").replace(/_/g, " ")}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </DialogContent>
        <DialogActions className="border-top">
          <Button onClick={() => setDetailOpen(false)} size="small">
            Close
          </Button>
        </DialogActions>
      </Dialog>

      {/* 2. UPDATE STATUS & NOTES MODAL */}
      <Dialog open={statusModalOpen} onClose={() => setStatusModalOpen(false)} maxWidth="xs" fullWidth>
        <form onSubmit={handleSaveStatus}>
          <DialogTitle className="d-flex justify-content-between align-items-center border-bottom">
            <span className="fw-bold">Update Lead Status</span>
            <IconButton onClick={() => setStatusModalOpen(false)} size="small">
              <CloseIcon />
            </IconButton>
          </DialogTitle>
          <DialogContent className="pt-3 d-flex flex-column gap-3">
            <div className="small text-muted">
              Lead: <strong>{statusTarget?.full_name}</strong>
            </div>
            <TextField
              select
              label="Status"
              size="small"
              fullWidth
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value)}
            >
              {statusOptions.map((st) => (
                <MenuItem key={st} value={st}>
                  <span className="d-inline-flex align-items-center gap-2">
                    <StatusDot status={st} />
                    <span>{st}</span>
                  </span>
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label="Remarks / Notes"
              size="small"
              fullWidth
              multiline
              rows={3}
              value={statusNotes}
              onChange={(e) => setStatusNotes(e.target.value)}
            />
          </DialogContent>
          <DialogActions className="border-top">
            <Button onClick={() => setStatusModalOpen(false)} size="small">
              Cancel
            </Button>
            <Button type="submit" variant="contained" size="small" disabled={statusSaving}>
              {statusSaving ? "Saving..." : "Save Status"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* 3. EDIT LEAD DETAILS MODAL */}
      <Dialog open={editModalOpen} onClose={() => setEditModalOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleSaveEdit}>
          <DialogTitle className="d-flex justify-content-between align-items-center border-bottom">
            <span className="fw-bold">Edit Facebook Lead</span>
            <IconButton onClick={() => setEditModalOpen(false)} size="small">
              <CloseIcon />
            </IconButton>
          </DialogTitle>
          <DialogContent className="pt-3">
            <div className="row g-2 mt-1">
              <div className="col-md-6">
                <TextField
                  label="Full Name"
                  size="small"
                  fullWidth
                  value={editForm.full_name}
                  onChange={(e) => setEditForm((p) => ({ ...p, full_name: e.target.value }))}
                />
              </div>
              <div className="col-md-6">
                <div className="d-flex gap-2">
                  <TextField
                    select
                    label="Code"
                    size="small"
                    value={editForm.dial_code}
                    onChange={(e) => {
                      const nextCode = e.target.value;
                      const matched =
                        FB_DIAL_CODES.find((d) => d.code === nextCode) ||
                        (Array.isArray(countriesList) ? countriesList : []).find(
                          (c) => c?.dial_code === nextCode
                        );
                      setEditForm((p) => ({
                        ...p,
                        dial_code: nextCode,
                        country: p.country || matched?.country || matched?.name || "",
                      }));
                    }}
                    sx={{ width: "44%" }}
                  >
                    {editDialCodes.map((dc) => (
                      <MenuItem key={dc.code} value={dc.code} sx={{ fontSize: "12.5px" }}>
                        {dc.label}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    label="Phone Number"
                    size="small"
                    fullWidth
                    value={editForm.phone_number}
                    onChange={(e) =>
                      setEditForm((p) => ({ ...p, phone_number: e.target.value }))
                    }
                  />
                </div>
              </div>
              <div className="col-md-6">
                <TextField
                  label="Email"
                  size="small"
                  fullWidth
                  value={editForm.email}
                  onChange={(e) => setEditForm((p) => ({ ...p, email: e.target.value }))}
                />
              </div>
              <div className="col-md-3">
                <TextField
                  label="City"
                  size="small"
                  fullWidth
                  value={editForm.city}
                  onChange={(e) => setEditForm((p) => ({ ...p, city: e.target.value }))}
                />
              </div>
              <div className="col-md-3">
                <TextField
                  label="Country"
                  size="small"
                  fullWidth
                  value={editForm.country}
                  onChange={(e) => setEditForm((p) => ({ ...p, country: e.target.value }))}
                />
              </div>
              <div className="col-md-6">
                <TextField
                  label="Treatment Requested"
                  size="small"
                  fullWidth
                  value={editForm.treatment_requested}
                  onChange={(e) => setEditForm((p) => ({ ...p, treatment_requested: e.target.value }))}
                />
              </div>
              <div className="col-md-6">
                <TextField
                  select
                  label="Status"
                  size="small"
                  fullWidth
                  value={editForm.status}
                  onChange={(e) => setEditForm((p) => ({ ...p, status: e.target.value }))}
                >
                  {statusOptions.map((st) => (
                    <MenuItem key={st} value={st}>
                      <span className="d-inline-flex align-items-center gap-2">
                        <StatusDot status={st} />
                        <span>{st}</span>
                      </span>
                    </MenuItem>
                  ))}
                </TextField>
              </div>
              <div className="col-12">
                <TextField
                  label="Status Notes"
                  size="small"
                  fullWidth
                  multiline
                  rows={2}
                  value={editForm.status_notes}
                  onChange={(e) => setEditForm((p) => ({ ...p, status_notes: e.target.value }))}
                />
              </div>
            </div>
          </DialogContent>
          <DialogActions className="border-top">
            <Button onClick={() => setEditModalOpen(false)} size="small">
              Cancel
            </Button>
            <Button type="submit" variant="contained" size="small" disabled={editSaving}>
              {editSaving ? "Saving..." : "Save Changes"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* 4. CREATE ENQUIRY MODAL */}
      <CreateEnquiryModal
        open={createEnquiryOpen}
        onClose={() => {
          setCreateEnquiryOpen(false);
          setSelectedLeadForEnquiry(null);
        }}
        leadData={selectedLeadForEnquiry}
        sourceType="facebook"
        mode="create"
        onSuccess={async () => {
          await loadLeads();
        }}
      />

      {/* 5. SEND WHATSAPP MODAL */}
      <LeadWhatsAppModal
        open={whatsAppModalOpen}
        onClose={() => {
          setWhatsAppModalOpen(false);
          setWhatsAppLead(null);
        }}
        lead={whatsAppLead}
        source="facebook"
        onSent={() => {
          loadLatestCommunications();
        }}
      />
    </div>
  );
}
