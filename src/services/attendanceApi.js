import axios from "axios";
import { baseurl } from "../Basurl/Baseurl";

const getAuthHeaders = () => {
  const token =
    localStorage.getItem("token") || sessionStorage.getItem("token") || "";
  return {
    Authorization: token
      ? token.startsWith("Bearer ")
        ? token
        : `Bearer ${token}`
      : "",
    "Content-Type": "application/json",
  };
};

/**
 * Best-effort geolocation helper (never blocks check-in/out if denied or slow)
 */
export const getOptionalCoordinates = (timeoutMs = 3000) =>
  new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      resolve({});
      return;
    }
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve({});
      }
    }, timeoutMs);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({});
      },
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 60000 },
    );
  });

/**
 * 1. Get Today's Attendance Status
 * GET /api/crm/attendance/today
 */
export const fetchTodayAttendance = async () => {
  const response = await axios.get(`${baseurl}crm/attendance/today`, {
    headers: getAuthHeaders(),
  });
  return response.data;
};

/**
 * 2. Staff Check-In from CRM
 * POST /api/crm/attendance/check-in
 */
export const checkInAttendance = async (payload = {}) => {
  const body = { source: "CRM", ...payload };
  const response = await axios.post(`${baseurl}crm/attendance/check-in`, body, {
    headers: getAuthHeaders(),
  });
  return response.data;
};

/**
 * 3. Staff Check-Out from CRM
 * POST /api/crm/attendance/check-out
 */
export const checkOutAttendance = async (payload = {}) => {
  const body = { source: "CRM", ...payload };
  const response = await axios.post(
    `${baseurl}crm/attendance/check-out`,
    body,
    { headers: getAuthHeaders() },
  );
  return response.data;
};
