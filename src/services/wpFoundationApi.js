import axios from "axios";
import { AdminBaseUrl } from "../Basurl/Baseurl";

const CRM_BASE = (AdminBaseUrl || "https://omcacrm.com/omca/api/crm/").replace(/\/+$/, "");
const WP_FOUNDATION_BASE = `${CRM_BASE}/wp-foundation`;

const getAuthHeaders = () => {
  const token = localStorage.getItem("token");
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

const cleanParams = (params = {}) => {
  const cleaned = {};
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== "" && val !== "all") {
      cleaned[key] = val;
    } else if (
      (key === "workflow_status" ||
        key === "wp_status" ||
        key === "contribution_frequency") &&
      val === "all"
    ) {
      cleaned[key] = "all";
    }
  });
  return cleaned;
};

/** 1. Sync Orders from WordPress DB — POST /api/crm/wp-foundation/sync */
export const syncWpFoundationOrders = async (limit = 500) => {
  const res = await axios.post(
    `${WP_FOUNDATION_BASE}/sync`,
    { limit },
    { headers: getAuthHeaders() },
  );
  return res.data;
};

/** 2. Dashboard Stats — GET /api/crm/wp-foundation/dashboard */
export const fetchWpFoundationDashboard = async () => {
  const res = await axios.get(`${WP_FOUNDATION_BASE}/dashboard`, {
    headers: getAuthHeaders(),
  });
  return res.data;
};

/** 3. List Orders — GET /api/crm/wp-foundation/list */
export const fetchWpFoundationList = async (params = {}) => {
  const res = await axios.get(`${WP_FOUNDATION_BASE}/list`, {
    params: cleanParams(params),
    headers: getAuthHeaders(),
  });
  return res.data;
};

/** 4. Single Order Detail — GET /api/crm/wp-foundation/{identifier} */
export const fetchWpFoundationDetail = async (identifier) => {
  if (!identifier) throw new Error("Order identifier is required");
  const res = await axios.get(
    `${WP_FOUNDATION_BASE}/${encodeURIComponent(identifier)}`,
    { headers: getAuthHeaders() },
  );
  return res.data;
};

/** 5. Update Order Status & Notes — POST /api/crm/wp-foundation/{identifier}/status */
export const updateWpFoundationStatus = async (identifier, payload) => {
  if (!identifier) throw new Error("Order identifier is required");
  const res = await axios.post(
    `${WP_FOUNDATION_BASE}/${encodeURIComponent(identifier)}/status`,
    payload,
    { headers: getAuthHeaders() },
  );
  return res.data;
};

/** 6. Allowed Statuses — GET /api/crm/wp-foundation/statuses */
export const fetchWpFoundationStatuses = async () => {
  const res = await axios.get(`${WP_FOUNDATION_BASE}/statuses`, {
    headers: getAuthHeaders(),
  });
  return res.data;
};

/** 7. Get Member Package Benefits Matrix — GET /api/crm/wp-foundation/{identifier}/benefits */
export const fetchWpFoundationBenefits = async (identifier) => {
  if (!identifier) throw new Error("Order identifier is required");
  const res = await axios.get(
    `${WP_FOUNDATION_BASE}/${encodeURIComponent(identifier)}/benefits`,
    { headers: getAuthHeaders() },
  );
  return res.data;
};

/** 8. Record Benefit Usage / Claim / Override — POST /api/crm/wp-foundation/{identifier}/benefits/usage */
export const recordWpFoundationBenefitUsage = async (identifier, payload) => {
  if (!identifier) throw new Error("Order identifier is required");
  const res = await axios.post(
    `${WP_FOUNDATION_BASE}/${encodeURIComponent(identifier)}/benefits/usage`,
    payload,
    { headers: getAuthHeaders() },
  );
  return res.data;
};

/** 9. Update Benefit Usage Entry — PUT /api/crm/wp-foundation/{identifier}/benefits/usage/{usageId} */
export const updateWpFoundationBenefitUsage = async (identifier, usageId, payload) => {
  if (!identifier || !usageId) throw new Error("Identifier and usageId are required");
  const res = await axios.put(
    `${WP_FOUNDATION_BASE}/${encodeURIComponent(identifier)}/benefits/usage/${encodeURIComponent(usageId)}`,
    payload,
    { headers: getAuthHeaders() },
  );
  return res.data;
};

/** 10. Delete Benefit Usage Entry — DELETE /api/crm/wp-foundation/{identifier}/benefits/usage/{usageId} */
export const deleteWpFoundationBenefitUsage = async (identifier, usageId, handledBy) => {
  if (!identifier || !usageId) throw new Error("Identifier and usageId are required");
  const res = await axios.delete(
    `${WP_FOUNDATION_BASE}/${encodeURIComponent(identifier)}/benefits/usage/${encodeURIComponent(usageId)}`,
    {
      headers: getAuthHeaders(),
      data: handledBy ? { handled_by: handledBy } : undefined,
      params: handledBy ? { handled_by: handledBy } : undefined,
    },
  );
  return res.data;
};
