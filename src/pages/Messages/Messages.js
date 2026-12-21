import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import Swal from "sweetalert2";
import {
  addGroupMembers,
  createGroupChat,
  deleteChatConversationRest,
  deleteChatListRest,
  deleteChatMessageRest,
  editChatMessageRest,
  fetchChatList,
  fetchChatMessages,
  fetchAllChatMessages,
  fetchChatUsers,
  fetchGroupAttendants,
  fetchGroupMembersDetails,
  fetchPotentialMembers,
  fetchTaggableGroupMembers,
  handleChatApiError,
  markChatReadRest,
  notifyChatWhatsApp,
  removeGroupMember,
  sendChatMessageRest,
  sendMessageToWhatsApp,
  startChat,
  updateGroupLogo,
  fetchPatientChatAllowedRoles,
  updatePatientChatAllowedRoles,
} from "../../services/chatApi";
import { markRecordRead } from "../../services/unreadApi";
import { UnreadDot } from "../../components/NewTag";
import {
  connectChatSocket,
  joinChatRoom,
  markChatReadSocket,
  onChatMessage,
  onChatRead,
  onChatMemberAdded,
  onChatMemberRemoved,
  onChatGroupCreated,
  onChatGroupUpdated,
  onChatAllowedRolesUpdated,
  onChatMention,
  onChatWhatsAppStatus,
  onChatMessageEdited,
  onChatMessageDeleted,
  onChatConversationDeleted,
  onChatListDeleted,
  onPresenceUpdate,
  onPresenceOnlineUsers,
  requestPresence,
  sendChatMessageSocket,
  isChatSocketConnected,
} from "../../services/chatSocket";
import { onSosSocketStatus } from "../../services/sosSocket";
import {
  getToken,
  getUserId,
  isAdminUser,
  isSubAdminUser,
} from "../../utils/authStorage";
import { image } from "../../Basurl/Baseurl";
import EmojiPicker from "emoji-picker-react";
import "./Messages.css";
import {
  initiateCall,
  acceptCall,
  rejectCall,
  cancelCall,
  endCall,
  bindCallEventListeners,
  onCallIncoming,
  onCallRinging,
  onCallAccepted,
  onCallRejected,
  onCallCancelled,
  onCallEnded,
  onCallBusy,
  onCallMissed,
  onCallError,
} from "../../services/callSocket";
import { fetchMissedCallsCount } from "../../services/callApi";
import {
  setViewingChatId,
  setGlobalOutgoingCall,
  setGlobalActiveCall,
  registerOpenChatHandler,
} from "../../services/callState";
import IncomingCallModal from "./components/IncomingCallModal";
import OutgoingCallModal from "./components/OutgoingCallModal";
import ActiveCallModal from "./components/ActiveCallModal";
import CallHistoryTab from "./components/CallHistoryTab";
import CallCardMessage, { cleanCallMessageText } from "./components/CallCardMessage";
import { MdCall, MdVideocam, MdCallMissed } from "react-icons/md";
import "./components/CallModal.css";

const formatTime = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) {
    return date.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  }
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

const getMessageDateKey = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toDateString();
};

const formatDateDividerLabel = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();

  if (date.toDateString() === now.toDateString()) {
    return "Today";
  }

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return "Yesterday";
  }

  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
};

const NAME_PREFIXES = new Set([
  "pt",
  "pt.",
  "mr",
  "mr.",
  "mrs",
  "mrs.",
  "ms",
  "ms.",
  "miss",
  "dr",
  "dr.",
  "sir",
  "madam",
]);

const getInitials = (name = "") => {
  const parts = String(name)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .filter((part) => !NAME_PREFIXES.has(part.toLowerCase().replace(/,$/, "")));
  if (!parts.length) {
    const fallback = String(name).trim();
    return fallback ? fallback.slice(0, 2).toUpperCase() : "?";
  }
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const resolveAttachmentUrl = (url) => {
  if (!url) return "";
  let strUrl = "";
  if (typeof url === "string") {
    strUrl = url;
  } else if (typeof url === "object") {
    strUrl =
      url.url ||
      url.path ||
      url.file ||
      url.filePath ||
      url.location ||
      url.src ||
      url.uri ||
      "";
  }
  if (!strUrl || typeof strUrl !== "string") return "";

  if (
    strUrl.startsWith("http://") ||
    strUrl.startsWith("https://") ||
    strUrl.startsWith("blob:") ||
    strUrl.startsWith("data:")
  ) {
    return strUrl;
  }

  let cleanPath = strUrl.replace(/^\/+/, "");
  if (cleanPath.startsWith("omca_crm/")) {
    cleanPath = cleanPath.replace(/^omca_crm\//, "");
  }

  return `${image}${cleanPath}`;
};

const isImageAttachment = (url = "", type = "", name = "") => {
  if (type && String(type).startsWith("image/")) return true;
  let str = "";
  if (typeof url === "string") str = url;
  else if (url && typeof url === "object") {
    str = url.url || url.path || url.file || url.name || "";
  }
  const target = `${str} ${name || ""}`.toLowerCase();
  return (
    /\.(jpeg|jpg|gif|png|webp|svg|bmp|jfif|ico|avif)($|\?)/i.test(target) ||
    str.startsWith("data:image/")
  );
};

const getFileIcon = (url = "", type = "", name = "") => {
  let str = "";
  if (typeof url === "string") str = url;
  else if (url && typeof url === "object") {
    str = url.url || url.path || url.file || url.name || "";
  }
  const target = `${str} ${type || ""} ${name || ""}`.toLowerCase();
  if (target.includes("pdf")) return "fa fa-file-pdf text-danger";
  if (
    target.includes("doc") ||
    target.includes("docx") ||
    target.includes("word")
  )
    return "fa fa-file-word text-primary";
  if (
    target.includes("xls") ||
    target.includes("xlsx") ||
    target.includes("sheet") ||
    target.includes("csv")
  )
    return "fa fa-file-excel text-success";
  if (
    target.includes("ppt") ||
    target.includes("pptx") ||
    target.includes("presentation")
  )
    return "fa fa-file-powerpoint text-warning";
  if (
    target.includes("zip") ||
    target.includes("rar") ||
    target.includes("tar") ||
    target.includes("7z") ||
    target.includes("gz")
  )
    return "fa fa-file-archive text-warning";
  if (
    target.includes("audio") ||
    target.includes("mp3") ||
    target.includes("wav") ||
    target.includes("m4a") ||
    target.includes("ogg")
  )
    return "fa fa-file-audio text-info";
  if (
    target.includes("video") ||
    target.includes("mp4") ||
    target.includes("mov") ||
    target.includes("mkv") ||
    target.includes("webm")
  )
    return "fa fa-file-video text-secondary";
  return "fa fa-file-alt text-secondary";
};

const formatFileSize = (bytes) => {
  if (!bytes || Number.isNaN(Number(bytes))) return "";
  const b = Number(bytes);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
};

const ChatAvatar = ({ name, src, size = "", isGroup = false }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = !!src && !imgFailed;

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  if (isGroup) {
    return (
      <div className={`crm-chat-avatar is-group ${size} ${showImage ? "has-image" : ""}`}>
        {showImage ? (
          <img
            src={resolveAttachmentUrl(src)}
            alt={name || "Group"}
            onError={() => setImgFailed(true)}
          />
        ) : (
          <i className="fa fa-users" />
        )}
      </div>
    );
  }

  return (
    <div className={`crm-chat-avatar ${size} ${showImage ? "has-image" : ""}`}>
      {showImage ? (
        <img
          src={resolveAttachmentUrl(src)}
          alt={name || "User"}
          onError={() => setImgFailed(true)}
        />
      ) : (
        <span>{getInitials(name)}</span>
      )}
    </div>
  );
};

export const getRoleBadgeClass = (role = "") => {
  const r = String(role || "").toLowerCase().trim();
  if (
    r.includes("doctor") ||
    r.includes("dr.") ||
    r.includes("surgeon") ||
    r.includes("physician")
  ) {
    return "crm-role-doctor";
  }
  if (r.includes("nurse")) {
    return "crm-role-nurse";
  }
  if (r.includes("admin") || r.includes("director")) {
    return "crm-role-admin";
  }
  if (r.includes("patient")) {
    return "crm-role-patient";
  }
  if (
    r.includes("reception") ||
    r.includes("coord") ||
    r.includes("manager") ||
    r.includes("staff")
  ) {
    return "crm-role-staff";
  }
  return "crm-role-default";
};

export const normalizeDisplayRole = (role = "") => {
  const r = String(role || "").trim();
  if (!r) return "";
  if (r.toLowerCase() === "mysql") return "Patient";
  return r;
};

export const RoleBadge = ({ role, size = "" }) => {
  const roleStr = normalizeDisplayRole(role);
  if (!roleStr) return null;
  const cls = getRoleBadgeClass(roleStr);
  return (
    <span
      className={`crm-role-badge ${cls} ${size}`}
      title={`Role: ${roleStr}`}
    >
      {roleStr}
    </span>
  );
};

export const UserTypeBadge = ({ type, db, size = "" }) => {
  if (!type && !db) return null;
  const t = String(type || "").toLowerCase();
  const d = String(db || "").toLowerCase();
  const isPatient = t === "patient";
  const isAttendant = t === "attendant" || d === "attendant";
  return (
    <span
      className={`crm-user-type-tag ${isPatient ? "patient" : isAttendant ? "attendant" : "staff"} ${size}`}
      style={
        isAttendant
          ? {
              backgroundColor: "#fef3c7",
              color: "#92400e",
              borderColor: "#fde68a",
            }
          : undefined
      }
      title={
        db
          ? `Source: ${db}`
          : isPatient
            ? "Patient"
            : isAttendant
              ? "Attendant"
              : "CRM Staff"
      }
    >
      <i
        className={`fa ${
          isPatient
            ? "fa-user-injured"
            : isAttendant
              ? "fa-user-friends"
              : "fa-user-tie"
        } me-1`}
      />
      {isPatient ? "Patient" : isAttendant ? "Attendant" : "Staff"}
    </span>
  );
};

const isGroupSystemText = (text = "") => {
  if (!text) return false;
  return (
    /^.+\s+created\s+group\s+/i.test(text) ||
    /^.+\s+added\s+.+\s+to\s+the\s+group$/i.test(text) ||
    /^.+\s+removed\s+.+\s+from\s+the\s+group$/i.test(text) ||
    /^.+\s+left\s+the\s+group$/i.test(text) ||
    /^.+\s+(updated|changed|renamed)\s+(the\s+)?group/i.test(text)
  );
};

const isGroupAdminUser = (chat, userId, memberObj = null) => {
  if (memberObj && typeof memberObj.isAdmin === "boolean") {
    return memberObj.isAdmin;
  }
  if (!chat || !userId) return false;
  const uid = String(userId);
  if (Array.isArray(chat.admins) && chat.admins.length > 0) {
    return chat.admins.some((a) => String(a) === uid);
  }
  return Boolean(chat.admin) && String(chat.admin) === uid;
};

const normalizeChat = (item = {}) => {
  const isGroup = !!(
    item.isGroup ||
    item.status === "group" ||
    String(item.chatId || "").startsWith("group_")
  );
  const other = item.otherUser || {};
  const isOnline = isGroup
    ? false
    : !!(
      item.isOnline ??
      other.isOnline ??
      (item.status === "online" || other.status === "online")
    );
  let chatName = "";
  if (isGroup) {
    chatName = item.chatName || item.name || "Group Conversation";
  } else {
    // For 1-to-1 direct chats, show ONLY the other user's name
    if (other.name && typeof other.name === "string" && !other.name.includes(" & ")) {
      chatName = other.name;
    } else {
      const raw = String(other.name || item.chatName || item.name || "").trim();
      if (raw.includes(" & ")) {
        const parts = raw.split(" & ").map((p) => p.trim());
        const otherPart = parts.find(
          (p) => !/admin/i.test(p) && !/crm/i.test(p) && p.toLowerCase() !== "you",
        );
        chatName = otherPart || parts[1] || parts[0];
      } else {
        chatName = raw || `User ${other.userId || item.contactUserId || ""}`;
      }
    }
  }

  const profileImage = isGroup
    ? item.groupLogo || item.profileImage || null
    : other.profileImage ||
    other.profile_image ||
    other.image ||
    item.profileImage ||
    null;

  const role =
    other.role ||
    item.role ||
    (isGroup ? "Group" : "User");

  const userType =
    other.userType ||
    item.userType ||
    (String(role).toLowerCase() === "patient" ? "patient" : "staff");

  const members = (() => {
    const raw =
      item.participants ||
      item.members ||
      item.users ||
      item.groupMembers ||
      [];
    return Array.isArray(raw)
      ? raw
        .map((m) => {
          if (typeof m !== "object" || !m) return m;
          const uid = String(m.userId || m.user_id || m._id || m.id || "");
          const mRole = m.role || "Member";
          const mUserType =
            m.userType ||
            (String(mRole).toLowerCase() === "patient" ? "patient" : "staff");
          return {
            userId: uid,
            name:
              m.name ||
              m.patient_name ||
              m.fullname ||
              m.username ||
              m.enq_userName ||
              `User ${uid}`,
            email: m.email || "",
            phone: m.phone || m.mobile || m.contact_no || "",
            image: m.profileImage || m.profile_image || m.image || null,
            role: mRole,
            userType: mUserType,
            db: m.db || null,
          };
        })
        .filter((m) => m && (typeof m !== "object" || m.userId))
      : [];
  })();

  const memberIds = (() => {
    const raw =
      item.memberIds ||
      item.member_ids ||
      item.members ||
      item.users ||
      item.participants ||
      item.groupMembers ||
      item.user_ids ||
      [];
    return Array.isArray(raw)
      ? raw
        .map((m) =>
          String(
            typeof m === "object" ? m.userId || m.user_id || m._id || m.id : m,
          ),
        )
        .filter(Boolean)
      : [];
  })();

  const rawLastMsg = item.lastMessage || (item.attachment ? "📎 Attachment" : "");
  const rawLastMsgType = String(
    item.lastMessageType || item.lastMsgType || item.messageType || "",
  )
    .toLowerCase()
    .trim();
  const isSystemLastMsg =
    item.isSystemMessage === true ||
    item.isSystemMessage === "true" ||
    item.lastMessageIsSystem === true ||
    item.lastMessageIsSystem === "true" ||
    ["group_created", "member_added", "member_removed", "group_updated", "system"].includes(
      rawLastMsgType,
    ) ||
    isGroupSystemText(rawLastMsg);
  const lastMessageMentionedUserIds = Array.isArray(item.lastMessageMentionedUserIds)
    ? item.lastMessageMentionedUserIds.map(String)
    : [];
  const lastMessageHasMentions =
    Boolean(item.lastMessageHasMentions) ||
    rawLastMsgType === "group_mention" ||
    lastMessageMentionedUserIds.length > 0;

  return {
    chatId: item.chatId,
    chatName,
    isGroup,
    groupLogo: isGroup ? profileImage : null,
    profileImage: profileImage || null,
    role,
    userType,
    admin: String(item.admin || item.createdBy || item.adminId || ""),
    admins: Array.isArray(item.admins)
      ? item.admins.map((a) => String(a)).filter(Boolean)
      : item.admin || item.createdBy || item.adminId
        ? [String(item.admin || item.createdBy || item.adminId)]
        : [],
    members,
    memberIds,
    lastMessage: rawLastMsg,
    lastMessageType: rawLastMsgType,
    lastMessageHasMentions,
    lastMessageMentionedUserIds,
    isSystemMessage: isSystemLastMsg,
    lastMessageAt: item.lastMessageAt || item.updatedAt || null,
    unreadCount: Number(item.unreadCount || 0),
    isOnline,
    status: isGroup
      ? "group"
      : isOnline
        ? "online"
        : item.status || other.status || "offline",
    otherUser: isGroup
      ? null
      : {
        userId: String(other.userId ?? item.contactUserId ?? ""),
        name: chatName,
        profileImage: profileImage || null,
        role,
        userType,
        isOnline,
        status: isOnline ? "online" : other.status || "offline",
        lastActivity: other.lastActivity || null,
      },
  };
};

/** Socket/REST payloads sometimes nest the message object. */
const unwrapRawMessage = (raw) => {
  if (!raw || typeof raw !== "object") return raw || {};
  if (
    raw.message &&
    typeof raw.message === "object" &&
    !Array.isArray(raw.message)
  ) {
    return {
      ...raw.message,
      chatId: raw.chatId || raw.message.chatId,
    };
  }
  if (raw.data && typeof raw.data === "object" && !Array.isArray(raw.data)) {
    return unwrapRawMessage(raw.data);
  }
  if (
    raw.payload &&
    typeof raw.payload === "object" &&
    !Array.isArray(raw.payload)
  ) {
    return unwrapRawMessage(raw.payload);
  }
  return raw;
};

const extractAttachmentInfo = (msg = {}) => {
  let rawAttachment =
    msg.attachment ??
    msg.attachmentUrl ??
    msg.file ??
    msg.mediaUrl ??
    msg.media ??
    msg.image ??
    msg.document ??
    msg.doc ??
    msg.filePath ??
    msg.url ??
    null;

  if (Array.isArray(rawAttachment)) {
    rawAttachment = rawAttachment[0];
  } else if (Array.isArray(msg.attachments) && msg.attachments.length > 0) {
    rawAttachment = msg.attachments[0];
  } else if (Array.isArray(msg.files) && msg.files.length > 0) {
    rawAttachment = msg.files[0];
  }

  let attachmentUrl = "";
  let attachmentName =
    msg.attachmentName ||
    msg.fileName ||
    msg.filename ||
    msg.name ||
    msg.originalName ||
    msg.originalname ||
    "";
  let attachmentType =
    msg.attachmentType ||
    msg.fileType ||
    msg.mimeType ||
    msg.mimetype ||
    msg.type ||
    "";
  let attachmentSize =
    msg.attachmentSize ||
    msg.fileSize ||
    msg.size ||
    null;

  if (typeof rawAttachment === "string") {
    attachmentUrl = rawAttachment;
  } else if (rawAttachment && typeof rawAttachment === "object") {
    attachmentUrl =
      rawAttachment.url ||
      rawAttachment.path ||
      rawAttachment.file ||
      rawAttachment.filePath ||
      rawAttachment.filename ||
      rawAttachment.fileName ||
      rawAttachment.location ||
      rawAttachment.src ||
      rawAttachment.uri ||
      "";
    attachmentName =
      attachmentName ||
      rawAttachment.name ||
      rawAttachment.fileName ||
      rawAttachment.filename ||
      rawAttachment.originalName ||
      rawAttachment.originalname ||
      "";
    attachmentType =
      attachmentType ||
      rawAttachment.type ||
      rawAttachment.mimeType ||
      rawAttachment.mimetype ||
      rawAttachment.fileType ||
      "";
    attachmentSize =
      attachmentSize ||
      rawAttachment.size ||
      rawAttachment.fileSize ||
      null;
  }

  if (!attachmentName && attachmentUrl && typeof attachmentUrl === "string") {
    attachmentName = attachmentUrl.split("/").pop() || "Attachment";
  }

  return {
    attachment: attachmentUrl || null,
    attachmentName,
    attachmentType,
    attachmentSize,
  };
};

const extractAllAttachments = (msg = {}) => {
  const rawList =
    Array.isArray(msg.attachments) && msg.attachments.length > 0
      ? msg.attachments
      : Array.isArray(msg.files) && msg.files.length > 0
        ? msg.files
        : msg.attachment
          ? [msg.attachment]
          : msg.attachmentUrl
            ? [msg.attachmentUrl]
            : [];

  return rawList
    .map((item) => {
      if (!item) return null;
      if (typeof item === "string") {
        const name = item.split("/").pop()?.split("?")[0] || "Attachment";
        return { url: item, name, type: "", size: null };
      }
      if (typeof item === "object") {
        const url =
          item.url ||
          item.path ||
          item.file ||
          item.filePath ||
          item.filename ||
          item.fileName ||
          item.location ||
          item.src ||
          "";
        if (!url) return null;
        const name =
          item.name ||
          item.originalname ||
          item.originalName ||
          item.fileName ||
          item.filename ||
          String(url).split("/").pop()?.split("?")[0] ||
          "Attachment";
        const type = item.mimetype || item.mimeType || item.type || "";
        const size = item.size || item.fileSize || null;
        return { url, name, type, size };
      }
      return null;
    })
    .filter(Boolean);
};

const getEmojiOnlyStyle = (text) => {
  const trimmed = String(text || "").trim();
  if (!trimmed) return null;
  const compact = trimmed.replace(/\s+/g, "");
  if (!/\p{Extended_Pictographic}/u.test(compact)) return null;
  const emojiOnlyRegex = /^(?:\p{Extended_Pictographic}|\uFE0F|\u200D|\p{Emoji_Modifier})+$/u;
  if (!emojiOnlyRegex.test(compact)) return null;

  let count = 0;
  if (typeof Intl !== "undefined" && Intl.Segmenter) {
    const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    count = Array.from(seg.segment(compact)).length;
  } else {
    count = Array.from(compact.replace(/[\uFE0F\u200D]/g, "")).length;
  }
  if (count === 1) return { fontSize: "42px", lineHeight: 1.15, padding: "2px 0" };
  if (count >= 2 && count <= 3) return { fontSize: "30px", lineHeight: 1.2, padding: "2px 0" };
  return null;
};

const normalizeMessage = (raw = {}, crmUserId) => {
  const msg = unwrapRawMessage(raw);
  const senderId = String(
    msg.senderUserId ??
    msg.senderId ??
    msg.fromUserId ??
    msg.sender?._id ??
    msg.sender?.id ??
    "",
  );
  const text = String(msg.message ?? msg.text ?? "").trim();
  const createdAt =
    msg.createdAt || msg.timestamp || msg.date || new Date().toISOString();
  const mine =
    senderId === String(crmUserId) ||
    msg.isMine === true ||
    msg.senderRole === "crm" ||
    msg.senderType === "crm" ||
    msg.sender === "crm";
  const status = String(msg.status || msg.readStatus || "").toLowerCase();
  const isRead = !!(
    msg.isRead === true ||
    msg.read === true ||
    msg.seen === true ||
    msg.isSeen === true ||
    status === "read" ||
    status === "seen"
  );

  const { attachment, attachmentName, attachmentType, attachmentSize } =
    extractAttachmentInfo(msg);
  const attachments = extractAllAttachments(msg);

  const isGroup = !!(
    msg.isGroup ||
    String(msg.chatId || "").startsWith("group_")
  );

  const senderName =
    msg.senderName ||
    msg.sender?.name ||
    msg.sender?.patient_name ||
    (mine ? "You" : "");

  const senderRole = normalizeDisplayRole(
    msg.senderRole ||
    msg.sender?.role ||
    msg.role ||
    "",
  );

  const receiverRole = normalizeDisplayRole(
    msg.receiverRole ||
    msg.receiver?.role ||
    "",
  );

  const msgId = String(
    msg._id ||
    msg.id ||
    msg.messageId ||
    msg.msgId ||
    msg.uuid ||
    `msg-${senderId}-${createdAt}-${attachmentName || ""}-${text.slice(0, 20)}-${Math.random().toString(36).slice(2, 7)}`,
  );

  let callInfo = null;
  const rawCallInfo = msg.callInfo || raw?.callInfo || msg.data?.callInfo || null;
  const VALID_CALL_STATUSES = new Set([
    "missed",
    "cancelled",
    "canceled",
    "declined",
    "rejected",
    "busy",
    "ended",
  ]);

  if (rawCallInfo && typeof rawCallInfo === "object") {
    const rawStatus = String(rawCallInfo.status || "").toLowerCase().trim();
    const callId = String(rawCallInfo.callId || rawCallInfo.id || rawCallInfo._id || "").trim();
    if (callId && VALID_CALL_STATUSES.has(rawStatus)) {
      callInfo = {
        callId,
        callType: String(rawCallInfo.callType || "audio").toLowerCase().includes("video") ? "video" : "audio",
        status: rawStatus === "canceled" ? "cancelled" : rawStatus === "declined" ? "rejected" : rawStatus,
        durationSeconds: Number(rawCallInfo.durationSeconds) || 0,
      };
    }
  }

  // Backward-compatible fallback: Parse callInfo ONLY from genuine legacy call log strings
  if (!callInfo) {
    const hasCallEmoji = text.startsWith("📞") || text.startsWith("📹");
    const isStrictCallPattern =
      /^(📞|📹)?\s*(missed|cancelled|canceled|declined|rejected)?\s*(audio|video)\s*call\b/i.test(text) &&
      /(ended|declined|missed|cancelled|canceled|busy|\(\s*busy\s*\))/i.test(text);

    if (hasCallEmoji || isStrictCallPattern) {
      const lower = text.toLowerCase();
      const isVideo = lower.includes("video") || text.includes("📹");
      let status = null;
      if (lower.includes("missed")) status = "missed";
      else if (lower.includes("cancelled") || lower.includes("canceled")) status = "cancelled";
      else if (lower.includes("declined") || lower.includes("rejected")) status = "rejected";
      else if (lower.includes("busy")) status = "busy";
      else if (lower.includes("ended")) status = "ended";

      if (status) {
        callInfo = {
          callId: msgId || `call_legacy_${senderId}_${createdAt}`,
          callType: isVideo ? "video" : "audio",
          status,
          durationSeconds: 0,
          synthesized: true,
        };
      }
    }
  }

  const messageType =
    msg.messageType || msg.type || (callInfo ? "call" : "text");
  const isSystemTextPattern =
    isGroup &&
    !attachment &&
    !callInfo &&
    (
      /^.+\s+created\s+group\s+/i.test(text) ||
      /^.+\s+added\s+.+\s+to\s+the\s+group$/i.test(text) ||
      /^.+\s+removed\s+.+\s+from\s+the\s+group$/i.test(text) ||
      /^.+\s+left\s+the\s+group$/i.test(text) ||
      /^.+\s+(updated|changed|renamed)\s+(the\s+)?group/i.test(text)
    );
  const isSystemMessage =
    msg.isSystemMessage === true ||
    msg.isSystemMessage === "true" ||
    ["group_created", "member_added", "member_removed", "group_updated"].includes(
      String(messageType).toLowerCase(),
    ) ||
    isSystemTextPattern;

  const isDeleted =
    Boolean(msg.isDeleted) ||
    String(messageType).toLowerCase() === "deleted";

  return {
    _id: msgId,
    chatId: msg.chatId,
    message: isDeleted ? "This message was deleted" : text,
    type: isDeleted ? "deleted" : msg.type || messageType,
    messageType: isDeleted ? "deleted" : messageType,
    isSystemMessage,
    isEdited: Boolean(msg.isEdited),
    editedAt: msg.editedAt || null,
    isDeleted,
    deletedAt: msg.deletedAt || null,
    deletedBy: msg.deletedBy || null,
    callInfo,
    attachment: isDeleted ? null : attachment,
    attachments: isDeleted ? [] : attachments,
    attachmentName,
    attachmentType,
    attachmentSize,
    senderUserId: senderId,
    senderName,
    senderRole,
    receiverUserId: String(msg.receiverUserId ?? msg.receiverId ?? ""),
    receiverRole,
    isRead,
    isGroup,
    source: msg.source || null,
    mentions: Array.isArray(msg.mentions) ? msg.mentions : [],
    whatsappDelivery: msg.whatsappDelivery || null,
    createdAt,
    mine,
  };
};

const MAP_URL_REGEX = /^https?:\/\/(?:maps\.app\.goo\.gl\/|goo\.gl\/maps\/|(?:www\.)?google\.[^/\s]+\/maps|maps\.google\.|maps\.apple\.com\/|(?:www\.)?openstreetmap\.org\/|(?:www\.)?waze\.com\/)/i;
const URL_SPLIT_REGEX = /(https?:\/\/[^\s<>"']+)/gi;

const renderTextWithLinks = (str, isMine = false, keyPrefix = "txt") => {
  if (!str) return null;
  const segments = String(str).split(URL_SPLIT_REGEX);
  return segments.map((seg, i) => {
    if (!seg) return null;
    if (/^https?:\/\/[^\s<>"']+$/i.test(seg)) {
      // Strip trailing punctuation like ., ), !, ? if not part of URL
      const match = seg.match(/^(.*?)([.,!?;:)]*)$/);
      const url = match ? match[1] : seg;
      const trailing = match ? match[2] : "";
      const isMap = MAP_URL_REGEX.test(url);

      if (isMap) {
        return (
          <React.Fragment key={`${keyPrefix}-${i}`}>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              title={`Open Map: ${url}`}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "6px 10px",
                margin: "2px 0",
                borderRadius: "10px",
                textDecoration: "none",
                background: isMine ? "rgba(255, 255, 255, 0.18)" : "#eff6ff",
                border: isMine ? "1px solid rgba(255, 255, 255, 0.35)" : "1px solid #bfdbfe",
                color: isMine ? "#ffffff" : "#1d4ed8",
                maxWidth: "100%",
                verticalAlign: "middle",
              }}
            >
              <span
                style={{
                  width: "28px",
                  height: "28px",
                  borderRadius: "8px",
                  background: isMine ? "rgba(255, 255, 255, 0.22)" : "#dbeafe",
                  color: isMine ? "#ffffff" : "#dc2626",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  fontSize: "14px",
                }}
              >
                <i className="fa-solid fa-location-dot" />
              </span>
              <span style={{ minWidth: 0, display: "flex", flexDirection: "column", lineHeight: 1.25 }}>
                <span style={{ fontWeight: 700, fontSize: "12.5px", display: "flex", alignItems: "center", gap: "5px" }}>
                  Google Maps Location
                  <i className="fa-solid fa-arrow-up-right-from-square" style={{ fontSize: "10px", opacity: 0.85 }} />
                </span>
                <span
                  style={{
                    fontSize: "11px",
                    opacity: 0.85,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    maxWidth: "220px",
                    textDecoration: "underline",
                  }}
                >
                  {url}
                </span>
              </span>
            </a>
            {trailing}
          </React.Fragment>
        );
      }

      return (
        <React.Fragment key={`${keyPrefix}-${i}`}>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            style={{
              color: isMine ? "#ffffff" : "#0284c7",
              textDecoration: "underline",
              wordBreak: "break-all",
            }}
          >
            {url}
          </a>
          {trailing}
        </React.Fragment>
      );
    }
    return <React.Fragment key={`${keyPrefix}-${i}`}>{seg}</React.Fragment>;
  });
};

const renderMessageWithMentions = (text, mentions = [], isMine = false, selfUserId = "") => {
  if (!text) return null;
  if (!Array.isArray(mentions) || mentions.length === 0) {
    return renderTextWithLinks(text, isMine, "plain");
  }

  const tokens = mentions
    .map((m) => ({
      ...m,
      token: m?.mentionText || (m?.name ? `@${m.name}` : ""),
    }))
    .filter((m) => m.token);

  if (tokens.length === 0) return renderTextWithLinks(text, isMine, "nomention");

  // Sort longest token first so "@TestUser VISHAL" matches before "@TestUser"
  const sorted = [...tokens].sort((a, b) => b.token.length - a.token.length);
  const escaped = sorted.map((m) => m.token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = String(text).split(regex);

  return parts.map((part, idx) => {
    const matched = sorted.find(
      (m) => m.token.toLowerCase() === part.toLowerCase(),
    );
    if (!matched) {
      return (
        <React.Fragment key={idx}>
          {renderTextWithLinks(part, isMine, `seg-${idx}`)}
        </React.Fragment>
      );
    }
    const isSelf =
      !isMine &&
      selfUserId &&
      matched.userId != null &&
      String(matched.userId) === String(selfUserId);
    return (
      <span
        key={idx}
        className={`crm-chat-mention-tag ${isMine ? "is-mine" : ""} ${isSelf ? "is-self" : ""}`}
        title={matched.role ? `${matched.name} (${matched.role})` : matched.name}
      >
        {part}
      </span>
    );
  });
};

const dedupeMessageList = (list = []) => {
  const seenIds = new Set();
  const out = [];
  for (const m of list) {
    if (!m) continue;
    if (m._id && seenIds.has(m._id)) continue;
    if (m._id) seenIds.add(m._id);
    out.push(m);
  }
  return out;
};

/** Merge a realtime message into local state without doubling echoes. */
const mergeIncomingMessage = (prev = [], msg) => {
  if (!msg) return prev;
  if (!msg.message && !msg.attachment && (!msg.callInfo || !msg.callInfo.callId)) return prev;

  // 1. If exact ID exists, update it in-place
  if (msg._id && prev.some((m) => m._id === msg._id)) {
    return prev.map((m) =>
      m._id === msg._id
        ? {
          ...m,
          ...msg,
          isRead: !!(m.isRead || msg.isRead),
          createdAt: msg.createdAt || m.createdAt,
        }
        : m,
    );
  }

  // 2. Check if this resolves a specific pending optimistic message
  const msgTs = new Date(msg.createdAt).getTime();
  let replacedOptimistic = false;

  const updated = prev.map((m) => {
    if (
      !replacedOptimistic &&
      String(m._id).startsWith("local-") &&
      m.mine &&
      String(m.chatId) === String(msg.chatId)
    ) {
      const mTs = new Date(m.createdAt).getTime();
      const timeDiff = Math.abs(mTs - msgTs);
      const isTimeClose = Number.isNaN(timeDiff) || timeDiff < 60000;

      const bothAttachments = !!(m.attachment && msg.attachment);
      const matchingText = !!(
        m.message &&
        msg.message &&
        m.message === msg.message
      );

      if ((bothAttachments || matchingText) && isTimeClose) {
        replacedOptimistic = true;
        return {
          ...m,
          ...msg,
          _id: msg._id || m._id,
          isRead: !!(m.isRead || msg.isRead),
          createdAt: msg.createdAt || m.createdAt,
        };
      }
    }
    return m;
  });

  if (replacedOptimistic) {
    // If multiple duplicate instances of msg._id exist, keep only the first
    const seen = new Set();
    return updated.filter((m) => {
      if (!m._id) return true;
      if (seen.has(m._id)) return false;
      seen.add(m._id);
      return true;
    });
  }

  // 3. Prevent duplicate: if msg._id is already present, don't append again
  if (msg._id && prev.some((m) => m._id === msg._id)) {
    return prev;
  }

  // 4. Otherwise append as a new distinct message
  return [...prev, msg];
};

/** WhatsApp-style ticks — only for CRM (mine) messages with authentic SVG paths. */
const MessageTicks = ({ msg }) => {
  if (!msg?.mine) return null;
  const pending = String(msg._id || "").startsWith("local-");
  const seen = !!msg.isRead;
  return (
    <span
      className={`crm-chat-ticks ${pending ? "is-pending" : seen ? "is-seen" : "is-unseen"}`}
      title={pending ? "Sending…" : seen ? "Seen" : "Delivered"}
      aria-label={pending ? "Sending" : seen ? "Seen" : "Delivered"}
    >
      {pending ? (
        <svg viewBox="0 0 16 15" width="15" height="14" fill="currentColor">
          <path d="M10.91 3.316l-.478-.372a.365.365 0 0 0-.51.063L4.566 9.879a.32.32 0 0 1-.484.033L1.891 7.769a.366.366 0 0 0-.515.006l-.423.433a.364.364 0 0 0 .006.514l3.258 3.185c.143.14.361.125.484-.033l6.272-8.048a.365.365 0 0 0-.063-.51z" />
        </svg>
      ) : (
        <svg viewBox="0 0 16 15" width="16" height="15" fill="currentColor">
          <path d="m15.01 3.316-.478-.372a.365.365 0 0 0-.51.063L8.666 9.879a.32.32 0 0 1-.484.033l-.358-.325a.319.319 0 0 0-.484.032l-.378.483a.418.418 0 0 0 .036.541l1.32 1.266c.143.14.361.125.484-.033l6.272-8.048a.366.366 0 0 0-.064-.512zm-4.1 0-.478-.372a.365.365 0 0 0-.51.063L4.566 9.879a.32.32 0 0 1-.484.033L1.891 7.769a.366.366 0 0 0-.515.006l-.423.433a.364.364 0 0 0 .006.514l3.258 3.185c.143.14.361.125.484-.033l6.272-8.048a.365.365 0 0 0-.063-.51z" />
        </svg>
      )}
    </span>
  );
};

export default function Messages() {
  const location = useLocation();
  const navigate = useNavigate();
  const userRole = (localStorage.getItem("Role") || "").toLowerCase();
  const permissionsRaw = localStorage.getItem("permissionArray") || "";
  const permissionsList = permissionsRaw.split(",").map((p) => p.trim());
  const canAccessMessages =
    userRole === "admin" ||
    permissionsList.includes("/Messages") ||
    permissionsList.includes("Messages") ||
    permissionsList.includes("/messages") ||
    permissionsList.includes("messages");

  useEffect(() => {
    if (!canAccessMessages) {
      navigate("/Admin/no-permission", { replace: true });
    }
  }, [canAccessMessages, navigate]);

  const crmUserId = getUserId();
  const messagesEndRef = useRef(null);
  const activeChatIdRef = useRef(null);
  const sendingRef = useRef(false);
  const seenMessageIdsRef = useRef(new Set());
  const fileInputRef = useRef(null);

  const [chats, setChats] = useState([]);
  const [activeChat, setActiveChat] = useState(null);

  // Sync active chat id with global notification manager so toasts aren't shown for current conversation
  useEffect(() => {
    setViewingChatId(activeChat?.chatId || null);
    return () => setViewingChatId(null);
  }, [activeChat?.chatId]);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const draftInputRef = useRef(null);
  const [mentionPopupOpen, setMentionPopupOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionAnchorIndex, setMentionAnchorIndex] = useState(-1);
  const [mentionMembers, setMentionMembers] = useState([]);
  const [mentionLoading, setMentionLoading] = useState(false);
  const [mentionActiveIdx, setMentionActiveIdx] = useState(0);
  const [selectedMentions, setSelectedMentions] = useState([]);
  const [attachmentFiles, setAttachmentFiles] = useState([]); // [{ file, previewUrl }]
  const [search, setSearch] = useState("");
  const [chatFilterTab, setChatFilterTab] = useState("all"); // 'all' | 'direct' | 'groups'
  const [listLoading, setListLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendingWhatsAppId, setSendingWhatsAppId] = useState(null);
  const [notifyingWhatsApp, setNotifyingWhatsApp] = useState(false);
  const [sendAlsoWhatsApp, setSendAlsoWhatsApp] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editingMessageText, setEditingMessageText] = useState("");
  const [savingEditMessage, setSavingEditMessage] = useState(false);
  const [deletingMessageId, setDeletingMessageId] = useState(null);
  const [deletingChatId, setDeletingChatId] = useState(null);
  const [isSelectChatsMode, setIsSelectChatsMode] = useState(false);
  const [selectedChatIds, setSelectedChatIds] = useState([]);
  const [bulkDeletingChats, setBulkDeletingChats] = useState(false);
  const [openMenuMessageId, setOpenMenuMessageId] = useState(null);
  const [openMenuDirection, setOpenMenuDirection] = useState("up");
  const [onlineUsersMap, setOnlineUsersMap] = useState({});
  const [socketOnline, setSocketOnline] = useState(false);
  const [userRemovedFromActiveChat, setUserRemovedFromActiveChat] =
    useState(false);

  // Message pagination & infinite scroll states
  const [chatPagination, setChatPagination] = useState({
    page: 1,
    limit: 100,
    total: 0,
    pages: 1,
    hasMore: false,
  });
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [loadingAllHistory, setLoadingAllHistory] = useState(false);
  const threadBodyRef = useRef(null);
  const skipAutoScrollBottomRef = useRef(false);
  const loadingChatIdRef = useRef(null);
  const backgroundHistoryLoadedRef = useRef(new Set());
  const handledNavKeyRef = useRef(null);
  const chatsRef = useRef(chats);
  chatsRef.current = chats;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const prevMsgLenRef = useRef(0);
  const prevLastMsgIdRef = useRef(null);
  const activeChatRef = useRef(activeChat);
  activeChatRef.current = activeChat;

  // Call states
  const [incomingCall, setIncomingCall] = useState(null);
  const [outgoingCall, setOutgoingCall] = useState(null);
  const [activeCall, setActiveCall] = useState(null);
  const [missedCallsCount, setMissedCallsCount] = useState(0);
  const rawMissedCallsRef = useRef(0);

  const applyMissedCallsCount = useCallback(
    (rawCount) => {
      const total = Number(rawCount) || 0;
      rawMissedCallsRef.current = total;
      if (!crmUserId) {
        setMissedCallsCount(total);
        return;
      }
      const key = `crm_calls_seen_count_${crmUserId}`;
      if (total <= 0) {
        try {
          localStorage.removeItem(key);
        } catch (_) { }
        setMissedCallsCount(0);
        return;
      }
      let seen = 0;
      try {
        seen = Number(localStorage.getItem(key) || 0) || 0;
      } catch (_) { }
      setMissedCallsCount(Math.max(0, total - seen));
    },
    [crmUserId],
  );

  const handleMissedCallsSeen = useCallback(
    (nextCount) => {
      if (nextCount === 0) {
        if (crmUserId && rawMissedCallsRef.current > 0) {
          try {
            localStorage.setItem(
              `crm_calls_seen_count_${crmUserId}`,
              String(rawMissedCallsRef.current),
            );
          } catch (_) { }
        }
        setMissedCallsCount(0);
      } else {
        setMissedCallsCount(nextCount);
      }
    },
    [crmUserId],
  );

  // Modals state
  const [isNewChatOpen, setIsNewChatOpen] = useState(false);
  const [newChatSearch, setNewChatSearch] = useState("");
  const [newChatType, setNewChatType] = useState("all"); // 'all' | 'staff' | 'patient'
  const [newChatUsers, setNewChatUsers] = useState([]);
  const [newChatLoading, setNewChatLoading] = useState(false);
  const [newChatPage, setNewChatPage] = useState(1);
  const [newChatHasMore, setNewChatHasMore] = useState(false);
  const [newChatLoadingMore, setNewChatLoadingMore] = useState(false);

  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false);
  const [candidateType, setCandidateType] = useState("all"); // 'all' | 'staff' | 'patient'
  const [isGroupInfoOpen, setIsGroupInfoOpen] = useState(false);
  const [lightboxImage, setLightboxImage] = useState(null);
  const [lightboxGallery, setLightboxGallery] = useState({ images: [], index: 0 });

  const openLightbox = (url, galleryUrls = [], idx = 0) => {
    setLightboxImage(url);
    setLightboxGallery({
      images: Array.isArray(galleryUrls) && galleryUrls.length > 0 ? galleryUrls : [url],
      index: idx,
    });
  };

  // Create Group Form state
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupLogoFile, setNewGroupLogoFile] = useState(null);
  const [newGroupLogoPreview, setNewGroupLogoPreview] = useState("");
  const [updatingGroupInfo, setUpdatingGroupInfo] = useState(false);
  const [editGroupName, setEditGroupName] = useState("");
  const [candidateSearch, setCandidateSearch] = useState("");
  const [candidateMembers, setCandidateMembers] = useState([]);
  const [candidateLoading, setCandidateLoading] = useState(false);
  const [candidatePage, setCandidatePage] = useState(1);
  const [candidateHasMore, setCandidateHasMore] = useState(false);
  const [candidateLoadingMore, setCandidateLoadingMore] = useState(false);
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);
  const [selectedMembersMap, setSelectedMembersMap] = useState({});
  const [creatingGroup, setCreatingGroup] = useState(false);

  // Add Members state
  const [isAddMemberSectionOpen, setIsAddMemberSectionOpen] = useState(false);
  const [addMemberSelectedIds, setAddMemberSelectedIds] = useState([]);
  const [addingMembers, setAddingMembers] = useState(false);
  const [addMemberError, setAddMemberError] = useState("");
  const [addMemberSearch, setAddMemberSearch] = useState("");
  const [addMemberType, setAddMemberType] = useState("all"); // 'all' | 'staff' | 'patient'
  const [addMemberUsers, setAddMemberUsers] = useState([]);
  const [addMemberLoading, setAddMemberLoading] = useState(false);
  const [addMemberPage, setAddMemberPage] = useState(1);
  const [addMemberHasMore, setAddMemberHasMore] = useState(false);
  const [addMemberLoadingMore, setAddMemberLoadingMore] = useState(false);

  // Patient Chat Allowed Roles (Admin / Sub-Admin)
  const canManagePatientChatRoles = isAdminUser() || isSubAdminUser();
  const [isChatRolesModalOpen, setIsChatRolesModalOpen] = useState(false);
  const [chatRolesLoading, setChatRolesLoading] = useState(false);
  const [chatRolesSaving, setChatRolesSaving] = useState(false);
  const [chatRolesError, setChatRolesError] = useState("");
  const [availableChatRoles, setAvailableChatRoles] = useState([]);
  const [defaultChatRoles, setDefaultChatRoles] = useState([]);
  const [selectedChatRoles, setSelectedChatRoles] = useState([]);
  const [chatRolesMeta, setChatRolesMeta] = useState({ updatedAt: null, updatedBy: null });

  // Emoji picker state
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const emojiPickerRef = useRef(null);

  // Close emoji picker when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        emojiPickerRef.current &&
        !emojiPickerRef.current.contains(e.target) &&
        !e.target.closest(".crm-chat-emoji-btn")
      ) {
        setShowEmojiPicker(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleEmojiClick = (emojiData) => {
    setDraft((prev) => prev + (emojiData.emoji || ""));
  };

  const scrollToBottom = useCallback((instant = false) => {
    const doScroll = () => {
      if (threadBodyRef.current) {
        threadBodyRef.current.scrollTop = threadBodyRef.current.scrollHeight;
      }
      messagesEndRef.current?.scrollIntoView({
        behavior: instant ? "auto" : "smooth",
      });
    };
    requestAnimationFrame(() => {
      doScroll();
      if (instant) {
        requestAnimationFrame(doScroll);
        setTimeout(doScroll, 80);
      }
    });
  }, []);

  const loadChatList = useCallback(async () => {
    if (!crmUserId) return;
    setListLoading(true);
    try {
      const list = await fetchChatList(crmUserId);
      const normalizedList = (list || []).map(normalizeChat);
      setChats(normalizedList);
      setActiveChat((curr) => {
        if (!curr || curr.isGroup) return curr;
        const fresh = normalizedList.find((c) => c.chatId === curr.chatId);
        if (!fresh) return curr;
        return {
          ...curr,
          isOnline: fresh.isOnline,
          status: fresh.status,
          otherUser: curr.otherUser
            ? {
              ...curr.otherUser,
              isOnline: fresh.isOnline,
              status: fresh.status,
            }
            : curr.otherUser,
        };
      });
    } catch (err) {
      console.error(err);
      toast.error(err?.response?.data?.message || "Failed to load chats");
    } finally {
      setListLoading(false);
    }
  }, [crmUserId]);

  const syncSidebarOnDeleteForMe = useCallback(
    (targetChatId, deletedMsgId) => {
      if (!targetChatId || !deletedMsgId) return;
      if (activeChatIdRef.current !== targetChatId) {
        loadChatList();
        return;
      }
      const currentMsgs = messagesRef.current || [];
      const wasLatest =
        currentMsgs.length > 0 &&
        String(currentMsgs[currentMsgs.length - 1]._id) === String(deletedMsgId);
      if (!wasLatest) return;

      const remaining = currentMsgs.filter(
        (m) => String(m._id) !== String(deletedMsgId),
      );
      const newLast = remaining[remaining.length - 1];
      const nextPreview = newLast
        ? newLast.isDeleted
          ? "This message was deleted"
          : newLast.message || (newLast.attachment ? "📎 Attachment" : "")
        : "";
      const nextType = newLast
        ? newLast.isDeleted
          ? "deleted"
          : newLast.messageType || "text"
        : "text";

      setChats((cPrev) =>
        cPrev.map((c) =>
          c.chatId === targetChatId
            ? {
              ...c,
              lastMessage: nextPreview,
              lastMessageType: nextType,
              lastMessageAt: newLast?.createdAt || c.lastMessageAt,
              lastMessageHasMentions: Boolean(newLast?.mentions?.length),
              lastMessageMentionedUserIds: Array.isArray(newLast?.mentions)
                ? newLast.mentions.map((x) => String(x?.userId || x)).filter(Boolean)
                : [],
            }
            : c,
        ),
      );
    },
    [loadChatList],
  );

  const loadRemainingHistoryInBackground = useCallback(
    async (targetChatId, fromPage, toPage, limit = 100) => {
      if (!targetChatId || fromPage > toPage) return;
      if (backgroundHistoryLoadedRef.current.has(targetChatId)) return;
      backgroundHistoryLoadedRef.current.add(targetChatId);
      try {
        setLoadingAllHistory(true);
        const pagePromises = [];
        for (let p = fromPage; p <= toPage; p++) {
          pagePromises.push(
            fetchChatMessages(targetChatId, {
              userId: crmUserId,
              page: p,
              limit,
            }).catch(() => ({ messages: [] }))
          );
        }
        const results = await Promise.all(pagePromises);
        if (activeChatIdRef.current !== targetChatId) return;

        let olderMessages = [];
        results.forEach((r) => {
          if (Array.isArray(r.messages)) {
            olderMessages = olderMessages.concat(r.messages);
          }
        });

        if (olderMessages.length > 0) {
          const container = threadBodyRef.current;
          const prevScrollHeight = container ? container.scrollHeight : 0;
          const prevScrollTop = container ? container.scrollTop : 0;

          skipAutoScrollBottomRef.current = true;
          setMessages((prev) => {
            const normalizedOlder = olderMessages.map((m) =>
              normalizeMessage(m, crmUserId)
            );
            const combined = dedupeMessageList(
              [...normalizedOlder, ...prev].sort(
                (a, b) =>
                  new Date(a.createdAt).getTime() -
                  new Date(b.createdAt).getTime()
              )
            );
            seenMessageIdsRef.current = new Set(
              combined.map((m) => m._id).filter(Boolean)
            );
            return combined;
          });

          setChatPagination((prev) => ({
            ...prev,
            hasMore: false,
            page: toPage,
          }));

          requestAnimationFrame(() => {
            if (container) {
              const heightDiff = container.scrollHeight - prevScrollHeight;
              container.scrollTop = prevScrollTop + heightDiff;
            }
          });
        } else {
          setChatPagination((prev) => ({ ...prev, hasMore: false }));
        }
      } catch (err) {
        console.warn("Background history load warning:", err);
      } finally {
        setLoadingAllHistory(false);
      }
    },
    [crmUserId]
  );

  const loadOlderMessages = useCallback(async () => {
    if (
      !activeChat?.chatId ||
      loadingOlder ||
      loadingAllHistory ||
      !chatPagination.hasMore
    ) {
      return;
    }
    const nextPage = (chatPagination.page || 1) + 1;
    const targetChatId = activeChat.chatId;
    setLoadingOlder(true);

    try {
      const result = await fetchChatMessages(targetChatId, {
        userId: crmUserId,
        page: nextPage,
        limit: chatPagination.limit || 100,
      });

      if (activeChatIdRef.current !== targetChatId) return;

      const newMsgs = (result.messages || []).map((m) =>
        normalizeMessage(m, crmUserId)
      );

      if (newMsgs.length > 0) {
        const container = threadBodyRef.current;
        const prevScrollHeight = container ? container.scrollHeight : 0;
        const prevScrollTop = container ? container.scrollTop : 0;

        skipAutoScrollBottomRef.current = true;
        setMessages((prev) => {
          const combined = dedupeMessageList(
            [...newMsgs, ...prev].sort(
              (a, b) =>
                new Date(a.createdAt).getTime() -
                new Date(b.createdAt).getTime()
            )
          );
          seenMessageIdsRef.current = new Set(
            combined.map((m) => m._id).filter(Boolean)
          );
          return combined;
        });

        setChatPagination((prev) => ({
          ...prev,
          page: nextPage,
          hasMore: Boolean(result.hasMore),
          total: result.total || prev.total,
          pages: result.pages || prev.pages,
        }));

        requestAnimationFrame(() => {
          if (container) {
            const heightDiff = container.scrollHeight - prevScrollHeight;
            container.scrollTop = prevScrollTop + heightDiff;
          }
        });
      } else {
        setChatPagination((prev) => ({ ...prev, hasMore: false }));
      }
    } catch (err) {
      console.error("Failed to load older messages:", err);
      toast.error("Failed to load older messages");
    } finally {
      setLoadingOlder(false);
    }
  }, [
    activeChat?.chatId,
    crmUserId,
    chatPagination,
    loadingOlder,
    loadingAllHistory,
  ]);

  const loadAllHistory = useCallback(async () => {
    if (!activeChat?.chatId || loadingAllHistory || !chatPagination.hasMore) return;
    const fromPage = (chatPagination.page || 1) + 1;
    const toPage =
      chatPagination.pages ||
      Math.ceil((chatPagination.total || 0) / (chatPagination.limit || 100));
    loadRemainingHistoryInBackground(
      activeChat.chatId,
      fromPage,
      toPage,
      chatPagination.limit || 100
    );
  }, [
    activeChat?.chatId,
    chatPagination,
    loadingAllHistory,
    loadRemainingHistoryInBackground,
  ]);

  const handleThreadScroll = useCallback(() => {
    const el = threadBodyRef.current;
    if (!el) return;
    // Only trigger if content actually overflows and user scrolled up to the very top (0)
    if (
      el.scrollTop === 0 &&
      el.scrollHeight > el.clientHeight + 120 &&
      chatPagination.hasMore &&
      !loadingOlder &&
      !loadingAllHistory
    ) {
      loadOlderMessages();
    }
  }, [chatPagination.hasMore, loadingOlder, loadingAllHistory, loadOlderMessages]);

  const openConversation = useCallback(
    async (chat, options = {}) => {
      if (!chat?.chatId || !crmUserId) return;
      const normalized = normalizeChat(chat);
      // Guard against concurrent double-load or re-opening already active loaded chat
      if (loadingChatIdRef.current === normalized.chatId) return;
      if (
        activeChatIdRef.current === normalized.chatId &&
        messages.length > 0 &&
        !options?.force
      ) {
        return;
      }
      loadingChatIdRef.current = normalized.chatId;
      activeChatIdRef.current = normalized.chatId;
      setActiveChat(normalized);
      markRecordRead("messages", normalized.chatId);
      setUserRemovedFromActiveChat(false);
      setMessagesLoading(true);
      setMessages([]);
      setChatPagination({ page: 1, limit: 100, total: 0, pages: 1, hasMore: false });
      setLoadingOlder(false);
      setLoadingAllHistory(false);
      skipAutoScrollBottomRef.current = false;
      try {
        joinChatRoom(normalized.chatId);
        const result = await fetchChatMessages(normalized.chatId, {
          userId: crmUserId,
          page: 1,
          limit: 100,
        });

        // Update activeChat with any enriched participants & admin info returned from messages API
        if (result.admin) normalized.admin = String(result.admin);
        if (Array.isArray(result.admins) && result.admins.length > 0) {
          normalized.admins = result.admins.map((a) => String(a));
        } else if (normalized.admin && (!Array.isArray(normalized.admins) || normalized.admins.length === 0)) {
          normalized.admins = [normalized.admin];
        }
        if (Array.isArray(result.participants) && result.participants.length > 0) {
          const freshParticipants = result.participants.map((p) => {
            const uid = String(p.userId || p.user_id || p._id || p.id || "");
            const pRole = p.role || "Member";
            const pType =
              p.userType ||
              (String(pRole).toLowerCase() === "patient" ? "patient" : "staff");
            return {
              userId: uid,
              name: p.name || p.patient_name || p.fullname || p.username || `User ${uid}`,
              email: p.email || "",
              phone: p.phone || p.mobile || "",
              image: p.profileImage || p.profile_image || p.image || null,
              role: pRole,
              userType: pType,
              db: p.db || null,
              isOnline: typeof p.isOnline === "boolean" ? p.isOnline : undefined,
              isAdmin: typeof p.isAdmin === "boolean" ? p.isAdmin : undefined,
            };
          });

          if (!normalized.isGroup) {
            const otherPart = freshParticipants.find(
              (p) => String(p.userId) !== String(crmUserId),
            );
            if (otherPart) {
              normalized.otherUser = {
                ...normalized.otherUser,
                ...otherPart,
                role: otherPart.role || normalized.otherUser?.role || "User",
                userType: otherPart.userType || normalized.otherUser?.userType || "",
              };
              if (otherPart.role) normalized.role = otherPart.role;
              if (otherPart.userType) normalized.userType = otherPart.userType;
            }
          } else {
            normalized.members = freshParticipants;
            normalized.memberIds = freshParticipants.map((p) => String(p.userId));
          }
          setActiveChat({ ...normalized });
        } else if (result.admin || (Array.isArray(result.admins) && result.admins.length > 0)) {
          setActiveChat({ ...normalized });
        }

        const sorted = dedupeMessageList(
          (result.messages || [])
            .map((m) => normalizeMessage(m, crmUserId))
            .sort(
              (a, b) =>
                new Date(a.createdAt).getTime() -
                new Date(b.createdAt).getTime(),
            ),
        );
        seenMessageIdsRef.current = new Set(
          sorted.map((m) => m._id).filter(Boolean),
        );
        setMessages(sorted);
        setChatPagination({
          page: result.page || 1,
          limit: result.limit || 100,
          total: result.total || sorted.length,
          pages: result.pages || 1,
          hasMore: Boolean(result.hasMore),
        });
        markChatReadSocket(normalized.chatId);
        markChatReadRest(normalized.chatId, crmUserId).catch(() => { });
        setChats((prev) =>
          prev.map((c) =>
            c.chatId === normalized.chatId ? { ...c, unreadCount: 0 } : c,
          ),
        );
        scrollToBottom(true);

        // If there are more pages and total is reasonable (<= 500 messages), auto-load remaining history in background
        if (result.hasMore && (result.pages || 1) > 1 && (result.total || 0) <= 500) {
          loadRemainingHistoryInBackground(
            normalized.chatId,
            2,
            result.pages,
            result.limit || 100
          );
        }
      } catch (err) {
        console.error(err);
        toast.error(err?.response?.data?.message || "Failed to load messages");
      } finally {
        loadingChatIdRef.current = null;
        setMessagesLoading(false);
      }
    },
    [crmUserId, scrollToBottom, loadRemainingHistoryInBackground, messages.length],
  );

  const startChatWithUser = useCallback(
    async (contactUserId, userMeta = {}) => {
      if (!contactUserId || !crmUserId) {
        toast.error("User id is missing");
        return;
      }
      if (String(contactUserId) === String(crmUserId)) {
        toast.error("You cannot start a chat with yourself");
        return;
      }
      try {
        const data = await startChat(contactUserId, crmUserId);
        const chatPayload = data?.chatId ? data : data?.data || data;
        const otherRole =
          chatPayload?.otherUser?.role ||
          chatPayload?.role ||
          userMeta.role ||
          "User";
        const otherUserType =
          chatPayload?.otherUser?.userType ||
          chatPayload?.userType ||
          userMeta.userType ||
          (String(otherRole).toLowerCase() === "patient" ? "patient" : "staff");

        const chat = normalizeChat({
          ...chatPayload,
          role: otherRole,
          userType: otherUserType,
          chatName:
            chatPayload?.chatName ||
            userMeta.name ||
            chatPayload?.otherUser?.name,
          otherUser: {
            ...(chatPayload?.otherUser || {}),
            userId: String(
              chatPayload?.otherUser?.userId || contactUserId,
            ),
            name:
              chatPayload?.otherUser?.name ||
              userMeta.name ||
              `User ${contactUserId}`,
            role: otherRole,
            userType: otherUserType,
            profileImage:
              chatPayload?.otherUser?.profileImage ||
              userMeta.profileImage ||
              null,
          },
        });
        setChats((prev) => {
          const exists = prev.some((c) => c.chatId === chat.chatId);
          if (exists) {
            return prev.map((c) =>
              c.chatId === chat.chatId ? { ...c, ...chat } : c,
            );
          }
          return [chat, ...prev];
        });
        await openConversation(chat);
      } catch (err) {
        console.error("startChatWithUser error:", err);
        toast.error(
          err?.response?.data?.message ||
          "Unable to start chat. Check user id.",
        );
      }
    },
    [crmUserId, openConversation],
  );

  const startChatWithPatient = startChatWithUser;

  // File Attachment selection handler (supports up to 10 files per message)
  const handleAttachmentChange = (e) => {
    const picked = Array.from(e.target.files || []);
    if (picked.length === 0) return;

    const validItems = [];
    for (const file of picked) {
      if (file.size > 100 * 1024 * 1024) {
        toast.error(`"${file.name}" exceeds 100MB limit`);
        continue;
      }
      validItems.push({
        file,
        previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
      });
    }

    if (validItems.length === 0) return;

    setAttachmentFiles((prev) => {
      const combined = [...prev, ...validItems];
      if (combined.length > 10) {
        toast.warning("Maximum 10 files allowed per message");
        combined.slice(10).forEach((item) => {
          if (item.previewUrl?.startsWith("blob:")) {
            URL.revokeObjectURL(item.previewUrl);
          }
        });
        return combined.slice(0, 10);
      }
      return combined;
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleRemoveAttachmentAt = (index) => {
    setAttachmentFiles((prev) => {
      const target = prev[index];
      if (target?.previewUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleClearAttachment = (revokeBlobs = true) => {
    if (revokeBlobs) {
      attachmentFiles.forEach((item) => {
        if (item.previewUrl?.startsWith("blob:")) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
    }
    setAttachmentFiles([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Socket + list bootstrap
  useEffect(() => {
    const token = getToken();
    if (!token || !crmUserId) return undefined;

    const sock = connectChatSocket(token);
    setSocketOnline(isChatSocketConnected());
    bindCallEventListeners(sock);

    const unsubRinging = onCallRinging((payload) => {
      if (payload.isGroup && payload.token) {
        setActiveCall({
          callId: payload.callId,
          roomName: payload.roomName,
          token: payload.token,
          callType: payload.callType || "video",
          isGroup: true,
          groupName: payload.groupName,
          isHost: true,
        });
        setOutgoingCall(null);
      } else {
        setOutgoingCall((prev) =>
          prev
            ? {
              ...prev,
              callId: payload.callId,
              statusText: "Ringing...",
            }
            : null
        );
      }
    });

    const unsubAccepted = onCallAccepted((payload) => {
      setIncomingCall(null);
      setOutgoingCall(null);
      setActiveCall({
        callId: payload.callId,
        roomName: payload.roomName,
        token: payload.token,
        callType: payload.callType || "video",
        isGroup: !!payload.isGroup,
        groupName: payload.groupName,
        otherUser: payload.otherUser || (activeChat?.isGroup ? null : activeChat?.otherUser),
        isHost: false,
      });
    });

    const unsubRejected = onCallRejected((payload) => {
      setOutgoingCall(null);
      const msg = payload?.message || "Call was declined.";
      const toastId = `call-rejected-${payload?.callId || msg}`;
      if (!toast.isActive(toastId)) {
        toast.info(msg, { toastId, autoClose: 3500 });
      }
    });

    const unsubCancelled = onCallCancelled((payload) => {
      setIncomingCall(null);
      const toastId = `call-cancelled-${payload?.callId || "cancelled"}`;
      if (!toast.isActive(toastId)) {
        toast.info(payload?.message || "Call was cancelled.", { toastId, autoClose: 3500 });
      }
    });

    const unsubEnded = onCallEnded((payload) => {
      setActiveCall(null);
      setIncomingCall(null);
      setOutgoingCall(null);
      const msg = payload?.message || "Call ended";
      const toastId = `call-ended-${payload?.callId || msg}`;
      if (!toast.isActive(toastId)) {
        toast.info(msg, { toastId, autoClose: 3500 });
      }
    });

    const unsubBusy = onCallBusy((payload) => {
      setOutgoingCall(null);
      const msg = payload?.message || "User is currently in another call.";
      const toastId = `call-busy-${payload?.callId || msg}`;
      if (!toast.isActive(toastId)) {
        toast.warn(msg, { toastId, autoClose: 3500 });
      }
    });

    const unsubMissed = onCallMissed((payload) => {
      setIncomingCall(null);
      setOutgoingCall(null);
      const msg = payload?.message || "Missed call.";
      const toastId = `call-missed-${payload?.callId || msg}`;
      if (!toast.isActive(toastId)) {
        toast.info(msg, { toastId, autoClose: 3500 });
      }
      if (crmUserId) {
        fetchMissedCallsCount(crmUserId).then((cnt) => applyMissedCallsCount(cnt)).catch(() => { });
      }
    });

    const unsubError = onCallError((payload) => {
      setOutgoingCall(null);
      const msg = String(payload?.message || "");
      if (msg.toLowerCase().includes("already in an active call")) {
        if (payload?.callId) {
          endCall(payload.callId);
        }
        toast.info("Cleared previous active call session. Please retry calling now.");
        return;
      }
      toast.error(payload?.message || "Call signaling error.");
    });

    const unsubStatus = onSosSocketStatus((status) => {
      setSocketOnline(!!status?.connected);
      if (status?.connected) requestPresence();
    });

    loadChatList();

    const unsubMsg = onChatMessage((raw) => {
      const msg = normalizeMessage(raw, crmUserId);
      const chatId = msg.chatId;
      if (!chatId || (!msg.message && !msg.attachment && (!msg.callInfo || !msg.callInfo.callId))) return;

      // Drop exact re-broadcasts (same DB id delivered via user room + chat room)
      if (msg._id && seenMessageIdsRef.current.has(msg._id)) {
        if (activeChatIdRef.current === chatId) {
          setMessages((prev) => {
            const hasPendingLocal = prev.some(
              (m) => String(m._id).startsWith("local-") && m.mine,
            );
            if (hasPendingLocal) {
              return prev
                .filter(
                  (m) =>
                    !String(m._id).startsWith("local-") || !m.mine,
                )
                .map((m) =>
                  m._id === msg._id
                    ? { ...m, ...msg, isRead: msg.isRead || m.isRead }
                    : m,
                );
            }
            return prev.map((m) =>
              m._id === msg._id
                ? { ...m, ...msg, isRead: msg.isRead || m.isRead }
                : m,
            );
          });
        }
        return;
      }
      if (msg._id) seenMessageIdsRef.current.add(msg._id);

      setChats((prev) => {
        const idx = prev.findIndex((c) => c.chatId === chatId);
        if (idx === -1) {
          loadChatList();
          return prev;
        }
        const next = [...prev];
        const item = { ...next[idx] };
        const msgTypeLower = String(msg.messageType || msg.type || "").toLowerCase();
        const mentionedIds = Array.isArray(msg.mentionedUserIds)
          ? msg.mentionedUserIds.map(String)
          : Array.isArray(msg.mentions)
            ? msg.mentions.map((m) => String(m?.userId || m)).filter(Boolean)
            : [];
        const hasMentions =
          Boolean(msg.hasMentions) ||
          mentionedIds.length > 0 ||
          msg.eventType === "GROUP_MENTION";

        const displayPreview =
          msg.message || (msg.attachment ? "📎 Attachment" : "");
        item.lastMessage = displayPreview;
        item.lastMessageAt = msg.createdAt;
        item.isSystemMessage = Boolean(msg.isSystemMessage);
        item.lastMessageType = msg.isSystemMessage
          ? msgTypeLower || "system"
          : hasMentions
            ? "group_mention"
            : msg.attachment && !msg.message
              ? "attachment"
              : msg.callInfo
                ? "call"
                : msgTypeLower || "text";
        item.lastMessageHasMentions = hasMentions;
        item.lastMessageMentionedUserIds = mentionedIds;

        if (activeChatIdRef.current !== chatId && !msg.mine && !msg.isSystemMessage) {
          item.unreadCount = Number(item.unreadCount || 0) + 1;
        }
        next.splice(idx, 1);
        return [item, ...next];
      });

      if (activeChatIdRef.current === chatId) {
        setMessages((prev) => mergeIncomingMessage(prev, msg));
        markChatReadSocket(chatId);
        scrollToBottom(true);
      }
    });

    const unsubRead = onChatRead((payload) => {
      if (!payload?.chatId) return;
      if (activeChatIdRef.current !== payload.chatId) return;

      const readerId = String(
        payload.readByUserId ??
        payload.userId ??
        payload.readerUserId ??
        "",
      );
      if (!readerId || readerId === String(crmUserId)) return;

      setMessages((prev) =>
        prev.map((m) => (m.mine ? { ...m, isRead: true } : m)),
      );
    });

    const unsubMention = onChatMention((payload) => {
      if (!payload) return;
      const chatId = payload.chatId;
      const senderId = String(payload.senderUserId || "");
      if (senderId && senderId === String(crmUserId)) return;
      if (activeChatIdRef.current !== chatId) {
        const sender = payload.senderName || "Someone";
        const grp = payload.groupName || "Group";
        const preview = payload.message ? `: ${String(payload.message).slice(0, 60)}` : "";
        toast.info(`${sender} mentioned you in ${grp}${preview}`);
      }
    });

    const unsubWhatsAppStatus = onChatWhatsAppStatus((payload) => {
      if (!payload?.messageId || !payload?.whatsappDelivery) return;
      if (payload.chatId && activeChatIdRef.current !== payload.chatId) return;
      skipAutoScrollBottomRef.current = true;
      setMessages((prev) =>
        prev.map((m) =>
          String(m._id) === String(payload.messageId)
            ? { ...m, whatsappDelivery: payload.whatsappDelivery }
            : m,
        ),
      );
    });

    const unsubEdited = onChatMessageEdited((payload) => {
      const raw = payload?.data || payload?.messageObj || payload;
      const msg = normalizeMessage(raw, crmUserId);
      const msgId = msg._id;
      const chatId = msg.chatId;
      if (!msgId || !chatId) return;

      if (activeChatIdRef.current === chatId) {
        skipAutoScrollBottomRef.current = true;
        setMessages((prev) =>
          prev.map((m) =>
            String(m._id) === String(msgId) ? { ...m, ...msg } : m,
          ),
        );
      }
      setChats((prev) =>
        prev.map((c) => {
          if (c.chatId !== chatId) return c;
          const isLatestInActive =
            activeChatIdRef.current !== chatId ||
            (messagesRef.current.length > 0 &&
              String(messagesRef.current[messagesRef.current.length - 1]._id) ===
              String(msgId));
          if (!isLatestInActive) return c;
          return {
            ...c,
            lastMessage: msg.message || c.lastMessage,
            lastMessageHasMentions: Boolean(msg.mentions?.length),
            lastMessageMentionedUserIds: Array.isArray(msg.mentions)
              ? msg.mentions.map((x) => String(x?.userId || x)).filter(Boolean)
              : c.lastMessageMentionedUserIds,
          };
        }),
      );
    });

    const unsubDeleted = onChatMessageDeleted((payload) => {
      const msgId = String(
        payload?.messageId || payload?._id || payload?.id || "",
      );
      const chatId = payload?.chatId;
      const deleteFor = payload?.deleteFor || "everyone";
      if (!msgId || !chatId) return;

      if (deleteFor === "me") {
        syncSidebarOnDeleteForMe(chatId, msgId);
        if (activeChatIdRef.current === chatId) {
          skipAutoScrollBottomRef.current = true;
          setMessages((prev) =>
            prev.filter((m) => String(m._id) !== String(msgId)),
          );
        }
        return;
      }

      if (activeChatIdRef.current === chatId) {
        skipAutoScrollBottomRef.current = true;
        setMessages((prev) =>
          prev.map((m) =>
            String(m._id) === String(msgId)
              ? {
                ...m,
                isDeleted: true,
                message: "This message was deleted",
                type: "deleted",
                messageType: "deleted",
                attachment: null,
                mentions: [],
                deletedAt: payload?.deletedAt || new Date().toISOString(),
                deletedBy: payload?.deletedBy || m.deletedBy || null,
              }
              : m,
          ),
        );
      }

      setChats((prev) =>
        prev.map((c) => {
          if (c.chatId !== chatId) return c;
          const isLatestInActive =
            activeChatIdRef.current === chatId
              ? messagesRef.current.length > 0 &&
              String(messagesRef.current[messagesRef.current.length - 1]._id) ===
              String(msgId)
              : Boolean(payload?.isLatestMessage);
          if (!isLatestInActive) return c;
          return {
            ...c,
            lastMessage: "This message was deleted",
            lastMessageType: "deleted",
            lastMessageHasMentions: false,
            lastMessageMentionedUserIds: [],
          };
        }),
      );
    });

    const unsubConvDeleted = onChatConversationDeleted((payload) => {
      const chatId = payload?.chatId;
      if (!chatId) return;
      setChats((prev) => prev.filter((c) => c.chatId !== chatId));
      setSelectedChatIds((prev) => prev.filter((id) => id !== chatId));
      if (activeChatIdRef.current === chatId) {
        activeChatIdRef.current = null;
        loadingChatIdRef.current = null;
        setActiveChat(null);
        setMessages([]);
      }
    });

    const unsubListDeleted = onChatListDeleted((payload) => {
      const deletedIds = Array.isArray(payload?.deletedChatIds)
        ? payload.deletedChatIds
        : [];
      const deleteAll = Boolean(payload?.deleteAll);
      const chatType = String(payload?.chatType || "all").toLowerCase();

      if (deleteAll) {
        setChats((prev) =>
          prev.filter((c) => {
            if (chatType === "direct") return Boolean(c.isGroup);
            if (chatType === "group") return !c.isGroup;
            return false;
          }),
        );
        if (activeChatIdRef.current) {
          const activeIsGroup = activeChatRef.current?.isGroup;
          const shouldClear =
            chatType === "all" ||
            (chatType === "direct" && !activeIsGroup) ||
            (chatType === "group" && activeIsGroup);
          if (shouldClear) {
            setActiveChat(null);
            setMessages([]);
          }
        }
        setSelectedChatIds([]);
        return;
      }

      if (deletedIds.length > 0) {
        const idSet = new Set(deletedIds.map(String));
        setChats((prev) => prev.filter((c) => !idSet.has(String(c.chatId))));
        setSelectedChatIds((prev) => prev.filter((id) => !idSet.has(String(id))));
        if (activeChatIdRef.current && idSet.has(String(activeChatIdRef.current))) {
          setActiveChat(null);
          setMessages([]);
        }
      }
    });

    const unsubPresence = onPresenceUpdate((p) => {
      if (!p?.userId) return;
      const uid = String(p.userId);
      const online = !!(p.isOnline || p.status === "online");
      setOnlineUsersMap((prev) => ({ ...prev, [uid]: online }));
      setChats((prev) =>
        prev.map((c) => {
          if (c.isGroup) return c;
          if (String(c.otherUser?.userId) !== uid) return c;
          return {
            ...c,
            isOnline: online,
            status: online ? "online" : "offline",
            otherUser: {
              ...c.otherUser,
              isOnline: online,
              status: online ? "online" : "offline",
              lastActivity: p.lastActivity || c.otherUser?.lastActivity,
            },
          };
        }),
      );
      setActiveChat((curr) => {
        if (
          !curr ||
          curr.isGroup ||
          String(curr.otherUser?.userId) !== uid
        )
          return curr;
        return {
          ...curr,
          isOnline: online,
          status: online ? "online" : "offline",
          otherUser: {
            ...curr.otherUser,
            isOnline: online,
            status: online ? "online" : "offline",
          },
        };
      });
    });

    const unsubOnlineList = onPresenceOnlineUsers((list) => {
      if (!Array.isArray(list)) return;
      setOnlineUsersMap((prev) => {
        const next = { ...prev };
        list.forEach((item) => {
          const uid =
            typeof item === "object"
              ? String(item.userId || item._id || item.id || "")
              : String(item || "");
          if (uid) {
            next[uid] =
              typeof item === "object" && item.isOnline !== undefined
                ? Boolean(item.isOnline)
                : true;
          }
        });
        return next;
      });
    });

    const unsubMemberAdded = onChatMemberAdded((payload) => {
      const { chatId, addedMembers = [] } = payload || {};
      if (!chatId || !Array.isArray(addedMembers) || addedMembers.length === 0) return;

      const appendUniqueMembers = (currMembers = [], currIds = []) => {
        const nextIds = Array.from(
          new Set([
            ...(currIds || []).map(String),
            ...addedMembers.map((m) => String(m?.userId || m?.user_id || m?._id || m?.id || m)).filter(Boolean),
          ]),
        );
        const existingMap = new Map();
        (currMembers || []).forEach((m) => {
          const id = String(typeof m === "object" ? m.userId || m._id || m.id : m);
          if (id) existingMap.set(id, m);
        });
        addedMembers.forEach((m) => {
          const id = String(typeof m === "object" ? m.userId || m.user_id || m._id || m.id : m);
          if (id && !existingMap.has(id)) {
            existingMap.set(id, m);
          }
        });
        return {
          members: Array.from(existingMap.values()),
          memberIds: nextIds,
        };
      };

      setActiveChat((curr) => {
        if (!curr || curr.chatId !== chatId) return curr;
        const updated = appendUniqueMembers(curr.members, curr.memberIds);
        return { ...curr, ...updated };
      });
      setChats((prev) =>
        prev.map((c) => {
          if (c.chatId !== chatId) return c;
          const updated = appendUniqueMembers(c.members, c.memberIds);
          return { ...c, ...updated };
        }),
      );
    });

    const unsubMemberRemoved = onChatMemberRemoved((payload) => {
      const { chatId, memberId } = payload || {};
      if (!chatId || !memberId) return;

      const currentId = String(crmUserId);
      const targetId = String(memberId);

      if (targetId === currentId) {
        toast.info("You have been removed from the group conversation.");
        if (activeChatIdRef.current === chatId) {
          setUserRemovedFromActiveChat(true);
        }
        setChats((prev) => prev.filter((c) => c.chatId !== chatId));
      } else {
        if (activeChatIdRef.current === chatId) {
          toast.info("A member was removed from this group.");
          setActiveChat((curr) => {
            if (!curr || curr.chatId !== chatId) return curr;
            const nextMembers = (curr.members || []).filter(
              (m) =>
                String(
                  typeof m === "object" ? m.userId || m._id || m.id : m,
                ) !== targetId,
            );
            const nextIds = (curr.memberIds || []).filter(
              (id) => String(id) !== targetId,
            );
            return { ...curr, members: nextMembers, memberIds: nextIds };
          });
        }
        setChats((prev) =>
          prev.map((c) => {
            if (c.chatId !== chatId) return c;
            const nextMembers = (c.members || []).filter(
              (m) =>
                String(
                  typeof m === "object" ? m.userId || m._id || m.id : m,
                ) !== targetId,
            );
            const nextIds = (c.memberIds || []).filter(
              (id) => String(id) !== targetId,
            );
            return { ...c, members: nextMembers, memberIds: nextIds };
          }),
        );
      }
    });

    const unsubGroupCreated = onChatGroupCreated((payload) => {
      const groupData = payload?.data || payload;
      const chatId = groupData?.chatId;
      if (!chatId) {
        loadChatList();
        return;
      }
      const normalizedGroup = normalizeChat({
        ...groupData,
        isGroup: true,
        status: "group",
      });
      setChats((prev) => {
        if (prev.some((c) => c.chatId === chatId)) {
          return prev.map((c) =>
            c.chatId === chatId ? { ...c, ...normalizedGroup } : c,
          );
        }
        return [normalizedGroup, ...prev];
      });
    });

    const unsubGroupUpdated = onChatGroupUpdated((payload) => {
      const { chatId, chatName, groupLogo } = payload || {};
      if (!chatId) return;

      setChats((prev) =>
        prev.map((c) => {
          if (c.chatId !== chatId) return c;
          const nextLogo =
            groupLogo !== undefined ? (groupLogo || null) : c.groupLogo;
          return {
            ...c,
            ...(chatName ? { chatName } : {}),
            groupLogo: nextLogo,
            profileImage: nextLogo,
          };
        }),
      );

      setActiveChat((curr) => {
        if (!curr || curr.chatId !== chatId) return curr;
        const nextLogo =
          groupLogo !== undefined ? (groupLogo || null) : curr.groupLogo;
        return {
          ...curr,
          ...(chatName ? { chatName } : {}),
          groupLogo: nextLogo,
          profileImage: nextLogo,
        };
      });
    });

    const unsubAllowedRoles = onChatAllowedRolesUpdated((payload) => {
      if (Array.isArray(payload?.allowedRoles)) {
        setSelectedChatRoles(payload.allowedRoles);
      }
      if (payload?.updatedAt !== undefined) {
        setChatRolesMeta((prev) => ({
          ...prev,
          updatedAt: payload.updatedAt,
        }));
      }
      loadChatList();
    });

    return () => {
      unsubStatus();
      unsubMsg();
      unsubRead();
      unsubMention();
      unsubWhatsAppStatus();
      unsubEdited();
      unsubDeleted();
      unsubConvDeleted();
      unsubListDeleted();
      unsubPresence();
      unsubOnlineList();
      unsubMemberAdded();
      unsubMemberRemoved();
      unsubGroupCreated();
      unsubGroupUpdated();
      unsubAllowedRoles();
      unsubRinging();
      unsubAccepted();
      unsubRejected();
      unsubCancelled();
      unsubEnded();
      unsubBusy();
      unsubMissed();
      unsubError();
    };
  }, [crmUserId, loadChatList, scrollToBottom, syncSidebarOnDeleteForMe]);


  // Initial fetch of missed calls count
  useEffect(() => {
    if (crmUserId) {
      fetchMissedCallsCount(crmUserId)
        .then((cnt) => applyMissedCallsCount(cnt))
        .catch(() => { });
    }
  }, [crmUserId, applyMissedCallsCount]);

  const handleStartCall = useCallback(
    (callType = "video", targetChat = activeChat) => {
      if (!targetChat) return;

      if (targetChat.isGroup) {
        initiateCall({
          chatId: targetChat.chatId,
          groupName: targetChat.chatName || "Group Call",
          callType,
        });
        const outData = {
          callId: null,
          callType,
          isGroup: true,
          groupName: targetChat.chatName || "Group Call",
          statusText: "Starting group session...",
          members: targetChat.members,
          chatId: targetChat.chatId,
        };
        setGlobalOutgoingCall(outData);
      } else {
        const receiverId =
          targetChat.otherUser?.userId ||
          targetChat.otherUser?._id ||
          targetChat.otherUser?.id ||
          targetChat.contactUserId;
        if (!receiverId) {
          toast.error("Cannot determine recipient ID for calling.");
          return;
        }
        initiateCall({
          receiverId,
          callType,
          chatId: targetChat.chatId,
        });
        const outData = {
          callId: null,
          callType,
          isGroup: false,
          targetName: targetChat.otherUser?.name || "User",
          targetRole: targetChat.otherUser?.role || targetChat.role || "Direct Call",
          targetImage: targetChat.otherUser?.profileImage || targetChat.otherUser?.image,
          statusText: "Calling...",
        };
        setGlobalOutgoingCall(outData);
      }
    },
    [activeChat]
  );

  const handleActiveCallClose = useCallback(() => {
    setActiveCall(null);
  }, []);

  const handleCallBack = useCallback(
    (targetUserId, callType = "audio") => {
      if (activeChat?.isGroup) {
        handleStartCall(callType, activeChat);
      } else {
        handleStartCall(callType);
      }
    },
    [activeChat, handleStartCall]
  );

  const handleStartCallFromHistory = useCallback(
    ({ receiverId, name, role, image, callType = "video" }) => {
      if (!receiverId) return;
      initiateCall({
        receiverId,
        callType,
      });
      setOutgoingCall({
        callId: null,
        callType,
        isGroup: false,
        targetName: name,
        targetRole: role,
        targetImage: image,
        statusText: "Calling...",
      });
    },
    []
  );
  const openConversationRef = useRef(openConversation);
  openConversationRef.current = openConversation;
  const startChatWithUserRef = useRef(startChatWithUser);
  startChatWithUserRef.current = startChatWithUser;

  // Register direct chat opener for instant switching from notification toasts
  useEffect(() => {
    const unsub = registerOpenChatHandler(async ({ chatId, userId, name, role }) => {
      if (chatId) {
        const existing = chatsRef.current.find((c) => c.chatId === chatId);
        await openConversationRef.current(
          existing || {
            chatId,
            chatName: name || "User",
            otherUser: {
              userId,
              name: name || "User",
              role: role || "",
            },
          }
        );
      } else if (userId) {
        await startChatWithUserRef.current(userId, { name: name || "User", role: role || "" });
      }
    });
    return unsub;
  }, []);

  // Open chat from navigation state (when navigating from other pages or notifications)
  useEffect(() => {
    const state = location.state;
    if (
      !state?.chatId &&
      !state?.openChatId &&
      !state?.patientUserId &&
      !state?.userId &&
      !state?.contactUserId &&
      !state?.staffUserId
    )
      return undefined;

    const targetChatId = state.chatId || state.openChatId;
    const targetUserId =
      state.userId ||
      state.contactUserId ||
      state.patientUserId ||
      state.staffUserId;
    const targetName =
      state.name || state.patientName || state.staffName || "User";
    const targetRole = state.role || state.staffRole || state.patientRole || "";

    const navKey = `${targetChatId || targetUserId}_${location.key || ""}`;
    if (handledNavKeyRef.current === navKey) {
      return undefined;
    }
    handledNavKeyRef.current = navKey;

    // Clear navigation state immediately so subsequent re-renders never re-trigger
    navigate(location.pathname, { replace: true, state: null });

    const run = async () => {
      if (targetChatId) {
        const existing = chatsRef.current.find((c) => c.chatId === targetChatId);
        await openConversationRef.current(
          existing || {
            chatId: targetChatId,
            chatName: targetName,
            otherUser: {
              userId: targetUserId,
              name: targetName,
              role: targetRole,
            },
          }
        );
      } else if (targetUserId) {
        await startChatWithUserRef.current(targetUserId, {
          name: targetName,
          role: targetRole,
        });
      }
    };

    run();
  }, [location.state, location.pathname, location.key, navigate]);

  useEffect(() => {
    const len = messages.length;
    const lastId = len > 0 ? String(messages[len - 1]?._id || '') : null;
    const prevLen = prevMsgLenRef.current;
    const prevLastId = prevLastMsgIdRef.current;

    prevMsgLenRef.current = len;
    prevLastMsgIdRef.current = lastId;

    if (skipAutoScrollBottomRef.current) {
      skipAutoScrollBottomRef.current = false;
      return;
    }

    if (len > prevLen && lastId && lastId !== prevLastId) {
      scrollToBottom(prevLen === 0);
    }
  }, [messages, scrollToBottom]);

  // Load chat candidates for Create Group whenever candidateSearch or candidateType changes
  useEffect(() => {
    let active = true;
    setCandidateLoading(true);
    setCandidatePage(1);
    const handler = setTimeout(() => {
      fetchChatUsers({
        search: candidateSearch,
        type: candidateType,
        page: 1,
        limit: 50,
      })
        .then((list) => {
          if (active) {
            setCandidateMembers(list || []);
            setCandidateHasMore(Boolean(list?.pagination?.hasMore ?? ((list?.length || 0) >= 50)));
          }
        })
        .catch((err) => console.error("Error fetching chat users:", err))
        .finally(() => {
          if (active) setCandidateLoading(false);
        });
    }, 200);

    return () => {
      active = false;
      clearTimeout(handler);
    };
  }, [candidateSearch, candidateType]);

  // Load chat users for Start New Chat modal whenever open, search, or type filter changes
  useEffect(() => {
    if (!isNewChatOpen) return;
    let active = true;
    setNewChatLoading(true);
    setNewChatPage(1);
    const handler = setTimeout(() => {
      fetchChatUsers({
        search: newChatSearch,
        type: newChatType,
        page: 1,
        limit: 50,
      })
        .then((list) => {
          if (active) {
            setNewChatUsers(list || []);
            setNewChatHasMore(Boolean(list?.pagination?.hasMore ?? ((list?.length || 0) >= 50)));
          }
        })
        .catch((err) => {
          console.error("fetchChatUsers for new chat error:", err);
          if (active) {
            setNewChatUsers([]);
            setNewChatHasMore(false);
          }
        })
        .finally(() => {
          if (active) setNewChatLoading(false);
        });
    }, 200);

    return () => {
      active = false;
      clearTimeout(handler);
    };
  }, [isNewChatOpen, newChatSearch, newChatType]);

  const handleLoadMoreNewChat = useCallback(async () => {
    if (newChatLoading || newChatLoadingMore || !newChatHasMore) return;
    setNewChatLoadingMore(true);
    const nextPage = newChatPage + 1;
    try {
      const list = await fetchChatUsers({
        search: newChatSearch,
        type: newChatType,
        page: nextPage,
        limit: 50,
      });
      setNewChatUsers((prev) => {
        const existingIds = new Set(prev.map((u) => String(u.userId)));
        const newItems = (list || []).filter((u) => !existingIds.has(String(u.userId)));
        return [...prev, ...newItems];
      });
      setNewChatPage(nextPage);
      setNewChatHasMore(Boolean(list?.pagination?.hasMore ?? ((list?.length || 0) >= 50)));
    } catch (err) {
      console.error("fetchChatUsers load more error:", err);
    } finally {
      setNewChatLoadingMore(false);
    }
  }, [newChatLoading, newChatLoadingMore, newChatHasMore, newChatPage, newChatSearch, newChatType]);

  const handleLoadMoreCandidates = useCallback(async () => {
    if (candidateLoading || candidateLoadingMore || !candidateHasMore) return;
    setCandidateLoadingMore(true);
    const nextPage = candidatePage + 1;
    try {
      const list = await fetchChatUsers({
        search: candidateSearch,
        type: candidateType,
        page: nextPage,
        limit: 50,
      });
      setCandidateMembers((prev) => {
        const existingIds = new Set(prev.map((u) => String(u.userId)));
        const newItems = (list || []).filter((u) => !existingIds.has(String(u.userId)));
        return [...prev, ...newItems];
      });
      setCandidatePage(nextPage);
      setCandidateHasMore(Boolean(list?.pagination?.hasMore ?? ((list?.length || 0) >= 50)));
    } catch (err) {
      console.error("fetchChatUsers candidate load more error:", err);
    } finally {
      setCandidateLoadingMore(false);
    }
  }, [candidateLoading, candidateLoadingMore, candidateHasMore, candidatePage, candidateSearch, candidateType]);

  const handleNewChatUsersScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop - clientHeight < 50) {
      handleLoadMoreNewChat();
    }
  };

  const handleCandidatesScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop - clientHeight < 50) {
      handleLoadMoreCandidates();
    }
  };

  // Load chat users (or group patient attendants) for Group Details -> Add Members
  useEffect(() => {
    if (!isGroupInfoOpen || !isAddMemberSectionOpen) return;
    let active = true;
    setAddMemberLoading(true);
    setAddMemberPage(1);

    if (addMemberType === "attendant") {
      fetchGroupAttendants(activeChat?.chatId)
        .then(async (list) => {
          if (!active) return;
          const q = String(addMemberSearch || "").trim().toLowerCase();
          let mapped = (list || [])
            .map((att) => ({
              userId: String(att.userId),
              attendantId: att.attendantId,
              name: att.name || "Attendant",
              role: att.role || "Attendant",
              relation: att.relation || "",
              phone: att.phone || "",
              patientId: att.patientId || "",
              db: att.db || "attendant",
              userType: "attendant",
              alreadyInGroup: Boolean(att.alreadyInGroup),
            }))
            .filter((att) => {
              if (!q) return true;
              return (
                att.name.toLowerCase().includes(q) ||
                att.relation.toLowerCase().includes(q) ||
                att.phone.toLowerCase().includes(q) ||
                att.patientId.toLowerCase().includes(q)
              );
            });

          if (mapped.length === 0) {
            try {
              const fallbackList = await fetchChatUsers({
                search: addMemberSearch,
                type: "attendant",
                page: 1,
                limit: 50,
              });
              if (!active) return;
              mapped = (fallbackList || []).filter(
                (u) =>
                  String(u.userType || "").toLowerCase() === "attendant" ||
                  String(u.role || "").toLowerCase() === "attendant" ||
                  String(u.db || "").toLowerCase() === "attendant" ||
                  String(u.userId || "").startsWith("ATT-"),
              );
            } catch {
              // ignore fallback error
            }
          }

          setAddMemberUsers(mapped);
          setAddMemberHasMore(false);
        })
        .catch((err) => {
          console.error("fetchGroupAttendants error:", err);
          if (active) {
            setAddMemberUsers([]);
            setAddMemberHasMore(false);
          }
        })
        .finally(() => {
          if (active) setAddMemberLoading(false);
        });

      return () => {
        active = false;
      };
    }

    const handler = setTimeout(() => {
      fetchChatUsers({
        search: addMemberSearch,
        type: addMemberType,
        page: 1,
        limit: 50,
      })
        .then((list) => {
          if (active) {
            setAddMemberUsers(list || []);
            setAddMemberHasMore(Boolean(list?.pagination?.hasMore ?? ((list?.length || 0) >= 50)));
          }
        })
        .catch((err) => {
          console.error("fetchChatUsers for add members error:", err);
          if (active) {
            setAddMemberUsers([]);
            setAddMemberHasMore(false);
          }
        })
        .finally(() => {
          if (active) setAddMemberLoading(false);
        });
    }, 200);

    return () => {
      active = false;
      clearTimeout(handler);
    };
  }, [isGroupInfoOpen, isAddMemberSectionOpen, addMemberSearch, addMemberType, activeChat?.chatId]);

  const handleLoadMoreAddMembers = useCallback(async () => {
    if (addMemberLoading || addMemberLoadingMore || !addMemberHasMore) return;
    setAddMemberLoadingMore(true);
    const nextPage = addMemberPage + 1;
    try {
      const list = await fetchChatUsers({
        search: addMemberSearch,
        type: addMemberType,
        page: nextPage,
        limit: 50,
      });
      setAddMemberUsers((prev) => {
        const existingIds = new Set(prev.map((u) => String(u.userId)));
        const newItems = (list || []).filter((u) => !existingIds.has(String(u.userId)));
        return [...prev, ...newItems];
      });
      setAddMemberPage(nextPage);
      setAddMemberHasMore(Boolean(list?.pagination?.hasMore ?? ((list?.length || 0) >= 50)));
    } catch (err) {
      console.error("fetchChatUsers add members load more error:", err);
    } finally {
      setAddMemberLoadingMore(false);
    }
  }, [addMemberLoading, addMemberLoadingMore, addMemberHasMore, addMemberPage, addMemberSearch, addMemberType]);

  const handleAddMembersScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop - clientHeight < 50) {
      handleLoadMoreAddMembers();
    }
  };

  const handleSelectUserForChat = async (user) => {
    if (!user?.userId) return;
    if (String(user.userId) === String(crmUserId)) {
      toast.error("You cannot start a chat with yourself");
      return;
    }
    setIsNewChatOpen(false);

    // Check if conversation already exists in local chats list
    const existingChat = chats.find(
      (c) =>
        !c.isGroup &&
        (String(c.otherUser?.userId) === String(user.userId) ||
          (Array.isArray(c.memberIds) && c.memberIds.includes(String(user.userId)))),
    );

    if (existingChat) {
      await openConversation(existingChat);
      return;
    }

    // Otherwise initiate chat with the user
    await startChatWithUser(user.userId, {
      name: user.name,
      role: user.role,
      userType: user.userType,
      profileImage: user.image,
    });
  };

  const userMap = useMemo(() => {
    const map = {};
    (candidateMembers || []).forEach((m) => {
      if (m.userId) {
        map[String(m.userId)] = {
          ...m,
          role: m.role || "Member",
          userType: m.userType || "",
        };
      }
    });
    (newChatUsers || []).forEach((u) => {
      if (u.userId) {
        map[String(u.userId)] = {
          ...u,
          role: u.role || "User",
          userType: u.userType || "",
        };
      }
    });
    (addMemberUsers || []).forEach((u) => {
      if (u.userId) {
        map[String(u.userId)] = {
          ...u,
          role: u.role || "User",
          userType: u.userType || "",
        };
      }
    });
    (chats || []).forEach((c) => {
      if (c.otherUser?.userId) {
        map[String(c.otherUser.userId)] = {
          userId: String(c.otherUser.userId),
          name: c.otherUser.name,
          image: c.otherUser.profileImage,
          role: c.otherUser.role,
          userType: c.otherUser.userType,
          phone: c.otherUser.status,
        };
      }
      if (Array.isArray(c.members)) {
        c.members.forEach((m) => {
          if (m && typeof m === "object" && m.userId) {
            map[String(m.userId)] = {
              userId: String(m.userId),
              name: m.name,
              image: m.image,
              role: m.role,
              userType: m.userType,
              phone: m.phone,
            };
          }
        });
      }
    });
    if (typeof window !== "undefined") {
      window.__omca_user_map = map;
    }
    return map;
  }, [candidateMembers, chats, newChatUsers, addMemberUsers]);

  const filteredChats = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chats.filter((c) => {
      if (chatFilterTab === "direct" && c.isGroup) return false;
      if (chatFilterTab === "groups" && !c.isGroup) return false;
      if (!q) return true;
      const name = (c.chatName || c.otherUser?.name || "").toLowerCase();
      const last = (c.lastMessage || "").toLowerCase();
      return name.includes(q) || last.includes(q);
    });
  }, [chats, search, chatFilterTab]);

  // Reset @mention state when switching chats
  useEffect(() => {
    setMentionPopupOpen(false);
    setMentionQuery("");
    setMentionAnchorIndex(-1);
    setMentionMembers([]);
    setMentionActiveIdx(0);
    setSelectedMentions([]);
    setEditingMessageId(null);
    setEditingMessageText("");
    setOpenMenuMessageId(null);
  }, [activeChat?.chatId]);

  // Close message ... menu on outside click
  useEffect(() => {
    if (!openMenuMessageId) return;
    const handleOutside = (e) => {
      if (!e.target?.closest?.(".crm-chat-bubble-hover-actions")) {
        setOpenMenuMessageId(null);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [openMenuMessageId]);

  // Load group members' online presence when opening a group chat
  useEffect(() => {
    if (!activeChat?.isGroup || !activeChat?.chatId) return;
    let cancelled = false;
    fetchTaggableGroupMembers({
      chatId: activeChat.chatId,
      userId: crmUserId,
      includeSelf: true,
    })
      .then((members) => {
        if (cancelled || !Array.isArray(members)) return;
        setOnlineUsersMap((prev) => {
          const next = { ...prev };
          members.forEach((m) => {
            if (m?.userId != null) {
              next[String(m.userId)] = Boolean(m.isOnline);
            }
          });
          return next;
        });
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [activeChat?.isGroup, activeChat?.chatId, crmUserId]);

  // Fetch taggable group members when @mention popup is open
  useEffect(() => {
    if (!mentionPopupOpen || !activeChat?.isGroup || !activeChat?.chatId) {
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setMentionLoading(true);
      try {
        const members = await fetchTaggableGroupMembers({
          chatId: activeChat.chatId,
          userId: crmUserId,
          search: mentionQuery,
          includeSelf: false,
        });
        if (!cancelled) {
          const q = mentionQuery.trim().toLowerCase();
          const allOption =
            !q || "all".startsWith(q) || "everyone".startsWith(q)
              ? [
                {
                  userId: "__all__",
                  name: "all",
                  role: "Everyone in group",
                  email: "Notify all group members",
                  mentionText: "@all",
                  isAllOption: true,
                },
              ]
              : [];
          setMentionMembers([...allOption, ...members]);
          setMentionActiveIdx(0);
        }
      } catch (err) {
        if (!cancelled) {
          console.warn("Failed to fetch taggable group members:", err);
          setMentionMembers([]);
        }
      } finally {
        if (!cancelled) setMentionLoading(false);
      }
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mentionPopupOpen, mentionQuery, activeChat?.chatId, activeChat?.isGroup, crmUserId]);

  const handleDraftChange = (e) => {
    const val = e.target.value;
    setDraft(val);

    if (!activeChat?.isGroup) {
      if (mentionPopupOpen) setMentionPopupOpen(false);
      return;
    }

    const cursorPos = e.target.selectionStart ?? val.length;
    const textBeforeCursor = val.slice(0, cursorPos);
    const match = textBeforeCursor.match(/(?:^|\s)@([^\s@]{0,40})$/);
    if (match) {
      const query = match[1] || "";
      const atIdx = textBeforeCursor.lastIndexOf("@");
      setMentionAnchorIndex(atIdx);
      setMentionQuery(query);
      setMentionPopupOpen(true);
    } else if (mentionPopupOpen) {
      setMentionPopupOpen(false);
      setMentionQuery("");
      setMentionAnchorIndex(-1);
    }
  };

  const handleSelectMentionMember = (member) => {
    if (!member) return;
    const mentionText = member.mentionText || `@${member.name}`;
    const inputEl = draftInputRef.current;
    const cursorPos = inputEl?.selectionStart ?? draft.length;
    const startIdx = mentionAnchorIndex >= 0 ? mentionAnchorIndex : draft.lastIndexOf("@", cursorPos);

    if (startIdx >= 0) {
      const before = draft.slice(0, startIdx);
      const after = draft.slice(cursorPos);
      const nextDraft = `${before}${mentionText} ${after}`;
      setDraft(nextDraft);
      const nextCursor = before.length + mentionText.length + 1;
      setTimeout(() => {
        if (draftInputRef.current) {
          draftInputRef.current.focus();
          draftInputRef.current.setSelectionRange(nextCursor, nextCursor);
        }
      }, 0);
    } else {
      setDraft((prev) => `${prev}${prev && !prev.endsWith(" ") ? " " : ""}${mentionText} `);
    }

    if (!member.isAllOption) {
      setSelectedMentions((prev) => {
        const uid = String(member.userId);
        if (prev.some((m) => String(m.userId) === uid)) return prev;
        return [
          ...prev,
          {
            userId: uid,
            db: member.db,
            name: member.name,
            role: member.role,
            mentionText,
          },
        ];
      });
    }
    setMentionPopupOpen(false);
    setMentionQuery("");
    setMentionAnchorIndex(-1);
  };

  const handleComposerKeyDown = (e) => {
    if (mentionPopupOpen && mentionMembers.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setMentionActiveIdx((prev) => (prev + 1) % mentionMembers.length);
        return;
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setMentionActiveIdx(
          (prev) => (prev - 1 + mentionMembers.length) % mentionMembers.length,
        );
        return;
      } else if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        const chosen = mentionMembers[mentionActiveIdx] || mentionMembers[0];
        if (chosen) handleSelectMentionMember(chosen);
        return;
      } else if (e.key === "Escape") {
        e.preventDefault();
        setMentionPopupOpen(false);
        return;
      }
    }

    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      handleSend(e);
    }
  };

  useEffect(() => {
    const el = draftInputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [draft]);

  const startEditMessage = (msg) => {
    if (!msg?._id || msg.isDeleted || !msg.mine) return;
    setEditingMessageId(msg._id);
    setEditingMessageText(msg.message || "");
  };

  const cancelEditMessage = () => {
    setEditingMessageId(null);
    setEditingMessageText("");
  };

  const handleSaveEditMessage = async (msg) => {
    const trimmed = editingMessageText.trim();
    if (!trimmed || !msg?._id || savingEditMessage) return;
    if (trimmed === (msg.message || "").trim()) {
      cancelEditMessage();
      return;
    }

    setSavingEditMessage(true);
    try {
      const res = await editChatMessageRest({
        messageId: msg._id,
        message: trimmed,
        userId: crmUserId,
      });
      const updatedRaw =
        res?.data && typeof res.data === "object"
          ? res.data
          : res?.message && typeof res.message === "object"
            ? res.message
            : { ...msg, message: trimmed, isEdited: true, editedAt: new Date().toISOString() };
      const updated = normalizeMessage(
        { ...updatedRaw, chatId: activeChat?.chatId || msg.chatId },
        crmUserId,
      );
      const savedScrollTop = threadBodyRef.current?.scrollTop ?? null;
      skipAutoScrollBottomRef.current = true;
      setMessages((prev) => {
        const next = prev.map((m) =>
          String(m._id) === String(msg._id)
            ? { ...m, ...updated, isEdited: true }
            : m,
        );
        const lastMsg = next[next.length - 1];
        if (lastMsg && String(lastMsg._id) === String(msg._id)) {
          const targetChatId = activeChat?.chatId || msg.chatId;
          setChats((cPrev) =>
            cPrev.map((c) =>
              c.chatId === targetChatId
                ? {
                  ...c,
                  lastMessage: updated.message || trimmed,
                  lastMessageHasMentions: Boolean(updated.mentions?.length),
                  lastMessageMentionedUserIds: Array.isArray(updated.mentions)
                    ? updated.mentions.map((x) => String(x?.userId || x)).filter(Boolean)
                    : [],
                }
                : c,
            ),
          );
        }
        return next;
      });
      cancelEditMessage();
      if (savedScrollTop !== null) {
        requestAnimationFrame(() => {
          if (threadBodyRef.current) {
            threadBodyRef.current.scrollTop = savedScrollTop;
          }
        });
      }
      toast.success("Message updated");
    } catch (err) {
      const { message: errMsg } = handleChatApiError(err, "Failed to edit message");
      toast.error(errMsg);
    } finally {
      setSavingEditMessage(false);
    }
  };

  const handleDeleteMessage = async (msg) => {
    if (!msg?._id || String(msg._id).startsWith("local-") || msg.isDeleted) return;
    if (deletingMessageId) return;

    const isGroupAdmin =
      Boolean(activeChat?.isGroup) &&
      isGroupAdminUser(activeChat, crmUserId);
    const canDeleteForEveryone = Boolean(msg.mine) || isGroupAdmin;

    const result = await Swal.fire({
      title: "Delete message?",
      text: canDeleteForEveryone
        ? "Choose whether to delete this message for everyone or only for yourself."
        : "This message will be removed from your chat view.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: canDeleteForEveryone ? "Delete for Everyone" : "Delete for Me",
      confirmButtonColor: "#dc2626",
      showDenyButton: canDeleteForEveryone,
      denyButtonText: "Delete for Me",
      denyButtonColor: "#475569",
      cancelButtonText: "Cancel",
      returnFocus: false,
      heightAuto: false,
    });

    let deleteFor = null;
    if (result.isConfirmed) {
      deleteFor = canDeleteForEveryone ? "everyone" : "me";
    } else if (result.isDenied) {
      deleteFor = "me";
    }
    if (!deleteFor) return;

    const savedScrollTop = threadBodyRef.current?.scrollTop ?? null;
    setDeletingMessageId(msg._id);
    try {
      await deleteChatMessageRest({
        messageId: msg._id,
        deleteFor,
        userId: crmUserId,
      });

      if (deleteFor === "me") {
        const targetChatId = activeChat?.chatId || msg.chatId;
        syncSidebarOnDeleteForMe(targetChatId, msg._id);
        skipAutoScrollBottomRef.current = true;
        setMessages((prev) =>
          prev.filter((m) => String(m._id) !== String(msg._id)),
        );
        if (savedScrollTop !== null) {
          requestAnimationFrame(() => {
            if (threadBodyRef.current) {
              threadBodyRef.current.scrollTop = savedScrollTop;
            }
          });
        }
        toast.success("Message deleted for you");
      } else {
        skipAutoScrollBottomRef.current = true;
        setMessages((prev) => {
          const wasLatest =
            prev.length > 0 &&
            String(prev[prev.length - 1]._id) === String(msg._id);
          const next = prev.map((m) =>
            String(m._id) === String(msg._id)
              ? {
                ...m,
                isDeleted: true,
                message: "This message was deleted",
                type: "deleted",
                messageType: "deleted",
                attachment: null,
                mentions: [],
                deletedAt: new Date().toISOString(),
              }
              : m,
          );
          if (wasLatest) {
            const targetChatId = activeChat?.chatId || msg.chatId;
            setChats((cPrev) =>
              cPrev.map((c) =>
                c.chatId === targetChatId
                  ? {
                    ...c,
                    lastMessage: "This message was deleted",
                    lastMessageType: "deleted",
                    lastMessageHasMentions: false,
                    lastMessageMentionedUserIds: [],
                  }
                  : c,
              ),
            );
          }
          return next;
        });
        if (savedScrollTop !== null) {
          requestAnimationFrame(() => {
            if (threadBodyRef.current) {
              threadBodyRef.current.scrollTop = savedScrollTop;
            }
          });
        }
        toast.success("Message deleted for everyone");
      }
    } catch (err) {
      const { message: errMsg } = handleChatApiError(err, "Failed to delete message");
      toast.error(errMsg);
    } finally {
      setDeletingMessageId(null);
    }
  };

  const handleDeleteConversation = async (targetChat = activeChat) => {
    if (!targetChat?.chatId || deletingChatId) return;

    const isGroupAdmin =
      Boolean(targetChat.isGroup) &&
      isGroupAdminUser(targetChat, crmUserId);
    const canDeleteForEveryone = !targetChat.isGroup || isGroupAdmin;

    const result = await Swal.fire({
      title: `Delete "${targetChat.chatName || targetChat.otherUser?.name || "this chat"}"?`,
      text: canDeleteForEveryone
        ? "Choose whether to delete this conversation only for yourself or for everyone."
        : "This conversation will be deleted from your chat list.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Delete for Me",
      confirmButtonColor: "#dc2626",
      showDenyButton: canDeleteForEveryone,
      denyButtonText: "Delete for Everyone",
      denyButtonColor: "#991b1b",
      cancelButtonText: "Cancel",
    });

    let deleteFor = null;
    if (result.isConfirmed) {
      deleteFor = "me";
    } else if (result.isDenied) {
      deleteFor = "everyone";
    }
    if (!deleteFor) return;

    setDeletingChatId(targetChat.chatId);
    try {
      await deleteChatConversationRest({
        chatId: targetChat.chatId,
        deleteFor,
        userId: crmUserId,
      });
      setChats((prev) => prev.filter((c) => c.chatId !== targetChat.chatId));
      if (activeChat?.chatId === targetChat.chatId) {
        activeChatIdRef.current = null;
        loadingChatIdRef.current = null;
        setActiveChat(null);
        setMessages([]);
      }
      toast.success(
        deleteFor === "everyone"
          ? "Conversation deleted for everyone"
          : "Conversation deleted for you",
      );
    } catch (err) {
      const { message: errMsg } = handleChatApiError(
        err,
        "Failed to delete conversation",
      );
      toast.error(errMsg);
    } finally {
      setDeletingChatId(null);
    }
  };

  const toggleSelectChat = (chatId) => {
    if (!chatId) return;
    setSelectedChatIds((prev) =>
      prev.includes(chatId)
        ? prev.filter((id) => id !== chatId)
        : [...prev, chatId],
    );
  };

  const handleDeleteSelectedChats = async () => {
    if (selectedChatIds.length === 0 || bulkDeletingChats) return;
    const result = await Swal.fire({
      title: `Delete ${selectedChatIds.length} selected chat(s)?`,
      text: "Selected conversations will be removed from your chat list.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Delete Selected",
      confirmButtonColor: "#dc2626",
    });
    if (!result.isConfirmed) return;

    setBulkDeletingChats(true);
    try {
      const res = await deleteChatListRest({
        chatIds: selectedChatIds,
        deleteFor: "me",
        userId: crmUserId,
      });
      const removedSet = new Set(
        (res?.deletedChatIds || selectedChatIds).map(String),
      );
      setChats((prev) => prev.filter((c) => !removedSet.has(String(c.chatId))));
      if (activeChat?.chatId && removedSet.has(String(activeChat.chatId))) {
        setActiveChat(null);
        setMessages([]);
      }
      setSelectedChatIds([]);
      setIsSelectChatsMode(false);
      toast.success(res?.message || `${removedSet.size} chat(s) deleted`);
    } catch (err) {
      const { message: errMsg } = handleChatApiError(
        err,
        "Failed to delete selected chats",
      );
      toast.error(errMsg);
    } finally {
      setBulkDeletingChats(false);
    }
  };

  const handleClearChatList = async () => {
    if (bulkDeletingChats) return;
    const chatType =
      chatFilterTab === "direct"
        ? "direct"
        : chatFilterTab === "groups"
          ? "group"
          : "all";
    const label =
      chatType === "direct"
        ? "all direct chats"
        : chatType === "group"
          ? "all group chats"
          : "your entire chat list";

    const result = await Swal.fire({
      title: `Clear ${label}?`,
      text: "This will remove these conversations from your chat list.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Clear All",
      confirmButtonColor: "#dc2626",
    });
    if (!result.isConfirmed) return;

    setBulkDeletingChats(true);
    try {
      const res = await deleteChatListRest({
        deleteAll: true,
        chatType,
        deleteFor: "me",
        userId: crmUserId,
      });
      setChats((prev) =>
        prev.filter((c) => {
          if (chatType === "direct") return Boolean(c.isGroup);
          if (chatType === "group") return !c.isGroup;
          return false;
        }),
      );
      if (activeChat?.chatId) {
        const shouldClear =
          chatType === "all" ||
          (chatType === "direct" && !activeChat.isGroup) ||
          (chatType === "group" && activeChat.isGroup);
        if (shouldClear) {
          setActiveChat(null);
          setMessages([]);
        }
      }
      setSelectedChatIds([]);
      setIsSelectChatsMode(false);
      toast.success(res?.message || "Chat list cleared");
    } catch (err) {
      const { message: errMsg } = handleChatApiError(
        err,
        "Failed to clear chat list",
      );
      toast.error(errMsg);
    } finally {
      setBulkDeletingChats(false);
    }
  };

  const handleForwardMessageToWhatsApp = async (msg, targetUserIds = null) => {
    if (!msg?._id || String(msg._id).startsWith("local-")) return;
    if (sendingWhatsAppId) return;
    setSendingWhatsAppId(msg._id);
    try {
      const res = await sendMessageToWhatsApp({
        messageId: msg._id,
        userId: crmUserId,
        mode: "message",
        ...(Array.isArray(targetUserIds) && targetUserIds.length > 0
          ? { targetUserIds }
          : {}),
      });
      if (res?.whatsappDelivery) {
        skipAutoScrollBottomRef.current = true;
        setMessages((prev) =>
          prev.map((m) =>
            String(m._id) === String(msg._id)
              ? { ...m, whatsappDelivery: res.whatsappDelivery }
              : m,
          ),
        );
      }
      toast.success(res?.message || "Message sent on WhatsApp");
    } catch (err) {
      const errMsg =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to send WhatsApp notification";
      toast.error(errMsg);
    } finally {
      setSendingWhatsAppId(null);
    }
  };

  const handleNotifyWhatsApp = async () => {
    if (!activeChat?.chatId || notifyingWhatsApp) return;
    setNotifyingWhatsApp(true);
    try {
      const res = await notifyChatWhatsApp({
        chatId: activeChat.chatId,
        contactUserId: activeChat.otherUser?.userId,
        userId: crmUserId,
      });
      toast.success(res?.message || "WhatsApp notification sent");
    } catch (err) {
      const errMsg =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to send WhatsApp notification";
      toast.error(errMsg);
    } finally {
      setNotifyingWhatsApp(false);
    }
  };

  const handleSend = async (e) => {
    e?.preventDefault?.();
    const text = draft.trim();
    const pendingItems = [...attachmentFiles];
    const files = pendingItems.map((item) => item.file).filter(Boolean);
    const firstFile = files[0] || null;

    if (
      (!text && files.length === 0) ||
      !activeChat?.chatId ||
      sending ||
      sendingRef.current ||
      userRemovedFromActiveChat
    ) {
      return;
    }

    const activeMentions = activeChat.isGroup
      ? selectedMentions.filter((m) =>
        text.toLowerCase().includes((m.mentionText || `@${m.name}`).toLowerCase()),
      )
      : [];
    const mentionPayload = activeMentions.map((m) => ({
      userId: m.userId,
      mentionText: m.mentionText,
    }));
    const mentionedUserIdsPayload = activeMentions.map((m) => String(m.userId));

    sendingRef.current = true;
    setSending(true);
    setDraft("");
    setSelectedMentions([]);
    setMentionPopupOpen(false);
    setShowEmojiPicker(false);
    handleClearAttachment(false);

    const localId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const optimisticAttachments = pendingItems.map((item) => ({
      url: item.previewUrl || URL.createObjectURL(item.file),
      name: item.file.name,
      type: item.file.type,
      size: item.file.size,
    }));

    const optimistic = normalizeMessage(
      {
        _id: localId,
        chatId: activeChat.chatId,
        message: text,
        attachment: optimisticAttachments[0]?.url || null,
        attachments: optimisticAttachments,
        attachmentName: firstFile?.name,
        attachmentType: firstFile?.type,
        attachmentSize: firstFile?.size,
        senderUserId: crmUserId,
        senderName: "You",
        createdAt: new Date().toISOString(),
        isMine: true,
        isRead: false,
        isGroup: activeChat.isGroup,
        mentions: activeMentions,
      },
      crmUserId,
    );

    setMessages((prev) => [...prev, optimistic]);
    setChats((prev) => {
      const next = prev.filter((c) => c.chatId !== activeChat.chatId);
      return [
        {
          ...activeChat,
          lastMessage:
            text ||
            (files.length > 1
              ? `📎 ${files.length} Attachments`
              : files.length === 1
                ? "📎 Attachment"
                : ""),
          lastMessageAt: optimistic.createdAt,
          unreadCount: 0,
        },
        ...next,
      ];
    });
    scrollToBottom();

    try {
      // If uploading attachment(s), send via multipart/form-data REST API
      if (files.length > 0) {
        const restResult = await sendChatMessageRest({
          message: text,
          chatId: activeChat.chatId,
          contactUserId: activeChat.otherUser?.userId,
          attachments: files,
          mentions: mentionPayload,
          mentionedUserIds: mentionedUserIdsPayload,
          sendWhatsApp: sendAlsoWhatsApp,
          whatsappMode: "message",
          userId: crmUserId,
        });
        const confirmedRaw =
          restResult?.message && typeof restResult.message === "object"
            ? restResult.message
            : restResult?.data && typeof restResult.data === "object"
              ? restResult.data
              : typeof restResult === "object"
                ? restResult
                : {};
        const confirmed = normalizeMessage(
          {
            ...confirmedRaw,
            attachmentName: confirmedRaw.attachmentName || firstFile?.name,
            attachmentType: confirmedRaw.attachmentType || firstFile?.type,
            attachmentSize: confirmedRaw.attachmentSize || firstFile?.size,
            message: confirmedRaw.message || text,
            chatId: activeChat.chatId,
            senderUserId: crmUserId,
            isMine: true,
          },
          crmUserId,
        );
        if (confirmed._id) seenMessageIdsRef.current.add(confirmed._id);
        setMessages((prev) => {
          const hasLocal = prev.some((m) => m._id === localId);
          if (hasLocal) {
            return prev.map((m) => (m._id === localId ? confirmed : m));
          }
          return mergeIncomingMessage(prev, confirmed);
        });
      } else {
        // Plain text message: prefer Socket (or fallback to REST)
        let sent = false;
        if (!activeChat.isGroup && !sendAlsoWhatsApp) {
          sent = sendChatMessageSocket({
            message: text,
            chatId: activeChat.chatId,
            contactUserId: activeChat.otherUser?.userId,
            mentions: mentionPayload,
            mentionedUserIds: mentionedUserIdsPayload,
          });
        }
        if (!sent) {
          const restResult = await sendChatMessageRest({
            message: text,
            chatId: activeChat.chatId,
            contactUserId: activeChat.otherUser?.userId,
            mentions: mentionPayload,
            mentionedUserIds: mentionedUserIdsPayload,
            sendWhatsApp: sendAlsoWhatsApp,
            whatsappMode: "message",
            userId: crmUserId,
          });
          const confirmedRaw =
            restResult?.message && typeof restResult.message === "object"
              ? restResult.message
              : restResult?.data && typeof restResult.data === "object"
                ? restResult.data
                : typeof restResult === "object"
                  ? restResult
                  : {};
          const confirmed = normalizeMessage(
            {
              ...confirmedRaw,
              message: confirmedRaw.message || text,
              chatId: activeChat.chatId,
              senderUserId: crmUserId,
              isMine: true,
            },
            crmUserId,
          );
          if (confirmed._id) seenMessageIdsRef.current.add(confirmed._id);
          setMessages((prev) => {
            const hasLocal = prev.some((m) => m._id === localId);
            if (hasLocal) {
              return prev.map((m) => (m._id === localId ? confirmed : m));
            }
            return mergeIncomingMessage(prev, confirmed);
          });
        }
      }
    } catch (err) {
      console.error(err);
      const { message: errMsg } = handleChatApiError(err, "Failed to send message");
      toast.error(errMsg);
      setMessages((prev) => prev.filter((m) => m._id !== localId));
      setDraft(text);
      if (pendingItems.length > 0) setAttachmentFiles(pendingItems);
    } finally {
      sendingRef.current = false;
      setSending(false);
      requestAnimationFrame(() => {
        draftInputRef.current?.focus({ preventScroll: true });
      });
    }
  };

  // Create Group submission
  const handleCreateGroupSubmit = async (e) => {
    e.preventDefault();
    if (!newGroupName.trim()) {
      toast.error("Please enter a group name");
      return;
    }

    setCreatingGroup(true);
    try {
      const response = await createGroupChat({
        name: newGroupName.trim(),
        memberIds: selectedMemberIds,
        groupLogo: newGroupLogoFile || null,
        userId: crmUserId,
      });
      const data = response?.data || response;

      const addedParticipants = data?.participants || [];
      const addedIds = new Set(
        addedParticipants.map((p) => String(p.userId || p.user_id || p._id || p.id))
      );
      const skippedMembers = selectedMemberIds
        .filter((id) => !addedIds.has(String(id)))
        .map((id) => {
          const m = candidateMembers.find((c) => String(c.userId) === String(id));
          return m?.name || `User ${id}`;
        });

      if (skippedMembers.length > 0) {
        toast.warning(
          `Group ban gaya, lekin ${skippedMembers.join(", ")} database me deleted/inactive hone ki wajah se server ne add nahi kiya.`,
          { autoClose: 6000 }
        );
      } else {
        toast.success("Group created successfully!");
      }

      setIsCreateGroupOpen(false);
      setNewGroupName("");
      setNewGroupLogoFile(null);
      setNewGroupLogoPreview("");
      setSelectedMemberIds([]);
      setSelectedMembersMap({});

      const createdLogo = data?.groupLogo || data?.profileImage || null;
      const newGroup = normalizeChat({
        ...data,
        chatName: data?.chatName || newGroupName.trim(),
        groupLogo: createdLogo,
        profileImage: createdLogo,
        isGroup: true,
        status: "group",
        admin: crmUserId,
        memberIds:
          Array.isArray(data?.participants) && data.participants.length > 0
            ? data.participants.map((p) => String(p.userId || p.user_id || p._id || p.id))
            : [String(crmUserId), ...selectedMemberIds.map(String)],
      });

      setChats((prev) => [
        newGroup,
        ...prev.filter((c) => c.chatId !== newGroup.chatId),
      ]);
      await openConversation(newGroup);
    } catch (err) {
      console.error(err);
      const { message: errMsg } = handleChatApiError(err, "Failed to create group");
      toast.error(errMsg);
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleOpenGroupInfo = async () => {
    if (!activeChat?.isGroup) return;
    setEditGroupName(activeChat.chatName || "");
    setIsGroupInfoOpen(true);
    if (!activeChat.memberIds || activeChat.memberIds.length === 0) {
      setIsAddMemberSectionOpen(true);
    }
    try {
      const targetChatId = activeChat.chatId;
      const info = await fetchGroupMembersDetails({
        chatId: targetChatId,
        userId: crmUserId,
        includeSelf: true,
      });
      if (Array.isArray(info.members) && info.members.length > 0) {
        const mappedMembers = info.members.map((m) => ({
          userId: String(m.userId || m._id || m.id || ""),
          name: m.name || m.patient_name || "Member",
          email: m.email || "",
          phone: m.phone || m.mobile || "",
          image: m.profileImage || m.image || null,
          profileImage: m.profileImage || m.image || null,
          role: m.role || "Member",
          userType:
            m.userType ||
            (String(m.db || "").toLowerCase() === "attendant" ||
            String(m.role || "").toLowerCase() === "attendant" ||
            String(m.userId || m._id || m.id || "").startsWith("ATT-")
              ? "attendant"
              : String(m.role || "").toLowerCase() === "patient"
                ? "patient"
                : "staff"),
          db: m.db || null,
          isOnline: Boolean(m.isOnline),
          isAdmin: Boolean(m.isAdmin),
          isSelf: Boolean(m.isSelf),
        }));
        const nextIds = mappedMembers
          .map((m) => m.userId)
          .filter(Boolean);
        setActiveChat((curr) =>
          curr && curr.chatId === targetChatId
            ? {
              ...curr,
              admin: info.admin || curr.admin,
              admins:
                info.admins?.length > 0
                  ? info.admins
                  : curr.admins,
              members: mappedMembers,
              memberIds: nextIds,
            }
            : curr,
        );
      }
    } catch {
      // Keep existing members if refresh fails
    }
  };

  const handleUpdateGroupLogoOrName = async ({ file, removeLogo = false, rename } = {}) => {
    if (!activeChat?.chatId) return;
    setUpdatingGroupInfo(true);
    try {
      const payload = {
        userId: crmUserId,
        chatId: activeChat.chatId,
        ...(removeLogo
          ? { groupLogo: "" }
          : file
            ? { groupLogo: file }
            : { groupLogo: activeChat.groupLogo || activeChat.profileImage || "" }),
        ...(rename !== undefined && String(rename).trim()
          ? { chatName: String(rename).trim() }
          : {}),
      };
      const res = await updateGroupLogo(payload);
      const updated = res?.data || res || {};
      const nextLogo = removeLogo
        ? null
        : updated.groupLogo ?? updated.profileImage ?? activeChat.groupLogo ?? null;
      const nextName = updated.chatName || (rename ? String(rename).trim() : activeChat.chatName);

      setActiveChat((prev) =>
        prev
          ? { ...prev, chatName: nextName, groupLogo: nextLogo, profileImage: nextLogo }
          : prev,
      );
      setChats((prev) =>
        prev.map((c) =>
          c.chatId === activeChat.chatId
            ? { ...c, chatName: nextName, groupLogo: nextLogo, profileImage: nextLogo }
            : c,
        ),
      );
      toast.success(
        removeLogo
          ? "Group logo removed"
          : file
            ? "Group logo updated"
            : "Group details updated",
      );
    } catch (err) {
      console.error("Failed to update group logo/name:", err);
      const { message: errMsg } = handleChatApiError(err, "Failed to update group");
      toast.error(errMsg);
    } finally {
      setUpdatingGroupInfo(false);
    }
  };

  const handleAddMembersToActiveGroup = async () => {
    if (!activeChat?.chatId || addMemberSelectedIds.length === 0) return;
    setAddingMembers(true);
    setAddMemberError("");
    try {
      const res = await addGroupMembers({
        userId: crmUserId,
        chatId: activeChat.chatId,
        memberIds: addMemberSelectedIds,
      });
      if (res?.success === false) {
        const errMsg = res?.message || "Failed to add members";
        setAddMemberError(errMsg);
        toast.error(errMsg);
        Swal.fire({ icon: "error", title: "Cannot Add Member", text: errMsg });
        return;
      }
      if (res?.addedCount === 0) {
        const infoMsg = res?.message || "All specified members are already in the group";
        toast.info(infoMsg);
        Swal.fire({ icon: "info", title: "Already in Group", text: infoMsg, timer: 1800, showConfirmButton: false });
      } else {
        const successMsg = res?.message || "Members added to group successfully!";
        toast.success(successMsg);
        Swal.fire({ icon: "success", title: "Member Added", text: successMsg, timer: 1600, showConfirmButton: false });
      }
      const responseParticipants = Array.isArray(res?.participants)
        ? res.participants
        : null;
      const updatedMemberIds = responseParticipants
        ? responseParticipants.map((p) => String(p.userId || p.user_id || p._id || p.id))
        : Array.from(
          new Set([...(activeChat.memberIds || []), ...addMemberSelectedIds]),
        );
      const sysMsg = res?.systemMessage
        ? normalizeMessage(res.systemMessage, crmUserId)
        : null;
      if (sysMsg && sysMsg._id && !seenMessageIdsRef.current.has(sysMsg._id)) {
        seenMessageIdsRef.current.add(sysMsg._id);
        setMessages((prev) => mergeIncomingMessage(prev, sysMsg));
      }
      setActiveChat((prev) => ({
        ...prev,
        memberIds: updatedMemberIds,
        ...(responseParticipants ? { members: responseParticipants } : {}),
        ...(sysMsg?.message ? { lastMessage: sysMsg.message, lastMessageAt: sysMsg.createdAt } : {}),
      }));
      setChats((prev) =>
        prev.map((c) =>
          c.chatId === activeChat.chatId
            ? {
              ...c,
              memberIds: updatedMemberIds,
              ...(responseParticipants ? { members: responseParticipants } : {}),
              ...(sysMsg?.message ? { lastMessage: sysMsg.message, lastMessageAt: sysMsg.createdAt } : {}),
            }
            : c,
        ),
      );
      setAddMemberSelectedIds([]);
      setAddMemberSearch("");
      setAddMemberError("");
      setIsAddMemberSectionOpen(false);
    } catch (err) {
      console.error("Error adding members to group:", err);
      const { message: errMsg } = handleChatApiError(err, "Failed to add members");
      setAddMemberError(errMsg);
      toast.error(errMsg);
      Swal.fire({ icon: "error", title: "Cannot Add Member", text: errMsg });
    } finally {
      setAddingMembers(false);
    }
  };

  // Patient Chat Allowed Roles handlers
  const openChatRolesModal = async () => {
    setIsChatRolesModalOpen(true);
    setChatRolesLoading(true);
    setChatRolesError("");
    try {
      const data = await fetchPatientChatAllowedRoles();
      setAvailableChatRoles(data.availableRoles || []);
      setDefaultChatRoles(data.defaultRoles || []);
      setSelectedChatRoles(data.allowedRoles || []);
      setChatRolesMeta({
        updatedAt: data.updatedAt || null,
        updatedBy: data.updatedBy || null,
      });
    } catch (err) {
      const { message: errMsg } = handleChatApiError(
        err,
        "Failed to load patient chat allowed roles",
      );
      setChatRolesError(errMsg);
    } finally {
      setChatRolesLoading(false);
    }
  };

  const handleToggleChatRole = (roleName) => {
    setChatRolesError("");
    setSelectedChatRoles((prev) =>
      prev.includes(roleName)
        ? prev.filter((r) => r !== roleName)
        : [...prev, roleName],
    );
  };

  const handleResetDefaultChatRoles = () => {
    if (defaultChatRoles.length === 0) return;
    setChatRolesError("");
    setSelectedChatRoles([...defaultChatRoles]);
  };

  const handleSaveChatRoles = async () => {
    if (selectedChatRoles.length === 0) {
      setChatRolesError("allowedRoles must contain at least one valid staff role");
      return;
    }
    setChatRolesSaving(true);
    setChatRolesError("");
    try {
      const res = await updatePatientChatAllowedRoles(selectedChatRoles);
      setSelectedChatRoles(res.allowedRoles || selectedChatRoles);
      if (res.availableRoles?.length) setAvailableChatRoles(res.availableRoles);
      if (res.defaultRoles?.length) setDefaultChatRoles(res.defaultRoles);
      setChatRolesMeta({
        updatedAt: res.updatedAt || null,
        updatedBy: res.updatedBy || null,
      });
      toast.success(res?.message || "Patient chat allowed roles updated successfully");
      setIsChatRolesModalOpen(false);
    } catch (err) {
      const { message: errMsg } = handleChatApiError(
        err,
        "Failed to update patient chat allowed roles",
      );
      setChatRolesError(errMsg);
      toast.error(errMsg);
    } finally {
      setChatRolesSaving(false);
    }
  };

  // Remove member from group
  const handleRemoveMember = async (memberId, memberName) => {
    if (!activeChat?.chatId || !memberId) return;

    const result = await Swal.fire({
      title: `Remove ${memberName || "member"}?`,
      text: "This user will be removed from the group conversation.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      cancelButtonColor: "#3085d6",
      confirmButtonText: "Yes, remove",
    });

    if (!result.isConfirmed) return;

    try {
      await removeGroupMember({
        chatId: activeChat.chatId,
        memberId,
        userId: crmUserId,
      });
      toast.success("Member removed from group");
      setActiveChat((curr) => {
        if (!curr) return curr;
        const nextMembers = (curr.members || []).filter(
          (m) =>
            String(
              typeof m === "object" ? m.userId || m._id || m.id : m,
            ) !== String(memberId),
        );
        const nextIds = (curr.memberIds || []).filter(
          (id) => String(id) !== String(memberId),
        );
        return { ...curr, members: nextMembers, memberIds: nextIds };
      });
    } catch (err) {
      console.error(err);
      const { message: errMsg } = handleChatApiError(err, "Failed to remove member");
      toast.error(errMsg);
    }
  };

  // Leave group
  const handleLeaveGroup = async () => {
    if (!activeChat?.chatId) return;

    const result = await Swal.fire({
      title: "Leave group?",
      text: "You will no longer receive messages from this group.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      cancelButtonColor: "#3085d6",
      confirmButtonText: "Yes, leave group",
    });

    if (!result.isConfirmed) return;

    try {
      await removeGroupMember({
        chatId: activeChat.chatId,
        memberId: crmUserId,
        userId: crmUserId,
      });
      toast.success("You left the group");
      setIsGroupInfoOpen(false);
      setChats((prev) => prev.filter((c) => c.chatId !== activeChat.chatId));
      setActiveChat(null);
    } catch (err) {
      console.error(err);
      const { message: errMsg } = handleChatApiError(err, "Failed to leave group");
      toast.error(errMsg);
    }
  };

  const toggleSelectMember = (userId, memberObj = null) => {
    const id = String(userId);
    const isAlreadySelected = selectedMemberIds.includes(id);
    if (isAlreadySelected) {
      setSelectedMemberIds((prev) => prev.filter((x) => x !== id));
      setSelectedMembersMap((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    } else {
      const resolved =
        memberObj ||
        candidateMembers.find((c) => String(c.userId) === id) ||
        null;
      setSelectedMemberIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      if (resolved) {
        setSelectedMembersMap((prev) => ({ ...prev, [id]: resolved }));
      }
    }
  };

  return (
    <div className="page-wrapper crm-messages-layout">
      <div className="content">
        <div className="crm-chat-page">
          {/* Top Header */}
          <div className="crm-chat-header-bar">
            <div>
              <h4 className="page-title mb-0">Messages</h4>
              <p className="crm-chat-subtitle">
                Direct and group messaging in real time
              </p>
            </div>
            <div className="d-flex align-items-center gap-2">
              {canManagePatientChatRoles && (
                <button
                  type="button"
                  className="crm-chat-new-group-btn"
                  onClick={openChatRolesModal}
                  title="Configure staff roles patients can message"
                >
                  <i className="fa fa-user-shield" /> Chat Roles
                </button>
              )}
              <div
                className={`crm-chat-presence ${socketOnline ? "is-online" : "is-offline"
                  }`}
                title={
                  socketOnline
                    ? "Connected to real-time chat server"
                    : "Connecting…"
                }
              >
                <span className="crm-chat-presence-dot" />
                {socketOnline ? "Online" : "Connecting"}
              </div>
            </div>
          </div>

          {/* Main Shell */}
          <div
            className={`crm-chat-shell ${activeChat ? "has-active-chat" : "no-active-chat"
              }`}
          >
            {/* Sidebar */}
            <aside className="crm-chat-sidebar">
              <div className="crm-chat-sidebar-header">
                <div className="crm-chat-sidebar-top-row">
                  <div className="crm-chat-filter-pills-row">
                    <div className="crm-chat-filter-pills">
                      <button
                        type="button"
                        className={`crm-chat-filter-pill ${chatFilterTab === "all" ? "active" : ""
                          }`}
                        onClick={() => setChatFilterTab("all")}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        className={`crm-chat-filter-pill ${chatFilterTab === "direct" ? "active" : ""
                          }`}
                        onClick={() => setChatFilterTab("direct")}
                      >
                        Direct
                      </button>
                      <button
                        type="button"
                        className={`crm-chat-filter-pill ${chatFilterTab === "groups" ? "active" : ""
                          }`}
                        onClick={() => setChatFilterTab("groups")}
                      >
                        Groups
                      </button>
                      <button
                        type="button"
                        className={`crm-chat-filter-pill ${chatFilterTab === "calls" ? "active" : ""
                          }`}
                        onClick={() => setChatFilterTab("calls")}
                      >
                        <i className="fa fa-phone me-1" style={{ fontSize: 11 }} />
                        Calls
                        {missedCallsCount > 0 && (
                          <span className="crm-calls-badge ms-1">{missedCallsCount}</span>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="crm-chat-top-actions">
                    <button
                      type="button"
                      className="crm-chat-new-chat-btn"
                      onClick={() => {
                        setIsNewChatOpen(true);
                        setNewChatSearch("");
                        setNewChatType("all");
                      }}
                      title="Start a new chat with staff or patient"
                    >
                      <i className="fa fa-comment-medical" /> New Chat
                    </button>
                    <button
                      type="button"
                      className="crm-chat-new-group-btn"
                      onClick={() => setIsCreateGroupOpen(true)}
                      title="Create a new group"
                    >
                      <i className="fa fa-users" /> New Group
                    </button>
                    {chatFilterTab !== "calls" && chats.length > 0 && (
                      <button
                        type="button"
                        className={`crm-chat-new-group-btn ${isSelectChatsMode ? "active" : ""}`}
                        onClick={() => {
                          setIsSelectChatsMode((prev) => !prev);
                          setSelectedChatIds([]);
                        }}
                        title={isSelectChatsMode ? "Exit selection" : "Select or clear chats"}
                      >
                        <i className="fa fa-check-square" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="crm-chat-search">
                  <i className="fa fa-search" />
                  <input
                    type="search"
                    placeholder="Search conversations…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>

                {isSelectChatsMode && chatFilterTab !== "calls" && (
                  <div className="crm-chat-bulk-bar">
                    <button
                      type="button"
                      className="btn btn-danger btn-sm py-0 px-2"
                      disabled={selectedChatIds.length === 0 || bulkDeletingChats}
                      onClick={handleDeleteSelectedChats}
                    >
                      {bulkDeletingChats ? (
                        <i className="fa fa-spinner fa-spin me-1" />
                      ) : (
                        <i className="fa fa-trash-alt me-1" />
                      )}
                      Delete ({selectedChatIds.length})
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-danger btn-sm py-0 px-2"
                      disabled={bulkDeletingChats || filteredChats.length === 0}
                      onClick={handleClearChatList}
                    >
                      Clear All
                    </button>
                    <button
                      type="button"
                      className="btn btn-light btn-sm py-0 px-2 ms-auto"
                      disabled={bulkDeletingChats}
                      onClick={() => {
                        setIsSelectChatsMode(false);
                        setSelectedChatIds([]);
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              {/* Chat list */}
              <div className="crm-chat-list">
                {chatFilterTab === "calls" ? (
                  <CallHistoryTab
                    onStartCall={handleStartCallFromHistory}
                    onMissedCountChange={handleMissedCallsSeen}
                  />
                ) : listLoading ? (
                  <div className="crm-chat-empty">Loading chats…</div>
                ) : filteredChats.length === 0 ? (
                  <div className="crm-chat-empty">
                    <div className="crm-chat-empty-icon">
                      <i className="fa fa-comments" />
                    </div>
                    <div className="crm-chat-empty-title">No conversations found</div>
                    <span className="text-muted">
                      Start a chat with a patient or staff member, or create a group.
                    </span>
                    <div className="crm-chat-empty-actions">
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          setIsNewChatOpen(true);
                          setNewChatSearch("");
                          setNewChatType("all");
                        }}
                      >
                        <i className="fa fa-comment-medical me-1" /> New Chat
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={() => setIsCreateGroupOpen(true)}
                      >
                        <i className="fa fa-users me-1" /> New Group
                      </button>
                    </div>
                  </div>
                ) : (
                  filteredChats.map((chat, idx) => {
                    const active = activeChat?.chatId === chat.chatId;
                    const isChecked = selectedChatIds.includes(chat.chatId);
                    return (
                      <div
                        role="button"
                        tabIndex={0}
                        key={chat.chatId ? `${chat.chatId}-${idx}` : `chat-${idx}`}
                        className={`crm-chat-list-item ${active ? "active" : ""
                          } ${isChecked ? "is-selected" : ""}`}
                        onClick={() =>
                          isSelectChatsMode
                            ? toggleSelectChat(chat.chatId)
                            : openConversation(chat)
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            isSelectChatsMode
                              ? toggleSelectChat(chat.chatId)
                              : openConversation(chat);
                          }
                        }}
                      >
                        {isSelectChatsMode && (
                          <span className="crm-chat-select-check">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => { }}
                              tabIndex={-1}
                            />
                          </span>
                        )}
                        <div className="crm-chat-avatar-wrap">
                          <ChatAvatar
                            name={chat.chatName || chat.otherUser?.name}
                            src={chat.groupLogo || chat.profileImage || chat.otherUser?.profileImage}
                            isGroup={chat.isGroup}
                          />
                          {chat.isGroup ? (
                            <span className="crm-chat-status-dot group">
                              <i className="fa fa-users" />
                            </span>
                          ) : (
                            <span
                              className={`crm-chat-status-dot ${chat.isOnline ? "online" : "offline"
                                }`}
                            />
                          )}
                        </div>
                        <div className="crm-chat-list-meta">
                          <div className="crm-chat-list-top">
                            <strong className="d-flex align-items-center gap-1">
                              <span className="crm-chat-list-name">
                                {chat.chatName || chat.otherUser?.name}
                              </span>
                              <UnreadDot unread={chat.isUnread === true} />
                              {chat.isGroup ? (
                                <span className="crm-chat-group-badge">
                                  Group
                                </span>
                              ) : (
                                (chat.otherUser?.role || chat.role) && (
                                  <RoleBadge
                                    role={chat.otherUser?.role || chat.role}
                                    size="sm"
                                  />
                                )
                              )}
                            </strong>
                            <small>{formatTime(chat.lastMessageAt)}</small>
                          </div>
                          <div className="crm-chat-list-bottom">
                            <span className="crm-chat-preview">
                              {(() => {
                                const raw = chat.lastMessage;
                                if (!raw) return "No messages yet";
                                const lastType = String(chat.lastMessageType || "").toLowerCase();
                                const isSystem =
                                  chat.isSystemMessage === true ||
                                  ["group_created", "member_added", "member_removed", "group_updated", "system"].includes(lastType) ||
                                  isGroupSystemText(raw);
                                if (lastType === "deleted") {
                                  return (
                                    <span className="crm-chat-preview-system">
                                      <i className="fa fa-ban me-1" style={{ fontSize: 10 }} />
                                      This message was deleted
                                    </span>
                                  );
                                }
                                if (isSystem) {
                                  return (
                                    <span className="crm-chat-preview-system">
                                      {raw}
                                    </span>
                                  );
                                }
                                const lower = raw.toLowerCase();
                                const isCall =
                                  lastType === "call" ||
                                  raw.startsWith("📞") ||
                                  raw.startsWith("📹") ||
                                  /^(missed|cancelled|canceled|declined|rejected)\s+(audio|video)\s+call/i.test(raw) ||
                                  /^(audio|video)\s+call\s+(ended|declined|missed|cancelled|canceled|busy|\(busy\))/i.test(raw);
                                if (isCall) {
                                  const isVideo =
                                    lower.includes("video") || raw.includes("📹");
                                  const isMissed =
                                    lower.includes("missed") ||
                                    lower.includes("cancelled") ||
                                    lower.includes("busy");
                                  const color = isMissed ? "#e11d48" : "#16a34a";
                                  const clean = cleanCallMessageText(raw);
                                  return (
                                    <span className="d-inline-flex align-items-center gap-1">
                                      {isVideo ? (
                                        <MdVideocam size={14} color={color} />
                                      ) : isMissed ? (
                                        <MdCallMissed size={14} color={color} />
                                      ) : (
                                        <MdCall size={14} color={color} />
                                      )}
                                      <span style={{ color }}>{clean}</span>
                                    </span>
                                  );
                                }
                                const isMentionedMe =
                                  Array.isArray(chat.lastMessageMentionedUserIds) &&
                                  chat.lastMessageMentionedUserIds.some(
                                    (id) => String(id) === String(crmUserId),
                                  );
                                const isMention =
                                  lastType === "group_mention" ||
                                  chat.lastMessageHasMentions === true ||
                                  isMentionedMe;
                                const isAttachment =
                                  lastType === "attachment" ||
                                  raw === "📎 Attachment";

                                return (
                                  <span className="d-inline-flex align-items-center gap-1">
                                    {isMention && (
                                      <span
                                        className={`crm-chat-mention-badge ${isMentionedMe ? "is-me" : ""}`}
                                        title={isMentionedMe ? "You were mentioned" : "Group mention"}
                                      >
                                        @
                                      </span>
                                    )}
                                    {isAttachment && (
                                      <i
                                        className="fa fa-paperclip text-muted"
                                        style={{ fontSize: 11 }}
                                      />
                                    )}
                                    <span>{raw}</span>
                                  </span>
                                );
                              })()}
                            </span>
                            {chat.unreadCount > 0 ? (
                              <em className="crm-chat-unread">
                                {chat.unreadCount > 99
                                  ? "99+"
                                  : chat.unreadCount}
                              </em>
                            ) : null}
                            {!isSelectChatsMode && (
                              <button
                                type="button"
                                className="crm-chat-list-delete-btn"
                                disabled={deletingChatId === chat.chatId}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteConversation(chat);
                                }}
                                title="Delete conversation"
                              >
                                {deletingChatId === chat.chatId ? (
                                  <i className="fa fa-spinner fa-spin" />
                                ) : (
                                  <i className="fa fa-trash-alt" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Conversation View */}
            <section className="crm-chat-main">
              {!activeChat ? (
                <div className="crm-chat-placeholder">
                  <div className="crm-chat-placeholder-icon">
                    <i className="fa fa-comments" />
                  </div>
                  <h5>Select a conversation</h5>
                  <p>
                    Choose a chat from the left, search users to start a new chat,
                    or create a group conversation.
                  </p>
                </div>
              ) : (
                <>
                  {/* Thread Header */}
                  <div className="crm-chat-thread-header">
                    <button
                      type="button"
                      className="crm-chat-back-btn"
                      onClick={() => setActiveChat(null)}
                      title="Back to conversations"
                      aria-label="Back to conversations"
                    >
                      <i className="fa fa-arrow-left" />
                    </button>
                    <div className="crm-chat-avatar-wrap">
                      <ChatAvatar
                        name={activeChat.chatName || activeChat.otherUser?.name}
                        src={activeChat.groupLogo || activeChat.profileImage || activeChat.otherUser?.profileImage}
                        size="lg"
                        isGroup={activeChat.isGroup}
                      />
                    </div>
                    <div
                      className="crm-chat-thread-user"
                      onClick={activeChat.isGroup ? handleOpenGroupInfo : undefined}
                      onKeyDown={
                        activeChat.isGroup
                          ? (e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleOpenGroupInfo();
                            }
                          }
                          : undefined
                      }
                      role={activeChat.isGroup ? "button" : undefined}
                      tabIndex={activeChat.isGroup ? 0 : undefined}
                      title={
                        activeChat.isGroup
                          ? "Click to view group info, participants & rename"
                          : undefined
                      }
                      style={activeChat.isGroup ? { cursor: "pointer" } : undefined}
                    >
                      <div className="d-flex align-items-center gap-2 flex-wrap">
                        <h5 className="mb-0">
                          {activeChat.chatName || activeChat.otherUser?.name}
                        </h5>
                        {activeChat.isGroup ? (
                          <span className="crm-chat-group-badge">Group</span>
                        ) : (
                          (() => {
                            const role = activeChat.otherUser?.role || activeChat.role;
                            const userType = activeChat.otherUser?.userType || activeChat.userType;
                            const isSame =
                              String(role || "").trim().toLowerCase() ===
                              String(userType || "").trim().toLowerCase();
                            return (
                              <>
                                {role && <RoleBadge role={role} />}
                                {userType && !isSame && <UserTypeBadge type={userType} />}
                              </>
                            );
                          })()
                        )}
                      </div>
                      {(() => {
                        const liveChat = chats.find((c) => c.chatId === activeChat.chatId);
                        const isActiveOnline = Boolean(liveChat ? liveChat.isOnline : activeChat.isOnline);
                        const groupIds = (activeChat.memberIds || []).map(String);
                        const groupOnlineCount = activeChat.isGroup
                          ? groupIds.filter(
                            (id) => id !== String(crmUserId) && Boolean(onlineUsersMap[id]),
                          ).length
                          : 0;
                        return (
                          <small
                            className={
                              activeChat.isGroup
                                ? "text-muted"
                                : isActiveOnline
                                  ? "text-online"
                                  : "text-offline"
                            }
                          >
                            {activeChat.isGroup ? (
                              <>
                                {activeChat.memberIds?.length || activeChat.members?.length || 0} participants
                                {groupOnlineCount > 0 && (
                                  <span className="text-success fw-semibold ms-1">
                                    • {groupOnlineCount} online
                                  </span>
                                )}
                              </>
                            ) : isActiveOnline ? (
                              "Online"
                            ) : (
                              "Offline"
                            )}
                          </small>
                        );
                      })()}
                    </div>

                    <div className="crm-chat-thread-actions">
                      <button
                        type="button"
                        className="crm-chat-header-call-btn btn-audio"
                        onClick={() => handleStartCall("audio")}
                        title="Start Audio Call"
                      >
                        <i className="fa fa-phone" />
                        <span className="crm-call-btn-text">Call</span>
                      </button>
                      <button
                        type="button"
                        className="crm-chat-header-call-btn btn-video"
                        onClick={() => handleStartCall("video")}
                        title="Start Video Call"
                      >
                        <i className="fa fa-video" />
                        <span className="crm-call-btn-text">Video</span>
                      </button>
                      <button
                        type="button"
                        className="crm-chat-header-whatsapp-btn"
                        onClick={handleNotifyWhatsApp}
                        disabled={notifyingWhatsApp}
                        title="Send standard OMCA WhatsApp notification"
                      >
                        {notifyingWhatsApp ? (
                          <i className="fa fa-spinner fa-spin" />
                        ) : (
                          <i className="fab fa-whatsapp" />
                        )}
                        <span className="crm-call-btn-text">Notify WA</span>
                      </button>
                    </div>
                  </div>

                  {/* Removed from group banner if applicable */}
                  {userRemovedFromActiveChat && (
                    <div className="crm-chat-removed-banner">
                      <i className="fa fa-exclamation-triangle" />
                      <span>
                        You have been removed from this group and cannot send
                        messages.
                      </span>
                    </div>
                  )}

                  {/* Messages Feed */}
                  <div
                    className="crm-chat-thread-body"
                    ref={threadBodyRef}
                    onScroll={handleThreadScroll}
                  >
                    {/* History pagination banner */}
                    {loadingAllHistory && (
                      <div className="crm-chat-history-banner loading">
                        <i className="fa fa-spinner fa-spin" />
                        <span>
                          Loading conversation history ({messages.length} / {chatPagination.total || "..."})...
                        </span>
                      </div>
                    )}

                    {!loadingAllHistory && chatPagination.hasMore && (
                      <div className="crm-chat-history-banner">
                        <span className="crm-chat-history-info">
                          Showing latest {messages.length} of {chatPagination.total} messages
                        </span>
                        <div className="crm-chat-history-actions">
                          <button
                            type="button"
                            className="btn-history-load"
                            onClick={loadOlderMessages}
                            disabled={loadingOlder}
                          >
                            {loadingOlder ? (
                              <>
                                <i className="fa fa-spinner fa-spin" /> Loading...
                              </>
                            ) : (
                              <>
                                <i className="fa fa-arrow-up" /> Load Older
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            className="btn-history-load-all"
                            onClick={loadAllHistory}
                          >
                            <i className="fa fa-history" /> Load All ({chatPagination.total})
                          </button>
                        </div>
                      </div>
                    )}

                    {!loadingAllHistory && !chatPagination.hasMore && messages.length > 0 && (
                      <div className="crm-chat-beginning-pill">
                        <i className="fa fa-lock" />
                        <span>Beginning of conversation history · {messages.length} messages</span>
                      </div>
                    )}

                    {messagesLoading ? (
                      <div className="crm-chat-empty">Loading messages…</div>
                    ) : messages.length === 0 ? (
                      <div className="crm-chat-empty">
                        No messages yet. Say hello.
                      </div>
                    ) : (
                      messages.map((msg, idx) => {
                        const prevMsg = idx > 0 ? messages[idx - 1] : null;
                        const currentMsgDate = getMessageDateKey(msg.createdAt || msg.timestamp);
                        const prevMsgDate = prevMsg ? getMessageDateKey(prevMsg.createdAt || prevMsg.timestamp) : null;
                        const showDateDivider = Boolean(currentMsgDate && currentMsgDate !== prevMsgDate);

                        const isCallEvent = Boolean(msg.callInfo && msg.callInfo.callId);
                        const prevIsCall = Boolean(prevMsg?.callInfo && prevMsg.callInfo.callId);
                        const isSameSenderAsPrev = Boolean(
                          !showDateDivider &&
                          prevMsg &&
                          !prevMsg.isSystemMessage &&
                          !prevIsCall &&
                          !msg.isSystemMessage &&
                          !isCallEvent &&
                          Boolean(prevMsg.mine) === Boolean(msg.mine) &&
                          (msg.mine ||
                            (prevMsg.senderUserId &&
                              msg.senderUserId &&
                              String(prevMsg.senderUserId) === String(msg.senderUserId))),
                        );

                        const incomingSenderIdKey = String(msg.senderUserId || "");
                        const incomingIsOnline = !msg.mine
                          ? Boolean(
                            onlineUsersMap[incomingSenderIdKey] ||
                            userMap[msg.senderUserId]?.isOnline ||
                            (!activeChat.isGroup && activeChat.otherUser?.isOnline),
                          )
                          : false;
                        const incomingSenderName = !msg.mine
                          ? msg.senderName ||
                          userMap[msg.senderUserId]?.name ||
                          (!activeChat.isGroup
                            ? activeChat.otherUser?.name || activeChat.chatName
                            : "") ||
                          `Member ${msg.senderUserId?.slice(-4) || ""}`
                          : "";
                        const incomingSenderRole = !msg.mine
                          ? msg.senderRole ||
                          userMap[msg.senderUserId]?.role ||
                          (!activeChat.isGroup
                            ? activeChat.otherUser?.role || activeChat.role
                            : "")
                          : "";
                        const incomingSenderImage = !msg.mine
                          ? msg.senderImage ||
                          msg.sender?.profileImage ||
                          msg.sender?.image ||
                          userMap[msg.senderUserId]?.profileImage ||
                          userMap[msg.senderUserId]?.image ||
                          (!activeChat.isGroup ? activeChat.otherUser?.image : null)
                          : null;

                        return (
                          <React.Fragment key={msg._id || `chat-item-${idx}`}>
                            {showDateDivider && (
                              <div className="crm-chat-date-separator">
                                <span>{formatDateDividerLabel(msg.createdAt || msg.timestamp)}</span>
                              </div>
                            )}

                            {msg.isSystemMessage ? (
                              <div className="crm-chat-system-msg text-center my-2 px-3">
                                <span
                                  className="badge bg-light text-muted border fw-normal px-3 py-1"
                                  style={{ fontSize: "11.5px", borderRadius: "12px", whiteSpace: "normal" }}
                                >
                                  {msg.message}
                                </span>
                              </div>
                            ) : isCallEvent ? (
                              <CallCardMessage
                                msg={msg}
                                currentUserId={crmUserId}
                                onCallBack={handleCallBack}
                              />
                            ) : (
                              <div
                                className={`crm-chat-bubble-row ${msg.mine ? "mine" : "theirs"} ${isSameSenderAsPrev ? "is-grouped" : "is-group-start"
                                  } ${openMenuMessageId === msg._id ? "has-open-menu" : ""}`}
                              >
                                {!msg.mine && (
                                  <div className="crm-chat-avatar-col">
                                    {!isSameSenderAsPrev && (
                                      <div className="crm-chat-msg-avatar-wrap">
                                        <ChatAvatar
                                          name={incomingSenderName}
                                          src={incomingSenderImage}
                                          size="sm"
                                        />
                                        <span
                                          className={`crm-chat-avatar-presence-badge ${incomingIsOnline ? "online" : "offline"
                                            }`}
                                          title={incomingIsOnline ? "Online" : "Offline"}
                                        >
                                          {incomingIsOnline && <i className="fa fa-check" />}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                )}
                                <div className={`crm-chat-msg-stack ${msg.mine ? "mine" : "theirs"}`}>
                                  {!msg.mine && !isSameSenderAsPrev && (
                                    <div className="crm-chat-teams-sender-header">
                                      <span className="crm-chat-sender-name">
                                        {incomingSenderName}
                                      </span>
                                      {incomingSenderRole && (
                                        <RoleBadge
                                          role={incomingSenderRole}
                                          size="xs"
                                        />
                                      )}
                                    </div>
                                  )}
                                  <div className="crm-chat-bubble-and-actions">
                                    {(() => {
                                      const hasAtt =
                                        (Array.isArray(msg.attachments) && msg.attachments.length > 0) ||
                                        Boolean(msg.attachment);
                                      const isEmojiOnly =
                                        !msg.isDeleted &&
                                        editingMessageId !== msg._id &&
                                        !hasAtt &&
                                        Boolean(getEmojiOnlyStyle(msg.message));
                                      const isMediaOnly =
                                        !msg.isDeleted &&
                                        editingMessageId !== msg._id &&
                                        hasAtt &&
                                        !String(msg.message || "").trim();
                                      const hasMediaCaption =
                                        !msg.isDeleted &&
                                        editingMessageId !== msg._id &&
                                        hasAtt &&
                                        Boolean(String(msg.message || "").trim());
                                      const bubbleClass = [
                                        "crm-chat-bubble",
                                        isEmojiOnly ? "is-emoji-only" : "",
                                        isMediaOnly ? "is-media-only" : "",
                                        hasMediaCaption ? "has-media-caption" : "",
                                      ]
                                        .filter(Boolean)
                                        .join(" ");
                                      return (
                                        <div className={bubbleClass}>

                                          {/* Attachments (Single or Multi-file Gallery) */}
                                          {(() => {
                                            const msgFiles =
                                              Array.isArray(msg.attachments) && msg.attachments.length > 0
                                                ? msg.attachments
                                                : msg.attachment
                                                  ? [
                                                    {
                                                      url: msg.attachment,
                                                      name: msg.attachmentName || "Attached Document",
                                                      type: msg.attachmentType || "",
                                                      size: msg.attachmentSize || null,
                                                    },
                                                  ]
                                                  : [];
                                            if (msgFiles.length === 0 || isCallEvent) return null;
                                            const imageFiles = msgFiles.filter((att) =>
                                              isImageAttachment(att.url, att.type, att.name),
                                            );
                                            const docFiles = msgFiles.filter(
                                              (att) => !isImageAttachment(att.url, att.type, att.name),
                                            );
                                            const allImgUrls = imageFiles.map((att) =>
                                              resolveAttachmentUrl(att.url),
                                            );
                                            const visibleImages = imageFiles.slice(0, 4);
                                            const extraCount = imageFiles.length - 4;

                                            return (
                                              <div
                                                className="crm-chat-attachment-box"
                                                style={{
                                                  display: "flex",
                                                  flexDirection: "column",
                                                  gap: "6px",
                                                }}
                                              >
                                                {imageFiles.length === 1 && (
                                                  <div
                                                    className="crm-chat-attachment-image-wrap"
                                                    onClick={() => openLightbox(allImgUrls[0], allImgUrls, 0)}
                                                    title="Click to enlarge"
                                                  >
                                                    <img
                                                      src={allImgUrls[0]}
                                                      alt={imageFiles[0].name || "Attachment"}
                                                      className="crm-chat-attachment-image"
                                                    />
                                                    <div className="crm-chat-attachment-overlay">
                                                      <i className="fa fa-search-plus" />
                                                    </div>
                                                  </div>
                                                )}

                                                {imageFiles.length >= 2 && (
                                                  <div
                                                    className="crm-chat-media-album"
                                                    style={{
                                                      display: "grid",
                                                      gridTemplateColumns: "repeat(2, 1fr)",
                                                      gap: "4px",
                                                      width: "248px",
                                                      maxWidth: "100%",
                                                    }}
                                                  >
                                                    {visibleImages.map((att, imgIdx) => {
                                                      const attUrl = allImgUrls[imgIdx];
                                                      const isLastWithExtra = imgIdx === 3 && extraCount > 0;
                                                      const spanFull = imageFiles.length === 3 && imgIdx === 2;
                                                      return (
                                                        <div
                                                          key={`${attUrl}-${imgIdx}`}
                                                          onClick={() => openLightbox(attUrl, allImgUrls, imgIdx)}
                                                          title={
                                                            isLastWithExtra
                                                              ? `View all ${imageFiles.length} images`
                                                              : "Click to enlarge"
                                                          }
                                                          style={{
                                                            position: "relative",
                                                            height: "110px",
                                                            borderRadius: "8px",
                                                            overflow: "hidden",
                                                            cursor: "pointer",
                                                            backgroundColor: "#0f172a",
                                                            gridColumn: spanFull ? "span 2" : undefined,
                                                          }}
                                                        >
                                                          <img
                                                            src={attUrl}
                                                            alt={att.name || "Attachment"}
                                                            style={{
                                                              width: "100%",
                                                              height: "100%",
                                                              objectFit: "cover",
                                                              display: "block",
                                                            }}
                                                          />
                                                          {isLastWithExtra && (
                                                            <div
                                                              style={{
                                                                position: "absolute",
                                                                inset: 0,
                                                                background: "rgba(15, 23, 42, 0.58)",
                                                                color: "#ffffff",
                                                                display: "flex",
                                                                alignItems: "center",
                                                                justifyContent: "center",
                                                                fontSize: "20px",
                                                                fontWeight: 700,
                                                              }}
                                                            >
                                                              +{extraCount}
                                                            </div>
                                                          )}
                                                        </div>
                                                      );
                                                    })}
                                                  </div>
                                                )}

                                                {docFiles.map((att, docIdx) => {
                                                  const attUrl = resolveAttachmentUrl(att.url);
                                                  return (
                                                    <a
                                                      key={`${attUrl}-${docIdx}`}
                                                      href={attUrl}
                                                      target="_blank"
                                                      rel="noopener noreferrer"
                                                      download
                                                      className="crm-chat-file-card"
                                                    >
                                                      <i
                                                        className={`crm-chat-file-icon ${getFileIcon(
                                                          att.url,
                                                          att.type,
                                                          att.name,
                                                        )}`}
                                                      />
                                                      <div className="crm-chat-file-info">
                                                        <span className="crm-chat-file-name">
                                                          {att.name || "Attached Document"}
                                                        </span>
                                                        <span className="crm-chat-file-action">
                                                          <i className="fa fa-download" /> Download
                                                          {att.size
                                                            ? ` (${formatFileSize(att.size)})`
                                                            : ""}
                                                        </span>
                                                      </div>
                                                    </a>
                                                  );
                                                })}
                                              </div>
                                            );
                                          })()}

                                          {/* Text / Deleted / Inline Edit */}
                                          {msg.isDeleted ? (
                                            <p className="crm-chat-deleted-text">
                                              <i className="fa fa-ban me-1" />
                                              This message was deleted
                                            </p>
                                          ) : editingMessageId === msg._id ? (
                                            <div className="crm-chat-inline-edit-box">
                                              <textarea
                                                rows={Math.min(
                                                  6,
                                                  Math.max(
                                                    2,
                                                    Math.ceil((editingMessageText || "").length / 42),
                                                  ),
                                                )}
                                                className="form-control form-control-sm crm-chat-inline-edit-textarea"
                                                value={editingMessageText}
                                                onChange={(e) => setEditingMessageText(e.target.value)}
                                                onKeyDown={(e) => {
                                                  if (e.key === "Enter" && !e.shiftKey) {
                                                    e.preventDefault();
                                                    handleSaveEditMessage(msg);
                                                  } else if (e.key === "Escape") {
                                                    e.preventDefault();
                                                    cancelEditMessage();
                                                  }
                                                }}
                                                disabled={savingEditMessage}
                                                autoFocus
                                              />
                                              <div className="crm-chat-inline-edit-actions">
                                                <button
                                                  type="button"
                                                  className="btn btn-light btn-sm py-0 px-2"
                                                  onClick={cancelEditMessage}
                                                  disabled={savingEditMessage}
                                                >
                                                  Cancel
                                                </button>
                                                <button
                                                  type="button"
                                                  className="btn btn-dark btn-sm py-0 px-2"
                                                  onClick={() => handleSaveEditMessage(msg)}
                                                  disabled={savingEditMessage || !editingMessageText.trim()}
                                                >
                                                  {savingEditMessage ? (
                                                    <i className="fa fa-spinner fa-spin" />
                                                  ) : (
                                                    "Save"
                                                  )}
                                                </button>
                                              </div>
                                            </div>
                                          ) : (
                                            msg.message && (() => {
                                              const hasAtt =
                                                (Array.isArray(msg.attachments) && msg.attachments.length > 0) ||
                                                Boolean(msg.attachment);
                                              const emojiStyle = !hasAtt ? getEmojiOnlyStyle(msg.message) : null;
                                              return (
                                                <p style={emojiStyle || undefined}>
                                                  {renderMessageWithMentions(
                                                    msg.message,
                                                    msg.mentions,
                                                    msg.mine,
                                                    crmUserId,
                                                  )}
                                                </p>
                                              );
                                            })()
                                          )}

                                          <div className="crm-chat-meta">
                                            {msg.isEdited && !msg.isDeleted && (
                                              <span
                                                className="crm-chat-edited-tag"
                                                title={
                                                  msg.editedAt
                                                    ? `Edited at ${formatTime(msg.editedAt)}`
                                                    : "Edited"
                                                }
                                              >
                                                edited
                                              </span>
                                            )}
                                            <time>{formatTime(msg.createdAt)}</time>
                                            {!msg.isDeleted && msg.source === "whatsapp" && (
                                              <span
                                                className="badge ms-1"
                                                style={{
                                                  backgroundColor: "#dcfce7",
                                                  color: "#15803d",
                                                  fontSize: "9.5px",
                                                  fontWeight: 600,
                                                  padding: "2px 5px",
                                                }}
                                                title="Received via WhatsApp"
                                              >
                                                <i className="fab fa-whatsapp me-1" />
                                                via WhatsApp
                                              </span>
                                            )}
                                            {!msg.isDeleted && <MessageTicks msg={msg} />}
                                            {!msg.isDeleted && msg.whatsappDelivery?.sent && (
                                              <span
                                                className="crm-chat-wa-sent-indicator"
                                                title={`Sent on WhatsApp${msg.whatsappDelivery?.recipientPhone
                                                  ? ` to ${msg.whatsappDelivery.recipientPhone}`
                                                  : ""
                                                  }`}
                                              >
                                                <i className="fab fa-whatsapp" />
                                                <i className="fa fa-check" />
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })()}

                                    {msg._id &&
                                      !String(msg._id).startsWith("local-") &&
                                      !msg.isDeleted &&
                                      !msg.isSystemMessage &&
                                      (msg.mine || msg.message) && (
                                        <div
                                          className={`crm-chat-bubble-hover-actions ${sendingWhatsAppId === msg._id ||
                                            deletingMessageId === msg._id ||
                                            openMenuMessageId === msg._id
                                            ? "is-busy"
                                            : ""
                                            }`}
                                        >
                                          {msg.mine && !msg.callInfo && msg.message && (
                                            <button
                                              type="button"
                                              className="crm-chat-action-hover-btn"
                                              onClick={() => {
                                                setOpenMenuMessageId(null);
                                                startEditMessage(msg);
                                              }}
                                              title="Edit"
                                            >
                                              <i className="fa fa-pen" />
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            className="crm-chat-action-hover-btn"
                                            onClick={(e) => {
                                              if (openMenuMessageId === msg._id) {
                                                setOpenMenuMessageId(null);
                                                return;
                                              }
                                              const btnRect = e.currentTarget.getBoundingClientRect();
                                              const containerTop =
                                                threadBodyRef.current?.getBoundingClientRect().top ?? 0;
                                              const spaceAbove = btnRect.top - containerTop;
                                              setOpenMenuDirection(spaceAbove < 190 ? "down" : "up");
                                              setOpenMenuMessageId(msg._id);
                                            }}
                                            title="More options"
                                          >
                                            {sendingWhatsAppId === msg._id ||
                                              deletingMessageId === msg._id ? (
                                              <i className="fa fa-spinner fa-spin" />
                                            ) : (
                                              <i className="fa fa-ellipsis-h" />
                                            )}
                                          </button>

                                          {openMenuMessageId === msg._id && (
                                            <div
                                              className={`crm-chat-msg-menu ${msg.mine ? "is-mine" : "is-theirs"
                                                } ${openMenuDirection === "down" ? "open-down" : ""}`}
                                            >
                                              {msg.mine && !msg.callInfo && msg.message && (
                                                <button
                                                  type="button"
                                                  className="crm-chat-msg-menu-item"
                                                  onClick={() => {
                                                    setOpenMenuMessageId(null);
                                                    startEditMessage(msg);
                                                  }}
                                                >
                                                  <i className="fa fa-pen" />
                                                  <span>Edit</span>
                                                </button>
                                              )}
                                              {msg.mine && (
                                                <>
                                                  <button
                                                    type="button"
                                                    className="crm-chat-msg-menu-item"
                                                    disabled={sendingWhatsAppId === msg._id}
                                                    onClick={() => {
                                                      setOpenMenuMessageId(null);
                                                      handleForwardMessageToWhatsApp(msg);
                                                    }}
                                                  >
                                                    <i
                                                      className="fab fa-whatsapp"
                                                      style={{ color: "#25d366" }}
                                                    />
                                                    <span>
                                                      {msg.whatsappDelivery?.sent
                                                        ? "Resend on WhatsApp"
                                                        : "Send on WhatsApp"}
                                                    </span>
                                                  </button>
                                                  {activeChat?.isGroup &&
                                                    Array.isArray(activeChat.members) &&
                                                    activeChat.members
                                                      .filter(
                                                        (p) =>
                                                          String(p.role || "").toLowerCase() === "attendant" ||
                                                          String(p.userId || p.id || "").startsWith("ATT-"),
                                                      )
                                                      .map((att) => {
                                                        const attUid = String(att.userId || att.id || "");
                                                        if (!attUid) return null;
                                                        return (
                                                          <button
                                                            key={`wa-att-${attUid}`}
                                                            type="button"
                                                            className="crm-chat-msg-menu-item"
                                                            disabled={sendingWhatsAppId === msg._id}
                                                            onClick={() => {
                                                              setOpenMenuMessageId(null);
                                                              handleForwardMessageToWhatsApp(msg, [attUid]);
                                                            }}
                                                          >
                                                            <i
                                                              className="fab fa-whatsapp"
                                                              style={{ color: "#128c7e" }}
                                                            />
                                                            <span>
                                                              WhatsApp: {att.name || "Attendant"}
                                                            </span>
                                                          </button>
                                                        );
                                                      })}
                                                </>
                                              )}
                                              {msg.message && (
                                                <button
                                                  type="button"
                                                  className="crm-chat-msg-menu-item"
                                                  onClick={() => {
                                                    navigator.clipboard?.writeText(msg.message);
                                                    setOpenMenuMessageId(null);
                                                    toast.success("Copied to clipboard");
                                                  }}
                                                >
                                                  <i className="fa fa-copy" />
                                                  <span>Copy</span>
                                                </button>
                                              )}
                                              {msg.mine && (
                                                <>
                                                  <div className="crm-chat-msg-menu-divider" />
                                                  <button
                                                    type="button"
                                                    className="crm-chat-msg-menu-item is-danger"
                                                    disabled={deletingMessageId === msg._id}
                                                    onClick={() => {
                                                      setOpenMenuMessageId(null);
                                                      handleDeleteMessage(msg);
                                                    }}
                                                  >
                                                    <i className="fa fa-trash-alt" />
                                                    <span>Delete</span>
                                                  </button>
                                                </>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      )}
                                  </div>
                                </div>
                              </div>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Composer with Attachment & Emoji support */}
                  {!userRemovedFromActiveChat && (
                    <div className="crm-chat-composer-wrap">
                      {/* Group @Mention Autocomplete Popover */}
                      {mentionPopupOpen && activeChat?.isGroup && (
                        <div className="crm-chat-mention-popover">
                          <div className="crm-chat-mention-popover-head">
                            <span>
                              <i className="fa fa-at me-1" /> Mention group member
                            </span>
                            {mentionLoading && (
                              <i className="fa fa-spinner fa-spin" />
                            )}
                          </div>
                          {!mentionLoading && mentionMembers.length === 0 ? (
                            <div className="crm-chat-mention-empty">
                              No matching members found
                            </div>
                          ) : (
                            <div className="crm-chat-mention-list">
                              {mentionMembers.map((member, idx) => (
                                <button
                                  key={`${member.userId}-${idx}`}
                                  type="button"
                                  className={`crm-chat-mention-item ${idx === mentionActiveIdx ? "active" : ""
                                    }`}
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    handleSelectMentionMember(member);
                                  }}
                                >
                                  <ChatAvatar
                                    name={member.name}
                                    src={member.profileImage}
                                    size="sm"
                                  />
                                  <div className="crm-chat-mention-meta">
                                    <div className="crm-chat-mention-name-row">
                                      <span className="crm-chat-mention-name">
                                        {member.name}
                                      </span>
                                      {member.role && (
                                        <RoleBadge role={member.role} size="xs" />
                                      )}
                                    </div>
                                    {member.email && (
                                      <div className="crm-chat-mention-email">
                                        {member.email}
                                      </div>
                                    )}
                                  </div>
                                  {member.isOnline && (
                                    <span
                                      className="crm-chat-mention-online"
                                      title="Online"
                                    />
                                  )}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Emoji Picker Popover */}
                      {showEmojiPicker && (
                        <div
                          className="crm-chat-emoji-picker-container"
                          ref={emojiPickerRef}
                        >
                          <EmojiPicker
                            onEmojiClick={handleEmojiClick}
                            autoFocusSearch={false}
                            width={320}
                            height={380}
                            previewConfig={{ showPreview: false }}
                          />
                        </div>
                      )}

                      {/* Attachment Preview */}
                      {attachmentFiles.length > 0 && (
                        <div className="d-flex flex-wrap gap-2 px-3 py-2 border-top bg-light" style={{ maxHeight: "140px", overflowY: "auto" }}>
                          {attachmentFiles.map((item, idx) => (
                            <div
                              key={`${item.file.name}-${idx}`}
                              className="crm-chat-attachment-preview m-0"
                              style={{ padding: "6px 10px", maxWidth: "240px" }}
                            >
                              {item.previewUrl ? (
                                <img
                                  src={item.previewUrl}
                                  alt="Preview"
                                  className="crm-chat-attachment-preview-thumb"
                                />
                              ) : (
                                <div className="crm-chat-attachment-preview-icon">
                                  <i
                                    className={getFileIcon(
                                      item.file.name,
                                      item.file.type,
                                    )}
                                  />
                                </div>
                              )}
                              <div className="crm-chat-attachment-preview-meta">
                                <div className="crm-chat-attachment-preview-name">
                                  {item.file.name}
                                </div>
                                <div className="crm-chat-attachment-preview-size">
                                  {formatFileSize(item.file.size)}
                                </div>
                              </div>
                              <button
                                type="button"
                                className="crm-chat-attachment-remove-btn"
                                onClick={() => handleRemoveAttachmentAt(idx)}
                                title="Remove attachment"
                              >
                                <i className="fa fa-times" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <form className="crm-chat-composer" onSubmit={handleSend}>
                        <input
                          type="file"
                          multiple
                          accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
                          ref={fileInputRef}
                          style={{ display: "none" }}
                          onChange={handleAttachmentChange}
                        />

                        <button
                          type="button"
                          className="crm-chat-attach-btn"
                          onClick={() => fileInputRef.current?.click()}
                          title="Attach file or image"
                          disabled={sending}
                        >
                          <i className="fa fa-paperclip" />
                        </button>

                        <button
                          type="button"
                          className={`crm-chat-emoji-btn ${showEmojiPicker ? "active" : ""
                            }`}
                          onClick={() => setShowEmojiPicker((prev) => !prev)}
                          title="Insert emoji"
                          disabled={sending}
                        >
                          <i className="fa fa-smile" />
                        </button>

                        <textarea
                          ref={draftInputRef}
                          rows={1}
                          placeholder={
                            attachmentFiles.length > 0
                              ? "Add a caption (optional)…"
                              : activeChat?.isGroup
                                ? "Type a message… (use @ to mention)"
                                : "Type a message…"
                          }
                          value={draft}
                          onChange={handleDraftChange}
                          onKeyDown={handleComposerKeyDown}
                          readOnly={sending}
                          autoComplete="off"
                        />

                        <button
                          type="button"
                          className={`crm-chat-wa-toggle-btn ${sendAlsoWhatsApp ? "active" : ""}`}
                          onClick={() => setSendAlsoWhatsApp((prev) => !prev)}
                          title={
                            sendAlsoWhatsApp
                              ? "Also sending on WhatsApp (click to disable)"
                              : "Also send message on WhatsApp"
                          }
                          disabled={sending}
                        >
                          <i className="fab fa-whatsapp" />
                        </button>

                        <button
                          type="submit"
                          className="crm-chat-send-btn"
                          onMouseDown={(e) => e.preventDefault()}
                          disabled={(!draft.trim() && attachmentFiles.length === 0) || sending}
                          title="Send"
                        >
                          {sending ? (
                            <i className="fa fa-spinner fa-spin" />
                          ) : (
                            <i className="fa fa-paper-plane" />
                          )}
                        </button>
                      </form>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* CREATE GROUP MODAL */}
      {isCreateGroupOpen && (
        <div className="crm-chat-modal-backdrop">
          <div className="crm-chat-modal">
            <div className="crm-chat-modal-header">
              <h4>Create New Group</h4>
              <button
                type="button"
                className="crm-chat-modal-close-btn"
                onClick={() => setIsCreateGroupOpen(false)}
              >
                <i className="fa fa-times" />
              </button>
            </div>

            <form onSubmit={handleCreateGroupSubmit}>
              <div className="crm-chat-modal-body">
                <div className="crm-chat-form-group">
                  <label>Group Name</label>
                  <input
                    type="text"
                    className="crm-chat-input-text"
                    placeholder="e.g. Cardiology Support Team"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    required
                  />
                </div>

                <div className="crm-chat-form-group">
                  <label>Group Logo (Optional)</label>
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    {newGroupLogoPreview && (
                      <img
                        src={newGroupLogoPreview}
                        alt="Group logo preview"
                        style={{ width: "40px", height: "40px", borderRadius: "50%", objectFit: "cover", border: "1px solid #cbd5e1" }}
                      />
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      className="form-control form-control-sm"
                      style={{ maxWidth: "260px" }}
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        setNewGroupLogoFile(f);
                        setNewGroupLogoPreview(f ? URL.createObjectURL(f) : "");
                      }}
                    />
                    {newGroupLogoFile && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger py-0 px-2"
                        onClick={() => {
                          setNewGroupLogoFile(null);
                          setNewGroupLogoPreview("");
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                <div className="crm-chat-form-group">
                  <label>
                    Select Members (Optional — {selectedMemberIds.length} selected)
                  </label>

                  {/* Selected member chips */}
                  {selectedMemberIds.length > 0 && (
                    <div className="crm-chat-selected-tags">
                      {selectedMemberIds.map((id) => {
                        const m =
                          selectedMembersMap[String(id)] ||
                          candidateMembers.find(
                            (c) => String(c.userId) === String(id),
                          );
                        return (
                          <span key={id} className="crm-chat-selected-tag">
                            {m?.name || `User ${id}`}
                            <button
                              type="button"
                              onClick={() => toggleSelectMember(id)}
                            >
                              <i className="fa fa-times" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {/* Filter tabs: All | Staff | Patients */}
                  <div className="crm-user-filter-tabs mb-2">
                    <button
                      type="button"
                      className={`crm-user-filter-tab ${candidateType === "all" ? "active" : ""
                        }`}
                      onClick={() => setCandidateType("all")}
                    >
                      <i className="fa fa-th-large me-1" /> All
                    </button>
                    <button
                      type="button"
                      className={`crm-user-filter-tab ${candidateType === "staff" ? "active" : ""
                        }`}
                      onClick={() => setCandidateType("staff")}
                    >
                      <i className="fa fa-user-tie me-1" /> Staff
                    </button>
                    <button
                      type="button"
                      className={`crm-user-filter-tab ${candidateType === "patient" ? "active" : ""
                        }`}
                      onClick={() => setCandidateType("patient")}
                    >
                      <i className="fa fa-user-injured me-1" /> Patients
                    </button>
                  </div>

                  {/* Member search bar */}
                  <div className="crm-chat-member-search">
                    <i className="fa fa-search" />
                    <input
                      type="text"
                      placeholder={
                        candidateType === "staff"
                          ? "Search staff by name, role, email..."
                          : candidateType === "patient"
                            ? "Search patients by name, phone, ID..."
                            : "Search patient / staff name, role…"
                      }
                      value={candidateSearch}
                      onChange={(e) => setCandidateSearch(e.target.value)}
                    />
                    {candidateSearch && (
                      <button
                        type="button"
                        className="crm-search-clear-btn"
                        onClick={() => setCandidateSearch("")}
                      >
                        <i className="fa fa-times" />
                      </button>
                    )}
                  </div>

                  {/* Candidates List */}
                  <div
                    className="crm-chat-candidates-list"
                    onScroll={handleCandidatesScroll}
                  >
                    {candidateLoading ? (
                      <div className="crm-chat-empty py-3">
                        <i className="fa fa-spinner fa-spin me-2 text-primary" />
                        <span>Loading candidates…</span>
                      </div>
                    ) : candidateMembers.length === 0 ? (
                      <div className="crm-chat-empty">No members found.</div>
                    ) : (
                      <>
                        {candidateMembers.map((cand) => {
                          const isSelected = selectedMemberIds.includes(
                            String(cand.userId),
                          );
                          return (
                            <div
                              key={cand.userId}
                              className={`crm-chat-candidate-row ${isSelected ? "selected" : ""
                                }`}
                              onClick={() => toggleSelectMember(cand.userId, cand)}
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => { }}
                                style={{ pointerEvents: "none" }}
                              />
                              <div className="crm-chat-avatar-wrap">
                                <ChatAvatar name={cand.name} src={cand.image} />
                                <span
                                  className={`crm-chat-status-dot ${cand.isOnline ? "online" : "offline"
                                    }`}
                                />
                              </div>
                              <div className="crm-chat-candidate-info">
                                <div className="d-flex align-items-center gap-2 flex-wrap">
                                  <span className="crm-chat-candidate-name">
                                    {cand.name}
                                  </span>
                                  {cand.isOnline && (
                                    <span
                                      className="badge bg-success"
                                      style={{ fontSize: "9px", padding: "1px 5px" }}
                                    >
                                      Online
                                    </span>
                                  )}
                                  {cand.role &&
                                    String(cand.role).toLowerCase() !==
                                    String(cand.userType || "").toLowerCase() && (
                                      <RoleBadge role={cand.role} size="sm" />
                                    )}
                                  {cand.userType && (
                                    <UserTypeBadge
                                      type={cand.userType}
                                      db={cand.db}
                                      size="sm"
                                    />
                                  )}
                                </div>
                                <span className="crm-chat-candidate-sub">
                                  {cand.phone || cand.email || `ID: ${cand.userId}`}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                        {candidateLoadingMore && (
                          <div className="crm-chat-empty py-2 text-center">
                            <i className="fa fa-spinner fa-spin me-2 text-primary" />
                            <small>Loading more candidates…</small>
                          </div>
                        )}
                        {!candidateLoading && !candidateLoadingMore && candidateHasMore && (
                          <div className="text-center py-2">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary"
                              onClick={handleLoadMoreCandidates}
                            >
                              <i className="fa fa-chevron-down me-1" /> Load more candidates
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="crm-chat-modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setIsCreateGroupOpen(false)}
                  disabled={creatingGroup}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={creatingGroup || !newGroupName.trim() || selectedMemberIds.length === 0}
                >
                  {creatingGroup ? "Creating…" : "Create Group"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* GROUP INFO MODAL */}
      {isGroupInfoOpen && activeChat?.isGroup && (
        <div className="crm-chat-modal-backdrop">
          <div className="crm-chat-modal">
            <div className="crm-chat-modal-header">
              <h4>Group Details</h4>
              <button
                type="button"
                className="crm-chat-modal-close-btn"
                onClick={() => setIsGroupInfoOpen(false)}
              >
                <i className="fa fa-times" />
              </button>
            </div>

            <div className="crm-chat-modal-body">
              <div className="crm-chat-group-info-hero">
                <ChatAvatar
                  name={activeChat.chatName}
                  src={activeChat.groupLogo || activeChat.profileImage}
                  size="lg"
                  isGroup={true}
                />
                <h5 className="mb-0">{activeChat.chatName}</h5>
                <small className="text-muted">
                  Group ID: {activeChat.chatId}
                </small>

                <div className="d-flex flex-wrap justify-content-center align-items-center gap-2 mt-2">
                  <label
                    className="btn btn-sm btn-outline-primary py-0 px-2 mb-0"
                    style={{ fontSize: "12px", cursor: updatingGroupInfo ? "not-allowed" : "pointer" }}
                  >
                    <i className="fa fa-camera me-1" />
                    {updatingGroupInfo ? "Uploading..." : activeChat.groupLogo ? "Change Logo" : "Add Logo"}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      disabled={updatingGroupInfo}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          handleUpdateGroupLogoOrName({ file });
                        }
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {(activeChat.groupLogo || activeChat.profileImage) && (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger py-0 px-2"
                      style={{ fontSize: "12px" }}
                      disabled={updatingGroupInfo}
                      onClick={() => handleUpdateGroupLogoOrName({ removeLogo: true })}
                    >
                      <i className="fa fa-trash me-1" /> Remove Logo
                    </button>
                  )}
                </div>

                <div className="d-flex align-items-center gap-2 mt-2 w-100" style={{ maxWidth: "340px" }}>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="Rename group..."
                    value={editGroupName}
                    onChange={(e) => setEditGroupName(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-sm btn-primary text-nowrap"
                    disabled={updatingGroupInfo || !editGroupName.trim() || editGroupName.trim() === activeChat.chatName}
                    onClick={() => handleUpdateGroupLogoOrName({ rename: editGroupName.trim() })}
                  >
                    Save Name
                  </button>
                </div>
              </div>

              <div className="crm-chat-form-group">
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <label className="mb-0 fw-bold">
                    Group Members ({activeChat.memberIds?.length || 0})
                  </label>
                  {isGroupAdminUser(activeChat, crmUserId) && (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-primary py-0 px-2"
                      style={{ fontSize: "12px", borderRadius: "4px" }}
                      onClick={() => {
                        setIsAddMemberSectionOpen((prev) => !prev);
                        setAddMemberSearch("");
                        setAddMemberError("");
                      }}
                    >
                      <i className={`fa ${isAddMemberSectionOpen ? "fa-minus" : "fa-plus"} me-1`} />
                      {isAddMemberSectionOpen ? "Hide" : "Add Members"}
                    </button>
                  )}
                </div>

                {/* Add Member inline selector */}
                {isGroupAdminUser(activeChat, crmUserId) && isAddMemberSectionOpen && (
                  <div className="p-2 border rounded bg-light mb-3">
                    <small className="fw-semibold text-primary d-block mb-1">
                      Select Users to Add to Group:
                    </small>
                    <div className="crm-user-filter-tabs mb-2">
                      <button
                        type="button"
                        className={`crm-user-filter-tab ${addMemberType === "all" ? "active" : ""
                          }`}
                        onClick={() => setAddMemberType("all")}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        className={`crm-user-filter-tab ${addMemberType === "staff" ? "active" : ""
                          }`}
                        onClick={() => setAddMemberType("staff")}
                      >
                        Staff
                      </button>
                      <button
                        type="button"
                        className={`crm-user-filter-tab ${addMemberType === "patient" ? "active" : ""
                          }`}
                        onClick={() => setAddMemberType("patient")}
                      >
                        Patients
                      </button>
                      <button
                        type="button"
                        className={`crm-user-filter-tab ${addMemberType === "attendant" ? "active" : ""
                          }`}
                        onClick={() => setAddMemberType("attendant")}
                      >
                        Attendants
                      </button>
                    </div>
                    <div className="mb-2">
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Search users to add..."
                        value={addMemberSearch}
                        onChange={(e) => setAddMemberSearch(e.target.value)}
                        style={{ fontSize: "12px" }}
                      />
                    </div>
                    <div
                      style={{ maxHeight: "160px", overflowY: "auto" }}
                      onScroll={handleAddMembersScroll}
                    >
                      {addMemberLoading ? (
                        <div className="text-muted text-center py-2" style={{ fontSize: "12px" }}>
                          <i className="fa fa-spinner fa-spin me-2 text-primary" />
                          Loading users…
                        </div>
                      ) : (() => {
                        const availableAddMembers = (addMemberUsers || []).filter((cand) => {
                          if (addMemberType === "attendant") {
                            return true;
                          }
                          const isAlreadyMember = activeChat.memberIds?.includes(String(cand.userId));
                          if (isAlreadyMember) return false;
                          if (addMemberType !== "all" && cand.userType && cand.userType !== addMemberType) {
                            return false;
                          }
                          return true;
                        });
                        if (availableAddMembers.length === 0) {
                          return (
                            <div className="text-muted text-center py-2" style={{ fontSize: "12px" }}>
                              {addMemberSearch
                                ? "No matching users found"
                                : addMemberType === "attendant"
                                  ? "No attendants found for this group's patient"
                                  : "No users available to add"}
                            </div>
                          );
                        }
                        return (
                          <>
                            {availableAddMembers.map((cand) => {
                              const alreadyAdded =
                                Boolean(cand.alreadyInGroup) ||
                                activeChat.memberIds?.includes(String(cand.userId));
                              const isSelected = addMemberSelectedIds.includes(
                                String(cand.userId),
                              );
                              return (
                                <div
                                  key={cand.userId}
                                  className="d-flex align-items-center gap-2 p-1 border-bottom"
                                  style={{
                                    cursor: alreadyAdded ? "not-allowed" : "pointer",
                                    opacity: alreadyAdded ? 0.65 : 1,
                                  }}
                                  onClick={() => {
                                    if (alreadyAdded) return;
                                    setAddMemberError("");
                                    setAddMemberSelectedIds((prev) =>
                                      prev.includes(String(cand.userId))
                                        ? prev.filter((id) => id !== String(cand.userId))
                                        : [...prev, String(cand.userId)],
                                    );
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    checked={alreadyAdded || isSelected}
                                    disabled={alreadyAdded}
                                    readOnly
                                  />
                                  <ChatAvatar name={cand.name} src={cand.image} />
                                  <div className="flex-grow-1 min-w-0">
                                    <div className="d-flex align-items-center gap-1 flex-wrap">
                                      <span style={{ fontSize: "12px", fontWeight: "bold" }}>
                                        {cand.name}
                                      </span>
                                      {cand.relation && (
                                        <span
                                          className="badge bg-info-subtle text-dark border"
                                          style={{ fontSize: "9.5px" }}
                                        >
                                          {cand.relation}
                                        </span>
                                      )}
                                      {alreadyAdded && (
                                        <span
                                          className="badge bg-success-subtle text-success border"
                                          style={{ fontSize: "9.5px" }}
                                        >
                                          Added
                                        </span>
                                      )}
                                      {cand.role &&
                                        String(cand.role).toLowerCase() !==
                                        String(cand.userType || "").toLowerCase() && (
                                          <RoleBadge role={cand.role} size="sm" />
                                        )}
                                      {cand.userType && (
                                        <UserTypeBadge type={cand.userType} db={cand.db} size="sm" />
                                      )}
                                    </div>
                                    <div style={{ fontSize: "10px", color: "#666" }}>
                                      {cand.email || cand.phone || `ID: ${cand.userId}`}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                            {addMemberLoadingMore && (
                              <div className="text-muted text-center py-2" style={{ fontSize: "11px" }}>
                                <i className="fa fa-spinner fa-spin me-1 text-primary" />
                                Loading more…
                              </div>
                            )}
                            {!addMemberLoadingMore && addMemberHasMore && (
                              <div className="text-center py-1">
                                <button
                                  type="button"
                                  className="btn btn-sm btn-link p-0"
                                  style={{ fontSize: "11px" }}
                                  onClick={handleLoadMoreAddMembers}
                                >
                                  Load more users
                                </button>
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>
                    {addMemberError && (
                      <div className="alert alert-danger py-1 px-2 mt-2 mb-0" style={{ fontSize: "12px" }}>
                        <i className="fa fa-exclamation-circle me-1" />
                        {addMemberError}
                      </div>
                    )}
                    {addMemberSelectedIds.length > 0 && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary w-100 mt-2"
                        disabled={addingMembers}
                        onClick={handleAddMembersToActiveGroup}
                      >
                        {addingMembers
                          ? "Adding..."
                          : `Add Selected (${addMemberSelectedIds.length})`}
                      </button>
                    )}
                  </div>
                )}

                <div className="crm-chat-candidates-list" style={{ maxHeight: "250px", overflowY: "auto" }}>
                  {(!activeChat.memberIds || activeChat.memberIds.length === 0) &&
                    (!activeChat.members || activeChat.members.length === 0) ? (
                    <div className="crm-chat-empty">
                      No member list available.
                    </div>
                  ) : (
                    (activeChat.memberIds && activeChat.memberIds.length > 0
                      ? activeChat.memberIds
                      : activeChat.members.map((m) =>
                        typeof m === "object" ? m.userId || m._id || m.id : m,
                      )
                    ).map((mId) => {
                      const idStr = String(mId);
                      const memberObj =
                        userMap[idStr] ||
                        (typeof mId === "object" ? mId : null) ||
                        (activeChat.members || []).find(
                          (x) =>
                            String(
                              typeof x === "object"
                                ? x.userId || x._id || x.id
                                : x,
                            ) === idStr,
                        );

                      const memberName =
                        memberObj?.name ||
                        memberObj?.patient_name ||
                        (idStr === String(crmUserId) ? "You" : `User ${idStr}`);
                      const memberSub =
                        memberObj?.email ||
                        memberObj?.phone ||
                        `ID: ${idStr}`;
                      const isCurrent = idStr === String(crmUserId);
                      const isAdmin = isGroupAdminUser(activeChat, idStr, memberObj);
                      const isCreator = isGroupAdminUser(activeChat, crmUserId);

                      return (
                        <div
                          key={idStr}
                          className="crm-chat-member-list-item d-flex align-items-center justify-content-between p-2 border-bottom"
                        >
                          <div className="d-flex align-items-center gap-2">
                            <ChatAvatar
                              name={memberName}
                              src={memberObj?.image || memberObj?.profileImage}
                            />
                            <div>
                              <div className="d-flex align-items-center gap-1 flex-wrap">
                                <strong style={{ fontSize: "13px" }}>
                                  {memberName} {isCurrent && "(You)"}
                                </strong>
                                {isAdmin && (
                                  <span
                                    className="badge bg-primary"
                                    style={{ fontSize: "10px" }}
                                  >
                                    Admin
                                  </span>
                                )}
                                {(memberObj?.role || memberObj?.userRole) && (
                                  <RoleBadge
                                    role={memberObj.role || memberObj.userRole}
                                    size="sm"
                                  />
                                )}
                                {(memberObj?.userType || (memberObj?.role?.toLowerCase() === "patient" ? "patient" : "staff")) && (
                                  <UserTypeBadge
                                    type={memberObj.userType || (memberObj?.role?.toLowerCase() === "patient" ? "patient" : "staff")}
                                    size="sm"
                                  />
                                )}
                              </div>
                              <div
                                className="text-muted"
                                style={{ fontSize: "11px" }}
                              >
                                {memberSub}
                              </div>
                            </div>
                          </div>

                          {isCreator && !isCurrent && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              style={{ fontSize: "11px", padding: "2px 8px" }}
                              onClick={() =>
                                handleRemoveMember(idStr, memberName)
                              }
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <button
                type="button"
                className="crm-chat-leave-group-btn"
                onClick={handleLeaveGroup}
              >
                <i className="fa fa-sign-out-alt" /> Leave Group
              </button>
            </div>
          </div>
        </div>
      )}

      {/* START NEW CHAT MODAL */}
      {isNewChatOpen && (
        <div
          className="crm-chat-modal-backdrop"
          onClick={() => setIsNewChatOpen(false)}
        >
          <div
            className="crm-chat-modal crm-chat-new-chat-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="crm-chat-modal-header">
              <div className="d-flex align-items-center gap-2">
                <div className="crm-modal-icon-badge">
                  <i className="fa fa-comment-medical" />
                </div>
                <div>
                  <h4 className="mb-0">Start New Chat</h4>
                  <span className="text-muted" style={{ fontSize: "12px" }}>
                    Search across CRM Staff &amp; Patients to start messaging
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="crm-chat-modal-close-btn"
                onClick={() => setIsNewChatOpen(false)}
              >
                <i className="fa fa-times" />
              </button>
            </div>

            <div className="crm-chat-modal-body">
              {/* Filter tabs: All | Staff | Patients */}
              <div className="crm-user-filter-tabs">
                <button
                  type="button"
                  className={`crm-user-filter-tab ${newChatType === "all" ? "active" : ""
                    }`}
                  onClick={() => setNewChatType("all")}
                >
                  <i className="fa fa-th-large me-1" /> All Users
                </button>
                <button
                  type="button"
                  className={`crm-user-filter-tab ${newChatType === "staff" ? "active" : ""
                    }`}
                  onClick={() => setNewChatType("staff")}
                >
                  <i className="fa fa-user-tie me-1" /> Staff
                </button>
                <button
                  type="button"
                  className={`crm-user-filter-tab ${newChatType === "patient" ? "active" : ""
                    }`}
                  onClick={() => setNewChatType("patient")}
                >
                  <i className="fa fa-user-injured me-1" /> Patients
                </button>
              </div>

              {/* Search bar */}
              <div className="crm-chat-member-search">
                <i className="fa fa-search" />
                <input
                  type="text"
                  placeholder={
                    newChatType === "staff"
                      ? "Search staff by name, role, email, phone..."
                      : newChatType === "patient"
                        ? "Search patients by name, patient ID, phone, email..."
                        : "Search staff or patients by name, role, phone..."
                  }
                  value={newChatSearch}
                  onChange={(e) => setNewChatSearch(e.target.value)}
                  autoFocus
                />
                {newChatSearch && (
                  <button
                    type="button"
                    className="crm-search-clear-btn"
                    onClick={() => setNewChatSearch("")}
                  >
                    <i className="fa fa-times" />
                  </button>
                )}
              </div>

              {/* Users List */}
              <div
                className="crm-chat-users-list"
                onScroll={handleNewChatUsersScroll}
              >
                {newChatLoading ? (
                  <div className="crm-chat-empty py-4">
                    <i className="fa fa-spinner fa-spin fa-2x mb-2 text-primary" />
                    <div>Searching users…</div>
                  </div>
                ) : newChatUsers.length === 0 ? (
                  <div className="crm-chat-empty py-4">
                    <i className="fa fa-user-slash fa-2x mb-2 text-muted" />
                    <div>
                      {newChatSearch
                        ? `No users found matching "${newChatSearch}"`
                        : "No users found in this category."}
                    </div>
                    <small className="text-muted">
                      Try adjusting your search query or selecting a different tab.
                    </small>
                  </div>
                ) : (
                  <>
                    {newChatUsers.map((user) => {
                      const isSelf = String(user.userId) === String(crmUserId);
                      return (
                        <div
                          key={user.userId}
                          className={`crm-chat-user-item ${isSelf ? "is-self" : ""
                            }`}
                          onClick={() => {
                            if (!isSelf) handleSelectUserForChat(user);
                          }}
                        >
                          <div className="crm-chat-avatar-wrap">
                            <ChatAvatar name={user.name} src={user.image} />
                            <span
                              className={`crm-chat-status-dot ${user.isOnline ? "online" : "offline"
                                }`}
                            />
                          </div>
                          <div className="crm-chat-user-info">
                            <div className="d-flex align-items-center gap-2 flex-wrap">
                              <span className="crm-chat-user-name">
                                {user.name}
                              </span>
                              {user.isOnline && (
                                <span
                                  className="badge bg-success"
                                  style={{ fontSize: "9px", padding: "1px 5px" }}
                                >
                                  Online
                                </span>
                              )}
                              {isSelf && (
                                <span
                                  className="badge bg-secondary"
                                  style={{ fontSize: "10px" }}
                                >
                                  You
                                </span>
                              )}
                              <RoleBadge role={user.role} />
                              <UserTypeBadge type={user.userType} db={user.db} />
                            </div>
                            <div className="crm-chat-user-meta">
                              {user.phone && (
                                <span>
                                  <i className="fa fa-phone me-1" />
                                  {user.phone}
                                </span>
                              )}
                              {user.email && (
                                <span>
                                  <i className="fa fa-envelope me-1" />
                                  {user.email}
                                </span>
                              )}
                              {user.patientId && (
                                <span>
                                  <i className="fa fa-id-card me-1" />
                                  Patient ID: {user.patientId}
                                </span>
                              )}
                              {!user.phone && !user.email && !user.patientId && (
                                <span>
                                  <i className="fa fa-id-badge me-1" />
                                  ID: {user.userId}
                                </span>
                              )}
                            </div>
                          </div>
                          {!isSelf && (
                            <button
                              type="button"
                              className="crm-chat-start-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectUserForChat(user);
                              }}
                              title={`Chat with ${user.name}`}
                            >
                              <i className="fa fa-comment-dots me-1" /> Chat
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {newChatLoadingMore && (
                      <div className="crm-chat-empty py-2 text-center">
                        <i className="fa fa-spinner fa-spin me-2 text-primary" />
                        <small>Loading more users…</small>
                      </div>
                    )}
                    {!newChatLoading && !newChatLoadingMore && newChatHasMore && (
                      <div className="text-center py-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          onClick={handleLoadMoreNewChat}
                        >
                          <i className="fa fa-chevron-down me-1" /> Load more users
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="crm-chat-modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsNewChatOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PATIENT CHAT ALLOWED ROLES MODAL (Admin / Sub-Admin) */}
      {isChatRolesModalOpen && (
        <div
          className="crm-chat-modal-backdrop"
          onClick={() => !chatRolesSaving && setIsChatRolesModalOpen(false)}
        >
          <div
            className="crm-chat-modal"
            style={{ maxWidth: "460px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="crm-chat-modal-header">
              <div>
                <h4 className="mb-0">Patient Chat Allowed Roles</h4>
                <small className="text-muted">
                  Select which CRM staff roles patients are allowed to message 1-on-1.
                </small>
              </div>
              <button
                type="button"
                className="crm-chat-modal-close"
                onClick={() => !chatRolesSaving && setIsChatRolesModalOpen(false)}
                aria-label="Close"
              >
                <i className="fa fa-times" />
              </button>
            </div>

            <div className="crm-chat-modal-body">
              {chatRolesError && (
                <div className="alert alert-danger py-2 px-3 mb-3" style={{ fontSize: "12.5px" }}>
                  <i className="fa fa-exclamation-circle me-1" />
                  {chatRolesError}
                </div>
              )}

              {chatRolesLoading ? (
                <div className="text-center py-4 text-muted">
                  <i className="fa fa-spinner fa-spin me-2" />
                  Loading roles...
                </div>
              ) : (
                <>
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <span className="small fw-semibold text-dark">
                      Staff Roles ({selectedChatRoles.length} selected)
                    </span>
                    {defaultChatRoles.length > 0 && (
                      <button
                        type="button"
                        className="btn btn-sm btn-link p-0"
                        style={{ fontSize: "12px" }}
                        onClick={handleResetDefaultChatRoles}
                        disabled={chatRolesSaving}
                      >
                        Reset to Defaults
                      </button>
                    )}
                  </div>

                  <div className="border rounded p-2 bg-light" style={{ maxHeight: "260px", overflowY: "auto" }}>
                    {availableChatRoles.length === 0 ? (
                      <div className="text-muted small text-center py-2">
                        No roles available.
                      </div>
                    ) : (
                      availableChatRoles.map((roleName) => {
                        const checked = selectedChatRoles.includes(roleName);
                        return (
                          <label
                            key={roleName}
                            className="d-flex align-items-center gap-2 p-2 mb-1 rounded bg-white border"
                            style={{ cursor: "pointer", fontSize: "13px" }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleChatRole(roleName)}
                              disabled={chatRolesSaving}
                            />
                            <span className="fw-semibold text-dark flex-grow-1">{roleName}</span>
                            {defaultChatRoles.includes(roleName) && (
                              <span className="badge bg-light text-muted border" style={{ fontSize: "10px" }}>
                                Default
                              </span>
                            )}
                          </label>
                        );
                      })
                    )}
                  </div>

                  {(chatRolesMeta.updatedAt || chatRolesMeta.updatedBy) && (
                    <div className="text-muted mt-2" style={{ fontSize: "11px" }}>
                      Last updated
                      {chatRolesMeta.updatedBy ? ` by ${chatRolesMeta.updatedBy}` : ""}
                      {chatRolesMeta.updatedAt
                        ? ` on ${new Date(chatRolesMeta.updatedAt).toLocaleString()}`
                        : ""}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="crm-chat-modal-footer d-flex justify-content-end gap-2">
              <button
                type="button"
                className="btn btn-light btn-sm px-3"
                onClick={() => setIsChatRolesModalOpen(false)}
                disabled={chatRolesSaving}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm px-4"
                onClick={handleSaveChatRoles}
                disabled={chatRolesLoading || chatRolesSaving}
              >
                {chatRolesSaving ? (
                  <>
                    <i className="fa fa-spinner fa-spin me-1" /> Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Calling modals and toasts are managed globally by GlobalCallNotificationManager */}

      {/* LIGHTBOX MODAL */}
      {lightboxImage && (
        <div
          className="crm-chat-lightbox-backdrop"
          onClick={() => setLightboxImage(null)}
        >
          <button
            type="button"
            className="crm-chat-lightbox-close"
            onClick={() => setLightboxImage(null)}
            title="Close"
          >
            <i className="fa fa-times" />
          </button>

          <img
            src={lightboxImage}
            alt="Enlarged view"
            className="crm-chat-lightbox-img"
            onClick={(e) => e.stopPropagation()}
          />

          <div
            className="crm-chat-lightbox-actions"
            onClick={(e) => e.stopPropagation()}
          >
            {lightboxGallery.images.length > 1 && (
              <>
                <button
                  type="button"
                  className="crm-chat-lightbox-btn border-0"
                  onClick={() => {
                    const nextIdx =
                      (lightboxGallery.index - 1 + lightboxGallery.images.length) %
                      lightboxGallery.images.length;
                    setLightboxGallery((p) => ({ ...p, index: nextIdx }));
                    setLightboxImage(lightboxGallery.images[nextIdx]);
                  }}
                >
                  <i className="fa fa-chevron-left" /> Prev
                </button>
                <span className="text-white small d-flex align-items-center px-2">
                  {lightboxGallery.index + 1} / {lightboxGallery.images.length}
                </span>
                <button
                  type="button"
                  className="crm-chat-lightbox-btn border-0"
                  onClick={() => {
                    const nextIdx =
                      (lightboxGallery.index + 1) % lightboxGallery.images.length;
                    setLightboxGallery((p) => ({ ...p, index: nextIdx }));
                    setLightboxImage(lightboxGallery.images[nextIdx]);
                  }}
                >
                  Next <i className="fa fa-chevron-right" />
                </button>
              </>
            )}
            <a
              href={lightboxImage}
              target="_blank"
              rel="noopener noreferrer"
              download
              className="crm-chat-lightbox-btn"
            >
              <i className="fa fa-download" /> Open Original
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
