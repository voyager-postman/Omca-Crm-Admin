import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import Chart from "react-apexcharts";
import { employeeActivityService } from "../../services/employeeActivityService";
import { hasStaffPerformanceAccess } from "../../utils/sosPermissions";

export default function EmployeeActivityDashboard() {
  const navigate = useNavigate();
  const canAccess = hasStaffPerformanceAccess();

  useEffect(() => {
    if (!canAccess) {
      navigate("/Admin/no-permission", { replace: true });
    }
  }, [canAccess, navigate]);
  // Filters State
  const [dropdown, setDropdown] = useState("monthly");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectedRole, setSelectedRole] = useState("all");
  const [selectedStaff, setSelectedStaff] = useState("all");
  const [search, setSearch] = useState("");

  // Data State
  const [metrics, setMetrics] = useState(null);
  const [filterOptions, setFilterOptions] = useState({ presets: [], roles: [], staff: [] });
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [topStaffView, setTopStaffView] = useState("pie");

  // Drilldown Modal
  const [drilldownStaff, setDrilldownStaff] = useState(null);
  const [staffLogs, setStaffLogs] = useState([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsPage, setLogsPage] = useState(1);
  const [logsLimit, setLogsLimit] = useState(50);
  const [logsPagination, setLogsPagination] = useState({
    totalRecords: 0,
    totalPages: 1,
    currentPage: 1,
    limit: 50,
    hasNextPage: false,
    hasPrevPage: false,
  });

  // Load Filter Options
  useEffect(() => {
    employeeActivityService
      .getFilterOptions()
      .then((res) => {
        if (res?.success && res.data) {
          setFilterOptions(res.data);
        }
      })
      .catch((err) => {
        console.error("Failed to load employee activity filter options:", err);
      });
  }, []);

  // Fetch Metrics & Table
  const fetchMetrics = useCallback(async () => {
    try {
      setLoading(true);
      const params = {
        dropdown: startDate || endDate ? undefined : dropdown,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        role: selectedRole !== "all" ? selectedRole : undefined,
        staffId: selectedStaff !== "all" ? selectedStaff : undefined,
        search: search || undefined,
        page,
        limit: 15,
      };

      const res = await employeeActivityService.getActivityMetrics(params);
      if (res?.success) {
        setMetrics(res);
      }
    } catch (err) {
      console.error("Failed to load activity metrics:", err);
    } finally {
      setLoading(false);
    }
  }, [dropdown, startDate, endDate, selectedRole, selectedStaff, search, page]);

  useEffect(() => {
    fetchMetrics();
  }, [fetchMetrics]);

  // Fetch Staff Logs Drilldown Page
  const fetchEmployeeLogsPage = async (staff, targetPage = 1, targetLimit = logsLimit) => {
    if (!staff?.userId) return;
    setLogsLoading(true);
    try {
      const res = await employeeActivityService.getEmployeeLogs(staff.userId, {
        dropdown: startDate || endDate ? undefined : dropdown,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        page: targetPage,
        limit: targetLimit,
      });
      if (res?.success) {
        const list = Array.isArray(res.data) ? res.data : [];
        setStaffLogs(list);
        setLogsPage(res.pagination?.currentPage || targetPage);
        setLogsPagination(
          res.pagination || {
            totalRecords: list.length,
            totalPages: 1,
            currentPage: targetPage,
            limit: targetLimit,
            hasNextPage: false,
            hasPrevPage: targetPage > 1,
          }
        );
      }
    } catch (e) {
      alert("Failed to load staff logs");
    } finally {
      setLogsLoading(false);
    }
  };

  // Open Staff Logs Drilldown
  const handleOpenDrilldown = (staff) => {
    setDrilldownStaff(staff);
    setStaffLogs([]);
    setLogsPage(1);
    fetchEmployeeLogsPage(staff, 1, logsLimit);
  };

  const summary = metrics?.summary || {};
  const chartData = metrics?.chartData || {};
  const tableData = metrics?.tableData || [];
  const pagination = metrics?.pagination || {};

  const presetOptions =
    Array.isArray(filterOptions.presets) && filterOptions.presets.length > 0
      ? filterOptions.presets
      : [
          { label: "Today", value: "today" },
          { label: "Yesterday", value: "yesterday" },
          { label: "Weekly", value: "weekly" },
          { label: "Monthly", value: "monthly" },
          { label: "Quarterly", value: "quarterly" },
        ];

  const roleOptions = Array.isArray(filterOptions.roles) ? filterOptions.roles : [];

  const staffOptions = (Array.isArray(filterOptions.staff) ? filterOptions.staff : []).filter(
    (s) =>
      selectedRole === "all" ||
      String(s.role || "").trim().toLowerCase() === String(selectedRole || "").trim().toLowerCase()
  );

  return (
    <div className="page-wrapper">
      <div className="content" style={{ padding: "24px", background: "#f8fafc", minHeight: "100vh" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "8px" }}>
          <div>
            <h2 style={{ margin: 0 }}>Staff Performance Dashboard</h2>
            <p style={{ color: "#64748b", fontSize: "14px", margin: "4px 0 0 0" }}>
              Total activities performed across all staff (Excludes login &amp; logout)
            </p>
          </div>
          {summary.timeRange?.from && summary.timeRange?.to && (
            <div
              style={{
                background: "#eff6ff",
                color: "#1d4ed8",
                padding: "6px 12px",
                borderRadius: "6px",
                fontSize: "12px",
                fontWeight: 600,
                border: "1px solid #bfdbfe",
              }}
            >
              {summary.timeRange.label || summary.timeRange.period}:{" "}
              {new Date(summary.timeRange.from).toLocaleDateString()} –{" "}
              {new Date(summary.timeRange.to).toLocaleDateString()}
            </div>
          )}
        </div>

        {/* 1. FILTER BAR */}
        <div
          style={{
            background: "#fff",
            padding: "16px",
            borderRadius: "8px",
            display: "flex",
            flexWrap: "wrap",
            gap: "12px",
            alignItems: "center",
            marginBottom: "20px",
            boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
          }}
        >
          {/* Preset Dropdown */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "bold", display: "block" }}>Preset:</label>
            <select
              value={dropdown}
              onChange={(e) => {
                setDropdown(e.target.value);
                setStartDate("");
                setEndDate("");
                setPage(1);
              }}
              style={{ padding: "8px", borderRadius: "4px", border: "1px solid #ccc" }}
            >
              {presetOptions.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          {/* Date Wise (From & To) */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "bold", display: "block" }}>From:</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              style={{ padding: "7px", borderRadius: "4px", border: "1px solid #ccc" }}
            />
          </div>
          <div>
            <label style={{ fontSize: "12px", fontWeight: "bold", display: "block" }}>To:</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              style={{ padding: "7px", borderRadius: "4px", border: "1px solid #ccc" }}
            />
          </div>

          {/* Role Wise */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "bold", display: "block" }}>Role:</label>
            <select
              value={selectedRole}
              onChange={(e) => {
                const nextRole = e.target.value;
                setSelectedRole(nextRole);
                if (nextRole !== "all" && selectedStaff !== "all") {
                  const chosen = (filterOptions.staff || []).find((s) => s.userId === selectedStaff);
                  if (
                    chosen &&
                    String(chosen.role || "").trim().toLowerCase() !== nextRole.trim().toLowerCase()
                  ) {
                    setSelectedStaff("all");
                  }
                }
                setPage(1);
              }}
              style={{ padding: "8px", borderRadius: "4px", border: "1px solid #ccc", maxWidth: "200px" }}
            >
              <option value="all">All Roles ({roleOptions.length})</option>
              {roleOptions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          {/* Staff Wise */}
          <div>
            <label style={{ fontSize: "12px", fontWeight: "bold", display: "block" }}>Staff:</label>
            <select
              value={selectedStaff}
              onChange={(e) => {
                setSelectedStaff(e.target.value);
                setPage(1);
              }}
              style={{ padding: "8px", borderRadius: "4px", border: "1px solid #ccc", maxWidth: "240px" }}
            >
              <option value="all">All Staff ({staffOptions.length})</option>
              {staffOptions.map((s) => (
                <option key={s.userId} value={s.userId}>
                  {String(s.name || "").trim()} ({s.role})
                </option>
              ))}
            </select>
          </div>

          {/* Search */}
          <div style={{ flex: 1, minWidth: "180px" }}>
            <label style={{ fontSize: "12px", fontWeight: "bold", display: "block" }}>Search:</label>
            <input
              type="text"
              placeholder="Search staff, email, role..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              style={{ width: "100%", padding: "7px", borderRadius: "4px", border: "1px solid #ccc" }}
            />
          </div>
        </div>

        {loading && !metrics ? (
          <div
            style={{
              background: "#fff",
              borderRadius: "10px",
              padding: "64px 20px",
              textAlign: "center",
              boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
              color: "#64748b",
            }}
          >
            <i
              className="fa fa-spinner fa-spin"
              style={{ fontSize: "28px", color: "#3b82f6", marginBottom: "12px", display: "block" }}
              aria-hidden="true"
            />
            <div style={{ fontSize: "14px", fontWeight: 600, color: "#1e293b" }}>
              Loading staff performance...
            </div>
            <div style={{ fontSize: "12px", marginTop: "4px" }}>
              Fetching activity metrics, charts, and breakdown
            </div>
          </div>
        ) : (
          <div style={{ opacity: loading ? 0.65 : 1, transition: "opacity 0.15s ease" }}>
        {/* 2. SUMMARY KPI CARDS */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))",
            gap: "14px",
            marginBottom: "20px",
          }}
        >
          <div style={{ background: "#fff", padding: "16px", borderRadius: "8px", borderLeft: "4px solid #3b82f6", boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>
            <div style={{ color: "#64748b", fontSize: "13px" }}>Total Activities</div>
            <div style={{ fontSize: "26px", fontWeight: "bold", color: "#1e293b" }}>
              {summary.totalActivities || 0}
            </div>
          </div>
          <div style={{ background: "#fff", padding: "16px", borderRadius: "8px", borderLeft: "4px solid #10b981", boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>
            <div style={{ color: "#64748b", fontSize: "13px" }}>Active Staff</div>
            <div style={{ fontSize: "26px", fontWeight: "bold", color: "#1e293b" }}>
              {summary.activeStaffCount || 0} / {summary.totalStaffCount || 0}
            </div>
            <div style={{ fontSize: "11px", color: "#64748b" }}>
              Inactive: {summary.inactiveStaffCount ?? 0}
            </div>
          </div>
          <div style={{ background: "#fff", padding: "16px", borderRadius: "8px", borderLeft: "4px solid #f59e0b", boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>
            <div style={{ color: "#64748b", fontSize: "13px" }}>Avg Activities / Staff</div>
            <div style={{ fontSize: "26px", fontWeight: "bold", color: "#1e293b" }}>
              {summary.averageActivitiesPerActiveStaff || 0}
            </div>
          </div>
          <div style={{ background: "#fff", padding: "16px", borderRadius: "8px", borderLeft: "4px solid #8b5cf6", boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>
            <div style={{ color: "#64748b", fontSize: "13px" }}>Top Performer</div>
            <div style={{ fontSize: "17px", fontWeight: "bold", color: "#1e293b" }}>
              {summary.topPerformer?.name || "N/A"}
            </div>
            <div style={{ fontSize: "12px", color: "#64748b" }}>
              {summary.topPerformer
                ? `${summary.topPerformer.count} actions (${summary.topPerformer.role || ""})`
                : ""}
            </div>
          </div>
          <div style={{ background: "#fff", padding: "16px", borderRadius: "8px", borderLeft: "4px solid #06b6d4", boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>
            <div style={{ color: "#64748b", fontSize: "13px" }}>Most Active Module</div>
            <div style={{ fontSize: "17px", fontWeight: "bold", color: "#1e293b", textTransform: "capitalize" }}>
              {summary.mostActiveModule?.module?.replace(/_/g, " ") || "N/A"}
            </div>
            <div style={{ fontSize: "12px", color: "#64748b" }}>
              {summary.mostActiveModule ? `${summary.mostActiveModule.count} actions` : ""}
            </div>
          </div>
          <div style={{ background: "#fff", padding: "16px", borderRadius: "8px", borderLeft: "4px solid #ec4899", boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>
            <div style={{ color: "#64748b", fontSize: "13px" }}>Most Active Action</div>
            <div style={{ fontSize: "17px", fontWeight: "bold", color: "#1e293b" }}>
              {summary.mostActiveAction?.action || "N/A"}
            </div>
            <div style={{ fontSize: "12px", color: "#64748b" }}>
              {summary.mostActiveAction ? `${summary.mostActiveAction.count} times` : ""}
            </div>
          </div>
        </div>

        {/* 3. TOP ACTIVE EMPLOYEES (FULL WIDTH) */}
        <div style={{ marginBottom: "20px" }}>
          {/* Top Active Staff Leaderboard */}
          <div
            style={{
              background: "#fff",
              padding: "18px",
              borderRadius: "8px",
              boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
              minWidth: 0,
            }}
          >
            <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
              <div>
                <h4 style={{ margin: 0 }}>Top Active Employees</h4>
                <div style={{ fontSize: "11px", color: "#64748b" }}>
                  Click any employee to view detailed logs
                </div>
              </div>
              <div className="btn-group btn-group-sm" role="group">
                {[
                  { key: "pie", label: "Pie", icon: "fa-pie-chart" },
                  { key: "bar", label: "Bar", icon: "fa-bar-chart" },
                  { key: "list", label: "List", icon: "fa-list" },
                ].map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    className={`btn btn-sm ${
                      topStaffView === v.key ? "btn-primary" : "btn-outline-secondary"
                    }`}
                    onClick={() => setTopStaffView(v.key)}
                    style={{ fontSize: "11px", padding: "3px 10px" }}
                  >
                    <i className={`fa ${v.icon} me-1`} />
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
            {(() => {
              const topEmployees = (chartData.byStaff || [])
                .filter((s) => {
                  const n = String(s?.name || "").trim().toLowerCase();
                  return (
                    Boolean(s?.userId || s?._id) &&
                    n &&
                    n !== "staff member" &&
                    n !== "system" &&
                    Number(s.count || 0) > 0
                  );
                })
                .slice(0, 10);

              if (topEmployees.length === 0) {
                return (
                  <p style={{ color: "#94a3b8", fontSize: "13px" }}>
                    No employee activity data available.
                  </p>
                );
              }

              const openStaffFromLeaderboard = (emp) => {
                if (!emp) return;
                const matchedRow = (tableData || []).find(
                  (r) =>
                    (emp.userId && r.userId && String(r.userId) === String(emp.userId)) ||
                    (emp.name && r.name && String(r.name).toLowerCase() === String(emp.name).toLowerCase())
                );
                const target = matchedRow || {
                  userId: emp.userId || emp._id,
                  name: emp.name || "Staff",
                  role: emp.role || "",
                  email: emp.email || "",
                };
                if (target.userId) {
                  handleOpenDrilldown(target);
                }
              };

              const pieColors = [
                "#2563eb",
                "#0ea5e9",
                "#10b981",
                "#f59e0b",
                "#8b5cf6",
                "#ec4899",
                "#ef4444",
                "#14b8a6",
                "#6366f1",
                "#84cc16",
              ];

              if (topStaffView === "list") {
                const maxVal = Math.max(...topEmployees.map((s) => Number(s.count || 0)), 1);
                return (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                      maxHeight: "260px",
                      overflowY: "auto",
                      paddingRight: "4px",
                    }}
                  >
                    {topEmployees.map((emp, idx) => {
                      const cnt = Number(emp.count || 0);
                      const pct = Math.round((cnt / maxVal) * 100);
                      return (
                        <div
                          key={emp.userId || emp.name || idx}
                          role="button"
                          tabIndex={0}
                          onClick={() => openStaffFromLeaderboard(emp)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              openStaffFromLeaderboard(emp);
                            }
                          }}
                          style={{
                            padding: "8px 10px",
                            borderRadius: "8px",
                            border: "1px solid #e2e8f0",
                            background: "#f8fafc",
                            cursor: "pointer",
                            transition: "background 0.15s ease",
                          }}
                          title="Click to view employee logs"
                        >
                          <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                            <div className="d-flex align-items-center gap-2 min-w-0">
                              <span
                                style={{
                                  width: "20px",
                                  height: "20px",
                                  borderRadius: "6px",
                                  background: pieColors[idx % pieColors.length],
                                  color: "#fff",
                                  fontSize: "11px",
                                  fontWeight: 700,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  flexShrink: 0,
                                }}
                              >
                                {idx + 1}
                              </span>
                              <span
                                className="fw-semibold text-dark text-truncate"
                                style={{ fontSize: "13px" }}
                              >
                                {emp.name}
                              </span>
                              {emp.role && (
                                <span
                                  style={{
                                    fontSize: "10px",
                                    background: "#e0f2fe",
                                    color: "#0369a1",
                                    padding: "1px 6px",
                                    borderRadius: "4px",
                                  }}
                                >
                                  {emp.role}
                                </span>
                              )}
                            </div>
                            <span style={{ fontSize: "12px", fontWeight: 700, color: "#0f172a", flexShrink: 0 }}>
                              {cnt} actions
                            </span>
                          </div>
                          <div style={{ height: "5px", background: "#e2e8f0", borderRadius: "3px" }}>
                            <div
                              style={{
                                width: `${pct}%`,
                                height: "100%",
                                background: pieColors[idx % pieColors.length],
                                borderRadius: "3px",
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              }

              if (topStaffView === "pie") {
                return (
                  <Chart
                    type="donut"
                    height={260}
                    series={topEmployees.map((s) => Number(s.count || 0))}
                    options={{
                      chart: {
                        fontFamily: "inherit",
                        events: {
                          dataPointSelection: (_event, _chartContext, config) => {
                            const emp = topEmployees[config.dataPointIndex];
                            openStaffFromLeaderboard(emp);
                          },
                        },
                      },
                      labels: topEmployees.map((s) => s.name || "Staff"),
                      colors: pieColors,
                      legend: {
                        position: "right",
                        fontSize: "11px",
                      },
                      plotOptions: {
                        pie: {
                          donut: {
                            size: "62%",
                            labels: {
                              show: true,
                              total: {
                                show: true,
                                label: "Top 10",
                                fontSize: "12px",
                                fontWeight: 700,
                              },
                            },
                          },
                        },
                      },
                      dataLabels: {
                        enabled: true,
                        formatter: (val) => `${Math.round(val)}%`,
                        style: { fontSize: "10px" },
                      },
                      tooltip: {
                        y: {
                          formatter: (val, opts) => {
                            const item = topEmployees[opts.dataPointIndex];
                            const roleText = item?.role ? ` (${item.role})` : "";
                            return `${val} actions${roleText} — Click for logs`;
                          },
                        },
                      },
                    }}
                  />
                );
              }

              return (
                <Chart
                  type="bar"
                  height={250}
                  series={[
                    {
                      name: "Activities",
                      data: topEmployees.map((s) => Number(s.count || 0)),
                    },
                  ]}
                  options={{
                    chart: {
                      toolbar: { show: false },
                      fontFamily: "inherit",
                      events: {
                        dataPointSelection: (_event, _chartContext, config) => {
                          const emp = topEmployees[config.dataPointIndex];
                          openStaffFromLeaderboard(emp);
                        },
                      },
                    },
                    plotOptions: {
                      bar: {
                        horizontal: false,
                        borderRadius: 4,
                        columnWidth: "52%",
                        dataLabels: {
                          position: "top",
                        },
                      },
                    },
                    fill: {
                      type: "gradient",
                      gradient: {
                        shade: "light",
                        type: "vertical",
                        shadeIntensity: 0.25,
                        gradientToColors: ["#1d4ed8"],
                        opacityFrom: 1,
                        opacityTo: 0.9,
                      },
                    },
                    colors: ["#3b82f6"],
                    dataLabels: {
                      enabled: true,
                      offsetY: -18,
                      formatter: (val) => `${val}`,
                      style: {
                        fontSize: "11px",
                        fontWeight: 600,
                        colors: ["#1d4ed8"],
                      },
                    },
                    xaxis: {
                      categories: topEmployees.map((s) => s.name || "Staff"),
                      labels: {
                        rotate: -35,
                        trim: true,
                        maxHeight: 70,
                        style: { fontSize: "11px", colors: "#64748b" },
                      },
                    },
                    yaxis: {
                      labels: {
                        style: { fontSize: "11px", colors: "#64748b" },
                      },
                    },
                    grid: {
                      borderColor: "#f1f5f9",
                      strokeDashArray: 3,
                    },
                    tooltip: {
                      y: {
                        formatter: (val, opts) => {
                          const item = topEmployees[opts.dataPointIndex];
                          const roleText = item?.role ? ` (${item.role})` : "";
                          const pctText =
                            item?.percentage !== undefined
                              ? ` • ${item.percentage}%`
                              : "";
                          return `${val} actions${roleText}${pctText} — Click for logs`;
                        },
                      },
                    },
                  }}
                />
              );
            })()}
          </div>
        </div>

        {/* TOP 3 PERFORMERS HIGHLIGHT */}
        {(() => {
          const isRealStaff = (item) => {
            const name = String(item?.name || "").trim().toLowerCase();
            if (!name || name === "staff member" || name === "system" || name === "unknown") {
              return false;
            }
            return Boolean(item?.userId || item?._id);
          };
          const rawPool =
            chartData.byStaff && chartData.byStaff.length > 0
              ? chartData.byStaff.map((s) => ({
                  userId: s.userId || s._id || "",
                  name: s.name || "Staff",
                  role: s.role || "",
                  count: Number(s.count || 0),
                }))
              : (tableData || []).map((r) => ({
                  userId: r.userId || "",
                  name: r.name || "Staff",
                  role: r.role || "",
                  count: Number(r.totalActivities || 0),
                }));
          const sourceList = rawPool
            .filter((s) => isRealStaff(s) && s.count > 0)
            .sort((a, b) => b.count - a.count)
            .slice(0, 3);

          if (sourceList.length === 0) return null;

          const rankThemes = [
            {
              rank: "1",
              badge: "Top Performer",
              medal: "🥇",
              accent: "#d97706",
              softBg: "#fef3c7",
              borderColor: "#fcd34d",
            },
            {
              rank: "2",
              badge: "Great Work",
              medal: "🥈",
              accent: "#0284c7",
              softBg: "#e0f2fe",
              borderColor: "#bae6fd",
            },
            {
              rank: "3",
              badge: "Great Work",
              medal: "🥉",
              accent: "#059669",
              softBg: "#d1fae5",
              borderColor: "#a7f3d0",
            },
          ];

          return (
            <div
              style={{
                background: "#fff",
                padding: "16px 18px",
                borderRadius: "8px",
                boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
                marginBottom: "18px",
              }}
            >
              <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
                <h4 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#0f172a" }}>
                  Top 3 Performing Staff
                </h4>
                <span style={{ fontSize: "12px", color: "#64748b" }}>
                  Highest activity &amp; great work
                </span>
              </div>
              <div className="row g-3">
                {sourceList.map((emp, idx) => {
                  const theme = rankThemes[idx] || rankThemes[2];
                  return (
                    <div key={emp.userId || emp.name || idx} className="col-md-4 col-sm-6 col-12">
                      <div
                        className="h-100 d-flex align-items-center justify-content-between gap-3"
                        style={{
                          background: "#ffffff",
                          border: "1px solid #e2e8f0",
                          borderTop: `3px solid ${theme.accent}`,
                          borderRadius: "10px",
                          padding: "14px 16px",
                          boxShadow: "0 2px 6px rgba(15, 23, 42, 0.04)",
                        }}
                      >
                        <div className="d-flex align-items-center gap-3 min-w-0">
                          <div
                            style={{
                              width: "40px",
                              height: "40px",
                              borderRadius: "10px",
                              background: theme.softBg,
                              color: theme.accent,
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontSize: "18px",
                              fontWeight: 800,
                              flexShrink: 0,
                            }}
                          >
                            {theme.medal}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div
                              className="text-truncate"
                              style={{ fontSize: "14px", fontWeight: 700, color: "#0f172a" }}
                              title={emp.name}
                            >
                              {emp.name}
                            </div>
                            <div style={{ fontSize: "12px", color: "#64748b" }}>
                              {emp.role || "Staff"}
                            </div>
                          </div>
                        </div>
                        <div className="text-end" style={{ flexShrink: 0 }}>
                          <span
                            style={{
                              display: "inline-block",
                              fontSize: "10px",
                              fontWeight: 700,
                              background: theme.softBg,
                              color: theme.accent,
                              border: `1px solid ${theme.borderColor}`,
                              padding: "2px 8px",
                              borderRadius: "999px",
                              marginBottom: "4px",
                            }}
                          >
                            {theme.badge}
                          </span>
                          <div style={{ fontSize: "13px", fontWeight: 800, color: "#0f172a" }}>
                            {emp.count} actions
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* 4. ALL EMPLOYEES ACTIVITY TABLE */}
        <div style={{ background: "#fff", padding: "18px", borderRadius: "8px", boxShadow: "0 1px 3px rgba(0,0,0,0.08)", overflowX: "auto" }}>
          <h4 style={{ margin: "0 0 12px 0" }}>All Employees Activity Breakdown</h4>
          {loading ? (
            <p>Loading employee data...</p>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
              <thead>
                <tr style={{ background: "#f1f5f9", textAlign: "left" }}>
                  <th style={{ padding: "10px" }}>Staff Name</th>
                  <th style={{ padding: "10px" }}>Role</th>
                  <th style={{ padding: "10px" }}>Total Activities</th>
                  <th style={{ padding: "10px" }}>Action Breakdown</th>
                  <th style={{ padding: "10px" }}>Module Breakdown</th>
                  <th style={{ padding: "10px" }}>Last Active</th>
                  <th style={{ padding: "10px" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {tableData.length === 0 ? (
                  <tr>
                    <td colSpan="7" align="center" style={{ padding: "20px" }}>
                      No employee records found.
                    </td>
                  </tr>
                ) : (
                  tableData.map((row) => {
                    const topRankList = (
                      chartData.byStaff && chartData.byStaff.length > 0
                        ? chartData.byStaff
                        : tableData
                    )
                      .filter((s) => {
                        const n = String(s?.name || "").trim().toLowerCase();
                        const hasUser = Boolean(s?.userId || s?._id);
                        return (
                          hasUser &&
                          n &&
                          n !== "staff member" &&
                          n !== "system" &&
                          Number(s.count ?? s.totalActivities ?? 0) > 0
                        );
                      })
                      .sort(
                        (a, b) =>
                          Number(b.count ?? b.totalActivities ?? 0) -
                          Number(a.count ?? a.totalActivities ?? 0)
                      )
                      .slice(0, 3);
                    const topIndex = topRankList.findIndex(
                      (t) =>
                        (t.userId && row.userId && String(t.userId) === String(row.userId)) ||
                        (t.name && row.name && String(t.name).toLowerCase() === String(row.name).toLowerCase())
                    );
                    const rankLabels = ["🥇 #1", "🥈 #2", "🥉 #3"];
                    return (
                    <tr
                      key={row.userId || row.name}
                      style={{ borderBottom: "1px solid #e2e8f0" }}
                    >
                      <td style={{ padding: "10px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                          <b>{row.name}</b>
                          {topIndex >= 0 && (
                            <span
                              style={{
                                fontSize: "10px",
                                fontWeight: 700,
                                padding: "2px 7px",
                                borderRadius: "999px",
                                background: topIndex === 0 ? "#fef3c7" : topIndex === 1 ? "#e0f2fe" : "#d1fae5",
                                color: topIndex === 0 ? "#b45309" : topIndex === 1 ? "#0369a1" : "#065f46",
                              }}
                            >
                              {rankLabels[topIndex]}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: "11px", color: "#64748b" }}>{row.email}</div>
                      </td>
                      <td style={{ padding: "10px" }}>
                        <span
                          style={{
                            background: "#e0f2fe",
                            color: "#0369a1",
                            padding: "2px 8px",
                            borderRadius: "4px",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {row.role}
                        </span>
                      </td>
                      <td style={{ padding: "10px" }}>
                        <span
                          style={{
                            fontSize: "15px",
                            fontWeight: "bold",
                            color: row.totalActivities > 0 ? "#0f172a" : "#94a3b8",
                          }}
                        >
                          {row.totalActivities}
                        </span>
                      </td>
                      <td style={{ padding: "10px" }}>
                        {Object.keys(row.actionBreakdown || {}).length > 0 ? (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                            {Object.entries(row.actionBreakdown).map(([act, cnt]) => (
                              <span
                                key={act}
                                style={{
                                  fontSize: "11px",
                                  background: "#f3f4f6",
                                  padding: "2px 6px",
                                  borderRadius: "3px",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {act}: <b>{cnt}</b>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span style={{ color: "#94a3b8" }}>No actions</span>
                        )}
                      </td>
                      <td style={{ padding: "10px" }}>
                        {Object.keys(row.moduleBreakdown || {}).length > 0 ? (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                            {Object.entries(row.moduleBreakdown).map(([mod, cnt]) => (
                              <span
                                key={mod}
                                style={{
                                  fontSize: "11px",
                                  background: "#ecfeff",
                                  color: "#0e7490",
                                  padding: "2px 6px",
                                  borderRadius: "3px",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {mod.replace(/_/g, " ")}: <b>{cnt}</b>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span style={{ color: "#94a3b8" }}>No modules</span>
                        )}
                      </td>
                      <td style={{ padding: "10px", color: "#64748b", maxWidth: "240px" }}>
                        <div>{row.lastActiveAt ? new Date(row.lastActiveAt).toLocaleString() : "Never"}</div>
                        {row.lastDescription && (
                          <div
                            title={row.lastDescription}
                            style={{
                              fontSize: "11px",
                              color: "#94a3b8",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {row.lastDescription}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: "10px" }}>
                        <button
                          type="button"
                          disabled={!row.userId}
                          title={!row.userId ? "No user ID linked for aggregated staff logs" : "View detailed logs"}
                          onClick={() => handleOpenDrilldown(row)}
                          style={{
                            padding: "4px 8px",
                            background: row.userId ? "#3b82f6" : "#cbd5e1",
                            color: "#fff",
                            border: "none",
                            borderRadius: "4px",
                            cursor: row.userId ? "pointer" : "not-allowed",
                            whiteSpace: "nowrap",
                          }}
                        >
                          View Logs
                        </button>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {/* Pagination */}
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: "16px", alignItems: "center" }}>
            <span style={{ fontSize: "12px", color: "#64748b" }}>
              Showing page {pagination.currentPage || 1} of {pagination.totalPages || 1} (
              {pagination.totalRecords || 0} staff)
            </span>
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                type="button"
                disabled={!pagination.hasPrevPage}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                style={{ padding: "6px 12px" }}
              >
                Previous
              </button>
              <button
                type="button"
                disabled={!pagination.hasNextPage}
                onClick={() => setPage((p) => p + 1)}
                style={{ padding: "6px 12px" }}
              >
                Next
              </button>
            </div>
          </div>
        </div>

        {/* 3B. MODULE & ACTION BREAKDOWN CHARTS */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
            gap: "20px",
            marginTop: "20px",
            marginBottom: "20px",
          }}
        >
          {/* By Module */}
          <div style={{ background: "#fff", padding: "18px", borderRadius: "8px", boxShadow: "0 1px 3px rgba(0,0,0,0.08)", minWidth: 0 }}>
            <h4 style={{ margin: "0 0 12px 0" }}>Activity by Module</h4>
            {(chartData.byModule || []).length === 0 ? (
              <p style={{ color: "#94a3b8", fontSize: "13px" }}>No module data available.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "9px", maxHeight: "240px", overflowY: "auto", paddingRight: "4px" }}>
                {(chartData.byModule || []).map((m) => (
                  <div key={m.module}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                      <span style={{ textTransform: "capitalize", fontWeight: 600 }}>
                        {String(m.module || "").replace(/_/g, " ")}
                      </span>
                      <span>
                        <b>{m.count}</b> ({m.percentage}%)
                      </span>
                    </div>
                    <div style={{ height: "6px", background: "#e2e8f0", borderRadius: "3px", marginTop: "4px" }}>
                      <div
                        style={{
                          width: `${Math.min(100, m.percentage || 0)}%`,
                          height: "100%",
                          background: "#06b6d4",
                          borderRadius: "3px",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* By Action */}
          <div style={{ background: "#fff", padding: "18px", borderRadius: "8px", boxShadow: "0 1px 3px rgba(0,0,0,0.08)", minWidth: 0 }}>
            <h4 style={{ margin: "0 0 12px 0" }}>Activity by Action</h4>
            {(chartData.byAction || []).length === 0 ? (
              <p style={{ color: "#94a3b8", fontSize: "13px" }}>No action data available.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "9px", maxHeight: "240px", overflowY: "auto", paddingRight: "4px" }}>
                {(chartData.byAction || []).map((a) => (
                  <div key={a.action}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
                      <span style={{ fontWeight: 600 }}>{a.action}</span>
                      <span>
                        <b>{a.count}</b> ({a.percentage}%)
                      </span>
                    </div>
                    <div style={{ height: "6px", background: "#e2e8f0", borderRadius: "3px", marginTop: "4px" }}>
                      <div
                        style={{
                          width: `${Math.min(100, a.percentage || 0)}%`,
                          height: "100%",
                          background: "#8b5cf6",
                          borderRadius: "3px",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ACTIVITY TREND OVER TIME (BOTTOM FULL WIDTH) */}
        <div
          style={{
            background: "#fff",
            padding: "18px",
            borderRadius: "8px",
            boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
            minWidth: 0,
            marginBottom: "20px",
          }}
        >
          <h4 style={{ margin: "0 0 12px 0" }}>Activity Trend Over Time</h4>
          {(chartData.timeline || []).length === 0 ? (
            <div style={{ height: "200px", display: "flex", alignItems: "center", justifyContent: "center", color: "#94a3b8", fontSize: "13px" }}>
              No activity data for this period
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                alignItems: "flex-end",
                gap: "6px",
                paddingTop: "10px",
                paddingBottom: "8px",
                overflowX: "auto",
              }}
            >
              {(() => {
                const timeline = chartData.timeline || [];
                const maxCount = Math.max(...timeline.map((x) => x.count || 0), 1);
                const maxBarHeight = 140;

                return timeline.map((t) => {
                  const count = t.count || 0;
                  const barHeight =
                    count > 0
                      ? Math.max(Math.round((count / maxCount) * maxBarHeight), 6)
                      : 2;

                  return (
                    <div
                      key={t.key}
                      title={`${t.label}: ${count} ${count === 1 ? "activity" : "activities"}`}
                      style={{
                        flex: "1 0 26px",
                        minWidth: "26px",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                      }}
                    >
                      <div
                        style={{
                          height: `${maxBarHeight + 20}px`,
                          width: "100%",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "flex-end",
                          borderBottom: "1px solid #e2e8f0",
                          paddingBottom: "2px",
                        }}
                      >
                        <div
                          style={{
                            fontSize: "10px",
                            fontWeight: 700,
                            color: count > 0 ? "#2563eb" : "transparent",
                            marginBottom: "3px",
                            lineHeight: 1,
                          }}
                        >
                          {count > 0 ? count : 0}
                        </div>
                        <div
                          style={{
                            width: "70%",
                            maxWidth: "24px",
                            height: `${barHeight}px`,
                            background:
                              count > 0
                                ? "linear-gradient(180deg, #3b82f6 0%, #2563eb 100%)"
                                : "#e2e8f0",
                            borderRadius: "4px 4px 0 0",
                            transition: "height 0.25s ease",
                          }}
                        />
                      </div>
                      <div
                        style={{
                          height: "40px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "10px",
                            color: "#64748b",
                            transform: "rotate(-45deg)",
                            transformOrigin: "center",
                            whiteSpace: "nowrap",
                            display: "inline-block",
                          }}
                        >
                          {t.label}
                        </span>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          )}
        </div>
          </div>
        )}

        {/* 5. DRILLDOWN MODAL */}
        {drilldownStaff && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0,0,0,0.5)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
            }}
          >
            <div
              style={{
                background: "#fff",
                padding: "24px",
                borderRadius: "8px",
                width: "860px",
                maxWidth: "95vw",
                maxHeight: "85vh",
                display: "flex",
                flexDirection: "column",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "14px",
                }}
              >
                <div>
                  <h3 style={{ margin: 0 }}>
                    Activity Timeline: {drilldownStaff.name}{" "}
                    {drilldownStaff.role ? (
                      <small style={{ fontSize: "13px", color: "#64748b", fontWeight: 500 }}>
                        ({drilldownStaff.role})
                      </small>
                    ) : null}
                  </h3>
                  <div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>
                    {drilldownStaff.email ? `${drilldownStaff.email} • ` : ""}
                    Total Records: <b>{logsPagination.totalRecords || staffLogs.length}</b>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <label style={{ fontSize: "12px", color: "#475569" }}>
                    Per page:{" "}
                    <select
                      value={logsLimit}
                      onChange={(e) => {
                        const nextLimit = Number(e.target.value);
                        setLogsLimit(nextLimit);
                        fetchEmployeeLogsPage(drilldownStaff, 1, nextLimit);
                      }}
                      style={{ padding: "4px 6px", borderRadius: "4px", border: "1px solid #cbd5e1" }}
                    >
                      <option value={20}>20</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => setDrilldownStaff(null)}
                    style={{ border: "none", background: "none", fontSize: "18px", cursor: "pointer" }}
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div style={{ flex: 1, overflowY: "auto", minHeight: "150px" }}>
                {logsLoading ? (
                  <p>Loading activity logs...</p>
                ) : staffLogs.length === 0 ? (
                  <p>No activity logs found for this period.</p>
                ) : (
                  <table style={{ width: "100%", fontSize: "12px", borderCollapse: "collapse" }}>
                    <thead style={{ position: "sticky", top: 0, background: "#f8fafc", zIndex: 1 }}>
                      <tr style={{ textAlign: "left" }}>
                        <th style={{ padding: "8px" }}>Time</th>
                        <th style={{ padding: "8px" }}>Module</th>
                        <th style={{ padding: "8px" }}>Action</th>
                        <th style={{ padding: "8px" }}>Entity</th>
                        <th style={{ padding: "8px" }}>Description</th>
                        <th style={{ padding: "8px" }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {staffLogs.map((log) => (
                        <tr key={log._id} style={{ borderBottom: "1px solid #e2e8f0" }}>
                          <td style={{ padding: "8px", whiteSpace: "nowrap", color: "#475569" }}>
                            {new Date(log.performedAt).toLocaleString()}
                          </td>
                          <td style={{ padding: "8px", whiteSpace: "nowrap" }}>
                            <span
                              style={{
                                background: "#ecfeff",
                                color: "#0e7490",
                                padding: "2px 6px",
                                borderRadius: "4px",
                                fontWeight: 600,
                                textTransform: "capitalize",
                              }}
                            >
                              {String(log.module || "").replace(/_/g, " ")}
                            </span>
                          </td>
                          <td style={{ padding: "8px", whiteSpace: "nowrap" }}>
                            <span
                              style={{
                                background: "#f1f5f9",
                                color: "#0f172a",
                                padding: "2px 6px",
                                borderRadius: "4px",
                                fontWeight: 600,
                              }}
                            >
                              {log.action}
                            </span>
                          </td>
                          <td style={{ padding: "8px", maxWidth: "160px" }}>
                            {log.entityName ? (
                              <div style={{ fontWeight: 600, color: "#0f172a" }}>{log.entityName}</div>
                            ) : null}
                            {log.entityId ? (
                              <div style={{ fontSize: "11px", color: "#64748b", wordBreak: "break-all" }}>
                                {log.entityId}
                              </div>
                            ) : (
                              !log.entityName && <span style={{ color: "#94a3b8" }}>-</span>
                            )}
                          </td>
                          <td style={{ padding: "8px" }}>
                            <div>{log.description}</div>
                            {log.ipAddress ? (
                              <div style={{ fontSize: "10px", color: "#94a3b8", marginTop: "2px" }}>
                                {log.requestMethod ? `${log.requestMethod} ` : ""}
                                {log.ipAddress ? `IP: ${log.ipAddress}` : ""}
                              </div>
                            ) : null}
                          </td>
                          <td style={{ padding: "8px", whiteSpace: "nowrap" }}>
                            <span
                              style={{
                                background: log.status === "Success" ? "#dcfce7" : "#fee2e2",
                                color: log.status === "Success" ? "#166534" : "#991b1b",
                                padding: "2px 6px",
                                borderRadius: "4px",
                                fontWeight: 600,
                                fontSize: "11px",
                              }}
                            >
                              {log.status || "Success"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Drilldown Pagination Footer */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginTop: "14px",
                  paddingTop: "12px",
                  borderTop: "1px solid #e2e8f0",
                }}
              >
                <span style={{ fontSize: "12px", color: "#64748b" }}>
                  {(() => {
                    const total = logsPagination.totalRecords || 0;
                    const curr = logsPagination.currentPage || logsPage;
                    const lim = logsPagination.limit || logsLimit;
                    const fromIdx = total === 0 ? 0 : (curr - 1) * lim + 1;
                    const toIdx = Math.min(curr * lim, total);
                    return `Showing ${fromIdx}–${toIdx} of ${total} (Page ${curr} of ${logsPagination.totalPages || 1})`;
                  })()}
                </span>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button
                    type="button"
                    disabled={logsLoading || !logsPagination.hasPrevPage}
                    onClick={() => fetchEmployeeLogsPage(drilldownStaff, Math.max(1, logsPage - 1), logsLimit)}
                    style={{ padding: "6px 12px", cursor: logsPagination.hasPrevPage ? "pointer" : "not-allowed" }}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={logsLoading || !logsPagination.hasNextPage}
                    onClick={() => fetchEmployeeLogsPage(drilldownStaff, logsPage + 1, logsLimit)}
                    style={{ padding: "6px 12px", cursor: logsPagination.hasNextPage ? "pointer" : "not-allowed" }}
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
