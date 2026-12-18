import axios from "axios";
import { baseurl } from "../Basurl/Baseurl";
import { getToken, getUserId } from "../utils/authStorage";

const authHeaders = () => ({
  Authorization: `Bearer ${getToken()}`,
  "Content-Type": "application/json",
});

const unwrap = (response) => response?.data?.data ?? response?.data ?? null;

export const handleChatApiError = (error, fallbackMessage = "Chat request failed") => {
  const status = error?.response?.status;
  const message = error?.response?.data?.message || error?.message || fallbackMessage;

  if (status === 403) {
    return { type: "forbidden", status, message };
  }
  if (status === 404) {
    return { type: "not_found", status, message };
  }
  return { type: "validation", status, message };
};

const crmUserId = () => getUserId();

/** GET /chat/list?userId=<CRM_MONGO_ID> */
export const fetchChatList = async (userId = crmUserId()) => {
  const response = await axios.get(`${baseurl}chat/list`, {
    params: { userId },
    headers: authHeaders(),
  });
  const data = unwrap(response);
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.chats)) return data.chats;
  if (Array.isArray(data?.list)) return data.list;
  return [];
};

/** GET /chat/messages/<chatId>?userId=&page=&limit= */
export const fetchChatMessages = async (
  chatId,
  { userId = crmUserId(), page = 1, limit = 100 } = {},
) => {
  const encodedId = encodeURIComponent(chatId);
  const response = await axios.get(`${baseurl}chat/messages/${encodedId}`, {
    params: { userId, page, limit },
    headers: authHeaders(),
  });
  const data = unwrap(response);
  const rawParticipants =
    data?.participants ||
    response?.data?.participants ||
    response?.data?.data?.participants ||
    [];
  const participants = Array.isArray(rawParticipants) ? rawParticipants : [];

  const rawPagination =
    response?.data?.pagination ||
    response?.data?.data?.pagination ||
    data?.pagination ||
    {};

  const pageNum = Number(rawPagination.page ?? page ?? 1);
  const limitNum = Number(rawPagination.limit ?? limit ?? 100);
  const rawMsgs = Array.isArray(data)
    ? data
    : Array.isArray(data?.messages)
    ? data.messages
    : [];
  const total = Number(rawPagination.total ?? rawMsgs.length);
  const pages = Number(
    rawPagination.pages ?? Math.max(1, Math.ceil(total / (limitNum || 100))),
  );
  const hasMore =
    typeof rawPagination.hasMore === "boolean"
      ? rawPagination.hasMore
      : pageNum < pages;

  const pagination = {
    page: pageNum,
    limit: limitNum,
    total,
    pages,
    hasMore,
  };

  const rawAdmin =
    data?.admin ||
    response?.data?.admin ||
    response?.data?.data?.admin ||
    "";
  const rawAdmins =
    data?.admins ||
    response?.data?.admins ||
    response?.data?.data?.admins ||
    [];
  const admins = Array.isArray(rawAdmins)
    ? rawAdmins.map((a) => String(a)).filter(Boolean)
    : rawAdmin
      ? [String(rawAdmin)]
      : [];

  return {
    messages: rawMsgs,
    participants,
    admin: rawAdmin ? String(rawAdmin) : "",
    admins,
    pagination,
    page: pageNum,
    limit: limitNum,
    hasMore,
    total,
    pages,
  };
};

/** Fetch all pages of messages for a chat across pages up to maxPages */
export const fetchAllChatMessages = async (
  chatId,
  { userId = crmUserId(), startPage = 1, limit = 100, maxPages = 20 } = {},
) => {
  const first = await fetchChatMessages(chatId, { userId, page: startPage, limit });
  let allMessages = [...(first.messages || [])];
  const participants = first.participants || [];
  const totalPages = Math.min(first.pages || 1, maxPages);

  if (totalPages > startPage) {
    const pagePromises = [];
    for (let p = startPage + 1; p <= totalPages; p++) {
      pagePromises.push(
        fetchChatMessages(chatId, { userId, page: p, limit }).catch((e) => {
          console.warn(`Failed to fetch page ${p}:`, e);
          return { messages: [] };
        }),
      );
    }
    const results = await Promise.all(pagePromises);
    results.forEach((r) => {
      if (Array.isArray(r.messages)) {
        allMessages = allMessages.concat(r.messages);
      }
    });
  }

  return {
    messages: allMessages,
    participants,
    pagination: {
      page: 1,
      limit,
      total: first.total || allMessages.length,
      pages: totalPages,
      hasMore: (first.pages || 1) > totalPages,
    },
    page: 1,
    limit,
    total: first.total || allMessages.length,
    pages: totalPages,
    hasMore: (first.pages || 1) > totalPages,
  };
};

/** POST /chat/start — CRM → Patient / Staff */
export const startChat = async (contactUserId, userId = crmUserId()) => {
  const response = await axios.post(
    `${baseurl}chat/start`,
    { userId, contactUserId: String(contactUserId) },
    { headers: authHeaders() },
  );
  return unwrap(response) || response.data;
};

/** POST /chat/send — Supports text and multipart/form-data attachments + optional mentions & WhatsApp */
export const sendChatMessageRest = async ({
  message,
  chatId,
  contactUserId,
  attachment,
  attachments,
  mentions,
  mentionedUserIds,
  sendWhatsApp = false,
  whatsappMode = "message",
  targetUserIds,
  userId = crmUserId(),
}) => {
  const safeMentions = Array.isArray(mentions) && mentions.length > 0 ? mentions : null;
  const safeMentionedIds =
    Array.isArray(mentionedUserIds) && mentionedUserIds.length > 0
      ? mentionedUserIds.map(String)
      : safeMentions
        ? safeMentions.map((m) => String(typeof m === "object" ? m.userId : m)).filter(Boolean)
        : null;
  const safeTargets =
    Array.isArray(targetUserIds) && targetUserIds.length > 0
      ? targetUserIds.map(String)
      : null;

  const fileList =
    Array.isArray(attachments) && attachments.length > 0
      ? attachments.filter(Boolean).slice(0, 10)
      : attachment
        ? [attachment]
        : [];

  if (fileList.length > 0) {
    const formData = new FormData();
    if (userId) formData.append("userId", userId);
    if (chatId) formData.append("chatId", chatId);
    if (contactUserId != null) formData.append("contactUserId", String(contactUserId));
    if (message) formData.append("message", message);
    if (safeMentions) formData.append("mentions", JSON.stringify(safeMentions));
    if (safeMentionedIds) formData.append("mentionedUserIds", JSON.stringify(safeMentionedIds));
    if (sendWhatsApp) {
      formData.append("sendWhatsApp", "true");
      formData.append("whatsappMode", whatsappMode || "message");
      if (safeTargets) formData.append("targetUserIds", JSON.stringify(safeTargets));
    }
    fileList.forEach((file) => {
      formData.append("attachments", file);
    });

    const response = await axios.post(`${baseurl}chat/send`, formData, {
      headers: {
        Authorization: `Bearer ${getToken()}`,
        "Content-Type": "multipart/form-data",
      },
    });
    return unwrap(response) || response.data;
  }

  const body = { userId };
  if (message) body.message = message;
  if (chatId) body.chatId = chatId;
  if (contactUserId != null) body.contactUserId = String(contactUserId);
  if (safeMentions) body.mentions = safeMentions;
  if (safeMentionedIds) body.mentionedUserIds = safeMentionedIds;
  if (sendWhatsApp) {
    body.sendWhatsApp = true;
    body.whatsappMode = whatsappMode || "message";
    if (safeTargets) body.targetUserIds = safeTargets;
  }

  const response = await axios.post(`${baseurl}chat/send`, body, {
    headers: authHeaders(),
  });
  return unwrap(response) || response.data;
};

/** POST /chat/messages/:messageId/send-whatsapp — Forward specific chat message to WhatsApp */
export const sendMessageToWhatsApp = async ({
  messageId,
  userId = crmUserId(),
  mode = "message",
  targetUserIds,
}) => {
  if (!messageId) throw new Error("Valid messageId is required");
  const body = {
    userId: String(userId),
    mode,
  };
  if (Array.isArray(targetUserIds) && targetUserIds.length > 0) {
    body.targetUserIds = targetUserIds.map(String);
  }
  const response = await axios.post(
    `${baseurl}chat/messages/${encodeURIComponent(messageId)}/send-whatsapp`,
    body,
    { headers: authHeaders() },
  );
  return response.data;
};

/** POST /chat/notify-whatsapp — Send standard OMCA app communication alert on WhatsApp */
export const notifyChatWhatsApp = async ({
  chatId,
  contactUserId,
  targetUserIds,
  userId = crmUserId(),
}) => {
  const body = { userId: String(userId) };
  if (chatId) body.chatId = chatId;
  if (contactUserId != null) body.contactUserId = String(contactUserId);
  if (Array.isArray(targetUserIds) && targetUserIds.length > 0) {
    body.targetUserIds = targetUserIds.map(String);
  }
  const response = await axios.post(`${baseurl}chat/notify-whatsapp`, body, {
    headers: authHeaders(),
  });
  return response.data;
};

/** PUT /chat/messages/:messageId — Edit a sent chat message */
export const editChatMessageRest = async ({
  messageId,
  message,
  userId = crmUserId(),
}) => {
  if (!messageId) throw new Error("Valid messageId is required");
  const response = await axios.put(
    `${baseurl}chat/messages/${encodeURIComponent(messageId)}`,
    { userId: String(userId), message },
    { headers: authHeaders() },
  );
  return unwrap(response) || response.data;
};

/** DELETE /chat/messages/:messageId — Delete a chat message ('everyone' | 'me') */
export const deleteChatMessageRest = async ({
  messageId,
  deleteFor = "everyone",
  userId = crmUserId(),
}) => {
  if (!messageId) throw new Error("Valid messageId is required");
  const response = await axios.delete(
    `${baseurl}chat/messages/${encodeURIComponent(messageId)}`,
    {
      data: { userId: String(userId), deleteFor },
      headers: authHeaders(),
    },
  );
  return unwrap(response) || response.data;
};

/** DELETE /chat/:chatId — Delete a conversation ('me' | 'everyone') */
export const deleteChatConversationRest = async ({
  chatId,
  deleteFor = "me",
  userId = crmUserId(),
}) => {
  if (!chatId) throw new Error("Valid chatId is required");
  const response = await axios.delete(
    `${baseurl}chat/${encodeURIComponent(chatId)}`,
    {
      data: {
        userId: String(userId),
        chatId,
        deleteFor,
      },
      headers: authHeaders(),
    },
  );
  return unwrap(response) || response.data;
};

/** POST /chat/list/delete — Delete selected chats or clear entire chat list */
export const deleteChatListRest = async ({
  chatIds = [],
  deleteAll = false,
  chatType = "all",
  deleteFor = "me",
  userId = crmUserId(),
} = {}) => {
  const body = {
    userId: String(userId),
    deleteFor,
  };
  if (deleteAll) {
    body.deleteAll = true;
    body.chatType = chatType || "all";
  } else if (Array.isArray(chatIds) && chatIds.length > 0) {
    body.chatIds = chatIds;
  }
  const response = await axios.post(`${baseurl}chat/list/delete`, body, {
    headers: authHeaders(),
  });
  return response.data;
};

/** GET /chat/group/:chatId/members — Taggable group members for @autocomplete */
export const fetchTaggableGroupMembers = async ({
  chatId,
  userId = crmUserId(),
  search = "",
  includeSelf = false,
}) => {
  if (!chatId) return [];
  const params = {
    includeSelf: String(includeSelf),
  };
  if (userId) params.userId = String(userId);
  if (search && search.trim()) params.search = search.trim();

  const response = await axios.get(
    `${baseurl}chat/group/${encodeURIComponent(chatId)}/members`,
    {
      params,
      headers: authHeaders(),
    },
  );
  const rawList =
    response?.data?.data ||
    unwrap(response) ||
    [];
  return Array.isArray(rawList) ? rawList : [];
};

/** GET /chat/group/:chatId/members — Full group members + admin/admins/isAdmin metadata */
export const fetchGroupMembersDetails = async ({
  chatId,
  userId = crmUserId(),
  search = "",
  includeSelf = true,
}) => {
  if (!chatId) return { admin: "", admins: [], members: [], count: 0 };
  const params = {
    includeSelf: String(includeSelf),
  };
  if (userId) params.userId = String(userId);
  if (search && search.trim()) params.search = search.trim();

  const response = await axios.get(
    `${baseurl}chat/group/${encodeURIComponent(chatId)}/members`,
    {
      params,
      headers: authHeaders(),
    },
  );
  const body = response?.data || {};
  const members = Array.isArray(body?.data)
    ? body.data
    : Array.isArray(unwrap(response))
      ? unwrap(response)
      : [];
  const admin = body?.admin ? String(body.admin) : "";
  const admins = Array.isArray(body?.admins)
    ? body.admins.map((a) => String(a)).filter(Boolean)
    : admin
      ? [admin]
      : [];

  return {
    admin,
    admins,
    members,
    count: Number(body?.count ?? members.length),
  };
};

/** POST /chat/group/create (supports JSON or multipart/form-data with optional groupLogo & memberIds) */
export const createGroupChat = async ({
  name,
  memberIds = [],
  groupLogo = null,
  userId = crmUserId(),
}) => {
  const safeMembers = Array.isArray(memberIds) ? memberIds.map(String) : [];
  const hasFile =
    typeof File !== "undefined" &&
    (groupLogo instanceof File || groupLogo instanceof Blob);

  if (hasFile) {
    const fd = new FormData();
    fd.append("userId", String(userId));
    fd.append("name", String(name));
    fd.append("groupLogo", groupLogo);
    if (safeMembers.length > 0) {
      fd.append("memberIds", JSON.stringify(safeMembers));
    }
    const response = await axios.post(`${baseurl}chat/group/create`, fd, {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    return unwrap(response) || response.data;
  }

  const body = {
    userId,
    name,
    memberIds: safeMembers,
    ...(groupLogo ? { groupLogo } : {}),
  };
  const response = await axios.post(`${baseurl}chat/group/create`, body, {
    headers: authHeaders(),
  });
  return unwrap(response) || response.data;
};

/** POST /chat/group/logo (Add / Update / Remove Group Logo & optional chatName) */
export const updateGroupLogo = async ({
  chatId,
  groupLogo = "",
  chatName,
  userId = crmUserId(),
}) => {
  const hasFile =
    typeof File !== "undefined" &&
    (groupLogo instanceof File || groupLogo instanceof Blob);

  if (hasFile) {
    const fd = new FormData();
    fd.append("userId", String(userId));
    fd.append("chatId", String(chatId));
    fd.append("groupLogo", groupLogo);
    if (chatName !== undefined && String(chatName).trim()) {
      fd.append("chatName", String(chatName).trim());
    }
    const response = await axios.post(`${baseurl}chat/group/logo`, fd, {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    return unwrap(response) || response.data;
  }

  const body = {
    userId: String(userId),
    chatId: String(chatId),
    groupLogo: groupLogo === null ? "" : groupLogo,
    ...(chatName !== undefined && String(chatName).trim()
      ? { chatName: String(chatName).trim() }
      : {}),
  };
  const response = await axios.post(`${baseurl}chat/group/logo`, body, {
    headers: authHeaders(),
  });
  return unwrap(response) || response.data;
};

/** POST /chat/group/remove-member */
export const removeGroupMember = async ({
  chatId,
  memberId,
  userId = crmUserId(),
}) => {
  const response = await axios.post(
    `${baseurl}chat/group/remove-member`,
    { userId, chatId, memberId: String(memberId) },
    { headers: authHeaders() },
  );
  return unwrap(response) || response.data;
};

/** POST /chat/mark-read */
export const markChatReadRest = async (chatId, userId = crmUserId()) => {
  const response = await axios.post(
    `${baseurl}chat/mark-read`,
    { userId, chatId },
    { headers: authHeaders() },
  );
  return unwrap(response) || response.data;
};

/** GET /chat/group/:chatId/attendants (fallback: GET /chat/group/attendants?chatId=...) */
export const fetchGroupAttendants = async (chatId) => {
  if (!chatId) return [];
  const encoded = encodeURIComponent(chatId);
  try {
    const response = await axios.get(`${baseurl}chat/group/${encoded}/attendants`, {
      headers: authHeaders(),
    });
    const list = response?.data?.data ?? unwrap(response);
    return Array.isArray(list) ? list : [];
  } catch (err) {
    if (err?.response?.status === 404) {
      const response = await axios.get(`${baseurl}chat/group/attendants`, {
        params: { chatId },
        headers: authHeaders(),
      });
      const list = response?.data?.data ?? unwrap(response);
      return Array.isArray(list) ? list : [];
    }
    throw err;
  }
};

/** POST /chat/group/add-member */
export const addGroupMembers = async ({
  chatId,
  memberIds,
  userId = crmUserId(),
}) => {
  const response = await axios.post(
    `${baseurl}chat/group/add-member`,
    {
      userId: String(userId),
      chatId: String(chatId),
      memberIds: Array.isArray(memberIds)
        ? memberIds.map(String)
        : [String(memberIds)],
    },
    { headers: authHeaders() },
  );
  if (response?.data?.success === false) {
    const err = new Error(response.data.message || "Failed to add members");
    err.response = response;
    throw err;
  }
  return unwrap(response) || response.data;
};

/** GET /chat/users?search=&type=&page=&limit= */
export const fetchChatUsers = async ({
  search = "",
  type = "all",
  page = 1,
  limit = 50,
} = {}) => {
  try {
    const params = { page, limit };
    if (search && search.trim()) params.search = search.trim();
    if (type && type !== "all") params.type = type;
    else if (type === "all") params.type = "all";

    const response = await axios.get(`${baseurl}chat/users`, {
      params,
      headers: authHeaders(),
    });
    const data = unwrap(response);
    const rawList =
      (Array.isArray(data) ? data : null) ||
      (Array.isArray(response?.data?.data) ? response.data.data : null) ||
      data?.users ||
      data?.list ||
      data?.data ||
      data?.details ||
      data?.patients ||
      (Array.isArray(response?.data) ? response.data : null) ||
      [];

    const list = Array.isArray(rawList) ? rawList : [];
    const mapped = list
      .map((u) => {
        const uid = String(u.userId || u.user_id || u._id || u.id || "");
        const role =
          u.role ||
          (u.userType === "patient"
            ? "Patient"
            : u.userType === "staff"
              ? "Staff"
              : "User");
        const userType =
          u.userType ||
          (String(role).toLowerCase() === "patient" ? "patient" : "staff");
        const isOnline = Boolean(u.isOnline ?? (u.status === "online"));
        return {
          userId: uid,
          name:
            u.name ||
            u.patient_name ||
            u.fullname ||
            u.username ||
            u.enq_userName ||
            `User ${uid}`,
          email: u.email || "",
          phone: u.phone || u.mobile || u.contact_no || "",
          image: u.profileImage || u.profile_image || u.image || null,
          role,
          userType,
          db: u.db || null,
          patientId: u.patientId || u.user_id || null,
          isOnline,
          status: u.status || (isOnline ? "online" : "offline"),
          lastActivity: u.lastActivity || null,
        };
      })
      .filter((m) => m.userId && m.userId !== "undefined" && m.userId !== "null");

    const paginationMeta = response?.data?.pagination || {
      page: Number(page) || 1,
      limit: Number(limit) || 50,
      total: response?.data?.count ?? mapped.length,
    };
    const totalCount = Number(response?.data?.count ?? paginationMeta.total ?? mapped.length);
    const totalPages = paginationMeta.totalPages || Math.ceil(totalCount / limit);
    const hasMore = totalPages ? Number(paginationMeta.page || page) < totalPages : mapped.length >= limit;

    mapped.pagination = {
      ...paginationMeta,
      page: Number(paginationMeta.page || page),
      limit: Number(paginationMeta.limit || limit),
      total: totalCount,
      totalPages,
      hasMore,
    };
    mapped.count = totalCount;

    return mapped;
  } catch (err) {
    console.error("GET /chat/users notice:", err);
    return fetchPotentialMembers(typeof search === "string" ? search : "");
  }
};

/** Helper to fetch potential group members (patients / staff) */
export const fetchPotentialMembers = async (search = "") => {
  try {
    const res = await axios.get(`${baseurl}all_patients`, {
      params: { page: 1, limit: 50, search: search || "" },
      headers: authHeaders(),
    });
    const details =
      res.data?.Details ||
      res.data?.details ||
      res.data?.data?.details ||
      res.data?.patients ||
      res.data?.data?.patients ||
      (Array.isArray(res.data?.data) ? res.data.data : []) ||
      (Array.isArray(res.data) ? res.data : []);

    const list = Array.isArray(details) ? details : [];
    return list
      .map((p) => {
        const uid = String(p.user_id || p.userId || p._id || "");
        return {
          userId: uid,
          name: p.patient_name || p.name || `Patient ${uid}`,
          email: p.email || "",
          phone: p.mobile || p.phone || "",
          image: p.profile_image || p.image || null,
          role: "Patient",
        };
      })
      .filter((m) => m.userId && m.userId !== "undefined" && m.userId !== "null");
  } catch (err) {
    console.error("Failed to fetch potential members:", err);
    return [];
  }
};

/** GET /crm/chat-allowed-roles */
export const fetchPatientChatAllowedRoles = async () => {
  const response = await axios.get(`${baseurl}crm/chat-allowed-roles`, {
    headers: authHeaders(),
  });
  if (response?.data?.success === false) {
    const err = new Error(response.data.message || "Failed to fetch patient chat allowed roles");
    err.response = response;
    throw err;
  }
  const top = response?.data || {};
  const nested = top?.data || {};
  return {
    allowedRoles: Array.isArray(nested.allowedRoles)
      ? nested.allowedRoles
      : Array.isArray(top.allowedRoles)
      ? top.allowedRoles
      : [],
    availableRoles: Array.isArray(nested.availableRoles)
      ? nested.availableRoles
      : Array.isArray(top.availableRoles)
      ? top.availableRoles
      : [],
    defaultRoles: Array.isArray(nested.defaultRoles)
      ? nested.defaultRoles
      : Array.isArray(top.defaultRoles)
      ? top.defaultRoles
      : [],
    updatedAt: nested.updatedAt ?? top.updatedAt ?? null,
    updatedBy: nested.updatedBy ?? top.updatedBy ?? null,
  };
};

/** PUT /crm/chat-allowed-roles */
export const updatePatientChatAllowedRoles = async (allowedRoles) => {
  const response = await axios.put(
    `${baseurl}crm/chat-allowed-roles`,
    { allowedRoles },
    { headers: authHeaders() },
  );
  if (response?.data?.success === false) {
    const err = new Error(response.data.message || "Failed to update patient chat allowed roles");
    err.response = response;
    throw err;
  }
  const top = response?.data || {};
  const nested = top?.data || {};
  return {
    ...top,
    allowedRoles: Array.isArray(nested.allowedRoles)
      ? nested.allowedRoles
      : Array.isArray(top.allowedRoles)
      ? top.allowedRoles
      : allowedRoles,
    availableRoles: Array.isArray(nested.availableRoles)
      ? nested.availableRoles
      : Array.isArray(top.availableRoles)
      ? top.availableRoles
      : [],
    defaultRoles: Array.isArray(nested.defaultRoles)
      ? nested.defaultRoles
      : Array.isArray(top.defaultRoles)
      ? top.defaultRoles
      : [],
    updatedAt: nested.updatedAt ?? top.updatedAt ?? null,
    updatedBy: nested.updatedBy ?? top.updatedBy ?? null,
  };
};
