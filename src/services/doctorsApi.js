import axios from "axios";
import { AdminBaseUrl } from "../Basurl/Baseurl";

const CRM_BASE = (AdminBaseUrl || "https://omcacrm.com/omca/api/crm/").replace(
  /\/+$/,
  "",
);
const DOCTORS_BASE = `${CRM_BASE}/doctors`;

const getAuthHeaders = () => {
  const token =
    localStorage.getItem("token") || sessionStorage.getItem("token") || "";
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    ...(token
      ? {
          Authorization: token.startsWith("Bearer ")
            ? token
            : `Bearer ${token}`,
        }
      : {}),
  };
};

const cleanParams = (params = {}) => {
  const cleaned = {};
  Object.entries(params).forEach(([key, val]) => {
    if (val === undefined || val === null || val === "") return;
    if (val === "all" && key !== "status") return;
    cleaned[key] = val;
  });
  return cleaned;
};

/**
 * 1. Doctors List
 * GET /api/crm/doctors
 */
export const fetchCrmDoctors = async (params = {}) => {
  const res = await axios.get(DOCTORS_BASE, {
    params: cleanParams(params),
    headers: getAuthHeaders(),
  });
  return res.data;
};

/**
 * 2. Doctor Detail
 * GET /api/crm/doctors/{id}
 */
export const fetchCrmDoctorDetail = async (id) => {
  if (!id) throw new Error("Doctor ID is required");
  const res = await axios.get(`${DOCTORS_BASE}/${encodeURIComponent(id)}`, {
    headers: getAuthHeaders(),
  });
  return res.data;
};

/**
 * 3. Approve Doctor (Pending status 0 -> Active status 1)
 * POST /api/crm/doctors/{id}/approve
 */
export const approveCrmDoctor = async (id) => {
  if (!id) throw new Error("Doctor ID is required");
  const res = await axios.post(
    `${DOCTORS_BASE}/${encodeURIComponent(id)}/approve`,
    {},
    { headers: getAuthHeaders() },
  );
  return res.data;
};

/**
 * 4. Update / Toggle Doctor Status
 * POST /api/crm/doctors/{id}/status
 * Pass status (0, 1, 3) or omit status to toggle (0 -> 1, 1 -> 3, 3 -> 1)
 */
export const updateCrmDoctorStatus = async (id, status) => {
  if (!id) throw new Error("Doctor ID is required");
  const payload =
    status !== undefined && status !== null && status !== "" ? { status } : {};
  const res = await axios.post(
    `${DOCTORS_BASE}/${encodeURIComponent(id)}/status`,
    payload,
    { headers: getAuthHeaders() },
  );
  return res.data;
};
