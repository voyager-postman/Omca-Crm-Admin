import axios from "axios";
import { baseurl } from "../Basurl/Baseurl";

const crmBase = `${baseurl}crm/`;

const authHeaders = () => ({
  Authorization: `Bearer ${localStorage.getItem("token")}`,
  "Content-Type": "application/json",
});

/**
 * GET /api/crm/daily-report-settings
 * Load current settings & last-run history
 */
export const fetchDailyReportSettings = async () => {
  const response = await axios.get(`${crmBase}daily-report-settings`, {
    headers: authHeaders(),
  });
  return response.data;
};

/**
 * GET /api/crm/daily-report-settings/staff?search=&role=
 * Load selectable staff/admins with hasEmail & hasWhatsApp flags
 */
export const fetchDailyReportStaff = async ({ search = "", role = "" } = {}) => {
  const params = new URLSearchParams();
  if (search && String(search).trim()) {
    params.append("search", String(search).trim());
  }
  if (role && String(role).trim()) {
    params.append("role", String(role).trim());
  }
  const qs = params.toString() ? `?${params.toString()}` : "";
  const response = await axios.get(`${crmBase}daily-report-settings/staff${qs}`, {
    headers: authHeaders(),
  });
  return response.data;
};

/**
 * PUT /api/crm/daily-report-settings
 * Save settings and live-reschedule the cron
 */
export const saveDailyReportSettings = async (payload) => {
  const response = await axios.put(`${crmBase}daily-report-settings`, payload, {
    headers: authHeaders(),
  });
  return response.data;
};

/**
 * GET /api/crm/daily-report/preview
 * Returns { subject, metrics, aiReport, html, recipientsCount }
 */
export const previewDailyReport = async () => {
  const response = await axios.get(`${crmBase}daily-report/preview`, {
    headers: authHeaders(),
  });
  return response.data;
};

/**
 * POST /api/crm/daily-report/send-now
 * Optional body: { recipientUserIds: [...] }
 */
export const sendDailyReportNow = async (recipientUserIds) => {
  const body =
    Array.isArray(recipientUserIds) && recipientUserIds.length > 0
      ? { recipientUserIds }
      : {};
  const response = await axios.post(`${crmBase}daily-report/send-now`, body, {
    headers: authHeaders(),
  });
  return response.data;
};
