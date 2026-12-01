import axios from "axios";
import { baseurl } from "../Basurl/Baseurl";
import { getToken, notifyAuthChanged, buildPartnerPermissionArray, isPartnerStaff } from "../utils/authStorage";

const API_ROOT = baseurl.endsWith("/") ? baseurl : `${baseurl}/`;

const getAuthHeaders = (isMultipart = false) => {
  const token = getToken() || localStorage.getItem("token") || "";
  return {
    ...(token
      ? { Authorization: token.startsWith("Bearer ") ? token : `Bearer ${token}` }
      : {}),
    ...(isMultipart ? {} : { "Content-Type": "application/json" }),
  };
};

const getPrefix = (moduleType) =>
  moduleType === "referral" ? "referral-staff" : "insurance-staff";

const getPartnerIdKey = (moduleType) =>
  moduleType === "referral" ? "referral_id" : "insurance_id";

const appendPartnerScope = (moduleType, partnerId, obj = {}) => {
  if (!partnerId) return obj;
  if (moduleType === "insurance") {
    return {
      insurance_id: partnerId,
      organization_id: partnerId,
      ...obj,
    };
  }
  return { [getPartnerIdKey(moduleType)]: partnerId, ...obj };
};

const buildFormDataOrJson = (moduleType, partnerId, payload = {}) => {
  const hasFile =
    typeof File !== "undefined" &&
    (payload.profileImage instanceof File || payload.profileImage instanceof Blob);

  if (!hasFile) {
    const clean = { ...payload };
    if (clean.profileImage === null || clean.profileImage === undefined || clean.profileImage === "") {
      delete clean.profileImage;
    }
    return { body: appendPartnerScope(moduleType, partnerId, clean), isMultipart: false };
  }

  const fd = new FormData();
  if (partnerId) {
    fd.append(getPartnerIdKey(moduleType), String(partnerId));
    if (moduleType === "insurance") {
      fd.append("organization_id", String(partnerId));
    }
  }
  Object.entries(payload).forEach(([k, v]) => {
    if (v === undefined || v === null) return;
    if (k === "profileImage") {
      fd.append("profileImage", v);
    } else if (typeof v === "boolean") {
      fd.append(k, v ? "true" : "false");
    } else {
      fd.append(k, String(v));
    }
  });
  return { body: fd, isMultipart: true };
};

// -------------------- ROLES --------------------
export const getAllPartnerRoles = async (moduleType, partnerId = "") => {
  const prefix = getPrefix(moduleType);
  const res = await axios.get(`${API_ROOT}${prefix}/get_all_${moduleType}_roles`, {
    params: partnerId ? { [getPartnerIdKey(moduleType)]: partnerId } : undefined,
    headers: getAuthHeaders(),
  });
  return res.data;
};

export const createPartnerRole = async (moduleType, role, partnerId = "") => {
  const prefix = getPrefix(moduleType);
  const res = await axios.post(
    `${API_ROOT}${prefix}/create_${moduleType}_role`,
    appendPartnerScope(moduleType, partnerId, { role }),
    { headers: getAuthHeaders() }
  );
  return res.data;
};

export const updatePartnerRole = async (moduleType, id, role, partnerId = "") => {
  const prefix = getPrefix(moduleType);
  const res = await axios.put(
    `${API_ROOT}${prefix}/update_${moduleType}_role/${encodeURIComponent(id)}`,
    appendPartnerScope(moduleType, partnerId, { role }),
    { headers: getAuthHeaders() }
  );
  return res.data;
};

export const deletePartnerRole = async (moduleType, id, partnerId = "") => {
  const prefix = getPrefix(moduleType);
  const res = await axios.delete(
    `${API_ROOT}${prefix}/delete_${moduleType}_role/${encodeURIComponent(id)}`,
    {
      params: partnerId ? { [getPartnerIdKey(moduleType)]: partnerId } : undefined,
      headers: getAuthHeaders(),
    }
  );
  return res.data;
};

// -------------------- PERMISSIONS --------------------
export const getPartnerPermissionsMatrix = async (moduleType, partnerId = "") => {
  const prefix = getPrefix(moduleType);
  const res = await axios.get(`${API_ROOT}${prefix}/get_${moduleType}_permissions`, {
    params: partnerId ? { [getPartnerIdKey(moduleType)]: partnerId } : undefined,
    headers: getAuthHeaders(),
  });
  return res.data;
};

export const savePartnerPermissions = async (moduleType, permissionsList, partnerId = "") => {
  const prefix = getPrefix(moduleType);
  const res = await axios.post(
    `${API_ROOT}${prefix}/add_${moduleType}_permissions`,
    appendPartnerScope(moduleType, partnerId, { permissions: permissionsList }),
    { headers: getAuthHeaders() }
  );
  return res.data;
};

export const getMyPartnerPermissions = async (moduleType) => {
  const prefix = getPrefix(moduleType);
  const res = await axios.get(`${API_ROOT}${prefix}/my_permissions`, {
    headers: getAuthHeaders(),
  });
  return res.data;
};

export const syncPartnerPermissions = async (moduleType) => {
  try {
    const res = await getMyPartnerPermissions(moduleType);
    if (res?.success) {
      if (res.type) {
        localStorage.setItem("partnerType", String(res.type));
      }
      if (res.role) {
        localStorage.setItem("partnerRole", String(res.role));
      }
      const permsObj = res.permissions || res.data;
      if (permsObj && typeof permsObj === "object" && !Array.isArray(permsObj)) {
        localStorage.setItem("partnerPermissions", JSON.stringify(permsObj));
        if (isPartnerStaff()) {
          localStorage.setItem("permissionArray", buildPartnerPermissionArray(permsObj).join(","));
        }
      }
      if (
        res.canEdit !== undefined ||
        res.canDelete !== undefined ||
        res.canExport !== undefined
      ) {
        localStorage.setItem(
          "staffAction",
          JSON.stringify({
            edit: Boolean(res.canEdit),
            delete: Boolean(res.canDelete),
            export: Boolean(res.canExport),
            canEdit: Boolean(res.canEdit),
            canDelete: Boolean(res.canDelete),
            canExport: Boolean(res.canExport),
          })
        );
      }
      notifyAuthChanged();
    }
    return res;
  } catch (err) {
    return null;
  }
};

// -------------------- STAFF --------------------
export const getAllPartnerStaff = async (moduleType, filters = {}, partnerId = "") => {
  const prefix = getPrefix(moduleType);
  const params = {
    ...(partnerId ? { [getPartnerIdKey(moduleType)]: partnerId } : {}),
    ...(filters.role ? { role: filters.role } : {}),
    ...(filters.status !== undefined && filters.status !== "" && filters.status !== "all"
      ? { status: filters.status }
      : {}),
    ...(filters.search ? { search: filters.search } : {}),
  };
  const res = await axios.get(`${API_ROOT}${prefix}/get_all_${moduleType}_staff`, {
    params,
    headers: getAuthHeaders(),
  });
  return res.data;
};

export const createPartnerStaff = async (moduleType, payload, partnerId = "") => {
  const prefix = getPrefix(moduleType);
  const { body, isMultipart } = buildFormDataOrJson(moduleType, partnerId, payload);
  const res = await axios.post(`${API_ROOT}${prefix}/create_${moduleType}_staff`, body, {
    headers: getAuthHeaders(isMultipart),
  });
  return res.data;
};

export const updatePartnerStaff = async (moduleType, id, payload, partnerId = "") => {
  const prefix = getPrefix(moduleType);
  const { body, isMultipart } = buildFormDataOrJson(moduleType, partnerId, payload);
  const res = await axios.put(
    `${API_ROOT}${prefix}/update_${moduleType}_staff/${encodeURIComponent(id)}`,
    body,
    { headers: getAuthHeaders(isMultipart) }
  );
  return res.data;
};

export const updateMyPartnerProfile = async (moduleType, payload) => {
  const prefix = getPrefix(moduleType);
  const { body, isMultipart } = buildFormDataOrJson(moduleType, "", payload);
  const res = await axios.put(`${API_ROOT}${prefix}/update_my_profile`, body, {
    headers: getAuthHeaders(isMultipart),
  });
  return res.data;
};

export const updatePartnerStaffStatus = async (moduleType, id, status, partnerId = "") => {
  const prefix = getPrefix(moduleType);
  const res = await axios.patch(
    `${API_ROOT}${prefix}/update_${moduleType}_staff_status/${encodeURIComponent(id)}`,
    appendPartnerScope(moduleType, partnerId, { status }),
    { headers: getAuthHeaders() }
  );
  return res.data;
};

export const deletePartnerStaff = async (moduleType, id, partnerId = "") => {
  const prefix = getPrefix(moduleType);
  const res = await axios.delete(
    `${API_ROOT}${prefix}/delete_${moduleType}_staff/${encodeURIComponent(id)}`,
    {
      params: partnerId ? { [getPartnerIdKey(moduleType)]: partnerId } : undefined,
      headers: getAuthHeaders(),
    }
  );
  return res.data;
};
