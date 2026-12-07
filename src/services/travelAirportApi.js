import axios from "axios";
import { baseurl } from "../Basurl/Baseurl";

const getHeaders = () => {
  const token = localStorage.getItem("token");
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

/** 3. Manual Send / Resend Airport Notification — POST /api/travel/notify-airport-service/:patientId */
export const notifyAirportService = async (patientId, payload = {}) => {
  if (!patientId) throw new Error("Patient ID is required");
  const res = await axios.post(
    `${baseurl}travel/notify-airport-service/${encodeURIComponent(patientId)}`,
    payload,
    { headers: getHeaders() },
  );
  return res.data;
};

/** 4. Airport Notification History Log — GET /api/travel/airport-notifications */
export const fetchAirportNotifications = async (params = {}) => {
  const cleaned = {};
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "" && v !== "all") {
      cleaned[k] = v;
    }
  });
  const res = await axios.get(`${baseurl}travel/airport-notifications`, {
    params: cleaned,
    headers: getHeaders(),
  });
  return res.data;
};

/** 5. Retry Failed / Mock Notification — POST /api/travel/airport-notifications/:logId/retry */
export const retryAirportNotification = async (logId) => {
  if (!logId) throw new Error("Log ID is required");
  const res = await axios.post(
    `${baseurl}travel/airport-notifications/${encodeURIComponent(logId)}/retry`,
    {},
    { headers: getHeaders() },
  );
  return res.data;
};

/** 6A. Get Airport Service Company Config — GET /api/travel/airport-service-config */
export const fetchAirportServiceConfig = async () => {
  const res = await axios.get(`${baseurl}travel/airport-service-config`, {
    headers: getHeaders(),
  });
  return res.data;
};

/** 6B. Update Airport Service Company Config — PUT /api/travel/airport-service-config */
export const updateAirportServiceConfig = async (payload) => {
  const res = await axios.put(
    `${baseurl}travel/airport-service-config`,
    payload,
    { headers: getHeaders() },
  );
  return res.data;
};
