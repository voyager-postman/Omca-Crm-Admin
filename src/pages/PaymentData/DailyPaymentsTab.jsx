import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Paper from "@mui/material/Paper";
import {
  Pagination,
  CircularProgress,
  FormControl,
  Select,
  MenuItem,
} from "@mui/material";
import ReactApexChart from "react-apexcharts";
import { resolveCrmImageUrl } from "../../Basurl/Baseurl";
import {
  fetchUnifiedDailyPayments,
  fetchOmcaIndiaDailyPayments,
  downloadDailyPaymentsXlsx,
} from "../../services/paymentDataApi";

const formatAmount = (val) => {
  const num = Number(val);
  if (!Number.isFinite(num)) return "0.00";
  return num.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const formatDateTime = (val) => {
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
  if (s === "approved" || s === "paid") {
    return <span className="badge bg-success">{status}</span>;
  }
  if (s === "rejected") {
    return <span className="badge bg-danger">{status}</span>;
  }
  return <span className="badge bg-warning text-dark">{status || "Pending"}</span>;
};

const getTypeBadge = (type) => {
  const t = String(type || "").toLowerCase();
  const label =
    t === "guesthouse"
      ? "Guest House"
      : type
        ? t.charAt(0).toUpperCase() + t.slice(1)
        : "—";
  const colorMap = {
    hospital: "bg-primary",
    pharmacy: "bg-info text-dark",
    guesthouse: "bg-indigo text-white",
    physiotherapy: "bg-success",
    food: "bg-warning text-dark",
    services: "bg-secondary",
  };
  return (
    <span
      className={`badge ${colorMap[t] || "bg-secondary"}`}
      style={{
        fontSize: "10.5px",
        backgroundColor: t === "guesthouse" ? "#4f46e5" : undefined,
      }}
    >
      {label}
    </span>
  );
};

export default function DailyPaymentsTab({
  displayMode = "both",
  exportSignal = 0,
}) {
  const navigate = useNavigate();

  // "unified" = All Payments | "hospital_pharmacy" = Hospital & Pharmacy (paymentGroup=A) | "omca_india" = OMCA India
  const [mode, setMode] = useState("unified");

  const [filters, setFilters] = useState({
    paymentGroup: "all",
    paymentType: "all",
    category: "all",
    filterType: "today",
    date: "",
    startDate: "",
    endDate: "",
    dateField: "payment_Date",
    status: "all",
    paymentMethod: "all",
    patientId: "",
    guest_house_id: "",
    search: "",
    sortBy: "payment_date",
    sortOrder: "desc",
  });

  const [appliedFilters, setAppliedFilters] = useState({ ...filters });
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({});
  const [graphData, setGraphData] = useState(null);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    totalRecords: 0,
    totalPages: 1,
  });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [expandedRowKey, setExpandedRowKey] = useState(null);

  const buildQueryParams = useCallback(
    (overrideFilters = appliedFilters) => {
      const common = {
        filterType: overrideFilters.filterType,
        date: overrideFilters.date,
        startDate: overrideFilters.startDate,
        endDate: overrideFilters.endDate,
        status: overrideFilters.status,
        paymentMethod: overrideFilters.paymentMethod,
        patientId: overrideFilters.patientId,
        guest_house_id: overrideFilters.guest_house_id,
        search: overrideFilters.search,
        sortBy: overrideFilters.sortBy,
        sortOrder: overrideFilters.sortOrder,
      };
      if (mode === "omca_india") {
        return {
          ...common,
          category: overrideFilters.category,
          dateField:
            overrideFilters.dateField === "payment_Date"
              ? "payment_date"
              : overrideFilters.dateField === "approvedAt"
                ? "approved_at"
                : overrideFilters.dateField === "createdAt"
                  ? "created_at"
                  : overrideFilters.dateField,
        };
      }
      return {
        ...common,
        paymentGroup:
          mode === "hospital_pharmacy" ? "A" : overrideFilters.paymentGroup,
        paymentType: overrideFilters.paymentType,
        dateField: overrideFilters.dateField,
      };
    },
    [appliedFilters, mode],
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = {
        ...buildQueryParams(),
        page,
        limit,
      };
      const res =
        mode === "omca_india"
          ? await fetchOmcaIndiaDailyPayments(params)
          : await fetchUnifiedDailyPayments(params);

      setRows(Array.isArray(res?.data) ? res.data : []);
      setSummary(res?.summary || {});
      setGraphData(res?.graph_data || null);
      setPagination({
        page: res?.pagination?.page ?? page,
        limit: res?.pagination?.limit ?? limit,
        totalRecords: res?.pagination?.totalRecords ?? 0,
        totalPages: Math.max(1, res?.pagination?.totalPages ?? 1),
      });
    } catch (err) {
      setError(
        err?.response?.data?.error_message ||
          err?.response?.data?.message ||
          err?.message ||
          "Failed to fetch daily payments",
      );
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams, mode, page, limit]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleExportXlsx = async () => {
    setExporting(true);
    try {
      await downloadDailyPaymentsXlsx(mode, buildQueryParams());
    } catch (err) {
      console.error("Daily payments export failed:", err);
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    if (!exportSignal) return;
    handleExportXlsx();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exportSignal]);

  const handleModeSwitch = (nextMode) => {
    setMode(nextMode);
    setPage(1);
    setExpandedRowKey(null);
    const nextDateField =
      nextMode === "omca_india" ? "payment_date" : "payment_Date";
    setFilters((prev) => ({
      ...prev,
      paymentGroup: nextMode === "hospital_pharmacy" ? "A" : "all",
      paymentType: "all",
      category: "all",
      dateField: nextDateField,
    }));
    setAppliedFilters((prev) => ({
      ...prev,
      paymentGroup: nextMode === "hospital_pharmacy" ? "A" : "all",
      paymentType: "all",
      category: "all",
      dateField: nextDateField,
    }));
  };

  const handleApply = (e) => {
    e.preventDefault();
    setPage(1);
    setExpandedRowKey(null);
    setAppliedFilters({ ...filters });
  };

  const handleReset = () => {
    const resetState = {
      paymentGroup: mode === "hospital_pharmacy" ? "A" : "all",
      paymentType: "all",
      category: "all",
      filterType: "today",
      date: "",
      startDate: "",
      endDate: "",
      dateField: mode === "omca_india" ? "payment_date" : "payment_Date",
      status: "all",
      paymentMethod: "all",
      patientId: "",
      guest_house_id: "",
      search: "",
      sortBy: "payment_date",
      sortOrder: "desc",
    };
    setFilters(resetState);
    setAppliedFilters(resetState);
    setPage(1);
    setExpandedRowKey(null);
  };

  const handleOpenPatient = (pt) => {
    if (!pt?.patientId) return;
    navigate("/Admin/Patient-Detail", {
      state: {
        patientId: pt.patientId,
        user_id: pt.user_id,
      },
    });
  };

  const typeBreakdown =
    mode === "omca_india"
      ? summary.breakdown_by_category || {}
      : summary.breakdown_by_type || {};

  const statusBreakdown = summary.breakdown_by_status || {};
  const methodBreakdown = summary.breakdown_by_method || {};

  const typeEntries = Array.isArray(graphData?.by_type)
    ? graphData.by_type.map((it) => [it.label || it.key, it])
    : Object.entries(typeBreakdown);
  const typeChartOptions = {
    chart: { type: "bar", toolbar: { show: false } },
    plotOptions: { bar: { borderRadius: 6, columnWidth: "48%", distributed: true } },
    colors: ["#1e3a8a", "#0284c7", "#4f46e5", "#16a34a", "#f59e0b", "#64748b"],
    dataLabels: { enabled: false },
    legend: { show: false },
    xaxis: {
      categories: typeEntries.map(([label]) => String(label)),
    },
    yaxis: { labels: { formatter: (v) => Number(v || 0).toLocaleString("en-IN") } },
  };
  const typeChartSeries = [
    {
      name: "Amount",
      data: typeEntries.map(([, v]) => Number(v?.amount) || 0),
    },
  ];

  const statusEntries = Array.isArray(graphData?.by_status)
    ? graphData.by_status.map((it) => [it.label || it.key, it])
    : Object.entries(statusBreakdown);
  const statusChartOptions = {
    chart: { type: "donut" },
    labels: statusEntries.map(([label]) => String(label)),
    colors: statusEntries.map(([label]) => {
      const s = String(label).toLowerCase();
      if (s === "approved" || s === "paid") return "#16a34a";
      if (s === "rejected") return "#dc2626";
      return "#f59e0b";
    }),
    legend: { position: "bottom" },
    dataLabels: { enabled: true },
  };
  const statusChartSeries = statusEntries.map(([, v]) => Number(v?.amount) || 0);

  const methodEntries = Array.isArray(graphData?.by_method)
    ? graphData.by_method.map((it) => [it.label || it.key, it])
    : Object.entries(methodBreakdown);
  const methodChartOptions = {
    chart: { type: "bar", toolbar: { show: false } },
    plotOptions: { bar: { borderRadius: 5, horizontal: true, distributed: true } },
    colors: ["#0d9488", "#2563eb", "#7c3aed", "#ea580c", "#0284c7", "#475569"],
    dataLabels: { enabled: false },
    legend: { show: false },
    xaxis: {
      categories: methodEntries.map(([label]) => String(label)),
      labels: { formatter: (v) => Number(v || 0).toLocaleString("en-IN") },
    },
  };
  const methodChartSeries = [
    {
      name: "Amount",
      data: methodEntries.map(([, v]) => Number(v?.amount) || 0),
    },
  ];

  const dailyTrend = Array.isArray(graphData?.daily_trend) ? graphData.daily_trend : [];
  const trendChartOptions = {
    chart: { type: "area", toolbar: { show: false } },
    stroke: { curve: "smooth", width: 2.5 },
    fill: { type: "gradient", gradient: { opacityFrom: 0.35, opacityTo: 0.05 } },
    dataLabels: { enabled: false },
    colors:
      mode === "omca_india"
        ? ["#4f46e5"]
        : ["#1e3a8a", "#0284c7", "#4f46e5"],
    xaxis: {
      categories: dailyTrend.map((d) => d.date || ""),
    },
    yaxis: { labels: { formatter: (v) => Number(v || 0).toLocaleString("en-IN") } },
    legend: { position: "top" },
  };
  const trendChartSeries =
    mode === "omca_india"
      ? [
          {
            name: "OMCA India",
            data: dailyTrend.map((d) => Number(d.omca_india_amount ?? d.amount) || 0),
          },
        ]
      : mode === "hospital_pharmacy"
        ? [
            {
              name: "Hospital",
              data: dailyTrend.map((d) => Number(d.hospital_amount) || 0),
            },
            {
              name: "Pharmacy",
              data: dailyTrend.map((d) => Number(d.pharmacy_amount) || 0),
            },
          ]
        : [
            {
              name: "Hospital",
              data: dailyTrend.map((d) => Number(d.hospital_amount) || 0),
            },
            {
              name: "Pharmacy",
              data: dailyTrend.map((d) => Number(d.pharmacy_amount) || 0),
            },
            {
              name: "OMCA India",
              data: dailyTrend.map((d) => Number(d.omca_india_amount) || 0),
            },
          ];

  return (
    <div>
      {/* Sub-Mode Switcher: Unified Portal vs OMCA India Daily */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
        <div
          className="d-inline-flex p-1 gap-1"
          style={{
            backgroundColor: "#f1f5f9",
            borderRadius: "10px",
            border: "1px solid #e2e8f0",
          }}
        >
          <button
            type="button"
            className={`btn btn-sm px-3 py-1 fw-semibold ${
              mode === "unified"
                ? "btn-primary shadow-sm"
                : "btn-light text-secondary border-0 bg-transparent"
            }`}
            style={{ borderRadius: "8px", fontSize: "12.5px" }}
            onClick={() => handleModeSwitch("unified")}
          >
            <i className="fa fa-layer-group me-1" />
            All Payments
          </button>
          <button
            type="button"
            className={`btn btn-sm px-3 py-1 fw-semibold ${
              mode === "hospital_pharmacy"
                ? "btn-primary shadow-sm"
                : "btn-light text-secondary border-0 bg-transparent"
            }`}
            style={{ borderRadius: "8px", fontSize: "12.5px" }}
            onClick={() => handleModeSwitch("hospital_pharmacy")}
          >
            <i className="fa fa-hospital-o me-1" />
            Hospital &amp; Pharmacy
          </button>
          <button
            type="button"
            className={`btn btn-sm px-3 py-1 fw-semibold ${
              mode === "omca_india"
                ? "btn-primary shadow-sm"
                : "btn-light text-secondary border-0 bg-transparent"
            }`}
            style={{ borderRadius: "8px", fontSize: "12.5px" }}
            onClick={() => handleModeSwitch("omca_india")}
          >
            <i className="fa fa-building-o me-1" />
            OMCA India
          </button>
        </div>

        <button
          type="button"
          className="btn btn-sm btn-success fw-semibold"
          disabled={exporting}
          onClick={handleExportXlsx}
        >
          {exporting ? (
            <>
              <i className="fa fa-spinner fa-spin me-1" /> Exporting...
            </>
          ) : (
            <>
              <i className="fa fa-file-excel-o me-1" /> Export Excel (.xlsx)
            </>
          )}
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div className="row g-3 mb-3">
        <div className="col-xl-3 col-lg-6 col-md-6 col-12">
          <div
            className="h-100 d-flex flex-column justify-content-between"
            style={{
              background: "linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%)",
              borderRadius: "12px",
              padding: "16px 18px",
              color: "#ffffff",
              boxShadow: "0 4px 14px rgba(30, 58, 138, 0.25)",
            }}
          >
            <div className="small fw-semibold opacity-75">TOTAL COLLECTED</div>
            <div className="fs-4 fw-bold mt-1">{formatAmount(summary.total_collected)}</div>
            <div className="mt-1 opacity-75" style={{ fontSize: "11px" }}>
              {summary.total_payments_count ?? 0} payments
              {summary.total_submitted != null &&
                Number(summary.total_submitted) !== Number(summary.total_collected) && (
                  <> • Submitted: {formatAmount(summary.total_submitted)}</>
                )}
            </div>
          </div>
        </div>

        {mode !== "omca_india" ? (
          <>
            <div className="col-xl-3 col-lg-6 col-md-6 col-12">
              <div
                className="h-100 d-flex flex-column justify-content-between"
                style={{
                  background: "linear-gradient(135deg, #0f766e 0%, #14b8a6 100%)",
                  borderRadius: "12px",
                  padding: "16px 18px",
                  color: "#ffffff",
                  boxShadow: "0 4px 14px rgba(15, 118, 110, 0.25)",
                }}
              >
                <div className="small fw-semibold opacity-75">HOSPITAL</div>
                <div className="fs-4 fw-bold mt-1">{formatAmount(summary.type_a_hospital_total)}</div>
              </div>
            </div>
            <div className="col-xl-3 col-lg-6 col-md-6 col-12">
              <div
                className="h-100 d-flex flex-column justify-content-between"
                style={{
                  background: "linear-gradient(135deg, #0284c7 0%, #38bdf8 100%)",
                  borderRadius: "12px",
                  padding: "16px 18px",
                  color: "#ffffff",
                  boxShadow: "0 4px 14px rgba(2, 132, 199, 0.25)",
                }}
              >
                <div className="small fw-semibold opacity-75">PHARMACY</div>
                <div className="fs-4 fw-bold mt-1">{formatAmount(summary.type_a_pharmacy_total)}</div>
              </div>
            </div>
            <div className="col-xl-3 col-lg-6 col-md-6 col-12">
              <div
                className="h-100 d-flex flex-column justify-content-between"
                style={{
                  background: "linear-gradient(135deg, #3730a3 0%, #6366f1 100%)",
                  borderRadius: "12px",
                  padding: "16px 18px",
                  color: "#ffffff",
                  boxShadow: "0 4px 14px rgba(55, 48, 163, 0.25)",
                }}
              >
                <div className="small fw-semibold opacity-75">OMCA INDIA</div>
                <div className="fs-4 fw-bold mt-1">{formatAmount(summary.type_b_approved_total)}</div>
                <div className="mt-1 opacity-75" style={{ fontSize: "11px" }}>
                  Pending: {formatAmount(summary.type_b_pending_total)}
                  {Number(summary.type_b_rejected_total) > 0 && (
                    <> • Rejected: {formatAmount(summary.type_b_rejected_total)}</>
                  )}
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            {(() => {
              const catBreakdown =
                summary.breakdown_by_category || summary.breakdown_by_type || {};
              const guesthouseTotal = Number(catBreakdown.guesthouse?.amount || 0);
              const guesthouseCount = Number(catBreakdown.guesthouse?.count || 0);
              const servicesFoodTotal =
                Number(catBreakdown.services?.amount || 0) +
                Number(catBreakdown.food?.amount || 0);
              const servicesFoodCount =
                Number(catBreakdown.services?.count || 0) +
                Number(catBreakdown.food?.count || 0);
              const physioTotal = Number(catBreakdown.physiotherapy?.amount || 0);
              const physioCount = Number(catBreakdown.physiotherapy?.count || 0);
              return (
                <>
                  <div className="col-xl-3 col-lg-6 col-md-6 col-12">
                    <div
                      className="h-100 d-flex flex-column justify-content-between"
                      style={{
                        background: "linear-gradient(135deg, #0f766e 0%, #14b8a6 100%)",
                        borderRadius: "12px",
                        padding: "16px 18px",
                        color: "#ffffff",
                      }}
                    >
                      <div className="small fw-semibold opacity-75">GUEST HOUSE</div>
                      <div className="fs-4 fw-bold mt-1">{formatAmount(guesthouseTotal)}</div>
                      <div className="small opacity-75 mt-1">{guesthouseCount} payments</div>
                    </div>
                  </div>
                  <div className="col-xl-3 col-lg-6 col-md-6 col-12">
                    <div
                      className="h-100 d-flex flex-column justify-content-between"
                      style={{
                        background: "linear-gradient(135deg, #6d28d9 0%, #8b5cf6 100%)",
                        borderRadius: "12px",
                        padding: "16px 18px",
                        color: "#ffffff",
                      }}
                    >
                      <div className="small fw-semibold opacity-75">SERVICES & FOOD</div>
                      <div className="fs-4 fw-bold mt-1">{formatAmount(servicesFoodTotal)}</div>
                      <div className="small opacity-75 mt-1">{servicesFoodCount} payments</div>
                    </div>
                  </div>
                  <div className="col-xl-3 col-lg-6 col-md-6 col-12">
                    <div
                      className="h-100 d-flex flex-column justify-content-between"
                      style={{
                        background: "linear-gradient(135deg, #0369a1 0%, #0ea5e9 100%)",
                        borderRadius: "12px",
                        padding: "16px 18px",
                        color: "#ffffff",
                      }}
                    >
                      <div className="small fw-semibold opacity-75">PHYSIOTHERAPY</div>
                      <div className="fs-4 fw-bold mt-1">{formatAmount(physioTotal)}</div>
                      <div className="small opacity-75 mt-1">{physioCount} payments</div>
                    </div>
                  </div>
                </>
              );
            })()}
          </>
        )}
      </div>

      {/* Breakdown Pills */}
      {Object.keys(typeBreakdown).length > 0 && (
        <div className="d-flex flex-wrap gap-2 mb-3">
          {Object.entries(typeBreakdown).map(([k, v]) => (
            <span key={k} className="badge bg-white text-dark border px-2 py-1" style={{ fontSize: "11.5px" }}>
              <span className="text-capitalize">{k}</span>: <strong>{v?.count ?? 0}</strong> ({formatAmount(v?.amount)})
            </span>
          ))}
        </div>
      )}

      {/* Filters Form & Data Table (Combined View or Table Only) */}
      {displayMode !== "chart" && (
        <>
          {/* Filters Card (Payment Data style) */}
          <form
            onSubmit={handleApply}
            className="card border-0 shadow-sm mb-3"
            style={{ borderRadius: "12px", backgroundColor: "#ffffff" }}
          >
            <div className="card-body p-3">
              <div className="row g-3 align-items-end">
                {mode === "unified" ? (
                  <>
                    <div className="col-lg-2 col-md-4 col-sm-6">
                      <label className="form-label fw-semibold text-secondary mb-1" style={{ fontSize: "12px" }}>
                        Group
                      </label>
                      <FormControl fullWidth size="small">
                        <Select
                          value={filters.paymentGroup}
                          onChange={(e) => setFilters((p) => ({ ...p, paymentGroup: e.target.value }))}
                          sx={{ height: 40, borderRadius: "6px", fontSize: "13px", backgroundColor: "#fff" }}
                        >
                          <MenuItem value="all">All</MenuItem>
                          <MenuItem value="A">Hospital &amp; Pharmacy</MenuItem>
                          <MenuItem value="B">OMCA India</MenuItem>
                        </Select>
                      </FormControl>
                    </div>
                    <div className="col-lg-2 col-md-4 col-sm-6">
                      <label className="form-label fw-semibold text-secondary mb-1" style={{ fontSize: "12px" }}>
                        Payment Type
                      </label>
                      <FormControl fullWidth size="small">
                        <Select
                          value={filters.paymentType}
                          onChange={(e) => setFilters((p) => ({ ...p, paymentType: e.target.value }))}
                          sx={{ height: 40, borderRadius: "6px", fontSize: "13px", backgroundColor: "#fff" }}
                        >
                          <MenuItem value="all">All Types</MenuItem>
                          <MenuItem value="hospital">Hospital</MenuItem>
                          <MenuItem value="pharmacy">Pharmacy</MenuItem>
                          <MenuItem value="guesthouse">Guest House</MenuItem>
                          <MenuItem value="physiotherapy">Physiotherapy</MenuItem>
                          <MenuItem value="food">Food</MenuItem>
                          <MenuItem value="services">Services</MenuItem>
                        </Select>
                      </FormControl>
                    </div>
                  </>
                ) : mode === "hospital_pharmacy" ? (
                  <div className="col-lg-2 col-md-4 col-sm-6">
                    <label className="form-label fw-semibold text-secondary mb-1" style={{ fontSize: "12px" }}>
                      Payment Type
                    </label>
                    <FormControl fullWidth size="small">
                      <Select
                        value={filters.paymentType}
                        onChange={(e) => setFilters((p) => ({ ...p, paymentType: e.target.value }))}
                        sx={{ height: 40, borderRadius: "6px", fontSize: "13px", backgroundColor: "#fff" }}
                      >
                        <MenuItem value="all">Hospital &amp; Pharmacy</MenuItem>
                        <MenuItem value="hospital">Hospital Only</MenuItem>
                        <MenuItem value="pharmacy">Pharmacy Only</MenuItem>
                      </Select>
                    </FormControl>
                  </div>
                ) : (
                  <div className="col-lg-2 col-md-4 col-sm-6">
                    <label className="form-label fw-semibold text-secondary mb-1" style={{ fontSize: "12px" }}>
                      Category
                    </label>
                    <FormControl fullWidth size="small">
                      <Select
                        value={filters.category}
                        onChange={(e) => setFilters((p) => ({ ...p, category: e.target.value }))}
                        sx={{ height: 40, borderRadius: "6px", fontSize: "13px", backgroundColor: "#fff" }}
                      >
                        <MenuItem value="all">All Categories</MenuItem>
                        <MenuItem value="guesthouse">Guest House</MenuItem>
                        <MenuItem value="services">Services</MenuItem>
                        <MenuItem value="food">Food</MenuItem>
                        <MenuItem value="physiotherapy">Physiotherapy</MenuItem>
                      </Select>
                    </FormControl>
                  </div>
                )}

                <div className="col-lg-2 col-md-4 col-sm-6">
                  <label className="form-label fw-semibold text-secondary mb-1" style={{ fontSize: "12px" }}>
                    Date Preset
                  </label>
                  <FormControl fullWidth size="small">
                    <Select
                      value={filters.filterType}
                      onChange={(e) => setFilters((p) => ({ ...p, filterType: e.target.value }))}
                      sx={{ height: 40, borderRadius: "6px", fontSize: "13px", backgroundColor: "#fff" }}
                    >
                      <MenuItem value="today">Today</MenuItem>
                      <MenuItem value="yesterday">Yesterday</MenuItem>
                      <MenuItem value="this_week">This Week</MenuItem>
                      <MenuItem value="this_month">This Month</MenuItem>
                      <MenuItem value="all">All Time</MenuItem>
                      <MenuItem value="custom">Custom Range</MenuItem>
                    </Select>
                  </FormControl>
                </div>

                <div className="col-lg-2 col-md-4 col-sm-6">
                  <label className="form-label fw-semibold text-secondary mb-1" style={{ fontSize: "12px" }}>
                    Status
                  </label>
                  <FormControl fullWidth size="small">
                    <Select
                      value={filters.status}
                      onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value }))}
                      sx={{ height: 40, borderRadius: "6px", fontSize: "13px", backgroundColor: "#fff" }}
                    >
                      <MenuItem value="all">All Statuses</MenuItem>
                      <MenuItem value="Approved">Approved</MenuItem>
                      <MenuItem value="Pending">Pending</MenuItem>
                      <MenuItem value="Rejected">Rejected</MenuItem>
                    </Select>
                  </FormControl>
                </div>

                <div className="col-lg-2 col-md-4 col-sm-6">
                  <label className="form-label fw-semibold text-secondary mb-1" style={{ fontSize: "12px" }}>
                    Method
                  </label>
                  <FormControl fullWidth size="small">
                    <Select
                      value={filters.paymentMethod}
                      onChange={(e) => setFilters((p) => ({ ...p, paymentMethod: e.target.value }))}
                      sx={{ height: 40, borderRadius: "6px", fontSize: "13px", backgroundColor: "#fff" }}
                    >
                      <MenuItem value="all">All Methods</MenuItem>
                      <MenuItem value="Cash">Cash</MenuItem>
                      <MenuItem value="UPI">UPI</MenuItem>
                      <MenuItem value="Net Banking">Net Banking</MenuItem>
                      <MenuItem value="GOP">GOP</MenuItem>
                      <MenuItem value="Cash On Delivery">Cash On Delivery</MenuItem>
                      <MenuItem value="Online">Online</MenuItem>
                      <MenuItem value="Credit/Debit Card">Credit/Debit Card</MenuItem>
                    </Select>
                  </FormControl>
                </div>

                <div className="col-lg-2 col-md-4 col-sm-6">
                  <label className="form-label fw-semibold text-secondary mb-1" style={{ fontSize: "12px" }}>
                    Single Date
                  </label>
                  <input
                    type="date"
                    className="form-control"
                    style={{ height: 40, borderRadius: "6px", fontSize: "13px" }}
                    value={filters.date}
                    onChange={(e) => setFilters((p) => ({ ...p, date: e.target.value }))}
                  />
                </div>

                {filters.filterType === "custom" && (
                  <>
                    <div className="col-lg-2 col-md-4 col-sm-6">
                      <label className="form-label fw-semibold text-secondary mb-1" style={{ fontSize: "12px" }}>
                        From Date
                      </label>
                      <input
                        type="date"
                        className="form-control"
                        style={{ height: 40, borderRadius: "6px", fontSize: "13px" }}
                        value={filters.startDate}
                        onChange={(e) => setFilters((p) => ({ ...p, startDate: e.target.value }))}
                      />
                    </div>
                    <div className="col-lg-2 col-md-4 col-sm-6">
                      <label className="form-label fw-semibold text-secondary mb-1" style={{ fontSize: "12px" }}>
                        To Date
                      </label>
                      <input
                        type="date"
                        className="form-control"
                        style={{ height: 40, borderRadius: "6px", fontSize: "13px" }}
                        value={filters.endDate}
                        onChange={(e) => setFilters((p) => ({ ...p, endDate: e.target.value }))}
                      />
                    </div>
                  </>
                )}

                <div className="col-lg-2 col-md-4 col-sm-6">
                  <label className="form-label fw-semibold text-secondary mb-1" style={{ fontSize: "12px" }}>
                    Patient ID
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    style={{ height: 40, borderRadius: "6px", fontSize: "13px" }}
                    placeholder="e.g. OMCA-101"
                    value={filters.patientId}
                    onChange={(e) => setFilters((p) => ({ ...p, patientId: e.target.value }))}
                  />
                </div>

                <div className="col-lg-5 col-md-8 col-sm-12">
                  <label className="form-label fw-semibold text-secondary mb-1" style={{ fontSize: "12px" }}>
                    Search
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    style={{ height: 40, borderRadius: "6px", fontSize: "13px" }}
                    placeholder="Search payment ID, reference ID, patient, notes, method..."
                    value={filters.search}
                    onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
                  />
                </div>

                <div className="col-lg-3 col-md-4 col-sm-12 d-flex gap-2 justify-content-end">
                  <button
                    type="submit"
                    className="btn fw-semibold text-white d-inline-flex align-items-center justify-content-center gap-1"
                    style={{
                      height: 40,
                      backgroundColor: "#0ea5e9",
                      borderRadius: "6px",
                      padding: "0 18px",
                      fontSize: "13px",
                    }}
                  >
                    <i className="fa fa-search" /> Search
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-secondary d-inline-flex align-items-center justify-content-center gap-1"
                    style={{ height: 40, borderRadius: "6px", padding: "0 14px", fontSize: "13px" }}
                    onClick={handleReset}
                  >
                    <i className="fa fa-refresh" /> Clear Filters
                  </button>
                </div>
              </div>
            </div>
          </form>

          {/* Entries Bar (matching Payment Data style) */}
          <div className="d-flex flex-wrap align-items-center justify-content-between mb-2 px-1 gap-2">
            <div className="d-flex align-items-center gap-2 small text-muted">
              <span>Show</span>
              <FormControl size="small">
                <Select
                  value={limit}
                  onChange={(e) => {
                    setLimit(Number(e.target.value));
                    setPage(1);
                  }}
                  sx={{ height: 32, minWidth: 70, fontSize: "12.5px", backgroundColor: "#fff" }}
                >
                  {[10, 25, 50, 100].map((sz) => (
                    <MenuItem key={sz} value={sz}>{sz}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <span>entries per page</span>
            </div>
            <div className="small text-muted">
              Showing{" "}
              <strong>{rows.length === 0 ? 0 : (page - 1) * limit + 1}</strong> to{" "}
              <strong>{Math.min(page * limit, pagination.totalRecords)}</strong> of{" "}
              <strong>{pagination.totalRecords}</strong> records
            </div>
          </div>

      {/* Data Table */}
      <Paper elevation={0} className="border" style={{ borderRadius: "10px", overflow: "hidden" }}>
        {loading ? (
          <div className="text-center py-5">
            <CircularProgress size={28} />
            <div className="text-muted small mt-2">Loading daily payments...</div>
          </div>
        ) : error ? (
          <div className="alert alert-danger m-3 mb-3">{error}</div>
        ) : rows.length === 0 ? (
          <div className="text-center py-5 text-muted">No daily payments found.</div>
        ) : (
          <TableContainer>
            <Table size="small">
              <TableHead sx={{ backgroundColor: "#f8fafc" }}>
                <TableRow>
                  <TableCell width={40} />
                  <TableCell sx={{ fontWeight: 700, fontSize: "12px" }}>Payment / Ref ID</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: "12px" }}>Type</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: "12px" }}>Patient</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: "12px" }}>Details</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: "12px" }}>Date</TableCell>
                  <TableCell sx={{ fontWeight: 700, fontSize: "12px" }}>Method</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700, fontSize: "12px" }}>Amount</TableCell>
                  <TableCell align="center" sx={{ fontWeight: 700, fontSize: "12px" }}>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row, idx) => {
                  const rowKey = row.payment_id || `${row.reference_id || "pay"}-${idx}`;
                  const isOpen = expandedRowKey === rowKey;
                  const pt = row.patient || {};
                  const det = row.details || row;
                  const trObj = row.treatment || det?.treatment || null;
                  const hospObj = row.hospital || det?.hospital || null;
                  const pharmObj = row.pharmacy || (det?.order_id ? det : null);
                  const commObj = row.commission || det?.commission || null;
                  const paidToObj = row.paid_to || det?.paid_to || null;
                  const paidForObj = row.paid_for || det?.paid_for || null;
                  const ghName =
                    row.guest_house?.guest_house_name ||
                    det?.guest_house?.guest_house_name ||
                    "";
                  const hospName =
                    hospObj?.hospital_Name || det?.hospital_Name || "";
                  const hospCity =
                    hospObj?.city || det?.hospital_city || "";
                  const treatmentId =
                    trObj?.treatment_id || det?.treatment_id || "";
                  const treatmentName =
                    trObj?.treatment_course_name || det?.treatment_course_name || "";
                  const totalCharge =
                    trObj?.totalCharge ?? det?.totalCharge;
                  const duePayment =
                    trObj?.duePayment ?? det?.duePayment;
                  const attachFiles = [
                    ...(Array.isArray(row.attachFile_urls) ? row.attachFile_urls : []),
                    ...(Array.isArray(row.approvalDocs_urls) ? row.approvalDocs_urls : []),
                    ...(Array.isArray(row.files) ? row.files : []),
                  ].filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);
                  const subSummary =
                    hospName ||
                    ghName ||
                    treatmentName ||
                    (pharmObj?.order_id
                      ? `Order #${pharmObj.order_id} (${pharmObj.order_status_label || ""})`
                      : "") ||
                    "—";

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
                        <TableCell sx={{ fontSize: "12px" }}>
                          {(() => {
                            const rawPid = String(row.payment_id || "").trim();
                            const isHexId = /^[a-f0-9]{24}$/i.test(rawPid);
                            const refId = row.reference_id || row.booking_id || "";
                            if (isHexId || !rawPid) {
                              return (
                                <div className="fw-bold text-dark">
                                  {refId || "—"}
                                </div>
                              );
                            }
                            return (
                              <>
                                <div className="fw-bold text-dark">{rawPid}</div>
                                {refId && (
                                  <div className="text-muted" style={{ fontSize: "11px" }}>
                                    Ref: {refId}
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </TableCell>
                        <TableCell>{getTypeBadge(row.payment_type || row.category)}</TableCell>
                        <TableCell sx={{ fontSize: "12px" }}>
                          <span
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenPatient(pt);
                            }}
                            style={{ color: "#0284c7", fontWeight: 600, cursor: "pointer" }}
                          >
                            {pt.patient_name || "—"}
                          </span>
                          <div className="text-muted" style={{ fontSize: "11px" }}>
                            {[pt.patientId, pt.country, pt.phone].filter(Boolean).join(" • ")}
                          </div>
                        </TableCell>
                        <TableCell sx={{ fontSize: "12px" }}>
                          <div className="fw-semibold">{subSummary}</div>
                          {row.notes && (
                            <div className="text-muted text-truncate" style={{ fontSize: "11px", maxWidth: "220px" }}>
                              {row.notes}
                            </div>
                          )}
                        </TableCell>
                        <TableCell sx={{ fontSize: "12px", whiteSpace: "nowrap" }}>
                          {formatDateTime(row.payment_Date || row.payment_date || row.createdAt || row.created_at)}
                        </TableCell>
                        <TableCell sx={{ fontSize: "12px" }}>{row.paymentMethod || row.payment_method || "—"}</TableCell>
                        <TableCell align="right" sx={{ fontSize: "12.5px", fontWeight: 700, color: "#15803d" }}>
                          {formatAmount(row.paid_amount)}
                        </TableCell>
                        <TableCell align="center">
                          {getStatusBadge(row.status)}
                          {row.is_counted_towards_dues === false && (
                            <div className="text-muted mt-1" style={{ fontSize: "10px" }}>
                              Not counted in dues
                            </div>
                          )}
                        </TableCell>
                      </TableRow>

                      {isOpen && (
                        <TableRow sx={{ backgroundColor: "#f8fafc" }}>
                          <TableCell colSpan={9} sx={{ p: 0, borderBottom: "2px solid #cbd5e1" }}>
                            <div
                              style={{
                                margin: "12px 16px 16px 24px",
                                padding: "16px",
                                backgroundColor: "#ffffff",
                                borderRadius: "10px",
                                border: "1px solid #e2e8f0",
                                boxShadow: "0 4px 12px rgba(0,0,0,0.05)",
                              }}
                            >
                              {(treatmentId || (hospName && !pharmObj?.order_id && !row.booking_id && !det?.booking_id)) && (
                                <div className="mb-2">
                                  <div className="d-flex flex-wrap align-items-center justify-content-between pb-2 mb-3 border-bottom gap-2">
                                    <div className="d-flex align-items-center gap-2">
                                      <span
                                        className="d-inline-flex align-items-center justify-content-center"
                                        style={{
                                          width: 32,
                                          height: 32,
                                          borderRadius: "8px",
                                          backgroundColor: "#eff6ff",
                                          color: "#1e3a8a",
                                        }}
                                      >
                                        <i className="fa fa-hospital-o" />
                                      </span>
                                      <div>
                                        <div className="fw-bold text-dark" style={{ fontSize: "13.5px" }}>
                                          {treatmentName || "Hospital Treatment"}{treatmentId ? ` (${treatmentId})` : ""}
                                        </div>
                                        <div className="text-muted" style={{ fontSize: "11.5px" }}>
                                          {[hospName, hospCity].filter(Boolean).join(", ") || "Hospital Payment"}
                                          {paidToObj?.name ? ` • Paid To: ${paidToObj.name}` : ""}
                                          {paidForObj?.name ? ` (${paidForObj.name})` : ""}
                                        </div>
                                      </div>
                                    </div>
                                    <div className="d-flex flex-wrap gap-2">
                                      {totalCharge != null && (
                                        <span className="badge bg-primary" style={{ fontSize: "11px", padding: "5px 9px" }}>
                                          Total Charge: {formatAmount(totalCharge)}
                                        </span>
                                      )}
                                      <span className="badge bg-success" style={{ fontSize: "11px", padding: "5px 9px" }}>
                                        Paid: {formatAmount(row.paid_amount)}
                                      </span>
                                      {duePayment != null && (
                                        <span className="badge bg-danger" style={{ fontSize: "11px", padding: "5px 9px" }}>
                                          Due: {formatAmount(duePayment)}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  {commObj && (
                                    <div className="d-flex flex-wrap gap-2 small">
                                      <span className="badge bg-light text-dark border px-2 py-1">
                                        Commission ({commObj.percentage}%): <strong>{formatAmount(commObj.amount)}</strong>
                                      </span>
                                      <span className="badge bg-light text-dark border px-2 py-1">
                                        Hospital Share: <strong>{formatAmount(commObj.hospital_amount)}</strong>
                                      </span>
                                    </div>
                                  )}
                                </div>
                              )}

                              {pharmObj?.order_id && (
                                <div className="mb-2">
                                  <div className="d-flex flex-wrap align-items-center justify-content-between pb-2 mb-3 border-bottom gap-2">
                                    <div className="d-flex align-items-center gap-2">
                                      <span
                                        className="d-inline-flex align-items-center justify-content-center"
                                        style={{
                                          width: 32,
                                          height: 32,
                                          borderRadius: "8px",
                                          backgroundColor: "#f0fdfa",
                                          color: "#0f766e",
                                        }}
                                      >
                                        <i className="fa fa-medkit" />
                                      </span>
                                      <div>
                                        <div className="fw-bold text-dark" style={{ fontSize: "13.5px" }}>
                                          Pharmacy Order #{pharmObj.order_id}
                                        </div>
                                        <div className="text-muted" style={{ fontSize: "11.5px" }}>
                                          {[pharmObj.delivery_type, pharmObj.delivery_address].filter(Boolean).join(" — ")}
                                        </div>
                                      </div>
                                    </div>
                                    <div className="d-flex flex-wrap gap-2">
                                      {pharmObj.order_status_label && (
                                        <span className="badge bg-info text-dark" style={{ fontSize: "11px", padding: "5px 9px" }}>
                                          Order: {pharmObj.order_status_label}
                                        </span>
                                      )}
                                      <span className="badge bg-success" style={{ fontSize: "11px", padding: "5px 9px" }}>
                                        Amount: {formatAmount(row.paid_amount)}
                                      </span>
                                    </div>
                                  </div>

                                  {Array.isArray(pharmObj.items) && pharmObj.items.length > 0 && (
                                    <div className="table-responsive border rounded">
                                      <table className="table table-sm mb-0" style={{ fontSize: "12px" }}>
                                        <thead className="table-light">
                                          <tr>
                                            <th>Medicine Name</th>
                                            <th>Manufacturer</th>
                                            <th>Type</th>
                                            <th className="text-center">Qty</th>
                                            <th className="text-end">Unit Price</th>
                                            <th className="text-end">Total Price</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {pharmObj.items.map((it, mIdx) => (
                                            <tr key={it.cart_id || it.medicine_id || mIdx}>
                                              <td className="fw-semibold text-dark">{it.medicine_name || "—"}</td>
                                              <td className="text-muted">{it.manufactured || "—"}</td>
                                              <td>
                                                <span className="badge bg-light text-dark border">
                                                  {it.medicine_type || "—"}
                                                </span>
                                              </td>
                                              <td className="text-center">{it.quantity ?? 1}</td>
                                              <td className="text-end">{formatAmount(it.unit_price)}</td>
                                              <td className="text-end fw-bold">{formatAmount(it.total_price)}</td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  )}
                                </div>
                              )}

                              {(det?.booking_id || row.booking_id) && (
                                <div className="mb-2">
                                  <div className="d-flex flex-wrap align-items-center justify-content-between pb-2 mb-2 border-bottom gap-2">
                                    <div className="d-flex align-items-center gap-2">
                                      <span
                                        className="d-inline-flex align-items-center justify-content-center"
                                        style={{
                                          width: 32,
                                          height: 32,
                                          borderRadius: "8px",
                                          backgroundColor: "#eef2ff",
                                          color: "#4338ca",
                                        }}
                                      >
                                        <i className="fa fa-building-o" />
                                      </span>
                                      <div>
                                        <div className="fw-bold text-dark" style={{ fontSize: "13.5px" }}>
                                          Booking {det?.booking_id || row.booking_id} — {ghName || "Guest House"}
                                        </div>
                                        <div className="text-muted" style={{ fontSize: "11.5px" }}>
                                          Applied Towards: <strong className="text-capitalize">{det?.apply_towards || row.apply_towards || "—"}</strong>
                                          {(det?.service_name || row.service_name) ? ` • Service: ${det?.service_name || row.service_name}` : ""}
                                        </div>
                                      </div>
                                    </div>
                                    {(det?.booking_totals || row.booking_totals) && (
                                      <div className="d-flex flex-wrap gap-2">
                                        <span className="badge bg-primary" style={{ fontSize: "11px", padding: "5px 9px" }}>
                                          Billed: {formatAmount((det?.booking_totals || row.booking_totals).total_billed_amount)}
                                        </span>
                                        <span className="badge bg-success" style={{ fontSize: "11px", padding: "5px 9px" }}>
                                          Paid: {formatAmount((det?.booking_totals || row.booking_totals).total_paid_amount)}
                                        </span>
                                        <span className="badge bg-danger" style={{ fontSize: "11px", padding: "5px 9px" }}>
                                          Due: {formatAmount((det?.booking_totals || row.booking_totals).total_due_amount)}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}

                              {(row.added_by?.name || row.platform_label || row.approvedBy?.name || row.rejectionNotes) && (
                                <div className="d-flex flex-wrap gap-2 small text-muted mt-2">
                                  {row.added_by?.name && (
                                    <span>
                                      Added By: <strong>{row.added_by.name}</strong>
                                      {row.added_by.role ? ` (${row.added_by.role})` : ""}
                                    </span>
                                  )}
                                  {row.platform_label && <span>• Source: <strong>{row.platform_label}</strong></span>}
                                  {row.approvedBy?.name && (
                                    <span>• Approved By: <strong>{row.approvedBy.name}</strong></span>
                                  )}
                                  {row.rejectionNotes && (
                                    <span className="text-danger">• Rejection: {row.rejectionNotes}</span>
                                  )}
                                </div>
                              )}

                              {attachFiles.length > 0 && (
                                <div className="mt-2 pt-2 border-top d-flex flex-wrap align-items-center gap-2">
                                  <span className="small fw-semibold text-muted">Attachments:</span>
                                  {attachFiles.map((f, fIdx) => {
                                    const fileStr = typeof f === "string" ? f : f?.file_path || f?.url || "";
                                    if (!fileStr) return null;
                                    return (
                                      <a
                                        key={fIdx}
                                        href={resolveCrmImageUrl(fileStr)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="btn btn-sm btn-outline-primary py-0 px-2"
                                        style={{ fontSize: "11.5px" }}
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <i className="fa fa-paperclip me-1" /> Attachment {fIdx + 1}
                                      </a>
                                    );
                                  })}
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

      {/* Separate Graphs for Daily Payments (Combined View or Graphs Only) */}
      {displayMode !== "table" && (
        <div className="row g-3 mt-2">
          <div className="col-lg-4 col-md-12">
            <div className="card border shadow-sm h-100" style={{ borderRadius: "10px" }}>
              <div className="card-body p-3">
                <h6 className="fw-bold text-dark mb-2" style={{ fontSize: "14px" }}>
                  {mode === "omca_india"
                    ? "OMCA India — Breakdown by Category"
                    : mode === "hospital_pharmacy"
                      ? "Hospital & Pharmacy — Breakdown by Type"
                      : "All Payments — Breakdown by Type"}
                </h6>
                {typeEntries.length > 0 ? (
                  <ReactApexChart
                    options={typeChartOptions}
                    series={typeChartSeries}
                    type="bar"
                    height={260}
                  />
                ) : (
                  <div className="text-center py-5 text-muted small">No data for chart</div>
                )}
              </div>
            </div>
          </div>
          <div className="col-lg-4 col-md-6">
            <div className="card border shadow-sm h-100" style={{ borderRadius: "10px" }}>
              <div className="card-body p-3">
                <h6 className="fw-bold text-dark mb-2" style={{ fontSize: "14px" }}>
                  Breakdown by Status
                </h6>
                {statusEntries.length > 0 ? (
                  <ReactApexChart
                    options={statusChartOptions}
                    series={statusChartSeries}
                    type="donut"
                    height={260}
                  />
                ) : (
                  <div className="text-center py-5 text-muted small">No data for chart</div>
                )}
              </div>
            </div>
          </div>
          <div className="col-lg-4 col-md-6">
            <div className="card border shadow-sm h-100" style={{ borderRadius: "10px" }}>
              <div className="card-body p-3">
                <h6 className="fw-bold text-dark mb-2" style={{ fontSize: "14px" }}>
                  Breakdown by Payment Method
                </h6>
                {methodEntries.length > 0 ? (
                  <ReactApexChart
                    options={methodChartOptions}
                    series={methodChartSeries}
                    type="bar"
                    height={260}
                  />
                ) : (
                  <div className="text-center py-5 text-muted small">No data for chart</div>
                )}
              </div>
            </div>
          </div>
          <div className="col-12">
            <div className="card border shadow-sm" style={{ borderRadius: "10px" }}>
              <div className="card-body p-3">
                <h6 className="fw-bold text-dark mb-2" style={{ fontSize: "14px" }}>
                  Daily Collection Trend
                </h6>
                {dailyTrend.length > 0 ? (
                  <ReactApexChart
                    options={trendChartOptions}
                    series={trendChartSeries}
                    type="area"
                    height={260}
                  />
                ) : (
                  <div className="text-center py-5 text-muted small">No daily trend data</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
