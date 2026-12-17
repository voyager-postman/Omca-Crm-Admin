import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Paper from "@mui/material/Paper";
import { Pagination, CircularProgress } from "@mui/material";
import ReactApexChart from "react-apexcharts";
import { resolveCrmImageUrl } from "../../Basurl/Baseurl";
import {
  fetchOmcaIndiaPaymentData,
  fetchOmcaIndiaFilters,
} from "../../services/paymentDataApi";

const formatAmount = (val) => {
  const num = Number(val);
  if (!Number.isFinite(num)) return "0.00";
  return num.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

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

const getStatusBadge = (status) => {
  const s = String(status || "").toLowerCase();
  if (s === "paid" || s === "approved") {
    return <span className="badge bg-success">{status}</span>;
  }
  if (s === "partial") {
    return <span className="badge bg-info text-dark">{status}</span>;
  }
  if (s === "rejected") {
    return <span className="badge bg-danger">{status}</span>;
  }
  return <span className="badge bg-warning text-dark">{status || "Pending"}</span>;
};

export default function OmcaIndiaPaymentData({
  displayMode = "both",
  exportSignal = 0,
}) {
  const navigate = useNavigate();

  const [filters, setFilters] = useState({
    category: "all",
    country: "",
    guest_house: "",
    patientId: "",
    status: "all",
    datePreset: "all",
    fromDate: "",
    toDate: "",
    search: "",
  });

  const [appliedFilters, setAppliedFilters] = useState({ ...filters });
  const [filterOptions, setFilterOptions] = useState({
    countries: [],
    guestHouses: [],
    patients: [],
    categories: [
      { label: "All", value: "all" },
      { label: "Guest House", value: "guesthouse" },
      { label: "Services", value: "services" },
      { label: "Food", value: "food" },
      { label: "Physiotherapy", value: "physiotherapy" },
    ],
    statuses: [
      { label: "All", value: "all" },
      { label: "Paid", value: "Paid" },
      { label: "Partial", value: "Partial" },
      { label: "Pending", value: "Pending" },
    ],
  });

  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({});
  const [pagination, setPagination] = useState({
    totalRecords: 0,
    totalPages: 1,
    currentPage: 1,
    limit: 10,
  });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [expandedRowKey, setExpandedRowKey] = useState(null);

  useEffect(() => {
    let mounted = true;
    fetchOmcaIndiaFilters()
      .then((res) => {
        if (!mounted || !res?.data) return;
        setFilterOptions((prev) => ({
          countries: Array.isArray(res.data.countries) ? res.data.countries : prev.countries,
          guestHouses: Array.isArray(res.data.guestHouses) ? res.data.guestHouses : prev.guestHouses,
          patients: Array.isArray(res.data.patients) ? res.data.patients : prev.patients,
          categories:
            Array.isArray(res.data.categories) && res.data.categories.length > 0
              ? res.data.categories
              : prev.categories,
          statuses:
            Array.isArray(res.data.statuses) && res.data.statuses.length > 0
              ? res.data.statuses
              : prev.statuses,
        }));
      })
      .catch((err) => {
        console.warn("Failed to load OMCA India filters:", err);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchOmcaIndiaPaymentData({
        ...appliedFilters,
        page,
        limit,
      });
      setRows(Array.isArray(res?.data) ? res.data : []);
      setSummary(res?.summary || {});
      setPagination({
        totalRecords: res?.pagination?.totalRecords ?? 0,
        totalPages: Math.max(1, res?.pagination?.totalPages ?? 1),
        currentPage: res?.pagination?.currentPage ?? page,
        limit: res?.pagination?.limit ?? limit,
      });
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to load OMCA India payment data",
      );
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [appliedFilters, page, limit]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!exportSignal) return;
    const exportCsv = async () => {
      try {
        const res = await fetchOmcaIndiaPaymentData({
          ...appliedFilters,
          page: 1,
          limit: 100,
        });
        const exportRows = Array.isArray(res?.data) ? res.data : rows;
        const headers = [
          "Booking ID",
          "Patient Name",
          "Patient ID",
          "Country",
          "Phone",
          "Guest House",
          "Check-in",
          "Check-out",
          "Rooms",
          "Total Billing",
          "Payments Received",
          "Dues Pending",
          "Status",
        ];
        const escapeCsv = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
        const lines = [
          headers.map(escapeCsv).join(","),
          ...exportRows.map((r) =>
            [
              r.booking_id || "",
              r.patient_name || "",
              r.patientId || "",
              r.country || "",
              r.phone || "",
              r.guest_house_name || "",
              r.checkin || "",
              r.checkout || "",
              r.rooms || 1,
              r.total_billing ?? 0,
              r.payments_received ?? 0,
              r.dues_pending ?? 0,
              r.overall_payment_status || r.status || "Pending",
            ]
              .map(escapeCsv)
              .join(","),
          ),
        ];
        const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `omca-india-payment-data-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } catch (err) {
        console.error("Failed to export OMCA India data:", err);
      }
    };
    exportCsv();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exportSignal]);

  const handleApply = (e) => {
    e.preventDefault();
    setPage(1);
    setExpandedRowKey(null);
    setAppliedFilters({ ...filters });
  };

  const handleReset = () => {
    const resetState = {
      category: "all",
      country: "",
      guest_house: "",
      patientId: "",
      status: "all",
      datePreset: "all",
      fromDate: "",
      toDate: "",
      search: "",
    };
    setFilters(resetState);
    setAppliedFilters(resetState);
    setPage(1);
    setExpandedRowKey(null);
  };

  const handleOpenPatient = (row) => {
    if (!row?.patientId) return;
    navigate("/Admin/Patient-Detail", {
      state: {
        patientId: row.patientId,
        user_id: row.user_id,
      },
    });
  };

  const categoryChartOptions = {
    chart: { type: "bar", toolbar: { show: false } },
    plotOptions: { bar: { borderRadius: 6, columnWidth: "48%", distributed: true } },
    colors: ["#1e3a8a", "#0284c7", "#0d9488", "#7c3aed"],
    dataLabels: { enabled: false },
    legend: { show: false },
    xaxis: { categories: ["Guest House", "Services", "Food", "Physiotherapy"] },
    yaxis: { labels: { formatter: (v) => Number(v || 0).toLocaleString("en-IN") } },
  };
  const categoryChartSeries = [
    {
      name: "Total Billing",
      data: [
        Number(summary.guesthouse_total) || 0,
        Number(summary.services_total) || 0,
        Number(summary.food_total) || 0,
        Number(summary.physiotherapy_total) || 0,
      ],
    },
  ];

  const collectionDonutOptions = {
    chart: { type: "donut" },
    labels: ["Payments Received", "Dues Pending"],
    colors: ["#16a34a", "#dc2626"],
    legend: { position: "bottom" },
    dataLabels: { enabled: true },
  };
  const collectionDonutSeries = [
    Number(summary.payments_received) || 0,
    Number(summary.dues_pending) || 0,
  ];

  const topRows = rows.slice(0, 8);
  const bookingsChartOptions = {
    chart: { type: "bar", toolbar: { show: false } },
    plotOptions: { bar: { borderRadius: 4, columnWidth: "55%" } },
    colors: ["#2563eb", "#16a34a", "#dc2626"],
    dataLabels: { enabled: false },
    xaxis: {
      categories: topRows.map((r) => r.patient_name || r.booking_id || "Booking"),
      labels: { rotate: -20, trim: true, maxHeight: 60 },
    },
    legend: { position: "top" },
  };
  const bookingsChartSeries = [
    { name: "Billing", data: topRows.map((r) => Number(r.total_billing) || 0) },
    { name: "Paid", data: topRows.map((r) => Number(r.payments_received) || 0) },
    { name: "Due", data: topRows.map((r) => Number(r.dues_pending) || 0) },
  ];

  return (
    <div>
      {/* Gradient Summary KPI Cards (matching Hospital & Pharmacy style) */}
      <div className="row g-3 mb-3">
        <div className="col-xl-3 col-lg-6 col-md-6 col-12">
          <div
            style={{
              background: "linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%)",
              borderRadius: "12px",
              padding: "18px 20px",
              color: "#ffffff",
              boxShadow: "0 4px 14px rgba(30, 58, 138, 0.25)",
            }}
          >
            <div className="small fw-semibold opacity-75">TOTAL BILLING</div>
            <div className="fs-4 fw-bold mt-1">{formatAmount(summary.total_billing)}</div>
            <div className="mt-1 opacity-75" style={{ fontSize: "11px" }}>
              GH: {formatAmount(summary.guesthouse_total)} • Svc: {formatAmount(summary.services_total)}
            </div>
          </div>
        </div>
        <div className="col-xl-3 col-lg-6 col-md-6 col-12">
          <div
            style={{
              background: "linear-gradient(135deg, #0f766e 0%, #14b8a6 100%)",
              borderRadius: "12px",
              padding: "18px 20px",
              color: "#ffffff",
              boxShadow: "0 4px 14px rgba(15, 118, 110, 0.25)",
            }}
          >
            <div className="small fw-semibold opacity-75">PAYMENTS RECEIVED</div>
            <div className="fs-4 fw-bold mt-1">{formatAmount(summary.payments_received)}</div>
            <div className="mt-1 opacity-75" style={{ fontSize: "11px" }}>
              GH: {formatAmount(summary.guesthouse_paid)} • Svc: {formatAmount(summary.services_paid)}
            </div>
          </div>
        </div>
        <div className="col-xl-3 col-lg-6 col-md-6 col-12">
          <div
            style={{
              background: "linear-gradient(135deg, #0284c7 0%, #38bdf8 100%)",
              borderRadius: "12px",
              padding: "18px 20px",
              color: "#ffffff",
              boxShadow: "0 4px 14px rgba(2, 132, 199, 0.25)",
            }}
          >
            <div className="small fw-semibold opacity-75">DUES PENDING</div>
            <div className="fs-4 fw-bold mt-1">{formatAmount(summary.dues_pending)}</div>
            <div className="mt-1 opacity-75" style={{ fontSize: "11px" }}>
              GH: {formatAmount(summary.guesthouse_due)} • Svc: {formatAmount(summary.services_due)}
            </div>
          </div>
        </div>
        <div className="col-xl-3 col-lg-6 col-md-6 col-12">
          <div
            style={{
              background: "linear-gradient(135deg, #3730a3 0%, #6366f1 100%)",
              borderRadius: "12px",
              padding: "18px 20px",
              color: "#ffffff",
              boxShadow: "0 4px 14px rgba(55, 48, 163, 0.25)",
            }}
          >
            <div className="small fw-semibold opacity-75">TOTAL RECORDS</div>
            <div className="fs-4 fw-bold mt-1">{summary.total_records ?? pagination.totalRecords ?? 0}</div>
            <div className="mt-1 opacity-75" style={{ fontSize: "11px" }}>
              Food: {formatAmount(summary.food_total)} • Physio: {formatAmount(summary.physiotherapy_total)}
            </div>
          </div>
        </div>
      </div>

      {/* Filters + Table (when Combined View or Table Only) */}
      {displayMode !== "chart" && (
        <>

      {/* Filters Card */}
      <form onSubmit={handleApply} className="card border shadow-sm mb-3" style={{ borderRadius: "10px" }}>
        <div className="card-body p-3">
          <div className="row g-2 align-items-end">
            <div className="col-md-2 col-sm-6">
              <label className="form-label small fw-semibold mb-1">Category</label>
              <select
                className="form-select form-select-sm"
                value={filters.category}
                onChange={(e) => setFilters((p) => ({ ...p, category: e.target.value }))}
              >
                {filterOptions.categories.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div className="col-md-2 col-sm-6">
              <label className="form-label small fw-semibold mb-1">Country</label>
              <select
                className="form-select form-select-sm"
                value={filters.country}
                onChange={(e) => setFilters((p) => ({ ...p, country: e.target.value }))}
              >
                <option value="">All Countries</option>
                {filterOptions.countries.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div className="col-md-2 col-sm-6">
              <label className="form-label small fw-semibold mb-1">Guest House</label>
              <select
                className="form-select form-select-sm"
                value={filters.guest_house}
                onChange={(e) => setFilters((p) => ({ ...p, guest_house: e.target.value }))}
              >
                <option value="">All Guest Houses</option>
                {filterOptions.guestHouses.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div className="col-md-2 col-sm-6">
              <label className="form-label small fw-semibold mb-1">Patient</label>
              <select
                className="form-select form-select-sm"
                value={filters.patientId}
                onChange={(e) => setFilters((p) => ({ ...p, patientId: e.target.value }))}
              >
                <option value="">All Patients</option>
                {filterOptions.patients.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div className="col-md-2 col-sm-6">
              <label className="form-label small fw-semibold mb-1">Status</label>
              <select
                className="form-select form-select-sm"
                value={filters.status}
                onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value }))}
              >
                {filterOptions.statuses.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div className="col-md-2 col-sm-6">
              <label className="form-label small fw-semibold mb-1">Date Preset</label>
              <select
                className="form-select form-select-sm"
                value={filters.datePreset}
                onChange={(e) => setFilters((p) => ({ ...p, datePreset: e.target.value }))}
              >
                <option value="all">All Time</option>
                <option value="today">Today</option>
                <option value="last_7_days">Last 7 Days</option>
                <option value="last_30_days">Last 30 Days</option>
                <option value="this_month">This Month</option>
              </select>
            </div>

            <div className="col-md-2 col-sm-6">
              <label className="form-label small fw-semibold mb-1">From Date</label>
              <input
                type="date"
                className="form-control form-control-sm"
                value={filters.fromDate}
                onChange={(e) => setFilters((p) => ({ ...p, fromDate: e.target.value }))}
              />
            </div>
            <div className="col-md-2 col-sm-6">
              <label className="form-label small fw-semibold mb-1">To Date</label>
              <input
                type="date"
                className="form-control form-control-sm"
                value={filters.toDate}
                onChange={(e) => setFilters((p) => ({ ...p, toDate: e.target.value }))}
              />
            </div>
            <div className="col-md-5 col-sm-8">
              <label className="form-label small fw-semibold mb-1">Search</label>
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="Search patient name, ID, booking ID, phone, property..."
                value={filters.search}
                onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
              />
            </div>
            <div className="col-md-3 col-sm-4 d-flex gap-2">
              <button type="submit" className="btn btn-sm btn-primary flex-fill fw-semibold">
                <i className="fa fa-search me-1" /> Apply
              </button>
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={handleReset}>
                Reset
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Data Table */}
      <Paper elevation={0} className="border" style={{ borderRadius: "10px", overflow: "hidden" }}>
        {loading ? (
          <div className="text-center py-5">
            <CircularProgress size={28} />
            <div className="text-muted small mt-2">Loading OMCA India payment data...</div>
          </div>
        ) : error ? (
          <div className="alert alert-danger m-3 mb-3">{error}</div>
        ) : rows.length === 0 ? (
          <div className="text-center py-5 text-muted">No OMCA India payment records found.</div>
        ) : (
          <TableContainer>
            <Table size="small">
              <TableHead sx={{ backgroundColor: "#f8fafc" }}>
                <TableRow>
                  <TableCell width={40} />
                  <TableCell sx={{ fontWeight: 700, fontSize: "12px" }}>Booking ID</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: "12px" }}>Patient</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: "12px" }}>Guest House</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: "12px" }}>Stay</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700, fontSize: "12px" }}>Total Billing</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700, fontSize: "12px" }}>Paid</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700, fontSize: "12px" }}>Due</TableCell>
                  <TableCell align="center" sx={{ fontWeight: 700, fontSize: "12px" }}>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row, idx) => {
                  const rowKey = row.story_id || row.booking_id || idx;
                  const isOpen = expandedRowKey === rowKey;
                  const gh = row.breakdown?.guesthouse || {};
                  const serviceItems = [
                    ...(row.breakdown?.services?.items || []).map((it) => ({ ...it, _group: "Services" })),
                    ...(row.breakdown?.food?.items || []).map((it) => ({ ...it, _group: "Food" })),
                    ...(row.breakdown?.physiotherapy?.items || []).map((it) => ({ ...it, _group: "Physiotherapy" })),
                  ];
                  const freeServices = Array.isArray(row.breakdown?.free_services)
                    ? row.breakdown.free_services
                    : [];
                  const payments = Array.isArray(row.payments) ? row.payments : [];

                  return (
                    <React.Fragment key={rowKey}>
                      <TableRow
                        hover
                        onClick={() => setExpandedRowKey(isOpen ? null : rowKey)}
                        style={{ cursor: "pointer" }}
                      >
                        <TableCell>
                          <i
                            className={`fa ${isOpen ? "fa-chevron-down" : "fa-chevron-right"} text-muted`}
                            style={{ fontSize: "12px" }}
                          />
                        </TableCell>
                        <TableCell sx={{ fontSize: "12.5px", fontWeight: 600 }}>
                          {row.booking_id || "—"}
                        </TableCell>
                        <TableCell sx={{ fontSize: "12.5px" }}>
                          <span
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenPatient(row);
                            }}
                            style={{ color: "#0284c7", fontWeight: 600, cursor: "pointer" }}
                            title="View Patient Details"
                          >
                            {row.patient_name || "—"}
                          </span>
                          <div className="text-muted" style={{ fontSize: "11px" }}>
                            {[row.patientId, row.country, row.phone].filter(Boolean).join(" • ")}
                          </div>
                        </TableCell>
                        <TableCell sx={{ fontSize: "12.5px" }}>
                          <div className="fw-semibold">{row.guest_house_name || "—"}</div>
                          {row.room_title && (
                            <div className="text-muted" style={{ fontSize: "11px" }}>{row.room_title}</div>
                          )}
                        </TableCell>
                        <TableCell sx={{ fontSize: "12px" }}>
                          <div>{formatDate(row.checkin)} → {formatDate(row.checkout)}</div>
                          <div className="text-muted" style={{ fontSize: "11px" }}>
                            {row.rooms || gh.rooms || 1} room(s)
                          </div>
                        </TableCell>
                        <TableCell align="right" sx={{ fontSize: "12.5px", fontWeight: 600 }}>
                          {formatAmount(row.total_billing)}
                        </TableCell>
                        <TableCell align="right" sx={{ fontSize: "12.5px", fontWeight: 600, color: "#15803d" }}>
                          <div>{formatAmount(row.payments_received)}</div>
                          {Number(row.pending_approval_amount) > 0 && (
                            <div className="text-warning" style={{ fontSize: "10.5px", fontWeight: 600 }}>
                              Pending: {formatAmount(row.pending_approval_amount)}
                            </div>
                          )}
                        </TableCell>
                        <TableCell align="right" sx={{ fontSize: "12.5px", fontWeight: 600, color: "#dc2626" }}>
                          {formatAmount(row.dues_pending)}
                        </TableCell>
                        <TableCell align="center">
                          {getStatusBadge(row.overall_payment_status || row.status)}
                        </TableCell>
                      </TableRow>

                      {isOpen && (
                        <TableRow sx={{ backgroundColor: "#f8fafc" }}>
                          <TableCell colSpan={9} sx={{ p: 2 }}>
                            {/* Breakdown Summary Pills */}
                            <div className="d-flex flex-wrap gap-2 mb-3">
                              <span className="badge bg-white text-dark border px-2 py-1">
                                Guest House: Total <strong>{formatAmount(gh.total)}</strong> | Paid{" "}
                                <strong className="text-success">{formatAmount(gh.paid)}</strong> | Due{" "}
                                <strong className="text-danger">{formatAmount(gh.due)}</strong>
                              </span>
                              <span className="badge bg-white text-dark border px-2 py-1">
                                Services: <strong>{formatAmount(row.breakdown?.services?.total)}</strong>
                              </span>
                              <span className="badge bg-white text-dark border px-2 py-1">
                                Food: <strong>{formatAmount(row.breakdown?.food?.total)}</strong>
                              </span>
                              <span className="badge bg-white text-dark border px-2 py-1">
                                Physiotherapy: <strong>{formatAmount(row.breakdown?.physiotherapy?.total)}</strong>
                              </span>
                              {freeServices.length > 0 && (
                                <span className="badge bg-success-subtle text-success border px-2 py-1">
                                  Free Services: <strong>{freeServices.length} ($0.00)</strong>
                                </span>
                              )}
                            </div>

                            {/* Services / Food / Physio Items */}
                            {serviceItems.length > 0 && (
                              <div className="mb-3">
                                <div className="fw-bold small mb-1 text-dark">
                                  Services, Food & Physiotherapy Items ({serviceItems.length})
                                </div>
                                <div className="table-responsive border rounded bg-white">
                                  <table className="table table-sm mb-0" style={{ fontSize: "12px" }}>
                                    <thead className="table-light">
                                      <tr>
                                        <th>Category</th>
                                        <th>Service</th>
                                        <th className="text-end">Unit Price</th>
                                        <th className="text-center">Qty / Duration</th>
                                        <th className="text-end">Disc %</th>
                                        <th className="text-end">Final Price</th>
                                        <th>Dates</th>
                                        <th>Status</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {serviceItems.map((it, sIdx) => (
                                        <tr key={it.id || sIdx}>
                                          <td>
                                            <span className="badge bg-light text-dark border">
                                              {it._group}{it.category ? ` (${it.category})` : ""}
                                            </span>
                                          </td>
                                          <td className="fw-semibold">{it.service_name || "—"}</td>
                                          <td className="text-end">{formatAmount(it.unit_price)}</td>
                                          <td className="text-center">{it.quantity || 1} {it.duration || ""}</td>
                                          <td className="text-end">{it.discount_percentage || 0}%</td>
                                          <td className="text-end fw-bold">{formatAmount(it.final_price)}</td>
                                          <td>{formatDate(it.start_date)} – {formatDate(it.end_date)}</td>
                                          <td>{getStatusBadge(it.status)}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            )}

                            {/* Free Services Sub-Section */}
                            {freeServices.length > 0 && (
                              <div className="mb-3">
                                <div className="fw-bold small mb-1 text-success">
                                  Free Services ({freeServices.length})
                                </div>
                                <div className="table-responsive border rounded bg-white">
                                  <table className="table table-sm mb-0" style={{ fontSize: "12px" }}>
                                    <thead className="table-light">
                                      <tr>
                                        <th>Service ID</th>
                                        <th>Service Name</th>
                                        <th>Duration</th>
                                        <th>Treatment</th>
                                        <th className="text-end">Amount</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {freeServices.map((fs, fIdx) => (
                                        <tr key={fs.serviceId || fIdx}>
                                          <td className="text-muted">{fs.serviceId || "—"}</td>
                                          <td className="fw-semibold">{fs.serviceName || "—"}</td>
                                          <td>{fs.duration || "—"}</td>
                                          <td>
                                            {fs.treatment_name || fs.treatment_id ? (
                                              <span>
                                                {fs.treatment_name || ""}
                                                {fs.treatment_id ? ` (${fs.treatment_id})` : ""}
                                              </span>
                                            ) : (
                                              "—"
                                            )}
                                          </td>
                                          <td className="text-end">
                                            <span className="badge bg-success-subtle text-success border">
                                              Free ($0.00)
                                            </span>
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            )}

                            {/* Payments Table */}
                            <div>
                              <div className="fw-bold small mb-1 text-dark">
                                Payment Transactions ({payments.length})
                              </div>
                              {payments.length === 0 ? (
                                <div className="text-muted small border rounded p-2 bg-white">
                                  No payments recorded.
                                </div>
                              ) : (
                                <div className="table-responsive border rounded bg-white">
                                  <table className="table table-sm mb-0" style={{ fontSize: "12px" }}>
                                    <thead className="table-light">
                                      <tr>
                                        <th className="text-end">Amount</th>
                                        <th>Applied Towards</th>
                                        <th>Method</th>
                                        <th>Reference</th>
                                        <th>Date</th>
                                        <th>Status</th>
                                        <th>Notes</th>
                                        <th>Files</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {payments.map((pm, pIdx) => (
                                        <tr key={pm.id || pIdx}>
                                          <td className="text-end fw-bold text-success">
                                            {formatAmount(pm.paid_amount)}
                                          </td>
                                          <td className="text-capitalize">{pm.apply_towards || "—"}</td>
                                          <td>{pm.payment_method || "—"}</td>
                                          <td>{pm.transaction_reference || "—"}</td>
                                          <td>{formatDate(pm.payment_date)}</td>
                                          <td>{getStatusBadge(pm.status)}</td>
                                          <td>{pm.notes || "—"}</td>
                                          <td>
                                            {Array.isArray(pm.files) && pm.files.length > 0 ? (
                                              <div className="d-flex flex-wrap gap-1">
                                                {pm.files.map((f, fIdx) => (
                                                  <a
                                                    key={f.id || fIdx}
                                                    href={resolveCrmImageUrl(f.file_path)}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="btn btn-xs btn-outline-primary py-0 px-1"
                                                    style={{ fontSize: "11px" }}
                                                    onClick={(e) => e.stopPropagation()}
                                                  >
                                                    <i className="fa fa-paperclip me-1" />
                                                    {f.file_name || "File"}
                                                  </a>
                                                ))}
                                              </div>
                                            ) : (
                                              "—"
                                            )}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {/* Pagination */}
        <div className="d-flex flex-wrap align-items-center justify-content-between p-3 border-top bg-light gap-2">
          <div className="d-flex align-items-center gap-2 small text-muted">
            <span>
              Total: <strong>{pagination.totalRecords}</strong> records
            </span>
            <select
              className="form-select form-select-sm"
              style={{ width: "80px" }}
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
            >
              {[10, 25, 50, 100].map((sz) => (
                <option key={sz} value={sz}>{sz}</option>
              ))}
            </select>
          </div>
          <Pagination
            count={pagination.totalPages}
            page={page}
            onChange={(_, val) => {
              setPage(val);
              setExpandedRowKey(null);
            }}
            size="small"
            color="primary"
          />
        </div>
      </Paper>
        </>
      )}

      {/* Analytics Graphs (when Combined View or Graphs Only) */}
      {displayMode !== "table" && (
        <div className="row g-3 mt-2">
          <div className="col-lg-5 col-md-12">
            <div className="card border shadow-sm h-100" style={{ borderRadius: "10px" }}>
              <div className="card-body p-3">
                <h6 className="fw-bold text-dark mb-2" style={{ fontSize: "14px" }}>
                  Category Billing Breakdown
                </h6>
                <ReactApexChart
                  options={categoryChartOptions}
                  series={categoryChartSeries}
                  type="bar"
                  height={280}
                />
              </div>
            </div>
          </div>
          <div className="col-lg-3 col-md-6">
            <div className="card border shadow-sm h-100" style={{ borderRadius: "10px" }}>
              <div className="card-body p-3">
                <h6 className="fw-bold text-dark mb-2" style={{ fontSize: "14px" }}>
                  Collection vs Dues
                </h6>
                <ReactApexChart
                  options={collectionDonutOptions}
                  series={collectionDonutSeries}
                  type="donut"
                  height={280}
                />
              </div>
            </div>
          </div>
          <div className="col-lg-4 col-md-6">
            <div className="card border shadow-sm h-100" style={{ borderRadius: "10px" }}>
              <div className="card-body p-3">
                <h6 className="fw-bold text-dark mb-2" style={{ fontSize: "14px" }}>
                  Top Bookings (Billing / Paid / Due)
                </h6>
                <ReactApexChart
                  options={bookingsChartOptions}
                  series={bookingsChartSeries}
                  type="bar"
                  height={280}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
