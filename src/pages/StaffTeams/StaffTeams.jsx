import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Swal from "sweetalert2";
import { toast } from "react-toastify";
import {
  createStaffTeam,
  deleteStaffTeam,
  fetchMyStaffTeams,
  fetchStaffTeamById,
  fetchStaffTeams,
  fetchTeamPerformanceDetail,
  fetchTeamPerformanceOverview,
  updateStaffTeam,
} from "../../services/staffTeamsApi";
import { fetchStaffByRole } from "../../services/coordinatorApi";
import { hasStaffTeamsPermission } from "../../utils/sosPermissions";

const AGING_BADGE_MAP = {
  normal: { label: "Normal", bg: "#dcfce7", color: "#15803d" },
  warning: { label: "Warning", bg: "#fef9c3", color: "#a16207" },
  high_priority: { label: "High Priority", bg: "#ffedd5", color: "#c2410c" },
  critical: { label: "Critical", bg: "#fee2e2", color: "#b91c1c" },
};

const getAgingBadge = (level) =>
  AGING_BADGE_MAP[String(level || "").toLowerCase()] || {
    label: level || "Normal",
    bg: "#f1f5f9",
    color: "#334155",
  };

export default function StaffTeams() {
  const navigate = useNavigate();
  const canManageTeams = hasStaffTeamsPermission();

  useEffect(() => {
    if (!canManageTeams) {
      navigate("/Admin/no-permission", { replace: true });
    }
  }, [canManageTeams, navigate]);

  const [activeTab, setActiveTab] = useState(
    canManageTeams ? "performance" : "my_teams",
  ); // "my_teams" | "performance" | "manage"

  // ================= MY TEAMS STATE =================
  const [myTeamsLoading, setMyTeamsLoading] = useState(false);
  const [myTeamsList, setMyTeamsList] = useState([]);

  // ================= TEAM PERFORMANCE STATE =================
  const [perfLoading, setPerfLoading] = useState(false);
  const [perfSummary, setPerfSummary] = useState({
    totalTeams: 0,
    totalAssignedEnquiries: 0,
    totalAssignedPatients: 0,
    totalOnTrack: 0,
    totalDelayed: 0,
    overallSlaComplianceRate: 0,
  });
  const [perfTeams, setPerfTeams] = useState([]);
  const [perfSearch, setPerfSearch] = useState("");
  const [perfSlaHours, setPerfSlaHours] = useState(24);
  const [perfStartDate, setPerfStartDate] = useState("");
  const [perfEndDate, setPerfEndDate] = useState("");

  // Drill-down modal
  const [drillModal, setDrillModal] = useState({
    open: false,
    teamId: null,
    teamName: "",
    loading: false,
    data: null,
    caseType: "",
    delayStatus: "",
  });

  // ================= MANAGE TEAMS STATE =================
  const [teamsLoading, setTeamsLoading] = useState(false);
  const [teamsList, setTeamsList] = useState([]);
  const [teamsSearch, setTeamsSearch] = useState("");
  const [teamsStatusFilter, setTeamsStatusFilter] = useState("");
  const [teamsPage, setTeamsPage] = useState(1);
  const [teamsPagination, setTeamsPagination] = useState({
    total: 0,
    page: 1,
    limit: 25,
    totalPages: 1,
  });

  // Staff list for team creation/editing
  const [allStaff, setAllStaff] = useState([]);
  const [staffLoading, setStaffLoading] = useState(false);

  // Create / Edit team modal
  const [teamFormModal, setTeamFormModal] = useState({
    open: false,
    mode: "create", // "create" | "edit"
    teamId: null,
  });
  const [teamName, setTeamName] = useState("");
  const [teamDescription, setTeamDescription] = useState("");
  const [teamIsActive, setTeamIsActive] = useState(true);
  const [selectedMembersMap, setSelectedMembersMap] = useState({});
  const [memberSearch, setMemberSearch] = useState("");
  const [savingTeam, setSavingTeam] = useState(false);

  // View single team detail modal
  const [detailModal, setDetailModal] = useState({
    open: false,
    loading: false,
    team: null,
  });

  // ================= LOAD MY TEAMS =================
  const loadMyTeams = useCallback(async () => {
    setMyTeamsLoading(true);
    try {
      const res = await fetchMyStaffTeams();
      setMyTeamsList(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to load your staff teams",
      );
    } finally {
      setMyTeamsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "my_teams") {
      loadMyTeams();
    }
  }, [activeTab, loadMyTeams]);

  // ================= LOAD PERFORMANCE OVERVIEW =================
  const loadPerformanceOverview = useCallback(async () => {
    setPerfLoading(true);
    try {
      const [res, myTeamsRes] = await Promise.all([
        fetchTeamPerformanceOverview({
          slaHours: perfSlaHours || 24,
          search: perfSearch.trim() || undefined,
          startDate: perfStartDate || undefined,
          endDate: perfEndDate || undefined,
        }),
        !canManageTeams ? fetchMyStaffTeams().catch(() => null) : Promise.resolve(null),
      ]);

      const rawTeams = Array.isArray(res?.teams) ? res.teams : [];
      if (!canManageTeams) {
        const myTeamIds = new Set(
          (Array.isArray(myTeamsRes?.data) ? myTeamsRes.data : []).map((t) =>
            String(t._id),
          ),
        );
        const scopedTeams = rawTeams.filter((t) =>
          myTeamIds.has(String(t.teamId)),
        );
        const totalAssignedEnquiries = scopedTeams.reduce(
          (sum, t) => sum + Number(t.workload?.totalEnquiries || 0),
          0,
        );
        const totalAssignedPatients = scopedTeams.reduce(
          (sum, t) => sum + Number(t.workload?.totalPatients || 0),
          0,
        );
        const totalOnTrack = scopedTeams.reduce(
          (sum, t) => sum + Number(t.performance?.onTrackCount || 0),
          0,
        );
        const totalDelayed = scopedTeams.reduce(
          (sum, t) => sum + Number(t.performance?.delayedCount || 0),
          0,
        );
        const totalCases = totalOnTrack + totalDelayed;
        const overallSlaComplianceRate =
          totalCases > 0 ? Math.round((totalOnTrack / totalCases) * 100) : 0;

        setPerfSummary({
          totalTeams: scopedTeams.length,
          totalAssignedEnquiries,
          totalAssignedPatients,
          totalOnTrack,
          totalDelayed,
          overallSlaComplianceRate,
        });
        setPerfTeams(scopedTeams);
      } else {
        setPerfSummary(
          res?.summary || {
            totalTeams: 0,
            totalAssignedEnquiries: 0,
            totalAssignedPatients: 0,
            totalOnTrack: 0,
            totalDelayed: 0,
            overallSlaComplianceRate: 0,
          },
        );
        setPerfTeams(rawTeams);
      }
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to load team performance",
      );
    } finally {
      setPerfLoading(false);
    }
  }, [canManageTeams, perfSlaHours, perfSearch, perfStartDate, perfEndDate]);

  useEffect(() => {
    if (activeTab === "performance") {
      loadPerformanceOverview();
    }
  }, [activeTab, loadPerformanceOverview]);

  // ================= LOAD DRILL-DOWN =================
  const loadDrillDown = useCallback(
    async (teamId, caseType = "", delayStatus = "") => {
      if (!teamId) return;
      setDrillModal((prev) => ({ ...prev, loading: true }));
      try {
        const res = await fetchTeamPerformanceDetail(teamId, {
          slaHours: perfSlaHours || 24,
          caseType: caseType || undefined,
          delayStatus: delayStatus || undefined,
        });
        setDrillModal((prev) => ({
          ...prev,
          loading: false,
          data: res?.data || null,
        }));
      } catch (err) {
        setDrillModal((prev) => ({ ...prev, loading: false }));
        toast.error(
          err?.response?.data?.message ||
            err?.message ||
            "Failed to load team case drill-down",
        );
      }
    },
    [perfSlaHours],
  );

  const openDrillDown = (team) => {
    setDrillModal({
      open: true,
      teamId: team.teamId,
      teamName: team.teamName,
      loading: true,
      data: null,
      caseType: "",
      delayStatus: "",
    });
    loadDrillDown(team.teamId, "", "");
  };

  // ================= LOAD TEAMS LIST =================
  const loadTeams = useCallback(async () => {
    setTeamsLoading(true);
    try {
      const res = await fetchStaffTeams({
        search: teamsSearch.trim() || undefined,
        isActive: teamsStatusFilter || undefined,
        page: teamsPage,
        limit: 25,
      });
      setTeamsList(Array.isArray(res?.data) ? res.data : []);
      setTeamsPagination(
        res?.pagination || {
          total: Array.isArray(res?.data) ? res.data.length : 0,
          page: teamsPage,
          limit: 25,
          totalPages: 1,
        },
      );
    } catch (err) {
      toast.error(
        err?.response?.data?.message || err?.message || "Failed to load teams",
      );
    } finally {
      setTeamsLoading(false);
    }
  }, [teamsSearch, teamsStatusFilter, teamsPage]);

  useEffect(() => {
    if (activeTab === "manage") {
      loadTeams();
    }
  }, [activeTab, loadTeams]);

  const ensureStaffLoaded = async () => {
    if (allStaff.length > 0 || staffLoading) return;
    setStaffLoading(true);
    try {
      const list = await fetchStaffByRole("ALL");
      setAllStaff(Array.isArray(list) ? list : []);
    } catch (err) {
      toast.error("Failed to load staff list");
    } finally {
      setStaffLoading(false);
    }
  };

  // ================= CREATE / EDIT TEAM =================
  const openCreateTeamModal = () => {
    ensureStaffLoaded();
    setTeamName("");
    setTeamDescription("");
    setTeamIsActive(true);
    setSelectedMembersMap({});
    setMemberSearch("");
    setTeamFormModal({ open: true, mode: "create", teamId: null });
  };

  const openEditTeamModal = (team) => {
    ensureStaffLoaded();
    setTeamName(team.teamName || "");
    setTeamDescription(team.description || "");
    setTeamIsActive(team.isActive !== false);
    const map = {};
    (team.members || []).forEach((m) => {
      const uid = String(m.userId || m._id || "");
      if (uid) {
        map[uid] = {
          userId: uid,
          name: m.name || "Staff",
          role: m.role || "",
          isLead: Boolean(m.isLead),
        };
      }
    });
    setSelectedMembersMap(map);
    setMemberSearch("");
    setTeamFormModal({ open: true, mode: "edit", teamId: team._id });
  };

  const toggleStaffMember = (staff) => {
    const uid = String(staff._id || staff.userId || staff.id || "");
    if (!uid) return;
    setSelectedMembersMap((prev) => {
      const next = { ...prev };
      if (next[uid]) {
        delete next[uid];
      } else {
        next[uid] = {
          userId: uid,
          name: staff.name || "Staff",
          role: staff.role || "",
          isLead: false,
        };
      }
      return next;
    });
  };

  const toggleMemberLead = (uid) => {
    setSelectedMembersMap((prev) => {
      if (!prev[uid]) return prev;
      return {
        ...prev,
        [uid]: {
          ...prev[uid],
          isLead: !prev[uid].isLead,
        },
      };
    });
  };

  const handleSaveTeam = async (e) => {
    e.preventDefault();
    if (!teamName.trim()) {
      toast.warning("Team name is required");
      return;
    }
    const members = Object.values(selectedMembersMap).map((m) => ({
      userId: m.userId,
      isLead: Boolean(m.isLead),
    }));
    if (members.length === 0) {
      toast.warning("Please select at least one team member");
      return;
    }

    setSavingTeam(true);
    try {
      if (teamFormModal.mode === "create") {
        await createStaffTeam({
          teamName: teamName.trim(),
          description: teamDescription.trim(),
          members,
        });
        toast.success("Staff team created successfully");
      } else {
        await updateStaffTeam(teamFormModal.teamId, {
          teamName: teamName.trim(),
          description: teamDescription.trim(),
          isActive: teamIsActive,
          members,
        });
        toast.success("Staff team updated successfully");
      }
      setTeamFormModal({ open: false, mode: "create", teamId: null });
      loadTeams();
      loadPerformanceOverview();
    } catch (err) {
      toast.error(
        err?.response?.data?.message || err?.message || "Failed to save team",
      );
    } finally {
      setSavingTeam(false);
    }
  };

  const handleViewTeamDetail = async (teamId) => {
    setDetailModal({ open: true, loading: true, team: null });
    try {
      const res = await fetchStaffTeamById(teamId);
      setDetailModal({ open: true, loading: false, team: res?.data || null });
    } catch (err) {
      setDetailModal({ open: false, loading: false, team: null });
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to load team details",
      );
    }
  };

  const handleDeleteTeam = async (team) => {
    const result = await Swal.fire({
      title: `Delete "${team.teamName}"?`,
      text: "This will soft-delete the staff team.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      confirmButtonText: "Yes, Delete",
    });
    if (!result.isConfirmed) return;

    try {
      await deleteStaffTeam(team._id);
      toast.success("Staff team deleted successfully");
      loadTeams();
      loadPerformanceOverview();
    } catch (err) {
      toast.error(
        err?.response?.data?.message || err?.message || "Failed to delete team",
      );
    }
  };

  const filteredStaffForPicker = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return allStaff.filter((s) => {
      if (!q) return true;
      return (
        String(s.name || "").toLowerCase().includes(q) ||
        String(s.role || "").toLowerCase().includes(q) ||
        String(s.email || "").toLowerCase().includes(q)
      );
    });
  }, [allStaff, memberSearch]);

  const openCaseRecord = (item) => {
    if (!item) return;
    if (item.type === "enquiry") {
      navigate("/Admin/Enquiry-Detail", {
        state: { enquiryId: item.enquiryId || item.id },
      });
    } else {
      navigate("/Admin/Patient-Detail", {
        state: { patientId: item.patientId || item.id },
      });
    }
  };

  return (
    <div className="page-wrapper">
      <div className="content container-fluid">
        {/* Header & Tabs */}
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h4 className="mb-0 fw-bold" style={{ color: "#0f172a" }}>
              Staff Teams &amp; Performance
            </h4>
            <div className="small text-muted">
              Manage multi-role staff groups, team assignments, and SLA performance
            </div>
          </div>
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <button
              type="button"
              className={`btn btn-sm ${
                activeTab === "my_teams" ? "btn-primary" : "btn-outline-secondary"
              }`}
              onClick={() => setActiveTab("my_teams")}
            >
              <i className="fa fa-id-badge me-1" aria-hidden="true"></i>
              My Teams
            </button>
            <button
              type="button"
              className={`btn btn-sm ${
                activeTab === "performance" ? "btn-primary" : "btn-outline-secondary"
              }`}
              onClick={() => setActiveTab("performance")}
            >
              <i className="fa fa-bar-chart me-1" aria-hidden="true"></i>
              {canManageTeams ? "Performance Dashboard" : "My Team Performance"}
            </button>
            {canManageTeams && (
              <button
                type="button"
                className={`btn btn-sm ${
                  activeTab === "manage" ? "btn-primary" : "btn-outline-secondary"
                }`}
                onClick={() => setActiveTab("manage")}
              >
                <i className="fa fa-users me-1" aria-hidden="true"></i>
                Manage Teams
              </button>
            )}
            {canManageTeams && (
              <button
                type="button"
                className="btn btn-sm btn-success"
                onClick={openCreateTeamModal}
              >
                <i className="fa fa-plus me-1" aria-hidden="true"></i>
                Create Team
              </button>
            )}
          </div>
        </div>

        {/* ===================== TAB 0: MY TEAMS ===================== */}
        {activeTab === "my_teams" && (
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <div>
                  <h5 className="mb-0 fw-bold">My Staff Teams</h5>
                  <div className="small text-muted">
                    Teams you belong to and their assigned Enquiries &amp; Patients
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={loadMyTeams}
                  disabled={myTeamsLoading}
                >
                  <i className="fa fa-refresh me-1" aria-hidden="true"></i>
                  Refresh
                </button>
              </div>

              {myTeamsLoading ? (
                <div className="text-center py-5">
                  <CircularProgress size={28} />
                  <div className="small text-muted mt-2">Loading your teams...</div>
                </div>
              ) : myTeamsList.length === 0 ? (
                <div className="text-center py-5 text-muted">
                  You are not currently assigned to any active staff team.
                </div>
              ) : (
                <div className="row g-3">
                  {myTeamsList.map((team) => (
                    <div key={team._id} className="col-xl-6 col-12">
                      <div className="border rounded-3 p-3 h-100 bg-light-subtle">
                        <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                          <div>
                            <h5 className="mb-0 fw-bold">{team.teamName}</h5>
                            {team.description && (
                              <div className="small text-muted mt-1">
                                {team.description}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary text-nowrap"
                            onClick={() =>
                              openDrillDown({
                                teamId: team._id,
                                teamName: team.teamName,
                              })
                            }
                          >
                            <i className="fa fa-eye me-1" aria-hidden="true"></i>
                            View Cases
                          </button>
                        </div>

                        <div className="row g-2 mb-3 text-center">
                          <div className="col-6">
                            <div className="border rounded p-2 bg-white">
                              <div className="small text-muted">Assigned Enquiries</div>
                              <div className="fs-5 fw-bold text-primary">
                                {team.assignedEnquiriesCount ?? 0}
                              </div>
                            </div>
                          </div>
                          <div className="col-6">
                            <div className="border rounded p-2 bg-white">
                              <div className="small text-muted">Assigned Patients</div>
                              <div className="fs-5 fw-bold text-success">
                                {team.assignedPatientsCount ?? 0}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="small fw-semibold text-muted mb-1">
                          Team Members ({(team.members || []).length})
                        </div>
                        <div className="d-flex flex-wrap gap-1">
                          {(team.members || []).map((m) => (
                            <span
                              key={m.userId}
                              className="badge bg-white text-dark border"
                              style={{ fontSize: "11px", fontWeight: 500 }}
                            >
                              {m.isLead ? "★ " : ""}
                              {m.name} ({m.role})
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ===================== TAB 1: PERFORMANCE DASHBOARD ===================== */}
        {activeTab === "performance" && (
          <>
            {/* Summary KPI Cards */}
            <div className="row g-3 mb-3">
              {[
                {
                  label: "TOTAL TEAMS",
                  value: perfSummary.totalTeams ?? 0,
                  gradient: "linear-gradient(135deg, #0284c7 0%, #0ea5e9 100%)",
                },
                {
                  label: "ASSIGNED ENQUIRIES",
                  value: perfSummary.totalAssignedEnquiries ?? 0,
                  gradient: "linear-gradient(135deg, #6d28d9 0%, #8b5cf6 100%)",
                },
                {
                  label: "ASSIGNED PATIENTS",
                  value: perfSummary.totalAssignedPatients ?? 0,
                  gradient: "linear-gradient(135deg, #0f766e 0%, #14b8a6 100%)",
                },
                {
                  label: "ON TRACK",
                  value: perfSummary.totalOnTrack ?? 0,
                  gradient: "linear-gradient(135deg, #15803d 0%, #22c55e 100%)",
                },
                {
                  label: "DELAYED CASES",
                  value: perfSummary.totalDelayed ?? 0,
                  gradient: "linear-gradient(135deg, #be123c 0%, #f43f5e 100%)",
                },
                {
                  label: "OVERALL SLA COMPLIANCE",
                  value: `${perfSummary.overallSlaComplianceRate ?? 0}%`,
                  gradient: "linear-gradient(135deg, #1e293b 0%, #475569 100%)",
                },
              ].map((kpi) => (
                <div key={kpi.label} className="col-xl-2 col-lg-4 col-md-4 col-sm-6 col-12">
                  <div
                    className="h-100 d-flex flex-column justify-content-between"
                    style={{
                      background: kpi.gradient,
                      borderRadius: "12px",
                      padding: "14px 16px",
                      color: "#ffffff",
                    }}
                  >
                    <div className="small fw-semibold opacity-75" style={{ fontSize: "11px" }}>
                      {kpi.label}
                    </div>
                    <div className="fs-4 fw-bold mt-1">{kpi.value}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Filters Bar */}
            <div className="card border-0 shadow-sm mb-3">
              <div className="card-body py-2 px-3">
                <div className="row g-2 align-items-end">
                  <div className="col-md-4 col-sm-6">
                    <label className="form-label small fw-semibold mb-1">
                      Search Team / Member / Role
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="e.g. Cardiac, Alice, Doctor..."
                      value={perfSearch}
                      onChange={(e) => setPerfSearch(e.target.value)}
                    />
                  </div>
                  <div className="col-md-2 col-sm-6">
                    <label className="form-label small fw-semibold mb-1">
                      SLA Threshold (Hours)
                    </label>
                    <select
                      className="form-select form-select-sm"
                      value={perfSlaHours}
                      onChange={(e) => setPerfSlaHours(Number(e.target.value) || 24)}
                    >
                      <option value={12}>12 Hours</option>
                      <option value={24}>24 Hours</option>
                      <option value={48}>48 Hours</option>
                      <option value={72}>72 Hours</option>
                    </select>
                  </div>
                  <div className="col-md-2 col-sm-6">
                    <label className="form-label small fw-semibold mb-1">
                      Start Date
                    </label>
                    <input
                      type="date"
                      className="form-control form-control-sm"
                      value={perfStartDate}
                      onChange={(e) => setPerfStartDate(e.target.value)}
                    />
                  </div>
                  <div className="col-md-2 col-sm-6">
                    <label className="form-label small fw-semibold mb-1">
                      End Date
                    </label>
                    <input
                      type="date"
                      className="form-control form-control-sm"
                      value={perfEndDate}
                      onChange={(e) => setPerfEndDate(e.target.value)}
                    />
                  </div>
                  <div className="col-md-2 col-sm-12 d-flex gap-2">
                    <button
                      type="button"
                      className="btn btn-sm btn-primary flex-fill"
                      onClick={loadPerformanceOverview}
                      disabled={perfLoading}
                    >
                      <i className="fa fa-refresh me-1" aria-hidden="true"></i>
                      Apply
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      onClick={() => {
                        setPerfSearch("");
                        setPerfSlaHours(24);
                        setPerfStartDate("");
                        setPerfEndDate("");
                      }}
                    >
                      Reset
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Teams Performance Cards */}
            {perfLoading ? (
              <div className="text-center py-5">
                <CircularProgress size={28} />
                <div className="small text-muted mt-2">
                  Loading team performance...
                </div>
              </div>
            ) : perfTeams.length === 0 ? (
              <div className="card border-0 shadow-sm">
                <div className="card-body text-center py-5 text-muted">
                  No staff teams found matching your filters.
                </div>
              </div>
            ) : (
              <div className="row g-3">
                {perfTeams.map((team) => {
                  const wl = team.workload || {};
                  const pf = team.performance || {};
                  const slaRate = Number(pf.slaComplianceRate || 0);
                  const slaColor =
                    slaRate >= 80 ? "#16a34a" : slaRate >= 50 ? "#d97706" : "#dc2626";
                  return (
                    <div key={team.teamId} className="col-xl-6 col-12">
                      <div className="card border-0 shadow-sm h-100">
                        <div className="card-body">
                          {/* Team Header */}
                          <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                            <div>
                              <div className="d-flex align-items-center gap-2">
                                <h5 className="mb-0 fw-bold">{team.teamName}</h5>
                                <span
                                  className={`badge ${
                                    team.isActive ? "bg-success" : "bg-secondary"
                                  }`}
                                  style={{ fontSize: "10.5px" }}
                                >
                                  {team.isActive ? "Active" : "Inactive"}
                                </span>
                                <span
                                  className="badge bg-light text-dark border"
                                  style={{ fontSize: "10.5px" }}
                                >
                                  {team.memberCount ?? (team.members || []).length} Members
                                </span>
                              </div>
                              {team.description && (
                                <div className="small text-muted mt-1">
                                  {team.description}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary text-nowrap"
                              onClick={() => openDrillDown(team)}
                            >
                              <i className="fa fa-eye me-1" aria-hidden="true"></i>
                              View Cases
                            </button>
                          </div>

                          {/* SLA Progress Bar */}
                          <div className="mb-3">
                            <div className="d-flex justify-content-between align-items-center small mb-1">
                              <span className="fw-semibold text-dark">
                                SLA Compliance ({pf.slaHours || perfSlaHours}h)
                              </span>
                              <span className="fw-bold" style={{ color: slaColor }}>
                                {slaRate}% • Avg First Response:{" "}
                                {pf.avgFirstResponseHours ?? 0}h
                              </span>
                            </div>
                            <div className="progress" style={{ height: "8px" }}>
                              <div
                                className="progress-bar"
                                role="progressbar"
                                style={{
                                  width: `${Math.min(100, Math.max(0, slaRate))}%`,
                                  backgroundColor: slaColor,
                                }}
                              />
                            </div>
                          </div>

                          {/* Workload & Performance Grid */}
                          <div className="row g-2 mb-3 text-center">
                            <div className="col-3">
                              <div className="border rounded p-2 bg-light">
                                <div className="small text-muted" style={{ fontSize: "10.5px" }}>
                                  Enquiries
                                </div>
                                <div className="fw-bold">
                                  {wl.totalEnquiries ?? 0}
                                </div>
                                <div className="text-muted" style={{ fontSize: "10px" }}>
                                  {wl.openEnquiries ?? 0} open / {wl.convertedEnquiries ?? 0} conv
                                </div>
                              </div>
                            </div>
                            <div className="col-3">
                              <div className="border rounded p-2 bg-light">
                                <div className="small text-muted" style={{ fontSize: "10.5px" }}>
                                  Patients
                                </div>
                                <div className="fw-bold">
                                  {wl.totalPatients ?? 0}
                                </div>
                                <div className="text-muted" style={{ fontSize: "10px" }}>
                                  {wl.activePatients ?? 0} active / {wl.completedPatients ?? 0} done
                                </div>
                              </div>
                            </div>
                            <div className="col-3">
                              <div className="border rounded p-2 bg-light">
                                <div className="small text-muted" style={{ fontSize: "10.5px" }}>
                                  On Track
                                </div>
                                <div className="fw-bold text-success">
                                  {pf.onTrackCount ?? 0}
                                </div>
                                <div className="text-muted" style={{ fontSize: "10px" }}>
                                  {wl.totalActiveCases ?? 0} active cases
                                </div>
                              </div>
                            </div>
                            <div className="col-3">
                              <div className="border rounded p-2 bg-light">
                                <div className="small text-muted" style={{ fontSize: "10.5px" }}>
                                  Delayed
                                </div>
                                <div className="fw-bold text-danger">
                                  {pf.delayedCount ?? 0}
                                </div>
                                <div className="text-muted" style={{ fontSize: "10px" }}>
                                  {pf.criticalDelayCount ?? 0} critical / {pf.highPriorityCount ?? 0} high
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Bottleneck Pills */}
                          <div className="d-flex flex-wrap gap-2 mb-3">
                            <span className="badge bg-warning-subtle text-dark border">
                              Warning: {pf.warningCount ?? 0}
                            </span>
                            <span className="badge bg-info-subtle text-dark border">
                              Unattended Enquiries: {pf.unattendedEnquiriesCount ?? 0}
                            </span>
                            <span className="badge bg-secondary-subtle text-dark border">
                              Pending Doctor Review: {pf.pendingDoctorReviewCount ?? 0}
                            </span>
                          </div>

                          {/* Member Breakdown */}
                          {Array.isArray(team.memberBreakdown) &&
                            team.memberBreakdown.length > 0 && (
                              <div className="border-top pt-2">
                                <div
                                  className="small fw-semibold text-muted mb-1"
                                  style={{ fontSize: "11px" }}
                                >
                                  Member Activity (Notes Added)
                                </div>
                                <div className="d-flex flex-wrap gap-1">
                                  {team.memberBreakdown.map((mb) => (
                                    <span
                                      key={mb.userId}
                                      className="badge bg-light text-dark border"
                                      style={{ fontSize: "11px", fontWeight: 500 }}
                                    >
                                      {mb.isLead ? "★ " : ""}
                                      {mb.name} ({mb.role}):{" "}
                                      <strong>{mb.notesAddedCount ?? 0}</strong>
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ===================== TAB 2: MANAGE TEAMS ===================== */}
        {activeTab === "manage" && (
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <div className="row g-2 mb-3 align-items-center">
                <div className="col-md-5 col-sm-6">
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="Search teams by name, description, or member..."
                    value={teamsSearch}
                    onChange={(e) => {
                      setTeamsSearch(e.target.value);
                      setTeamsPage(1);
                    }}
                  />
                </div>
                <div className="col-md-3 col-sm-4">
                  <select
                    className="form-select form-select-sm"
                    value={teamsStatusFilter}
                    onChange={(e) => {
                      setTeamsStatusFilter(e.target.value);
                      setTeamsPage(1);
                    }}
                  >
                    <option value="">All Statuses</option>
                    <option value="true">Active Only</option>
                    <option value="false">Inactive Only</option>
                  </select>
                </div>
                <div className="col-md-4 col-sm-2 text-end">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={loadTeams}
                    disabled={teamsLoading}
                  >
                    <i className="fa fa-refresh me-1" aria-hidden="true"></i>
                    Refresh
                  </button>
                </div>
              </div>

              {teamsLoading ? (
                <div className="text-center py-4">
                  <CircularProgress size={26} />
                </div>
              ) : teamsList.length === 0 ? (
                <div className="text-center py-4 text-muted">
                  No staff teams found.
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Team Name</th>
                        <th>Description</th>
                        <th>Members</th>
                        <th>Status</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {teamsList.map((team) => (
                        <tr key={team._id}>
                          <td className="fw-semibold">{team.teamName}</td>
                          <td className="small text-muted">
                            {team.description || "—"}
                          </td>
                          <td>
                            <div className="d-flex flex-wrap gap-1">
                              {(team.members || []).map((m) => (
                                <span
                                  key={m.userId}
                                  className="badge bg-light text-dark border"
                                  style={{ fontSize: "11px" }}
                                >
                                  {m.isLead ? "★ " : ""}
                                  {m.name} ({m.role})
                                </span>
                              ))}
                            </div>
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                team.isActive ? "bg-success" : "bg-secondary"
                              }`}
                            >
                              {team.isActive ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td className="text-end">
                            <div className="d-inline-flex gap-1">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-info"
                                onClick={() => handleViewTeamDetail(team._id)}
                                title="View Details"
                              >
                                <i className="fa fa-eye" aria-hidden="true"></i>
                              </button>
                              {canManageTeams && (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-primary"
                                    onClick={() => openEditTeamModal(team)}
                                    title="Edit Team"
                                  >
                                    <i className="fa fa-pencil" aria-hidden="true"></i>
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-danger"
                                    onClick={() => handleDeleteTeam(team)}
                                    title="Delete Team"
                                  >
                                    <i className="fa fa-trash" aria-hidden="true"></i>
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {teamsPagination.totalPages > 1 && (
                <div className="d-flex justify-content-between align-items-center mt-3 small text-muted">
                  <span>
                    Page {teamsPagination.page} of {teamsPagination.totalPages} (
                    {teamsPagination.total} teams)
                  </span>
                  <div className="btn-group btn-group-sm">
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      disabled={teamsPage <= 1}
                      onClick={() => setTeamsPage((p) => Math.max(1, p - 1))}
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      disabled={teamsPage >= teamsPagination.totalPages}
                      onClick={() =>
                        setTeamsPage((p) =>
                          Math.min(teamsPagination.totalPages, p + 1),
                        )
                      }
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ===================== CREATE / EDIT TEAM MODAL ===================== */}
      <Dialog
        open={teamFormModal.open}
        onClose={() =>
          !savingTeam &&
          setTeamFormModal({ open: false, mode: "create", teamId: null })
        }
        maxWidth="sm"
        fullWidth
      >
        <form onSubmit={handleSaveTeam}>
          <DialogTitle className="fw-bold border-bottom py-2">
            {teamFormModal.mode === "create"
              ? "Create Staff Team"
              : "Edit Staff Team"}
          </DialogTitle>
          <DialogContent className="pt-3">
            <div className="mb-3">
              <label className="form-label small fw-semibold">
                Team Name <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                className="form-control form-control-sm"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="e.g. Cardiac Care Team A"
                disabled={savingTeam}
                required
              />
            </div>

            <div className="mb-3">
              <label className="form-label small fw-semibold">Description</label>
              <textarea
                className="form-control form-control-sm"
                rows={2}
                value={teamDescription}
                onChange={(e) => setTeamDescription(e.target.value)}
                placeholder="Handles cardiac enquiries and patients"
                disabled={savingTeam}
              />
            </div>

            {teamFormModal.mode === "edit" && (
              <div className="form-check form-switch mb-3">
                <input
                  id="team-active-switch"
                  type="checkbox"
                  className="form-check-input"
                  checked={teamIsActive}
                  onChange={(e) => setTeamIsActive(e.target.checked)}
                  disabled={savingTeam}
                />
                <label
                  htmlFor="team-active-switch"
                  className="form-check-label small fw-semibold"
                >
                  Active Team
                </label>
              </div>
            )}

            <div className="mb-2 d-flex justify-content-between align-items-center">
              <label className="form-label small fw-semibold mb-0">
                Select Members ({Object.keys(selectedMembersMap).length} selected)
              </label>
              <span className="small text-muted">
                Click ★ Lead to mark team lead(s)
              </span>
            </div>
            <input
              type="text"
              className="form-control form-control-sm mb-2"
              placeholder="Search staff by name, role, or email..."
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
            />

            <div
              className="border rounded p-2"
              style={{ maxHeight: "240px", overflowY: "auto" }}
            >
              {staffLoading ? (
                <div className="text-center py-3">
                  <CircularProgress size={20} />
                </div>
              ) : filteredStaffForPicker.length === 0 ? (
                <div className="text-center py-3 small text-muted">
                  No staff found
                </div>
              ) : (
                filteredStaffForPicker.map((s) => {
                  const uid = String(s._id || s.userId || s.id || "");
                  const selected = selectedMembersMap[uid];
                  return (
                    <div
                      key={uid}
                      className="d-flex justify-content-between align-items-center py-1 px-2 border-bottom"
                    >
                      <div
                        className="d-flex align-items-center gap-2 flex-fill"
                        style={{ cursor: "pointer" }}
                        onClick={() => toggleStaffMember(s)}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(selected)}
                          onChange={() => {}}
                        />
                        <div>
                          <div className="small fw-semibold">{s.name}</div>
                          <div
                            className="text-muted"
                            style={{ fontSize: "11px" }}
                          >
                            {s.role || "Staff"} {s.email ? `• ${s.email}` : ""}
                          </div>
                        </div>
                      </div>
                      {selected && (
                        <button
                          type="button"
                          className={`btn btn-sm py-0 px-2 ${
                            selected.isLead
                              ? "btn-warning text-dark"
                              : "btn-outline-secondary"
                          }`}
                          style={{ fontSize: "11px" }}
                          onClick={() => toggleMemberLead(uid)}
                        >
                          {selected.isLead ? "★ Lead" : "Set Lead"}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </DialogContent>
          <DialogActions className="border-top px-3 py-2">
            <Button
              size="small"
              onClick={() =>
                setTeamFormModal({ open: false, mode: "create", teamId: null })
              }
              disabled={savingTeam}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="contained"
              size="small"
              disabled={savingTeam}
            >
              {savingTeam
                ? "Saving..."
                : teamFormModal.mode === "create"
                  ? "Create Team"
                  : "Save Changes"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* ===================== SINGLE TEAM DETAIL MODAL ===================== */}
      <Dialog
        open={detailModal.open}
        onClose={() => setDetailModal({ open: false, loading: false, team: null })}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle className="fw-bold border-bottom py-2">
          {detailModal.team?.teamName || "Team Details"}
        </DialogTitle>
        <DialogContent className="pt-3">
          {detailModal.loading ? (
            <div className="text-center py-4">
              <CircularProgress size={24} />
            </div>
          ) : detailModal.team ? (
            <>
              <p className="small text-muted mb-3">
                {detailModal.team.description || "No description"}
              </p>
              <div className="row g-2 mb-3 text-center">
                <div className="col-6">
                  <div className="border rounded p-2 bg-light">
                    <div className="small text-muted">Assigned Enquiries</div>
                    <div className="fs-5 fw-bold">
                      {detailModal.team.assignedEnquiriesCount ?? 0}
                    </div>
                  </div>
                </div>
                <div className="col-6">
                  <div className="border rounded p-2 bg-light">
                    <div className="small text-muted">Assigned Patients</div>
                    <div className="fs-5 fw-bold">
                      {detailModal.team.assignedPatientsCount ?? 0}
                    </div>
                  </div>
                </div>
              </div>
              <div className="small fw-semibold mb-2">
                Members ({(detailModal.team.members || []).length})
              </div>
              <div className="d-flex flex-column gap-2">
                {(detailModal.team.members || []).map((m) => (
                  <div
                    key={m.userId}
                    className="border rounded p-2 d-flex justify-content-between align-items-center"
                  >
                    <div>
                      <div className="small fw-semibold">
                        {m.name}{" "}
                        {m.isLead && (
                          <span className="badge bg-warning text-dark ms-1">
                            Lead
                          </span>
                        )}
                      </div>
                      <div className="text-muted" style={{ fontSize: "11px" }}>
                        {m.role} • {m.email}
                      </div>
                    </div>
                    <div className="small text-muted">{m.phone || ""}</div>
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </DialogContent>
        <DialogActions className="border-top px-3 py-2">
          <Button
            size="small"
            onClick={() =>
              setDetailModal({ open: false, loading: false, team: null })
            }
          >
            Close
          </Button>
        </DialogActions>
      </Dialog>

      {/* ===================== TEAM PERFORMANCE DRILL-DOWN MODAL ===================== */}
      <Dialog
        open={drillModal.open}
        onClose={() =>
          setDrillModal((prev) => ({ ...prev, open: false, data: null }))
        }
        maxWidth="md"
        fullWidth
      >
        <DialogTitle className="fw-bold border-bottom py-2 d-flex justify-content-between align-items-center">
          <span>Case Drill-Down – {drillModal.teamName}</span>
          <div className="d-flex gap-2">
            <select
              className="form-select form-select-sm"
              style={{ width: "130px" }}
              value={drillModal.caseType}
              onChange={(e) => {
                const val = e.target.value;
                setDrillModal((prev) => ({ ...prev, caseType: val }));
                loadDrillDown(drillModal.teamId, val, drillModal.delayStatus);
              }}
            >
              <option value="">All Types</option>
              <option value="enquiry">Enquiry</option>
              <option value="patient">Patient</option>
            </select>
            <select
              className="form-select form-select-sm"
              style={{ width: "130px" }}
              value={drillModal.delayStatus}
              onChange={(e) => {
                const val = e.target.value;
                setDrillModal((prev) => ({ ...prev, delayStatus: val }));
                loadDrillDown(drillModal.teamId, drillModal.caseType, val);
              }}
            >
              <option value="">All Status</option>
              <option value="delayed">Delayed</option>
              <option value="on_track">On Track</option>
            </select>
          </div>
        </DialogTitle>
        <DialogContent className="pt-3">
          {drillModal.loading ? (
            <div className="text-center py-4">
              <CircularProgress size={26} />
            </div>
          ) : !drillModal.data?.cases?.length ? (
            <div className="text-center py-4 text-muted">
              No cases match the selected filters.
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-sm table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Type</th>
                    <th>ID</th>
                    <th>Name</th>
                    <th>Status / Stage</th>
                    <th>Hours Idle</th>
                    <th>Aging</th>
                    <th className="text-end">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {drillModal.data.cases.map((c) => {
                    const badge = getAgingBadge(c.agingLevel);
                    return (
                      <tr key={`${c.type}-${c.id}`}>
                        <td>
                          <span
                            className={`badge ${
                              c.type === "enquiry" ? "bg-info text-dark" : "bg-primary"
                            }`}
                          >
                            {c.type === "enquiry" ? "Enquiry" : "Patient"}
                          </span>
                        </td>
                        <td className="small fw-semibold">
                          {c.enquiryId || c.patientId || "—"}
                        </td>
                        <td className="small">{c.name || "—"}</td>
                        <td className="small">
                          <div>{c.status || "—"}</div>
                          {c.currentStage && (
                            <div className="text-muted" style={{ fontSize: "11px" }}>
                              {c.currentStage}
                            </div>
                          )}
                        </td>
                        <td className="small fw-semibold">
                          {c.hoursSinceActivity != null
                            ? `${Number(c.hoursSinceActivity).toFixed(1)}h`
                            : "—"}
                        </td>
                        <td>
                          <span
                            className="badge"
                            style={{
                              backgroundColor: badge.bg,
                              color: badge.color,
                            }}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="text-end">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary py-0 px-2"
                            onClick={() => openCaseRecord(c)}
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </DialogContent>
        <DialogActions className="border-top px-3 py-2">
          <Button
            size="small"
            onClick={() =>
              setDrillModal((prev) => ({ ...prev, open: false, data: null }))
            }
          >
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
