import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import {
  Autocomplete,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
} from "@mui/material";
import {
  OMCAF_WORKFLOW_STATUSES,
  OMCAF_CONTRIBUTION_METHODS,
  OMCAF_CONTRIBUTION_FREQUENCIES,
  OMCAF_KYC_OPTIONS,
  OMCAF_SOURCE_OPTIONS,
  syncOmcafWpOrders,
  fetchOmcafDashboard,
  fetchOmcafApplications,
  fetchOmcafApplicationDetail,
  verifyOmcafKyc,
  approveOmcafApplication,
  updateOmcafWorkflowStatus,
  recordOmcafPayment,
  fetchOmcafPackages,
  verifyOmcafQrToken,
  fetchOmcafActiveUsers,
  fetchOmcafPatientPrefill,
  createOmcafApplication,
  fetchOmcafStaffReferrals,
  fetchOmcafStaffOptions,
  fetchOmcafMemberBenefits,
  recordOmcafBenefitUsage,
  updateOmcafBenefitUsage,
  deleteOmcafBenefitUsage,
} from "../../services/omcafApi";
import MemberBenefitsModal from "../../components/Common/MemberBenefitsModal";
import CountryCodeSelect from "../Enquiry/CountryCodeSelect";
import WpFoundation from "../WpFoundation/WpFoundation";
import "./OmcafMembers.css";

const formatLabel = (val) =>
  String(val || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

const formatAmount = (val) => {
  const num = Number(val);
  if (Number.isNaN(num)) return val || "0";
  return num.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
};

const formatDate = (val) => {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getStatusStyle = (status) => {
  const s = String(status || "").toLowerCase();
  switch (s) {
    case "active":
    case "payment_confirmed":
    case "kyc_verified":
    case "yes":
    case "approved":
      return { color: "#15803d", background: "#dcfce7", borderColor: "#bbf7d0" };
    case "rejected":
    case "suspended":
    case "overdue":
    case "expired":
    case "no":
      return { color: "#b91c1c", background: "#fee2e2", borderColor: "#fecaca" };
    case "foundation_approval":
    case "pending_verification":
    case "pending_payment":
    case "pending_renewal":
    case "pending":
      return { color: "#b45309", background: "#fef3c7", borderColor: "#fde68a" };
    default:
      return { color: "#1d4ed8", background: "#eff6ff", borderColor: "#bfdbfe" };
  }
};

const getInitials = (name) =>
  String(name || "M")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "M";

const todayYmd = () => new Date().toISOString().slice(0, 10);

const getDefaultOfficerName = () =>
  localStorage.getItem("name") ||
  localStorage.getItem("username") ||
  localStorage.getItem("Role") ||
  "CRM Officer";

const getLoggedInStaffInfo = () => {
  let parsedUser = null;
  try {
    parsedUser = JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    parsedUser = null;
  }
  const staffId =
    localStorage.getItem("mysql_id") ||
    localStorage.getItem("user_id") ||
    localStorage.getItem("_id") ||
    parsedUser?.user_id ||
    parsedUser?.id ||
    parsedUser?._id ||
    "";
  const staffName =
    localStorage.getItem("name") ||
    localStorage.getItem("username") ||
    parsedUser?.name ||
    parsedUser?.full_name ||
    parsedUser?.username ||
    localStorage.getItem("Role") ||
    "CRM Staff";
  return {
    staffId: String(staffId || "").trim(),
    staffName: String(staffName || "").trim(),
  };
};

export default function OmcafMembers() {
  const navigate = useNavigate();
  const userRole = (localStorage.getItem("Role") || "").toLowerCase();
  const permissionsRaw = localStorage.getItem("permissionArray") || "";
  const permissionsList = permissionsRaw
    .split(",")
    .map((p) => p.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  const canAccessOmcafMembers =
    userRole === "admin" ||
    permissionsList.includes("/omcaf_members") ||
    permissionsList.includes("omcaf_members");

  useEffect(() => {
    if (!canAccessOmcafMembers) {
      navigate("/Admin/no-permission", { replace: true });
    }
  }, [canAccessOmcafMembers, navigate]);

  // Dashboard state
  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [syncingWp, setSyncingWp] = useState(false);

  // List & Filters state
  const [applications, setApplications] = useState([]);
  const [listLoading, setListLoading] = useState(false);
  const [countsByStatus, setCountsByStatus] = useState({});
  const [countsBySource, setCountsBySource] = useState({});
  const [allowedStatuses, setAllowedStatuses] = useState(OMCAF_WORKFLOW_STATUSES);
  const [allowedSources, setAllowedSources] = useState(OMCAF_SOURCE_OPTIONS);
  const [packagesList, setPackagesList] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    per_page: 20,
    total: 0,
    last_page: 1,
  });

  const [filters, setFilters] = useState({
    source: "all",
    wp_status: "all",
    search: "",
    workflow_status: "all",
    package_id: "all",
    contribution_frequency: "",
    contribution_method: "",
    kyc_verified: "",
    referred_by_staff_id: "",
    date_from: "",
    date_to: "",
    per_page: 20,
    page: 1,
  });

  // Active main tab ("members" | "staff_referrals")
  const [activeSectionTab, setActiveSectionTab] = useState("members");
  const [benefitsModal, setBenefitsModal] = useState({
    open: false,
    identifier: null,
    member: null,
  });

  const omcafBenefitsApi = useMemo(
    () => ({
      fetchBenefits: fetchOmcafMemberBenefits,
      recordUsage: recordOmcafBenefitUsage,
      updateUsage: updateOmcafBenefitUsage,
      deleteUsage: deleteOmcafBenefitUsage,
    }),
    [],
  );
  const [staffRefLoading, setStaffRefLoading] = useState(false);
  const [staffRefSummary, setStaffRefSummary] = useState(null);
  const [staffRefRows, setStaffRefRows] = useState([]);
  const [staffRefFilters, setStaffRefFilters] = useState({
    search: "",
    workflow_status: "all",
    date_from: "",
    date_to: "",
  });
  const [staffOptions, setStaffOptions] = useState([]);

  // Detail modal state
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [detailTab, setDetailTab] = useState("overview");
  const [actionSubmitting, setActionSubmitting] = useState(false);

  // Action form states inside detail modal
  const [kycForm, setKycForm] = useState({
    kyc_verified: "yes",
    officer_name: getDefaultOfficerName(),
    crm_notes: "",
  });
  const [approveForm, setApproveForm] = useState({
    decision: "approved",
    officer_name: getDefaultOfficerName(),
    officer_signature: getDefaultOfficerName(),
    effective_date: todayYmd(),
  });
  const [statusForm, setStatusForm] = useState({
    workflow_status: "active",
    crm_notes: "",
  });
  const [paymentForm, setPaymentForm] = useState({
    amount: "",
    gateway: "bank_transfer",
    payment_reference: "",
    months_credited: 1,
    paid_at: todayYmd(),
    notes: "",
  });

  // Packages modal
  const [packagesModalOpen, setPackagesModalOpen] = useState(false);
  const [packagesData, setPackagesData] = useState([]);
  const [packagesLoading, setPackagesLoading] = useState(false);

  // QR Verify modal
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrTokenInput, setQrTokenInput] = useState("");
  const [qrLoading, setQrLoading] = useState(false);
  const [qrResult, setQrResult] = useState(null);

  // Create OMCAF Member modal (Steps 1, 2, 3)
  const [createOpen, setCreateOpen] = useState(false);
  const [activeUsersList, setActiveUsersList] = useState([]);
  const [activeUsersLoading, setActiveUsersLoading] = useState(false);
  const [patientSearchInput, setPatientSearchInput] = useState("");
  const [selectedPatientOption, setSelectedPatientOption] = useState(null);
  const [prefillLoading, setPrefillLoading] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createdResult, setCreatedResult] = useState(null);
  const [createErrors, setCreateErrors] = useState([]);
  const createDialogContentRef = useRef(null);
  const [createFiles, setCreateFiles] = useState({
    nid_document: null,
    member_photo: null,
    standing_order_document: null,
  });
  const getInitialCreateForm = () => {
    const loggedInStaff = getLoggedInStaffInfo();
    return {
      user_id: "",
      package_id: "",
      full_name: "",
      nid_number: "",
      residential_address: "",
      email: "",
      phone_country_code: "+230",
      phone_number: "",
      occupation_student: "",
      date_of_birth: "",
      field_of_work: "",
      next_of_kin_name: "",
      next_of_kin_country_code: "+230",
      next_of_kin_phone: "",
      contribution_frequency: "monthly",
      contribution_method: "cash",
      bank_name: "",
      account_reference: "",
      mark_paid: true,
      auto_approve: true,
      officer_name: getDefaultOfficerName(),
      crm_notes: "",
      referred_by_staff_id: loggedInStaff.staffId,
      referred_by_name: loggedInStaff.staffName,
      family_members: [],
    };
  };
  const [createForm, setCreateForm] = useState(getInitialCreateForm);

  const loadDashboard = useCallback(async () => {
    setDashboardLoading(true);
    try {
      const res = await fetchOmcafDashboard();
      const payload = res?.data && !res?.stats ? res.data : res;
      setDashboard(payload || null);
      if (payload?.counts_by_status) {
        setCountsByStatus((prev) => ({ ...payload.counts_by_status, ...prev }));
      }
      if (Array.isArray(payload?.packages) && payload.packages.length > 0) {
        setPackagesList((prev) => (prev.length ? prev : payload.packages));
      }
    } catch (err) {
      console.error("OMCAF dashboard error:", err);
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  const loadApplications = useCallback(async (activeFilters) => {
    setListLoading(true);
    try {
      const res = await fetchOmcafApplications(activeFilters);
      const rows = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.applications)
          ? res.applications
          : [];
      setApplications(rows);
      if (res?.counts_by_status) setCountsByStatus(res.counts_by_status);
      if (res?.counts_by_source) setCountsBySource(res.counts_by_source);
      if (Array.isArray(res?.allowed_statuses) && res.allowed_statuses.length) {
        setAllowedStatuses(res.allowed_statuses);
      }
      if (Array.isArray(res?.allowed_sources) && res.allowed_sources.length) {
        const mappedSources = [
          { value: "all", label: "All Sources" },
          ...res.allowed_sources.map((s) =>
            typeof s === "object" && s !== null
              ? { value: s.value || s.key, label: s.label || formatLabel(s.value || s.key) }
              : {
                  value: s,
                  label:
                    s === "wp_foundation"
                      ? "WP Foundation Checkout"
                      : s === "omcaf_form"
                        ? "OMCAF Membership Form"
                        : formatLabel(s),
                },
          ),
        ];
        setAllowedSources(mappedSources);
      }
      if (Array.isArray(res?.packages_list) && res.packages_list.length) {
        setPackagesList(res.packages_list);
      }
      const pg = res?.pagination || {};
      setPagination({
        page: Number(pg.current_page || pg.page || activeFilters.page || 1),
        per_page: Number(pg.per_page || activeFilters.per_page || 20),
        total: Number(pg.total ?? rows.length),
        last_page: Number(pg.last_page || pg.total_pages || 1),
      });
    } catch (err) {
      console.error("OMCAF applications error:", err);
      toast.error(err?.response?.data?.message || "Failed to load OMCAF members");
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    fetchOmcafStaffOptions()
      .then((res) => {
        const list = res?.data || res?.staff || res?.users || [];
        if (Array.isArray(list)) setStaffOptions(list);
      })
      .catch(() => {});
  }, [loadDashboard]);

  const loadStaffReferrals = useCallback(async (refFilters) => {
    setStaffRefLoading(true);
    try {
      const res = await fetchOmcafStaffReferrals(refFilters);
      setStaffRefSummary(res?.summary || null);
      setStaffRefRows(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to load staff referrals report");
    } finally {
      setStaffRefLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeSectionTab !== "staff_referrals") return;
    const t = setTimeout(() => {
      loadStaffReferrals(staffRefFilters);
    }, 250);
    return () => clearTimeout(t);
  }, [activeSectionTab, staffRefFilters, loadStaffReferrals]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadApplications(filters);
    }, 250);
    return () => clearTimeout(timer);
  }, [filters, loadApplications]);

  const refreshAll = () => {
    loadDashboard();
    loadApplications(filters);
  };

  const getIdentifier = (item) =>
    item?.application_no || item?.membership_id || item?.id || item?._id;

  const openMemberDetail = async (item, initialTab = "overview") => {
    const identifier = getIdentifier(item);
    if (!identifier) return;
    setDetailOpen(true);
    setDetailTab(initialTab);
    setDetailLoading(true);
    try {
      const res = await fetchOmcafApplicationDetail(identifier);
      const member = res?.data && typeof res.data === "object" ? res.data : res;
      setDetailData(member);
      setKycForm({
        kyc_verified: member?.kyc_verified === "no" ? "no" : "yes",
        officer_name: getDefaultOfficerName(),
        crm_notes: member?.crm_notes || "",
      });
      setApproveForm({
        decision: "approved",
        officer_name: getDefaultOfficerName(),
        officer_signature: getDefaultOfficerName(),
        effective_date: todayYmd(),
      });
      setStatusForm({
        workflow_status: member?.workflow_status || "active",
        crm_notes: member?.crm_notes || "",
      });
      setPaymentForm({
        amount:
          member?.contribution_amount ??
          member?.package?.monthly_amount ??
          member?.package?.monthly_fee ??
          member?.package?.annual_amount ??
          member?.package?.annual_fee ??
          "",
        gateway: member?.contribution_method || "bank_transfer",
        payment_reference: "",
        months_credited: member?.contribution_frequency === "annual" ? 12 : 1,
        paid_at: todayYmd(),
        notes: "",
      });
      if (Array.isArray(member?.allowed_statuses) && member.allowed_statuses.length) {
        setAllowedStatuses(member.allowed_statuses);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to load member details");
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleVerifyKycSubmit = async (e) => {
    e.preventDefault();
    const id = getIdentifier(detailData);
    if (!id) return;
    setActionSubmitting(true);
    try {
      const res = await verifyOmcafKyc(id, kycForm);
      toast.success(res?.message || "KYC verification updated");
      await openMemberDetail(detailData, "overview");
      refreshAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to verify KYC");
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleApproveSubmit = async (e) => {
    e.preventDefault();
    const id = getIdentifier(detailData);
    if (!id) return;
    setActionSubmitting(true);
    try {
      const res = await approveOmcafApplication(id, approveForm);
      toast.success(
        res?.message ||
          `Application ${approveForm.decision === "approved" ? "approved" : "rejected"}`,
      );
      await openMemberDetail(detailData, "overview");
      refreshAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to submit approval decision");
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleUpdateStatusSubmit = async (e) => {
    e.preventDefault();
    const id = getIdentifier(detailData);
    if (!id) return;
    setActionSubmitting(true);
    try {
      const res = await updateOmcafWorkflowStatus(id, statusForm);
      toast.success(res?.message || "Workflow status updated");
      await openMemberDetail(detailData, "overview");
      refreshAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update workflow status");
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleRecordPaymentSubmit = async (e) => {
    e.preventDefault();
    const id = getIdentifier(detailData);
    if (!id) return;
    setActionSubmitting(true);
    try {
      const res = await recordOmcafPayment(id, {
        ...paymentForm,
        amount: Number(paymentForm.amount),
        months_credited: Number(paymentForm.months_credited || 1),
      });
      toast.success(res?.message || "Payment recorded successfully");
      await openMemberDetail(detailData, "payments");
      refreshAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to record payment");
    } finally {
      setActionSubmitting(false);
    }
  };

  const openPackagesModal = async () => {
    setPackagesModalOpen(true);
    setPackagesLoading(true);
    try {
      const res = await fetchOmcafPackages();
      const list = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.packages)
          ? res.packages
          : Array.isArray(res)
            ? res
            : [];
      setPackagesData(list);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to load packages");
    } finally {
      setPackagesLoading(false);
    }
  };

  const handleQrVerify = async (e) => {
    e?.preventDefault?.();
    const raw = qrTokenInput.trim();
    if (!raw) {
      toast.warning("Enter a QR token or verification URL");
      return;
    }
    const token = raw.includes("/verify/") ? raw.split("/verify/").pop().split(/[?#]/)[0] : raw;
    setQrLoading(true);
    setQrResult(null);
    try {
      const res = await verifyOmcafQrToken(token);
      setQrResult({ ok: true, payload: res?.data || res });
    } catch (err) {
      setQrResult({
        ok: false,
        error: err?.response?.data?.message || "Invalid or expired QR token",
      });
    } finally {
      setQrLoading(false);
    }
  };

  const openCreateModal = async () => {
    setCreateOpen(true);
    setCreatedResult(null);
    setCreateErrors([]);
    setPatientSearchInput("");
    setSelectedPatientOption(null);
    setCreateFiles({
      nid_document: null,
      member_photo: null,
      standing_order_document: null,
    });
    setCreateForm(getInitialCreateForm());

    // Step 1: Load Active OMCAF Packages (Patients loaded via useEffect below)
    try {
      const pkgRes = await fetchOmcafPackages();
      const rawPkgs =
        pkgRes?.data ||
        pkgRes?.packages ||
        pkgRes ||
        [];
      if (Array.isArray(rawPkgs) && rawPkgs.length > 0) {
        setPackagesList(rawPkgs);
        setCreateForm((prev) => ({
          ...prev,
          package_id: prev.package_id || String(rawPkgs[0].id || rawPkgs[0]._id || ""),
        }));
      }
    } catch (err) {
      console.error("OMCAF packages error:", err);
    }
  };

  // Load all active users (?all=1) or search across all status=1 users (no per_page limit)
  useEffect(() => {
    if (!createOpen) return;
    const q = patientSearchInput.trim();
    let active = true;
    const timer = setTimeout(async () => {
      setActiveUsersLoading(true);
      try {
        const res = await fetchOmcafActiveUsers(q ? { search: q } : { all: 1 });
        if (!active) return;
        const rawUsers =
          res?.data ||
          res?.users ||
          res?.patients ||
          res ||
          [];
        setActiveUsersList(Array.isArray(rawUsers) ? rawUsers : []);
      } catch (err) {
        console.error("Active users fetch error:", err);
      } finally {
        if (active) setActiveUsersLoading(false);
      }
    }, q ? 250 : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [createOpen, patientSearchInput]);

  // Step 2: Patient Select -> Auto-Fill via GET /api/crm/omcaf/patient-prefill/{user_id}
  const handleSelectPatientForCreate = async (_event, option) => {
    setSelectedPatientOption(option || null);
    if (!option) {
      setCreateForm((prev) => ({ ...prev, user_id: "" }));
      return;
    }
    const uid = option.user_id ?? option.id ?? option._id ?? "";
    setCreateForm((prev) => ({
      ...prev,
      user_id: uid,
      full_name: option.full_name || option.name || option.patient_name || prev.full_name,
      email: option.email || prev.email,
      phone_number: option.phone_local || option.phone || option.phone_number || prev.phone_number,
    }));
    if (!uid) return;
    setPrefillLoading(true);
    try {
      const res = await fetchOmcafPatientPrefill(uid);
      const d = res?.data || res;
      if (d && typeof d === "object") {
        setCreateForm((prev) => ({
          ...prev,
          user_id: d.user_id ?? uid,
          full_name: d.full_name || prev.full_name || "",
          nid_number: d.nid_number || "",
          residential_address: d.residential_address || "",
          email: d.email || prev.email || "",
          phone_country_code: d.phone_code || prev.phone_country_code || "+230",
          phone_number: d.phone_local || d.phone_number || prev.phone_number || "",
          date_of_birth: d.date_of_birth || "",
        }));
      }
    } catch (err) {
      console.error("OMCAF prefill error:", err);
      toast.warning("Could not auto-fill all patient fields; you can enter them manually.");
    } finally {
      setPrefillLoading(false);
    }
  };

  // Step 3: Submit Create OMCAF Membership
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!createForm.package_id) {
      toast.warning("Please select an OMCAF package");
      return;
    }
    setCreateSubmitting(true);
    setCreatedResult(null);
    setCreateErrors([]);
    try {
      const loggedInStaff = getLoggedInStaffInfo();
      const effectiveStaffId = createForm.referred_by_staff_id || loggedInStaff.staffId;
      const effectiveStaffName =
        createForm.referred_by_name?.trim() || loggedInStaff.staffName;

      const cleanedFamilyMembers = (createForm.family_members || [])
        .map((fm) => ({
          name: String(fm?.name || "").trim(),
          relation: String(fm?.relation || "").trim(),
          dob: String(fm?.dob || "").trim(),
          phone: String(fm?.phone || "").trim(),
        }))
        .filter((fm) => fm.name);

      const { family_members: _omitFm, ...restCreateForm } = createForm;
      const payload = {
        ...restCreateForm,
        user_id: createForm.user_id ? Number(createForm.user_id) || createForm.user_id : undefined,
        package_id: Number(createForm.package_id) || createForm.package_id,
        mark_paid: Boolean(createForm.mark_paid),
        auto_approve: Boolean(createForm.auto_approve),
        ...(cleanedFamilyMembers.length > 0
          ? { family_members: cleanedFamilyMembers }
          : {}),
        ...(effectiveStaffId
          ? {
              referred_by_staff_id:
                Number(effectiveStaffId) || effectiveStaffId,
            }
          : {}),
        ...(effectiveStaffName
          ? { referred_by_name: effectiveStaffName }
          : {}),
      };
      const res = await createOmcafApplication(payload, createFiles);
      const created = res?.data || res;
      setCreatedResult(created);
      toast.success(res?.message || "OMCAF membership application created successfully.");
      refreshAll();
      requestAnimationFrame(() => {
        createDialogContentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      });
    } catch (err) {
      const fieldErrsObj = err?.response?.data?.errors;
      const flatErrs =
        fieldErrsObj && typeof fieldErrsObj === "object"
          ? Object.values(fieldErrsObj).flat().filter(Boolean)
          : [];
      const fallbackMsg = err?.response?.data?.message || "Failed to create OMCAF membership";
      setCreateErrors(flatErrs.length > 0 ? flatErrs : [fallbackMsg]);
      toast.error(flatErrs[0] || fallbackMsg);
      requestAnimationFrame(() => {
        createDialogContentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      });
    } finally {
      setCreateSubmitting(false);
    }
  };

  const stats = dashboard?.stats || {};
  const statusTabs = useMemo(
    () => ["all", ...allowedStatuses],
    [allowedStatuses],
  );

  const updateFilter = (key, value) => {
    setFilters((prev) => ({
      ...prev,
      [key]: value,
      page: key === "page" ? value : 1,
    }));
  };

  const resetFilters = () => {
    setFilters({
      source: "all",
      wp_status: "all",
      search: "",
      workflow_status: "all",
      package_id: "all",
      contribution_frequency: "",
      contribution_method: "",
      kyc_verified: "",
      referred_by_staff_id: "",
      date_from: "",
      date_to: "",
      per_page: 20,
      page: 1,
    });
  };

  const handleSyncWpOrders = async () => {
    if (syncingWp) return;
    setSyncingWp(true);
    try {
      const res = await syncOmcafWpOrders(500);
      const sum = res?.summary || {};
      const detailText =
        sum.total_fetched !== undefined
          ? `Fetched ${sum.total_fetched}: ${sum.inserted ?? 0} inserted, ${sum.status_updated ?? 0} updated, ${sum.unchanged ?? 0} unchanged`
          : res?.message || "WordPress Foundation Membership orders synced.";
      toast.success(detailText);
      refreshAll();
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to sync WordPress Foundation orders",
      );
    } finally {
      setSyncingWp(false);
    }
  };

  return (
    <div className="page-wrapper">
      <div className="content">
        <div className="omcaf-page">
      {/* Header */}
      <div className="omcaf-header">
        <div>
          <h2 className="omcaf-title">OMCAF Members</h2>
          <p className="omcaf-subtitle">
            OMCA Foundation Membership applications, KYC verification, approvals, payments & QR verification
          </p>
        </div>
        {activeSectionTab !== "wp_foundation" && (
        <div className="omcaf-header-actions">
          <button
            type="button"
            className="btn btn-success btn-sm"
            onClick={openCreateModal}
          >
            <i className="fa fa-plus me-1" /> Create Member
          </button>
          <button
            type="button"
            className="btn btn-outline-primary btn-sm"
            onClick={() => {
              setQrResult(null);
              setQrTokenInput("");
              setQrModalOpen(true);
            }}
          >
            <i className="fa fa-qrcode me-1" /> Verify QR Card
          </button>
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm"
            onClick={openPackagesModal}
          >
            <i className="fa fa-cubes me-1" /> Active Packages
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={refreshAll}
            disabled={dashboardLoading || listLoading}
          >
            <i className={`fa fa-refresh me-1 ${dashboardLoading || listLoading ? "fa-spin" : ""}`} />
            Refresh
          </button>
        </div>
        )}
      </div>

      {/* Section Tabs (matching Hospital Commission) */}
      <div className="omcaf-section-tabs">
        <button
          type="button"
          className={`omcaf-section-tab-btn ${activeSectionTab === "members" ? "active" : ""}`}
          onClick={() => setActiveSectionTab("members")}
        >
          <i className="fa fa-id-card" /> OMCAF Members (APP)
        </button>
        <button
          type="button"
          className={`omcaf-section-tab-btn ${activeSectionTab === "wp_foundation" ? "active" : ""}`}
          onClick={() => setActiveSectionTab("wp_foundation")}
        >
          <i className="fa fa-globe" /> WP Foundation
        </button>
        <button
          type="button"
          className={`omcaf-section-tab-btn ${activeSectionTab === "staff_referrals" ? "active" : ""}`}
          onClick={() => setActiveSectionTab("staff_referrals")}
        >
          <i className="fa fa-users" /> Staff Referrals
        </button>
      </div>

      {activeSectionTab === "wp_foundation" && <WpFoundation embedded />}

      {activeSectionTab === "members" && (
        <>
      {/* Dashboard Stats */}
      <div className="omcaf-stats-grid">
        <div className="omcaf-stat-card">
          <span className="omcaf-stat-label">Total Registered</span>
          <span className="omcaf-stat-value">{stats.total_registered ?? 0}</span>
          <span className="omcaf-stat-sub">
            Form: {stats.total_omcaf_form ?? 0} · WP: {stats.total_wp_foundation ?? 0}
          </span>
          <span className="omcaf-stat-sub">
            Monthly: {stats.monthly_contributors ?? 0} · Annual: {stats.annual_contributors ?? 0}
          </span>
        </div>
        <div className="omcaf-stat-card">
          <span className="omcaf-stat-label">Active Members</span>
          <span className="omcaf-stat-value text-success">{stats.active_members ?? 0}</span>
          <span className="omcaf-stat-sub">
            Auto-Recurring: {stats.auto_recurring_active ?? 0}
          </span>
        </div>
        <div className="omcaf-stat-card">
          <span className="omcaf-stat-label">Pending KYC</span>
          <span className="omcaf-stat-value text-warning">{stats.pending_kyc ?? 0}</span>
          <span className="omcaf-stat-sub">Awaiting verification</span>
        </div>
        <div className="omcaf-stat-card">
          <span className="omcaf-stat-label">Pending Payment</span>
          <span className="omcaf-stat-value text-primary">{stats.pending_payment ?? 0}</span>
          <span className="omcaf-stat-sub">Overdue: {stats.overdue_payments ?? 0}</span>
        </div>
        <div className="omcaf-stat-card">
          <span className="omcaf-stat-label">Expired Memberships</span>
          <span className="omcaf-stat-value text-danger">{stats.expired_memberships ?? 0}</span>
          <span className="omcaf-stat-sub">Need renewal</span>
        </div>
        <div className="omcaf-stat-card">
          <span className="omcaf-stat-label">Monthly Recurring</span>
          <span className="omcaf-stat-value">
            {stats.currency || "INR"} {formatAmount(stats.monthly_recurring_amount)}
          </span>
          <span className="omcaf-stat-sub">
            Annual Recv: {stats.currency || "INR"} {formatAmount(stats.annual_contributions_received)}
          </span>
        </div>
        <div className="omcaf-stat-card">
          <span className="omcaf-stat-label">Total Verified Collected</span>
          <span className="omcaf-stat-value text-success">
            {stats.currency || "INR"} {formatAmount(stats.total_verified_collected)}
          </span>
          <span className="omcaf-stat-sub">Verified contributions</span>
        </div>
        <div
          className="omcaf-stat-card"
          style={{ cursor: "pointer" }}
          onClick={() => setActiveSectionTab("staff_referrals")}
          title="View Staff Referral Campaign Report"
        >
          <span className="omcaf-stat-label">Staff Referrals</span>
          <span className="omcaf-stat-value text-primary">
            {stats.total_staff_referred_members ?? 0}
          </span>
          <span className="omcaf-stat-sub">
            Reward: INR {formatAmount(stats.total_staff_referral_reward)}
          </span>
        </div>
      </div>

      {/* Status Quick Tabs */}
      <div className="omcaf-status-tabs">
        {statusTabs.map((st) => {
          const isAll = st === "all";
          const count = isAll
            ? stats.total_registered ?? pagination.total
            : countsByStatus?.[st] ?? 0;
          return (
            <button
              key={st}
              type="button"
              className={`omcaf-status-tab ${filters.workflow_status === st ? "active" : ""}`}
              onClick={() => updateFilter("workflow_status", st)}
            >
              <span>{isAll ? "All" : formatLabel(st)}</span>
              <span className="omcaf-status-tab-count">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="omcaf-filters-card">
        <div className="omcaf-filters-grid">
          <div className="omcaf-filter-group">
            <label>Source</label>
            <select
              className="form-select form-select-sm"
              value={filters.source}
              onChange={(e) => updateFilter("source", e.target.value)}
            >
              {allowedSources.map((src) => {
                const cnt =
                  src.value !== "all" && countsBySource?.[src.value] !== undefined
                    ? ` (${countsBySource[src.value]})`
                    : "";
                return (
                  <option key={src.value} value={src.value}>
                    {src.label}
                    {cnt}
                  </option>
                );
              })}
            </select>
          </div>
          <div className="omcaf-filter-group">
            <label>Search</label>
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Name, App No, Member ID, NID, Email, Phone, Referred By..."
              value={filters.search}
              onChange={(e) => updateFilter("search", e.target.value)}
            />
          </div>
          <div className="omcaf-filter-group">
            <label>Referred By Staff</label>
            <select
              className="form-select form-select-sm"
              value={filters.referred_by_staff_id}
              onChange={(e) => updateFilter("referred_by_staff_id", e.target.value)}
            >
              <option value="">All Staff</option>
              {staffOptions.map((st, idx) => {
                const sid = st.id ?? st.user_id ?? st.userId ?? st._id;
                const sname = st.name || st.full_name || st.fullname || st.username || `Staff #${sid}`;
                if (!sid) return null;
                return (
                  <option key={`${sid}-${idx}`} value={sid}>
                    {sname} (#{sid})
                  </option>
                );
              })}
            </select>
          </div>
          <div className="omcaf-filter-group">
            <label>Package</label>
            <select
              className="form-select form-select-sm"
              value={filters.package_id}
              onChange={(e) => updateFilter("package_id", e.target.value)}
            >
              <option value="all">All Packages</option>
              {packagesList.map((pkg) => (
                <option key={pkg.id || pkg._id} value={pkg.id || pkg._id}>
                  {pkg.name || pkg.title || `Package #${pkg.id}`}
                </option>
              ))}
            </select>
          </div>
          <div className="omcaf-filter-group">
            <label>Frequency</label>
            <select
              className="form-select form-select-sm"
              value={filters.contribution_frequency}
              onChange={(e) => updateFilter("contribution_frequency", e.target.value)}
            >
              <option value="">All Frequencies</option>
              {OMCAF_CONTRIBUTION_FREQUENCIES.map((f) => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </select>
          </div>
          <div className="omcaf-filter-group">
            <label>Payment Method</label>
            <select
              className="form-select form-select-sm"
              value={filters.contribution_method}
              onChange={(e) => updateFilter("contribution_method", e.target.value)}
            >
              <option value="">All Methods</option>
              {OMCAF_CONTRIBUTION_METHODS.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </div>
          <div className="omcaf-filter-group">
            <label>KYC Status</label>
            <select
              className="form-select form-select-sm"
              value={filters.kyc_verified}
              onChange={(e) => updateFilter("kyc_verified", e.target.value)}
            >
              <option value="">All KYC</option>
              {OMCAF_KYC_OPTIONS.map((k) => (
                <option key={k.value} value={k.value}>{k.label}</option>
              ))}
            </select>
          </div>
          <div className="omcaf-filter-group">
            <label>Date From</label>
            <input
              type="date"
              className="form-control form-control-sm"
              value={filters.date_from}
              onChange={(e) => updateFilter("date_from", e.target.value)}
            />
          </div>
          <div className="omcaf-filter-group">
            <label>Date To</label>
            <input
              type="date"
              className="form-control form-control-sm"
              value={filters.date_to}
              onChange={(e) => updateFilter("date_to", e.target.value)}
            />
          </div>
          <div className="omcaf-filter-group">
            <label>Per Page</label>
            <select
              className="form-select form-select-sm"
              value={filters.per_page}
              onChange={(e) => updateFilter("per_page", Number(e.target.value))}
            >
              {[10, 20, 50, 100].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
          <div className="omcaf-filter-group">
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm w-100"
              onClick={resetFilters}
            >
              <i className="fa fa-times me-1" /> Clear Filters
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="omcaf-table-card">
        <div className="omcaf-table-wrap">
          <table className="omcaf-table">
            <thead>
              <tr>
                <th>App / Member ID</th>
                <th>Member</th>
                <th>Package & Contribution</th>
                <th>KYC</th>
                <th>Workflow Status</th>
                <th>Applied On</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {listLoading ? (
                <tr>
                  <td colSpan={7} className="text-center py-4 text-muted">
                    <i className="fa fa-spinner fa-spin me-2" /> Loading OMCAF members...
                  </td>
                </tr>
              ) : applications.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-4 text-muted">
                    No OMCAF applications or members found.
                  </td>
                </tr>
              ) : (
                applications.map((item) => {
                  const kycStyle = getStatusStyle(item.kyc_verified);
                  const wfStyle = getStatusStyle(item.workflow_status);
                  const pkgName =
                    item.package?.name || item.package_name || `Package #${item.package_id || "—"}`;
                  return (
                    <tr key={item.id || item.application_no}>
                      <td>
                        <div className="fw-semibold text-primary">
                          {item.application_no || `#${item.id}`}
                        </div>
                        <div className="mt-1">
                          <span
                            className="badge"
                            style={{
                              backgroundColor:
                                item.source === "wp_foundation" ? "#ede9fe" : "#e0f2fe",
                              color:
                                item.source === "wp_foundation" ? "#5b21b6" : "#0369a1",
                              fontSize: "10px",
                              fontWeight: 600,
                            }}
                          >
                            {item.source_label ||
                              (item.source === "wp_foundation"
                                ? "WP Foundation Checkout"
                                : "OMCAF Membership Form")}
                          </span>
                        </div>
                        {item.wp_order_id && (
                          <div className="small text-muted">
                            WP #{item.wp_order_id}
                            {item.wp_status ? ` · ${formatLabel(item.wp_status)}` : ""}
                          </div>
                        )}
                        {item.membership_id && (
                          <div className="small text-success fw-semibold">
                            ID: {item.membership_id}
                          </div>
                        )}
                        {item.account_reference && (
                          <div className="small text-muted">Ref: {item.account_reference}</div>
                        )}
                        {(item.referred_by_name || item.referred_by_staff_id) && (
                          <div className="small text-info fw-semibold">
                            By: {item.referred_by_name || `Staff #${item.referred_by_staff_id}`}
                            {item.referral_reward_amount !== undefined &&
                              item.referral_reward_amount !== null &&
                              ` (INR ${formatAmount(item.referral_reward_amount)})`}
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="omcaf-member-cell">
                          {item.member_photo_url ? (
                            <img
                              src={item.member_photo_url}
                              alt={item.full_name}
                              className="omcaf-avatar"
                            />
                          ) : (
                            <div className="omcaf-avatar">{getInitials(item.full_name)}</div>
                          )}
                          <div>
                            <div className="fw-semibold">{item.full_name || "—"}</div>
                            <div className="small text-muted">{item.email || "—"}</div>
                            <div className="small text-muted">
                              {item.phone_number || "—"} {item.nid_number ? `· NID: ${item.nid_number}` : ""}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="fw-semibold">{pkgName}</div>
                        <div className="small text-muted">
                          {formatLabel(item.contribution_frequency)}
                          {item.contribution_method ? ` · ${formatLabel(item.contribution_method)}` : ""}
                        </div>
                        {item.contribution_amount !== undefined && (
                          <div className="small fw-semibold text-dark">
                            {item.currency || "INR"} {formatAmount(item.contribution_amount)}
                          </div>
                        )}
                        {(Array.isArray(item.family_members) && item.family_members.length > 0) ||
                        item.member_count > 0 ? (
                          <button
                            type="button"
                            className="btn btn-link btn-sm p-0 text-decoration-none mt-1"
                            style={{ fontSize: "11px" }}
                            onClick={() => openMemberDetail(item, "family")}
                          >
                            <i className="fa fa-users me-1" />
                            Family: {item.family_members?.length ?? item.member_count ?? 0}
                          </button>
                        ) : null}
                      </td>
                      <td>
                        <span
                          className="omcaf-badge"
                          style={{
                            color: kycStyle.color,
                            backgroundColor: kycStyle.background,
                            borderColor: kycStyle.borderColor,
                          }}
                        >
                          {formatLabel(item.kyc_verified || "pending")}
                        </span>
                      </td>
                      <td>
                        <span
                          className="omcaf-badge"
                          style={{
                            color: wfStyle.color,
                            backgroundColor: wfStyle.background,
                            borderColor: wfStyle.borderColor,
                          }}
                        >
                          {formatLabel(item.workflow_status || "new_application")}
                        </span>
                      </td>
                      <td>{formatDate(item.created_at)}</td>
                      <td>
                        <div className="omcaf-actions-cell">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            title="View Full Details"
                            onClick={() => openMemberDetail(item, "overview")}
                          >
                            <i className="fa fa-eye" />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-info"
                            title="Verify KYC"
                            onClick={() => openMemberDetail(item, "kyc")}
                          >
                            <i className="fa fa-id-card-o" />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-success"
                            title="Approve / Reject"
                            onClick={() => openMemberDetail(item, "approve")}
                          >
                            <i className="fa fa-check-circle-o" />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-warning"
                            title="Record Payment"
                            onClick={() => openMemberDetail(item, "payments")}
                          >
                            <i className="fa fa-credit-card" />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            title="Package Benefits & Usage"
                            onClick={() =>
                              setBenefitsModal({
                                open: true,
                                identifier:
                                  item.id || item.application_no || item.membership_id,
                                member: item,
                              })
                            }
                          >
                            <i className="fa fa-gift" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="omcaf-pagination">
          <div className="small text-muted">
            Showing page <strong>{pagination.page}</strong> of{" "}
            <strong>{pagination.last_page}</strong> ({pagination.total} total)
          </div>
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              disabled={pagination.page <= 1 || listLoading}
              onClick={() => updateFilter("page", pagination.page - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              disabled={pagination.page >= pagination.last_page || listLoading}
              onClick={() => updateFilter("page", pagination.page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>
        </>
      )}

      {activeSectionTab === "staff_referrals" && (
        <div className="omcaf-table-card p-3 mb-3">
          <div className="d-flex align-items-center justify-content-between mb-3">
            <h5 className="mb-0 fw-bold">
              Staff Referral Campaign Report (INR 50 / Member)
            </h5>
          </div>

          {staffRefSummary && (
            <div className="omcaf-stats-grid mb-3">
              <div className="omcaf-stat-card">
                <span className="omcaf-stat-label">Reward / Member</span>
                <span className="omcaf-stat-value">
                  {staffRefSummary.currency || "INR"} {formatAmount(staffRefSummary.reward_per_member ?? 50)}
                </span>
              </div>
              <div className="omcaf-stat-card">
                <span className="omcaf-stat-label">Total Staff</span>
                <span className="omcaf-stat-value">
                  {staffRefSummary.total_staff_count ?? 0}
                </span>
              </div>
              <div className="omcaf-stat-card">
                <span className="omcaf-stat-label">Referred Members</span>
                <span className="omcaf-stat-value text-primary">
                  {staffRefSummary.total_referred_members ?? 0}
                </span>
              </div>
              <div className="omcaf-stat-card">
                <span className="omcaf-stat-label">Total Reward Payable</span>
                <span className="omcaf-stat-value text-success">
                  {staffRefSummary.currency || "INR"} {formatAmount(staffRefSummary.total_reward_payable ?? 0)}
                </span>
              </div>
            </div>
          )}

          <div className="row g-2 mb-3">
            <div className="col-md-4">
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="Search staff name..."
                value={staffRefFilters.search}
                onChange={(e) =>
                  setStaffRefFilters((p) => ({ ...p, search: e.target.value }))
                }
              />
            </div>
            <div className="col-md-3">
              <select
                className="form-select form-select-sm"
                value={staffRefFilters.workflow_status}
                onChange={(e) =>
                  setStaffRefFilters((p) => ({ ...p, workflow_status: e.target.value }))
                }
              >
                <option value="all">All Statuses</option>
                {allowedStatuses.map((st) => (
                  <option key={st} value={st}>
                    {formatLabel(st)}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-md-2">
              <input
                type="date"
                className="form-control form-control-sm"
                value={staffRefFilters.date_from}
                onChange={(e) =>
                  setStaffRefFilters((p) => ({ ...p, date_from: e.target.value }))
                }
              />
            </div>
            <div className="col-md-2">
              <input
                type="date"
                className="form-control form-control-sm"
                value={staffRefFilters.date_to}
                onChange={(e) =>
                  setStaffRefFilters((p) => ({ ...p, date_to: e.target.value }))
                }
              />
            </div>
            <div className="col-md-1">
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm w-100"
                title="Refresh"
                onClick={() => loadStaffReferrals(staffRefFilters)}
              >
                <i className={`fa fa-refresh ${staffRefLoading ? "fa-spin" : ""}`} />
              </button>
            </div>
          </div>

          <div className="table-responsive">
            <table className="table table-sm table-bordered mb-0">
              <thead className="table-light">
                <tr>
                  <th>Staff ID</th>
                  <th>Staff Name</th>
                  <th>Referred Members</th>
                  <th>Reward / Member</th>
                  <th>Total Reward</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {staffRefLoading ? (
                  <tr>
                    <td colSpan={6} className="text-center py-4 text-muted">
                      <i className="fa fa-spinner fa-spin me-2" /> Loading staff referrals...
                    </td>
                  </tr>
                ) : staffRefRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-4 text-muted">
                      No staff referral records found.
                    </td>
                  </tr>
                ) : (
                  staffRefRows.map((row, idx) => (
                    <tr key={`${row.referred_by_staff_id}-${idx}`}>
                      <td>#{row.referred_by_staff_id}</td>
                      <td className="fw-semibold">{row.referred_by_name || "—"}</td>
                      <td className="fw-semibold text-primary">{row.members_count ?? 0}</td>
                      <td>
                        {row.currency || "INR"} {formatAmount(row.reward_per_member ?? 50)}
                      </td>
                      <td className="fw-semibold text-success">
                        {row.currency || "INR"} {formatAmount(row.total_reward_amount ?? 0)}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-xs btn-outline-primary py-0 px-2"
                          style={{ fontSize: "11.5px" }}
                          onClick={() => {
                            updateFilter("referred_by_staff_id", String(row.referred_by_staff_id || ""));
                            setActiveSectionTab("members");
                          }}
                        >
                          View Members
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Member Full Details & Actions Modal */}
      <Dialog
        className="omcaf-dialog"
        open={detailOpen}
        onClose={() => !actionSubmitting && setDetailOpen(false)}
        maxWidth="lg"
        fullWidth
      >
        <DialogTitle>
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
            <div>
              <strong>{detailData?.full_name || "Member Details"}</strong>
              {detailData?.application_no && (
                <span className="ms-2 badge bg-light text-primary border">
                  {detailData.application_no}
                </span>
              )}
              {detailData?.membership_id && (
                <span className="ms-2 badge bg-success">
                  {detailData.membership_id}
                </span>
              )}
            </div>
            {detailData?.workflow_status && (
              <span
                className="omcaf-badge"
                style={{
                  color: getStatusStyle(detailData.workflow_status).color,
                  backgroundColor: getStatusStyle(detailData.workflow_status).background,
                  borderColor: getStatusStyle(detailData.workflow_status).borderColor,
                }}
              >
                {formatLabel(detailData.workflow_status)}
              </span>
            )}
          </div>
        </DialogTitle>
        <DialogContent dividers>
          {detailLoading || !detailData ? (
            <div className="text-center py-5 text-muted">
              <i className="fa fa-spinner fa-spin me-2" /> Loading full member profile...
            </div>
          ) : (
            <>
              <div className="omcaf-subtabs">
                {[
                  { id: "overview", label: "Overview & Documents" },
                  {
                    id: "family",
                    label: `Family Members (${detailData.family_members?.length || 0})`,
                  },
                  { id: "kyc", label: "Verify KYC" },
                  { id: "approve", label: "Foundation Approval" },
                  { id: "status", label: "Update Status" },
                  { id: "payments", label: `Payments (${detailData.payments?.length || 0})` },
                  { id: "logs", label: `Activity Logs (${detailData.activity_logs?.length || 0})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`omcaf-status-tab ${detailTab === t.id ? "active" : ""}`}
                    onClick={() => setDetailTab(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {detailTab === "overview" && (
                <div className="d-flex flex-column gap-3">
                  <div className="omcaf-detail-grid">
                    <div className="omcaf-detail-box">
                      <div className="label">Full Name</div>
                      <div className="val">{detailData.full_name || "—"}</div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">Email</div>
                      <div className="val">{detailData.email || "—"}</div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">Phone Number</div>
                      <div className="val">{detailData.phone_number || "—"}</div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">NID Number</div>
                      <div className="val">{detailData.nid_number || "—"}</div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">Package</div>
                      <div className="val">
                        {detailData.package?.name || detailData.package_name || "—"}
                      </div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">Contribution</div>
                      <div className="val">
                        INR {formatAmount(detailData.contribution_amount)} ·{" "}
                        {formatLabel(detailData.contribution_frequency)} (
                        {formatLabel(detailData.contribution_method)})
                      </div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">KYC Verified</div>
                      <div className="val">{formatLabel(detailData.kyc_verified || "pending")}</div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">Account Reference</div>
                      <div className="val">{detailData.account_reference || "—"}</div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">Referred By Staff</div>
                      <div className="val">
                        {detailData.referred_by_name ||
                          (detailData.referred_by_staff_id
                            ? `Staff #${detailData.referred_by_staff_id}`
                            : "—")}
                        {detailData.referral_reward_amount !== undefined &&
                          detailData.referral_reward_amount !== null &&
                          ` · INR ${formatAmount(detailData.referral_reward_amount)}`}
                      </div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">Effective / Expiry</div>
                      <div className="val">
                        {formatDate(detailData.effective_date)} → {formatDate(detailData.expiry_date)}
                      </div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">Eligibility</div>
                      <div className="val">
                        Month-1: {detailData.month_1_eligible ? "Yes" : "No"} · 6-Month:{" "}
                        {detailData.six_month_eligible ? "Yes" : "No"}
                      </div>
                    </div>
                    <div className="omcaf-detail-box">
                      <div className="label">Source</div>
                      <div className="val">
                        {detailData.source_label ||
                          (detailData.source === "wp_foundation"
                            ? "WP Foundation Checkout"
                            : "OMCAF Membership Form")}
                        {detailData.country ? ` · ${detailData.country}` : ""}
                      </div>
                    </div>
                    {detailData.wp_order_id && (
                      <div className="omcaf-detail-box">
                        <div className="label">WordPress Order</div>
                        <div className="val">
                          #{detailData.wp_order_id}
                          {detailData.wp_status ? ` · ${formatLabel(detailData.wp_status)}` : ""}
                          {detailData.wp_order_date ? ` (${formatDate(detailData.wp_order_date)})` : ""}
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <h6 className="fw-bold mb-2">Documents & Digital Card</h6>
                    <div className="omcaf-doc-links">
                      {detailData.nid_document_url && (
                        <a
                          href={detailData.nid_document_url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-sm btn-outline-primary"
                        >
                          <i className="fa fa-id-card me-1" /> NID Document
                        </a>
                      )}
                      {detailData.member_photo_url && (
                        <a
                          href={detailData.member_photo_url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-sm btn-outline-primary"
                        >
                          <i className="fa fa-user me-1" /> Member Photo
                        </a>
                      )}
                      {detailData.standing_order_document_url && (
                        <a
                          href={detailData.standing_order_document_url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-sm btn-outline-primary"
                        >
                          <i className="fa fa-file-text-o me-1" /> Standing Order Doc
                        </a>
                      )}
                      {detailData.card_pdf_url && (
                        <a
                          href={detailData.card_pdf_url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-sm btn-success"
                        >
                          <i className="fa fa-download me-1" /> Membership Card PDF
                        </a>
                      )}
                      {detailData.verify_url && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-dark"
                          onClick={() => {
                            setQrTokenInput(detailData.verify_url);
                            setQrResult(null);
                            setQrModalOpen(true);
                          }}
                        >
                          <i className="fa fa-qrcode me-1" /> Verify QR URL
                        </button>
                      )}
                    </div>
                  </div>

                  {(detailData.crm_notes || detailData.admin_notes) && (
                    <div className="omcaf-detail-grid">
                      {detailData.crm_notes && (
                        <div className="omcaf-detail-box">
                          <div className="label">CRM Notes</div>
                          <div className="val">{detailData.crm_notes}</div>
                        </div>
                      )}
                      {detailData.admin_notes && (
                        <div className="omcaf-detail-box">
                          <div className="label">Admin Notes</div>
                          <div className="val">{detailData.admin_notes}</div>
                        </div>
                      )}
                    </div>
                  )}
                  {detailData.wp_raw_meta && (
                    <details className="border rounded p-2 bg-light">
                      <summary className="small fw-semibold" style={{ cursor: "pointer" }}>
                        WordPress Raw Meta
                      </summary>
                      <pre className="small mb-0 mt-2" style={{ maxHeight: "180px", overflow: "auto" }}>
                        {typeof detailData.wp_raw_meta === "string"
                          ? detailData.wp_raw_meta
                          : JSON.stringify(detailData.wp_raw_meta, null, 2)}
                      </pre>
                    </details>
                  )}
                </div>
              )}

              {detailTab === "family" && (
                <div>
                  {!Array.isArray(detailData.family_members) ||
                  detailData.family_members.length === 0 ? (
                    <div className="text-center py-4 text-muted small">
                      No family members recorded for this membership.
                    </div>
                  ) : (
                    <div className="table-responsive">
                      <table className="table table-sm table-bordered align-middle mb-0">
                        <thead className="table-light">
                          <tr>
                            <th>#</th>
                            <th>Name</th>
                            <th>Relation</th>
                            <th>Date of Birth</th>
                            <th>Phone</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detailData.family_members.map((fm, fmIdx) => (
                            <tr key={`${fm.name || "member"}-${fmIdx}`}>
                              <td>{fmIdx + 1}</td>
                              <td className="fw-semibold">{fm.name || "—"}</td>
                              <td>{fm.relation || "—"}</td>
                              <td>{fm.dob || "—"}</td>
                              <td>{fm.phone || "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {detailTab === "kyc" && (
                <form onSubmit={handleVerifyKycSubmit} className="row g-3">
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">KYC Decision</label>
                    <select
                      className="form-select"
                      value={kycForm.kyc_verified}
                      onChange={(e) => setKycForm((p) => ({ ...p, kyc_verified: e.target.value }))}
                      required
                    >
                      <option value="yes">Verified (Yes)</option>
                      <option value="no">Rejected (No)</option>
                    </select>
                  </div>
                  <div className="col-md-8">
                    <label className="form-label fw-semibold">Officer Name</label>
                    <input
                      type="text"
                      className="form-control"
                      value={kycForm.officer_name}
                      onChange={(e) => setKycForm((p) => ({ ...p, officer_name: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="col-12">
                    <label className="form-label fw-semibold">CRM Notes</label>
                    <textarea
                      className="form-control"
                      rows={3}
                      placeholder="e.g. NID verified"
                      value={kycForm.crm_notes}
                      onChange={(e) => setKycForm((p) => ({ ...p, crm_notes: e.target.value }))}
                    />
                  </div>
                  <div className="col-12">
                    <button type="submit" className="btn btn-primary" disabled={actionSubmitting}>
                      {actionSubmitting ? "Saving..." : "Submit KYC Verification"}
                    </button>
                  </div>
                </form>
              )}

              {detailTab === "approve" && (
                <form onSubmit={handleApproveSubmit} className="row g-3">
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Decision</label>
                    <select
                      className="form-select"
                      value={approveForm.decision}
                      onChange={(e) => setApproveForm((p) => ({ ...p, decision: e.target.value }))}
                      required
                    >
                      <option value="approved">Approved (Generate Membership ID & Card)</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Effective Date</label>
                    <input
                      type="date"
                      className="form-control"
                      value={approveForm.effective_date}
                      onChange={(e) =>
                        setApproveForm((p) => ({ ...p, effective_date: e.target.value }))
                      }
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Officer Name</label>
                    <input
                      type="text"
                      className="form-control"
                      value={approveForm.officer_name}
                      onChange={(e) =>
                        setApproveForm((p) => ({ ...p, officer_name: e.target.value }))
                      }
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Officer Signature</label>
                    <input
                      type="text"
                      className="form-control"
                      value={approveForm.officer_signature}
                      onChange={(e) =>
                        setApproveForm((p) => ({ ...p, officer_signature: e.target.value }))
                      }
                      required
                    />
                  </div>
                  <div className="col-12">
                    <button
                      type="submit"
                      className={`btn ${approveForm.decision === "approved" ? "btn-success" : "btn-danger"}`}
                      disabled={actionSubmitting}
                    >
                      {actionSubmitting
                        ? "Processing..."
                        : approveForm.decision === "approved"
                          ? "Approve & Generate Card"
                          : "Reject Application"}
                    </button>
                  </div>
                </form>
              )}

              {detailTab === "status" && (
                <form onSubmit={handleUpdateStatusSubmit} className="row g-3">
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Workflow Status</label>
                    <select
                      className="form-select"
                      value={statusForm.workflow_status}
                      onChange={(e) =>
                        setStatusForm((p) => ({ ...p, workflow_status: e.target.value }))
                      }
                      required
                    >
                      {allowedStatuses.map((st) => (
                        <option key={st} value={st}>{formatLabel(st)}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-12">
                    <label className="form-label fw-semibold">CRM Notes</label>
                    <textarea
                      className="form-control"
                      rows={3}
                      placeholder="e.g. Activated by CRM"
                      value={statusForm.crm_notes}
                      onChange={(e) =>
                        setStatusForm((p) => ({ ...p, crm_notes: e.target.value }))
                      }
                    />
                  </div>
                  <div className="col-12">
                    <button type="submit" className="btn btn-primary" disabled={actionSubmitting}>
                      {actionSubmitting ? "Updating..." : "Update Workflow Status"}
                    </button>
                  </div>
                </form>
              )}

              {detailTab === "payments" && (
                <div className="d-flex flex-column gap-4">
                  <form onSubmit={handleRecordPaymentSubmit} className="row g-3 border rounded p-3 bg-light">
                    <div className="col-12">
                      <h6 className="fw-bold mb-0">Record Manual / Verified Payment</h6>
                    </div>
                    <div className="col-md-4">
                      <label className="form-label fw-semibold">Amount (INR)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="1"
                        className="form-control"
                        value={paymentForm.amount}
                        onChange={(e) => setPaymentForm((p) => ({ ...p, amount: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label fw-semibold">Gateway / Method</label>
                      <select
                        className="form-select"
                        value={paymentForm.gateway}
                        onChange={(e) => setPaymentForm((p) => ({ ...p, gateway: e.target.value }))}
                      >
                        {OMCAF_CONTRIBUTION_METHODS.map((m) => (
                          <option key={m.value} value={m.value}>{m.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-4">
                      <label className="form-label fw-semibold">Payment Reference</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. TXN-2026-001"
                        value={paymentForm.payment_reference}
                        onChange={(e) =>
                          setPaymentForm((p) => ({ ...p, payment_reference: e.target.value }))
                        }
                        required
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label fw-semibold">Months Credited</label>
                      <input
                        type="number"
                        min="1"
                        max="24"
                        className="form-control"
                        value={paymentForm.months_credited}
                        onChange={(e) =>
                          setPaymentForm((p) => ({ ...p, months_credited: e.target.value }))
                        }
                        required
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label fw-semibold">Paid At</label>
                      <input
                        type="date"
                        className="form-control"
                        value={paymentForm.paid_at}
                        onChange={(e) => setPaymentForm((p) => ({ ...p, paid_at: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label fw-semibold">Notes</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Verified via bank statement"
                        value={paymentForm.notes}
                        onChange={(e) => setPaymentForm((p) => ({ ...p, notes: e.target.value }))}
                      />
                    </div>
                    <div className="col-12">
                      <button type="submit" className="btn btn-success btn-sm" disabled={actionSubmitting}>
                        {actionSubmitting ? "Recording..." : "Record Verified Payment"}
                      </button>
                    </div>
                  </form>

                  <div>
                    <h6 className="fw-bold mb-2">Payment History</h6>
                    <div className="table-responsive">
                      <table className="table table-sm table-bordered mb-0">
                        <thead className="table-light">
                          <tr>
                            <th>Date</th>
                            <th>Reference</th>
                            <th>Gateway</th>
                            <th>Amount</th>
                            <th>Months</th>
                            <th>Status</th>
                            <th>Notes</th>
                          </tr>
                        </thead>
                        <tbody>
                          {Array.isArray(detailData.payments) && detailData.payments.length > 0 ? (
                            detailData.payments.map((p, idx) => (
                              <tr key={p.id || idx}>
                                <td>{formatDate(p.paid_at || p.created_at)}</td>
                                <td>{p.payment_reference || "—"}</td>
                                <td>{formatLabel(p.gateway)}</td>
                                <td className="fw-semibold">INR {formatAmount(p.amount)}</td>
                                <td>{p.months_credited ?? 1}</td>
                                <td>{formatLabel(p.status || "verified")}</td>
                                <td>{p.notes || "—"}</td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={7} className="text-center text-muted py-3">
                                No payments recorded yet.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  {detailData.wp_raw_meta && (
                    <details className="border rounded p-2 bg-light">
                      <summary className="small fw-semibold" style={{ cursor: "pointer" }}>
                        WordPress Raw Meta
                      </summary>
                      <pre className="small mb-0 mt-2" style={{ maxHeight: "180px", overflow: "auto" }}>
                        {typeof detailData.wp_raw_meta === "string"
                          ? detailData.wp_raw_meta
                          : JSON.stringify(detailData.wp_raw_meta, null, 2)}
                      </pre>
                    </details>
                  )}
                </div>
              )}

              {detailTab === "logs" && (
                <div className="omcaf-activity-list">
                  {Array.isArray(detailData.activity_logs) && detailData.activity_logs.length > 0 ? (
                    detailData.activity_logs.map((log, idx) => (
                      <div key={log.id || idx} className="omcaf-activity-item">
                        <div className="fw-semibold">
                          {formatLabel(log.action || log.event || "Activity")}{" "}
                          <span className="text-muted fw-normal">
                            · {formatDate(log.created_at)}
                          </span>
                        </div>
                        {log.description && <div>{log.description}</div>}
                        {log.officer_name && (
                          <div className="small text-muted">By: {log.officer_name}</div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="text-center text-muted py-3">No activity logs found.</div>
                  )}
                  {detailData.wp_raw_meta && (
                    <details className="border rounded p-2 bg-light">
                      <summary className="small fw-semibold" style={{ cursor: "pointer" }}>
                        WordPress Raw Meta
                      </summary>
                      <pre className="small mb-0 mt-2" style={{ maxHeight: "180px", overflow: "auto" }}>
                        {typeof detailData.wp_raw_meta === "string"
                          ? detailData.wp_raw_meta
                          : JSON.stringify(detailData.wp_raw_meta, null, 2)}
                      </pre>
                    </details>
                  )}
                </div>
              )}
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetailOpen(false)} disabled={actionSubmitting}>
            Close
          </Button>
        </DialogActions>
      </Dialog>

      {/* Active Packages Modal */}
      <Dialog
        className="omcaf-dialog"
        open={packagesModalOpen}
        onClose={() => setPackagesModalOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>OMCAF Active Packages</DialogTitle>
        <DialogContent dividers>
          {packagesLoading ? (
            <div className="text-center py-4 text-muted">
              <i className="fa fa-spinner fa-spin me-2" /> Loading packages...
            </div>
          ) : packagesData.length === 0 ? (
            <div className="text-center py-4 text-muted">No active packages found.</div>
          ) : (
            <div className="table-responsive">
              <table className="table table-sm table-bordered mb-0">
                <thead className="table-light">
                  <tr>
                    <th>ID</th>
                    <th>Package Name</th>
                    <th>Monthly</th>
                    <th>Annual</th>
                    <th>Members</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {packagesData.map((pkg) => {
                    const dashPkg = (dashboard?.packages || []).find(
                      (dp) => String(dp.id) === String(pkg.id),
                    );
                    return (
                      <tr key={pkg.id}>
                        <td>{pkg.id}</td>
                        <td className="fw-semibold">{pkg.name || pkg.title}</td>
                        <td>{pkg.currency || "INR"} {formatAmount(pkg.monthly_amount ?? pkg.monthly_fee)}</td>
                        <td>{pkg.currency || "INR"} {formatAmount(pkg.annual_amount ?? pkg.annual_fee)}</td>
                        <td>{pkg.members_count ?? dashPkg?.members_count ?? 0}</td>
                        <td>{pkg.is_active === false ? "Inactive" : "Active"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPackagesModalOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* QR Token Verification Modal */}
      <Dialog
        className="omcaf-dialog"
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Verify Member QR Card</DialogTitle>
        <DialogContent dividers>
          <form onSubmit={handleQrVerify} className="d-flex gap-2 mb-3">
            <input
              type="text"
              className="form-control"
              placeholder="Paste QR token or verify URL..."
              value={qrTokenInput}
              onChange={(e) => setQrTokenInput(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={qrLoading}>
              {qrLoading ? "Checking..." : "Verify"}
            </button>
          </form>

          {qrResult && (
            qrResult.ok ? (
              <div className="alert alert-success mb-0">
                <div className="fw-bold mb-1">
                  <i className="fa fa-check-circle me-1" /> Valid OMCAF Membership Card
                </div>
                <pre className="mb-0 small" style={{ whiteSpace: "pre-wrap" }}>
                  {JSON.stringify(qrResult.payload, null, 2)}
                </pre>
              </div>
            ) : (
              <div className="alert alert-danger mb-0">
                <i className="fa fa-times-circle me-1" /> {qrResult.error}
              </div>
            )
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setQrModalOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* Create OMCAF Membership Modal (Steps 1, 2, 3) */}
      <Dialog
        className="omcaf-dialog"
        open={createOpen}
        onClose={() => !createSubmitting && setCreateOpen(false)}
        maxWidth="md"
        fullWidth
        scroll="paper"
        PaperProps={{
          component: "form",
          onSubmit: handleCreateSubmit,
          sx: { maxHeight: "90vh", borderRadius: "12px" },
        }}
      >
        <DialogTitle className="d-flex align-items-center justify-content-between py-2 px-3">
          <strong>Create OMCAF Membership</strong>
          <button
            type="button"
            className="btn-close"
            style={{ fontSize: "12px" }}
            onClick={() => !createSubmitting && setCreateOpen(false)}
            aria-label="Close"
          />
        </DialogTitle>
        <DialogContent ref={createDialogContentRef} dividers sx={{ px: 3, py: 2.5 }}>
            {createErrors.length > 0 && (
              <div className="alert alert-danger mb-3 py-2">
                <div className="fw-bold small mb-1">Please fix the following errors:</div>
                <ul className="mb-0 ps-3 small">
                  {createErrors.map((msg, idx) => (
                    <li key={idx}>{msg}</li>
                  ))}
                </ul>
              </div>
            )}
            {createdResult && (
              <div className="alert alert-success mb-3">
                <div className="fw-bold mb-1">
                  <i className="fa fa-check-circle me-1" /> Membership Created Successfully!
                </div>
                <div className="small">
                  <strong>App No:</strong> {createdResult.application_no || "—"} ·{" "}
                  <strong>Membership ID:</strong> {createdResult.membership_id || "—"} ·{" "}
                  <strong>Status:</strong> {formatLabel(createdResult.workflow_status || "active")} ·{" "}
                  <strong>Members:</strong> {createdResult.member_count ?? 1} ·{" "}
                  <strong>Contribution:</strong>{" "}
                  {createdResult.currency || "INR"}{" "}
                  {formatAmount(createdResult.contribution_amount ?? 0)} ·{" "}
                  <strong>Paid Months:</strong> {createdResult.consecutive_paid_months ?? 0}
                  {(createdResult.referred_by_name || createdResult.referred_by_staff_id) && (
                    <>
                      {" "}· <strong>Referred By:</strong>{" "}
                      {createdResult.referred_by_name || `Staff #${createdResult.referred_by_staff_id}`}{" "}
                      (Reward: INR {formatAmount(createdResult.referral_reward_amount ?? 50)})
                    </>
                  )}
                </div>
                <div className="d-flex flex-wrap gap-2 mt-2">
                  {createdResult.card_pdf_url && (
                    <a
                      href={createdResult.card_pdf_url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-sm btn-success"
                    >
                      <i className="fa fa-download me-1" /> Download Card PDF
                    </a>
                  )}
                  {createdResult.verify_url && (
                    <a
                      href={createdResult.verify_url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-sm btn-outline-dark"
                    >
                      <i className="fa fa-qrcode me-1" /> Open Verify URL
                    </a>
                  )}
                </div>
              </div>
            )}

            <div className="row g-3">
              {/* Step 1 & 2: Patient & Package */}
              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Select Patient (Auto-Fills Form)
                </label>
                <Autocomplete
                  size="small"
                  loading={activeUsersLoading}
                  options={activeUsersList}
                  value={selectedPatientOption}
                  onChange={handleSelectPatientForCreate}
                  onInputChange={(_e, val, reason) => {
                    if (reason === "input" || reason === "clear") {
                      setPatientSearchInput(val || "");
                    }
                  }}
                  filterOptions={(options) => options}
                  getOptionLabel={(opt) => {
                    if (!opt) return "";
                    const name = opt.full_name || opt.name || opt.patient_name || "User";
                    const id = opt.user_id ?? opt.id ?? opt._id ?? "";
                    const email = opt.email ? ` · ${opt.email}` : "";
                    return `${name} (#${id})${email}`;
                  }}
                  isOptionEqualToValue={(opt, val) =>
                    String(opt?.user_id ?? opt?.id ?? opt?._id) ===
                    String(val?.user_id ?? val?.id ?? val?._id)
                  }
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      placeholder="Search patient by name, email, or ID..."
                    />
                  )}
                />
                {prefillLoading && (
                  <small className="text-primary">
                    <i className="fa fa-spinner fa-spin me-1" /> Auto-filling patient details...
                  </small>
                )}
              </div>

              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  OMCAF Package <span className="text-danger">*</span>
                </label>
                <select
                  className="form-select"
                  style={{ height: "40px", fontSize: "13.5px" }}
                  value={createForm.package_id}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, package_id: e.target.value }))
                  }
                  required
                >
                  <option value="">Select Package</option>
                  {packagesList.map((pkg) => {
                    const mAmt =
                      pkg.monthly_amount ??
                      pkg.monthly_fee ??
                      pkg.monthly_contribution ??
                      pkg.monthly_price;
                    const aAmt =
                      pkg.annual_amount ??
                      pkg.annual_fee ??
                      pkg.annual_contribution ??
                      pkg.annual_price;
                    const hasAmounts = Number(mAmt) > 0 || Number(aAmt) > 0;
                    return (
                      <option key={pkg.id || pkg._id} value={pkg.id || pkg._id}>
                        {pkg.name || pkg.title}
                        {hasAmounts
                          ? ` — INR ${formatAmount(mAmt || 0)}/mo · ${formatAmount(aAmt || 0)}/yr`
                          : ""}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Personal Info (Auto-filled & Editable) */}
              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Full Name <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={createForm.full_name}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, full_name: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">
                  NID Number <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={createForm.nid_number}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, nid_number: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">
                  Date of Birth <span className="text-danger">*</span>
                </label>
                <input
                  type="date"
                  className="form-control form-control-sm"
                  max={todayYmd()}
                  value={createForm.date_of_birth}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, date_of_birth: e.target.value }))
                  }
                  required
                />
              </div>

              <div className="col-md-4">
                <label className="form-label fw-semibold">
                  Email <span className="text-danger">*</span>
                </label>
                <input
                  type="email"
                  className="form-control form-control-sm"
                  value={createForm.email}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, email: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">Code</label>
                <div className="country-code" style={{ position: "relative" }}>
                  <CountryCodeSelect
                    value={createForm.phone_country_code}
                    onChange={(code) =>
                      setCreateForm((p) => ({ ...p, phone_country_code: code }))
                    }
                  />
                </div>
              </div>
              <div className="col-md-5">
                <label className="form-label fw-semibold">
                  Phone Number <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={createForm.phone_number}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, phone_number: e.target.value }))
                  }
                  required
                />
              </div>

              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Residential Address <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={createForm.residential_address}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, residential_address: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">
                  Occupation / Student <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={createForm.occupation_student}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, occupation_student: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">Field of Work</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={createForm.field_of_work}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, field_of_work: e.target.value }))
                  }
                />
              </div>

              {/* Next of Kin */}
              <div className="col-md-4">
                <label className="form-label fw-semibold">
                  Next of Kin Name <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={createForm.next_of_kin_name}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, next_of_kin_name: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">NOK Code</label>
                <div className="country-code" style={{ position: "relative" }}>
                  <CountryCodeSelect
                    value={createForm.next_of_kin_country_code}
                    onChange={(code) =>
                      setCreateForm((p) => ({
                        ...p,
                        next_of_kin_country_code: code,
                      }))
                    }
                  />
                </div>
              </div>
              <div className="col-md-5">
                <label className="form-label fw-semibold">
                  Next of Kin Phone <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={createForm.next_of_kin_phone}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, next_of_kin_phone: e.target.value }))
                  }
                  required
                />
              </div>

              {/* Contribution & Payment */}
              <div className="col-md-3">
                <label className="form-label fw-semibold">Frequency</label>
                <select
                  className="form-select form-select-sm"
                  value={createForm.contribution_frequency}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, contribution_frequency: e.target.value }))
                  }
                >
                  {OMCAF_CONTRIBUTION_FREQUENCIES.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">Method</label>
                <select
                  className="form-select form-select-sm"
                  value={createForm.contribution_method}
                  onChange={(e) => {
                    const method = e.target.value;
                    setCreateForm((p) => ({
                      ...p,
                      contribution_method: method,
                      mark_paid: method === "cash" ? true : p.mark_paid,
                    }));
                  }}
                >
                  {OMCAF_CONTRIBUTION_METHODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">Bank Name</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={createForm.bank_name}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, bank_name: e.target.value }))
                  }
                />
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">Account Reference</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="e.g. CRM-CASH-001"
                  value={createForm.account_reference}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, account_reference: e.target.value }))
                  }
                />
              </div>

              {/* Family Members (Optional) */}
              <div className="col-12">
                {(() => {
                  const selectedPkg = packagesList.find(
                    (p) => String(p.id || p._id) === String(createForm.package_id),
                  );
                  const unitFee = Number(
                    createForm.contribution_frequency === "annual"
                      ? selectedPkg?.annual_amount ??
                          selectedPkg?.annual_fee ??
                          selectedPkg?.annual_contribution ??
                          selectedPkg?.annual_price ??
                          0
                      : selectedPkg?.monthly_amount ??
                          selectedPkg?.monthly_fee ??
                          selectedPkg?.monthly_contribution ??
                          selectedPkg?.monthly_price ??
                          0,
                  );
                  const validFmCount = (createForm.family_members || []).filter(
                    (fm) => String(fm?.name || "").trim(),
                  ).length;
                  const totalMembers = 1 + validFmCount;
                  const totalContribution = unitFee * totalMembers;
                  const currencyLabel =
                    selectedPkg?.currency_symbol || selectedPkg?.currency || "INR";

                  return (
                    <div className="border rounded-3 p-3 bg-light">
                      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                        <div>
                          <span className="fw-bold text-dark" style={{ fontSize: "13px" }}>
                            <i className="fa fa-users text-primary me-1" />
                            Family Members Registration (Optional)
                          </span>
                          <div className="small text-muted">
                            Total Members: <strong>{totalMembers}</strong> (1 Primary + {validFmCount} Family)
                            {unitFee > 0 && (
                              <>
                                {" "}
                                · Total Contribution:{" "}
                                <strong className="text-success">
                                  {currencyLabel} {formatAmount(totalContribution)}
                                </strong>{" "}
                                ({totalMembers} × {formatAmount(unitFee)})
                              </>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-outline-primary btn-sm"
                          onClick={() =>
                            setCreateForm((p) => ({
                              ...p,
                              family_members: [
                                ...(p.family_members || []),
                                { name: "", relation: "", dob: "", phone: "" },
                              ],
                            }))
                          }
                        >
                          <i className="fa fa-plus me-1" /> Add Family Member
                        </button>
                      </div>

                      {(createForm.family_members || []).length === 0 ? (
                        <div className="small text-muted">
                          No family members added (single member application). Click{" "}
                          <strong>+ Add Family Member</strong> to include spouse, children, or parents.
                        </div>
                      ) : (
                        <div className="d-flex flex-column gap-2">
                          {(createForm.family_members || []).map((fm, idx) => (
                            <div
                              key={idx}
                              className="row g-2 align-items-end bg-white p-2 rounded border m-0"
                            >
                              {activeUsersList.length > 0 && (
                                <div className="col-12">
                                  <label className="form-label small text-muted mb-1">
                                    Family Member #{idx + 1} — Quick-Fill from Existing Patient (Optional)
                                  </label>
                                  <select
                                    className="form-select form-select-sm"
                                    value=""
                                    onChange={(e) => {
                                      const pickedId = e.target.value;
                                      const u = activeUsersList.find(
                                        (x) =>
                                          String(x.user_id ?? x.id ?? x._id) ===
                                          String(pickedId),
                                      );
                                      if (!u) return;
                                      const uPhone = [
                                        u.phone_country_code || u.phoneCode || "",
                                        u.phone_number || u.phone || "",
                                      ]
                                        .filter(Boolean)
                                        .join("");
                                      setCreateForm((p) => ({
                                        ...p,
                                        family_members: p.family_members.map((row, i) =>
                                          i === idx
                                            ? {
                                                ...row,
                                                name:
                                                  u.full_name ||
                                                  u.name ||
                                                  u.patient_name ||
                                                  row.name,
                                                dob:
                                                  (u.date_of_birth || u.dob || "").slice(
                                                    0,
                                                    10,
                                                  ) || row.dob,
                                                phone: uPhone || row.phone,
                                              }
                                            : row,
                                        ),
                                      }));
                                    }}
                                  >
                                    <option value="">
                                      -- Select existing patient to auto-fill, or enter manually below --
                                    </option>
                                    {activeUsersList.map((u) => {
                                      const uid = u.user_id ?? u.id ?? u._id;
                                      const uName =
                                        u.full_name || u.name || u.patient_name || "User";
                                      return (
                                        <option key={uid} value={uid}>
                                          {uName} (#{uid}) {u.phone || u.phone_number || ""}
                                        </option>
                                      );
                                    })}
                                  </select>
                                </div>
                              )}
                              <div className="col-md-4 col-sm-6">
                                <label className="form-label small fw-semibold mb-1">
                                  Full Name *
                                </label>
                                <input
                                  type="text"
                                  className="form-control form-control-sm"
                                  placeholder="e.g. Priya Sharma"
                                  value={fm.name}
                                  onChange={(e) =>
                                    setCreateForm((p) => ({
                                      ...p,
                                      family_members: p.family_members.map((row, i) =>
                                        i === idx ? { ...row, name: e.target.value } : row,
                                      ),
                                    }))
                                  }
                                />
                              </div>
                              <div className="col-md-3 col-sm-6">
                                <label className="form-label small fw-semibold mb-1">
                                  Relation
                                </label>
                                <select
                                  className="form-select form-select-sm"
                                  value={fm.relation}
                                  onChange={(e) =>
                                    setCreateForm((p) => ({
                                      ...p,
                                      family_members: p.family_members.map((row, i) =>
                                        i === idx ? { ...row, relation: e.target.value } : row,
                                      ),
                                    }))
                                  }
                                >
                                  <option value="">Select Relation</option>
                                  <option value="Spouse">Spouse</option>
                                  <option value="Wife">Wife</option>
                                  <option value="Husband">Husband</option>
                                  <option value="Son">Son</option>
                                  <option value="Daughter">Daughter</option>
                                  <option value="Child">Child</option>
                                  <option value="Father">Father</option>
                                  <option value="Mother">Mother</option>
                                  <option value="Brother">Brother</option>
                                  <option value="Sister">Sister</option>
                                  <option value="Other">Other</option>
                                </select>
                              </div>
                              <div className="col-md-2 col-sm-5">
                                <label className="form-label small fw-semibold mb-1">
                                  DOB
                                </label>
                                <input
                                  type="date"
                                  className="form-control form-control-sm"
                                  value={fm.dob}
                                  onChange={(e) =>
                                    setCreateForm((p) => ({
                                      ...p,
                                      family_members: p.family_members.map((row, i) =>
                                        i === idx ? { ...row, dob: e.target.value } : row,
                                      ),
                                    }))
                                  }
                                />
                              </div>
                              <div className="col-md-2 col-sm-5">
                                <label className="form-label small fw-semibold mb-1">
                                  Phone
                                </label>
                                <input
                                  type="text"
                                  className="form-control form-control-sm"
                                  placeholder="+23051234567"
                                  value={fm.phone}
                                  onChange={(e) =>
                                    setCreateForm((p) => ({
                                      ...p,
                                      family_members: p.family_members.map((row, i) =>
                                        i === idx ? { ...row, phone: e.target.value } : row,
                                      ),
                                    }))
                                  }
                                />
                              </div>
                              <div className="col-md-1 col-sm-2 text-end">
                                <button
                                  type="button"
                                  className="btn btn-outline-danger btn-sm"
                                  title="Remove family member"
                                  onClick={() =>
                                    setCreateForm((p) => ({
                                      ...p,
                                      family_members: p.family_members.filter(
                                        (_, i) => i !== idx,
                                      ),
                                    }))
                                  }
                                >
                                  <i className="fa fa-trash" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Optional Document Uploads */}
              <div className="col-md-4">
                <label className="form-label fw-semibold">NID Document (Optional)</label>
                <input
                  type="file"
                  className="form-control form-control-sm"
                  onChange={(e) =>
                    setCreateFiles((f) => ({
                      ...f,
                      nid_document: e.target.files?.[0] || null,
                    }))
                  }
                />
              </div>
              <div className="col-md-4">
                <label className="form-label fw-semibold">Member Photo (Optional)</label>
                <input
                  type="file"
                  accept="image/*"
                  className="form-control form-control-sm"
                  onChange={(e) =>
                    setCreateFiles((f) => ({
                      ...f,
                      member_photo: e.target.files?.[0] || null,
                    }))
                  }
                />
              </div>
              <div className="col-md-4">
                <label className="form-label fw-semibold">Standing Order Doc (Optional)</label>
                <input
                  type="file"
                  className="form-control form-control-sm"
                  onChange={(e) =>
                    setCreateFiles((f) => ({
                      ...f,
                      standing_order_document: e.target.files?.[0] || null,
                    }))
                  }
                />
              </div>

              {/* Staff Referral (Optional — Rs 50 / Member) */}
              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Referred By Staff (Optional)
                </label>
                <select
                  className="form-select form-select-sm"
                  value={createForm.referred_by_staff_id}
                  onChange={(e) => {
                    const sid = e.target.value;
                    const matched = staffOptions.find(
                      (s) => String(s.id ?? s.user_id ?? s.userId ?? s._id) === String(sid),
                    );
                    const sname = matched
                      ? matched.name || matched.full_name || matched.fullname || matched.username || ""
                      : "";
                    setCreateForm((p) => ({
                      ...p,
                      referred_by_staff_id: sid,
                      referred_by_name: sid ? sname || p.referred_by_name : "",
                    }));
                  }}
                >
                  <option value="">None / Direct</option>
                  {staffOptions.map((st, idx) => {
                    const sid = st.id ?? st.user_id ?? st.userId ?? st._id;
                    const sname =
                      st.name || st.full_name || st.fullname || st.username || `Staff #${sid}`;
                    if (!sid) return null;
                    return (
                      <option key={`${sid}-${idx}`} value={sid}>
                        {sname} (#{sid})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Referred By Name (Optional)
                </label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Auto-resolved if Staff ID selected"
                  value={createForm.referred_by_name}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, referred_by_name: e.target.value }))
                  }
                />
              </div>

              {/* Officer & Notes */}
              <div className="col-md-4">
                <label className="form-label fw-semibold">Officer Name</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={createForm.officer_name}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, officer_name: e.target.value }))
                  }
                />
              </div>
              <div className="col-md-8">
                <label className="form-label fw-semibold">CRM Notes</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Created from CRM patient list"
                  value={createForm.crm_notes}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, crm_notes: e.target.value }))
                  }
                />
              </div>

              <div className="col-12 d-flex flex-wrap gap-4 pt-1">
                <div className="form-check">
                  <input
                    id="omcaf-mark-paid"
                    type="checkbox"
                    className="form-check-input"
                    checked={Boolean(createForm.mark_paid)}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, mark_paid: e.target.checked }))
                    }
                  />
                  <label htmlFor="omcaf-mark-paid" className="form-check-label fw-semibold">
                    Mark First Payment Paid (Unlocks Month-1 Eligibility)
                  </label>
                </div>
                <div className="form-check">
                  <input
                    id="omcaf-auto-approve"
                    type="checkbox"
                    className="form-check-input"
                    checked={Boolean(createForm.auto_approve)}
                    onChange={(e) =>
                      setCreateForm((p) => ({ ...p, auto_approve: e.target.checked }))
                    }
                  />
                  <label htmlFor="omcaf-auto-approve" className="form-check-label fw-semibold">
                    Auto Approve (Verify KYC + Generate Card PDF & QR Immediately)
                  </label>
                </div>
              </div>
            </div>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 1.5 }}>
            <Button onClick={() => setCreateOpen(false)} disabled={createSubmitting}>
              Close
            </Button>
            <button
              type="submit"
              className="btn btn-success btn-sm px-3"
              disabled={createSubmitting}
            >
              {createSubmitting ? (
                <>
                  <i className="fa fa-spinner fa-spin me-1" /> Creating...
                </>
              ) : (
                <>
                  <i className="fa fa-check me-1" /> Create OMCAF Membership
                </>
              )}
            </button>
          </DialogActions>
      </Dialog>

      <MemberBenefitsModal
        open={benefitsModal.open}
        onClose={() => setBenefitsModal({ open: false, identifier: null, member: null })}
        identifier={benefitsModal.identifier}
        memberPreview={benefitsModal.member}
        api={omcafBenefitsApi}
        onUpdated={refreshAll}
      />
        </div>
      </div>
    </div>
  );
}
