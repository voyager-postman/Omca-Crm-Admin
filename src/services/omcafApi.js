import axios from "axios";
import { AdminBaseUrl } from "../Basurl/Baseurl";

const OMCAF_BASE = `${(AdminBaseUrl || "https://omcacrm.com/omca/api/crm/").replace(/\/+$/, "")}/omcaf`;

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
