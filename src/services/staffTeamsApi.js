import axios from "axios";
import { baseurl } from "../Basurl/Baseurl";

const getAuthHeaders = () => {
  const token = localStorage.getItem("token") || sessionStorage.getItem("token") || "";
  return {
    Authorization: token ? (token.startsWith("Bearer ") ? token : `Bearer ${token}`) : "",
    "Content-Type": "application/json",
  };
};

const postWithFallback = async (urls, payload) => {
  const headers = getAuthHeaders();
  let lastError;
  for (const url of urls) {
    try {
      const response = await axios.post(url, payload, { headers });
      return response.data;
    } catch (err) {
      lastError = err;
      if (err?.response?.status !== 404) {
        throw err;
      }
    }
  }
  throw lastError || new Error("Request failed");
};

export const getAssignedTeamsList = (entity) => {
  if (!entity) return [];
  const rawList =
    entity.assignedTeams ||
    entity.assigned_teams ||
    entity.raw?.assignedTeams ||
    entity.raw?.assigned_teams ||
    [];
  return Array.isArray(rawList) ? rawList.filter(Boolean) : [];
};

/**
 * 1.1 Create Staff Team
 * POST /api/staff-teams
 */
export const createStaffTeam = async (payload) => {
  const response = await axios.post(`${baseurl}staff-teams`, payload, {
    headers: getAuthHeaders(),
  });
  return response.data;
};

/**
 * 1.2 List Staff Teams
 * GET /api/staff-teams
 */
export const fetchStaffTeams = async (params = {}) => {
  const cleanParams = {};
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      cleanParams[key] = val;
    }
  });
  const response = await axios.get(`${baseurl}staff-teams`, {
    params: cleanParams,
    headers: getAuthHeaders(),
  });
  return response.data;
};

/**
 * 1.2b My Staff Teams (for logged-in staff member)
 * GET /api/my-staff-teams
 */
export const fetchMyStaffTeams = async () => {
  const response = await axios.get(`${baseurl}my-staff-teams`, {
    headers: getAuthHeaders(),
  });
  return response.data;
};

/**
 * 1.3 Get Single Staff Team
 * GET /api/staff-teams/:teamId
 */
export const fetchStaffTeamById = async (teamId) => {
  const response = await axios.get(
    `${baseurl}staff-teams/${encodeURIComponent(teamId)}`,
    { headers: getAuthHeaders() },
  );
  return response.data;
};

/**
 * 1.4 Update Staff Team
 * PUT /api/staff-teams/:teamId
 */
export const updateStaffTeam = async (teamId, payload) => {
  const response = await axios.put(
    `${baseurl}staff-teams/${encodeURIComponent(teamId)}`,
    payload,
    { headers: getAuthHeaders() },
  );
  return response.data;
};

/**
 * 1.5 Delete Staff Team (Soft Delete)
 * DELETE /api/staff-teams/:teamId
 */
export const deleteStaffTeam = async (teamId) => {
  const response = await axios.delete(
    `${baseurl}staff-teams/${encodeURIComponent(teamId)}`,
    { headers: getAuthHeaders() },
  );
  return response.data;
};

/**
 * 2.1 Assign Team(s) to Enquiry
 * POST /api/assign_enquiry_team/:enquiryId
 */
export const assignEnquiryTeam = async (enquiryId, { teamId, teamIds, notes = "" } = {}) => {
  const encodedId = encodeURIComponent(enquiryId);
  const payload = {
    ...(Array.isArray(teamIds) && teamIds.length > 0 ? { teamIds } : {}),
    ...(teamId ? { teamId } : {}),
    ...(notes ? { notes } : {}),
  };
  return postWithFallback(
    [
      `${baseurl}assign_enquiry_team/${encodedId}`,
      `${baseurl}user/assign_enquiry_team/${encodedId}`,
    ],
    payload,
  );
};

/**
 * 2.2 Unassign Team from Enquiry
 * POST /api/unassign_enquiry_team/:enquiryId
 */
export const unassignEnquiryTeam = async (enquiryId, teamId) => {
  const encodedId = encodeURIComponent(enquiryId);
  return postWithFallback(
    [
      `${baseurl}unassign_enquiry_team/${encodedId}`,
      `${baseurl}user/unassign_enquiry_team/${encodedId}`,
    ],
    { teamId },
  );
};

/**
 * 2.3 Assign Team(s) to Patient
 * POST /api/assign_patient_team/:patientId
 */
export const assignPatientTeam = async (patientId, { teamId, teamIds, notes = "" } = {}) => {
  const encodedId = encodeURIComponent(patientId);
  const payload = {
    ...(Array.isArray(teamIds) && teamIds.length > 0 ? { teamIds } : {}),
    ...(teamId ? { teamId } : {}),
    ...(notes ? { notes } : {}),
  };
  return postWithFallback(
    [
      `${baseurl}assign_patient_team/${encodedId}`,
      `${baseurl}user/assign_patient_team/${encodedId}`,
    ],
    payload,
  );
};

/**
 * 2.4 Unassign Team from Patient
 * POST /api/unassign_patient_team/:patientId
 */
export const unassignPatientTeam = async (patientId, teamId) => {
  const encodedId = encodeURIComponent(patientId);
  return postWithFallback(
    [
      `${baseurl}unassign_patient_team/${encodedId}`,
      `${baseurl}user/unassign_patient_team/${encodedId}`,
    ],
    { teamId },
  );
};

/**
 * 3.1 All Teams Performance Overview
 * GET /api/crm/dashboard/team-performance
 */
export const fetchTeamPerformanceOverview = async (params = {}) => {
  const cleanParams = {};
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      cleanParams[key] = val;
    }
  });
  const response = await axios.get(`${baseurl}crm/dashboard/team-performance`, {
    params: cleanParams,
    headers: getAuthHeaders(),
  });
  return response.data;
};

/**
 * 3.2 Single Team Performance Drill-Down
 * GET /api/crm/dashboard/team-performance/:teamId
 */
export const fetchTeamPerformanceDetail = async (teamId, params = {}) => {
  const cleanParams = {};
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      cleanParams[key] = val;
    }
  });
  const response = await axios.get(
    `${baseurl}crm/dashboard/team-performance/${encodeURIComponent(teamId)}`,
    {
      params: cleanParams,
      headers: getAuthHeaders(),
    },
  );
  return response.data;
};
