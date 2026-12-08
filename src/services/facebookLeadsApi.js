import axios from "axios";
import { AdminBaseUrl } from "../Basurl/Baseurl";

const CRM_BASE = (AdminBaseUrl || "https://omcacrm.com/omca/api/crm/").replace(/\/+$/, "");

const getHeaders = () => {
  const token = localStorage.getItem("token") || sessionStorage.getItem("token") || "";
  return {
    "Content-Type": "application/json",
    Accept: "application/json",
    ...(token ? { Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}` } : {}),
  };
};

export const FACEBOOK_ALLOWED_STATUSES = [
  "Pending",
  "Follow-up",
  "Connected",
  "Not Connected",
  "Close",
  "Donation",
];

// 1. GET /api/crm/facebook/leads
export const fetchFacebookLeads = async (params = {}) => {
  const cleanParams = {};
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      cleanParams[k] = v;
    }
  });
  const res = await axios.get(`${CRM_BASE}/facebook/leads`, {
    params: cleanParams,
    headers: getHeaders(),
  });
  return res.data;
};

// 2. GET /api/crm/facebook/leads/statuses
export const fetchFacebookLeadStatuses = async () => {
  const res = await axios.get(`${CRM_BASE}/facebook/leads/statuses`, {
    headers: getHeaders(),
  });
  return res.data;
};

// 3. GET /api/crm/facebook/leads/{id}
export const fetchFacebookLeadById = async (id) => {
  const res = await axios.get(`${CRM_BASE}/facebook/leads/${encodeURIComponent(id)}`, {
    headers: getHeaders(),
  });
  return res.data;
};

// 4. POST /api/crm/facebook/leads/{id}/status
export const updateFacebookLeadStatus = async (id, { status, notes = "" }) => {
  const res = await axios.post(
    `${CRM_BASE}/facebook/leads/${encodeURIComponent(id)}/status`,
    { id, status, notes, status_notes: notes },
    { headers: getHeaders() }
  );
  return res.data;
};

// 5. POST /api/crm/facebook/leads/{id}/update
export const updateFacebookLeadDetails = async (id, payload = {}) => {
  const res = await axios.post(
    `${CRM_BASE}/facebook/leads/${encodeURIComponent(id)}/update`,
    { id, ...payload },
    { headers: getHeaders() }
  );
  return res.data;
};

// 6. POST /api/crm/facebook/leads/sync
export const syncFacebookLeads = async (limit = 100) => {
  const res = await axios.post(
    `${CRM_BASE}/facebook/leads/sync`,
    { limit },
    { headers: getHeaders() }
  );
  return res.data;
};
