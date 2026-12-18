import axios from "axios";
import { AdminBaseUrl, baseurl } from "../Basurl/Baseurl";

const CRM_BASE = (AdminBaseUrl || "https://omcacrm.com/omca/api/crm/").replace(/\/+$/, "");
const OMCAF_BASE = `${CRM_BASE}/omcaf`;

const getAuthHeaders = () => {
  const token = localStorage.getItem("token");
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export const OMCAF_WORKFLOW_STATUSES = [
  "new_application",
  "pending_verification",
  "kyc_verified",
  "pending_payment",
  "payment_confirmed",
  "foundation_approval",
  "active",
  "rejected",
  "suspended",
  "expired",
  "pending_renewal",
  "overdue",
];

export const OMCAF_CONTRIBUTION_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "mips", label: "MIPS" },
  { value: "online_recurring", label: "Online Recurring" },
  { value: "pay_later", label: "Pay Later" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "standing_order", label: "Standing Order" },
  { value: "juice_sbm_tag", label: "Juice / SBM Tag" },
  { value: "other", label: "Other" },
];

export const OMCAF_CONTRIBUTION_FREQUENCIES = [
  { value: "monthly", label: "Monthly" },
  { value: "annual", label: "Annual" },
];

export const OMCAF_KYC_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "yes", label: "Verified (Yes)" },
  { value: "no", label: "Rejected (No)" },
];

export const OMCAF_SOURCE_OPTIONS = [
  { value: "all", label: "All Sources" },
  { value: "omcaf_form", label: "OMCAF Membership Form" },
  { value: "wp_foundation", label: "WP Foundation Checkout" },
];

const cleanParams = (params = {}) => {
  const cleaned = {};
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== "" && val !== "all") {
      cleaned[key] = val;
    } else if ((key === "workflow_status" || key === "package_id") && val === "all") {
      cleaned[key] = "all";
    }
  });
  return cleaned;
};

/** 0. Sync WordPress Foundation Checkout Orders — POST /api/crm/omcaf/sync-wp */
export const syncOmcafWpOrders = async (limit = 500) => {
  const res = await axios.post(
    `${OMCAF_BASE}/sync-wp`,
    { limit },
    { headers: getAuthHeaders() },
  );
  return res.data;
};

/** 1. Dashboard Stats — GET /api/crm/omcaf/dashboard */
export const fetchOmcafDashboard = async () => {
  const res = await axios.get(`${OMCAF_BASE}/dashboard`, {
    headers: getAuthHeaders(),
  });
  return res.data;
};

/** 2. List Applications / Members — GET /api/crm/omcaf/applications */
export const fetchOmcafApplications = async (params = {}) => {
  const res = await axios.get(`${OMCAF_BASE}/applications`, {
    params: cleanParams(params),
    headers: getAuthHeaders(),
  });
  return res.data;
};

/** 3. Single Application / Member Full Details — GET /api/crm/omcaf/applications/{identifier} */
export const fetchOmcafApplicationDetail = async (identifier) => {
  if (!identifier) throw new Error("Member identifier is required");
  const res = await axios.get(
    `${OMCAF_BASE}/applications/${encodeURIComponent(identifier)}`,
    { headers: getAuthHeaders() },
  );
  return res.data;
};

/** 4. Verify KYC — POST /api/crm/omcaf/applications/{identifier}/verify-kyc */
export const verifyOmcafKyc = async (identifier, payload) => {
  if (!identifier) throw new Error("Member identifier is required");
  const res = await axios.post(
    `${OMCAF_BASE}/applications/${encodeURIComponent(identifier)}/verify-kyc`,
    payload,
    { headers: getAuthHeaders() },
  );
  return res.data;
};

/** 5. Foundation Approval / Rejection — POST /api/crm/omcaf/applications/{identifier}/approve */
export const approveOmcafApplication = async (identifier, payload) => {
  if (!identifier) throw new Error("Member identifier is required");
  const res = await axios.post(
    `${OMCAF_BASE}/applications/${encodeURIComponent(identifier)}/approve`,
    payload,
    { headers: getAuthHeaders() },
  );
  return res.data;
};

/** 6. Update Workflow Status — POST /api/crm/omcaf/applications/{identifier}/update-status */
export const updateOmcafWorkflowStatus = async (identifier, payload) => {
  if (!identifier) throw new Error("Member identifier is required");
  const res = await axios.post(
    `${OMCAF_BASE}/applications/${encodeURIComponent(identifier)}/update-status`,
    payload,
    { headers: getAuthHeaders() },
  );
  return res.data;
};

/** 7. Record Manual / Verified Payment — POST /api/crm/omcaf/applications/{identifier}/payments */
export const recordOmcafPayment = async (identifier, payload) => {
  if (!identifier) throw new Error("Member identifier is required");
  const res = await axios.post(
    `${OMCAF_BASE}/applications/${encodeURIComponent(identifier)}/payments`,
    payload,
    { headers: getAuthHeaders() },
  );
  return res.data;
};

/** 8A. List Active Packages — GET /api/crm/omcaf/packages */
export const fetchOmcafPackages = async () => {
  const res = await axios.get(`${OMCAF_BASE}/packages`, {
    headers: getAuthHeaders(),
  });
  return res.data;
};

/** 8B. Verify Member QR Token — GET /api/crm/omcaf/verify/{token} */
export const verifyOmcafQrToken = async (token) => {
  if (!token) throw new Error("QR token is required");
  const res = await axios.get(
    `${OMCAF_BASE}/verify/${encodeURIComponent(token)}`,
    { headers: getAuthHeaders() },
  );
  return res.data;
};

/** Step 1: Patient List — GET /api/crm/active-users */
export const fetchOmcafActiveUsers = async (params = {}) => {
  const res = await axios.get(`${CRM_BASE}/active-users`, {
    params,
    headers: getAuthHeaders(),
  });
  return res.data;
};

/** Step 2: Patient Auto-Fill Data — GET /api/crm/omcaf/patient-prefill/{user_id} */
export const fetchOmcafPatientPrefill = async (userId) => {
  if (!userId) throw new Error("User ID is required");
  const res = await axios.get(
    `${OMCAF_BASE}/patient-prefill/${encodeURIComponent(userId)}`,
    { headers: getAuthHeaders() },
  );
  return res.data;
};

/** 4. Staff Referral Campaign Report (Rs 50 / Member) — GET /api/crm/omcaf/staff-referrals */
export const fetchOmcafStaffReferrals = async (params = {}) => {
  const res = await axios.get(`${OMCAF_BASE}/staff-referrals`, {
    params: cleanParams(params),
    headers: getAuthHeaders(),
  });
  return res.data;
};

/** Helper: Fetch CRM Staff list for Staff Referral selector */
export const fetchOmcafStaffOptions = async () => {
  const token = localStorage.getItem("token");
  const res = await axios.get(`${baseurl}get_all_user_staffs`, {
    params: { page: 1, limit: 200 },
    headers: {
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  return res.data;
};

/** Step 3: Create OMCAF Membership — POST /api/crm/omcaf/applications/create */
export const createOmcafApplication = async (payload = {}, files = {}) => {
  const hasFiles = Boolean(
    files?.nid_document || files?.member_photo || files?.standing_order_document,
  );

  if (hasFiles) {
    const fd = new FormData();
    Object.entries(payload).forEach(([key, val]) => {
      if (val === undefined || val === null) return;
      if (typeof val === "boolean") {
        fd.append(key, val ? "1" : "0");
      } else {
        fd.append(key, String(val));
      }
    });
    if (files.nid_document) fd.append("nid_document", files.nid_document);
    if (files.member_photo) fd.append("member_photo", files.member_photo);
    if (files.standing_order_document) {
      fd.append("standing_order_document", files.standing_order_document);
    }

    const token = localStorage.getItem("token");
    const res = await axios.post(`${OMCAF_BASE}/applications/create`, fd, {
      headers: {
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    return res.data;
  }

  const res = await axios.post(`${OMCAF_BASE}/applications/create`, payload, {
    headers: getAuthHeaders(),
  });
  return res.data;
};
