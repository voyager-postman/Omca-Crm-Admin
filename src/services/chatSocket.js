import {
  connectSosSocket,
  disconnectSosSocket,
  getSosSocket,
} from "./sosSocket";
import { getToken } from "../utils/authStorage";

const messageListeners = new Set();
const readListeners = new Set();
const presenceListeners = new Set();
const onlineListListeners = new Set();
const authListeners = new Set();
const memberAddedListeners = new Set();
const memberRemovedListeners = new Set();
const groupCreatedListeners = new Set();
const groupUpdatedListeners = new Set();
const allowedRolesUpdatedListeners = new Set();
const mentionListeners = new Set();
const whatsappStatusListeners = new Set();
const messageEditedListeners = new Set();
const messageDeletedListeners = new Set();
const conversationDeletedListeners = new Set();
const chatListDeletedListeners = new Set();

const notify = (set, payload) => {
  set.forEach((fn) => {
    try {
      fn(payload);
    } catch (err) {
      console.error("Chat socket listener error:", err);
    }
  });
};

const onMessage = (msg) => notify(messageListeners, msg);
const onRead = (payload) => notify(readListeners, payload);
const onPresence = (payload) => notify(presenceListeners, payload);
const onOnlineList = (list) => notify(onlineListListeners, list);
const onAuthOk = (data) => notify(authListeners, { ok: true, data });
const onAuthFail = (err) => notify(authListeners, { ok: false, error: err });
const onMemberAdded = (payload) => notify(memberAddedListeners, payload);
const onMemberRemoved = (payload) => notify(memberRemovedListeners, payload);
const onGroupCreated = (payload) => notify(groupCreatedListeners, payload);
const onGroupUpdated = (payload) => notify(groupUpdatedListeners, payload);
const onAllowedRolesUpdated = (payload) => notify(allowedRolesUpdatedListeners, payload);
const onMention = (payload) => notify(mentionListeners, payload);
const onWhatsAppStatus = (payload) => notify(whatsappStatusListeners, payload);
const onMessageEdited = (payload) => notify(messageEditedListeners, payload);
const onMessageDeleted = (payload) => notify(messageDeletedListeners, payload);
const handleConversationDeleted = (payload) => notify(conversationDeletedListeners, payload);
const handleChatListDeleted = (payload) => notify(chatListDeletedListeners, payload);

/** Bind (or re-bind) chat events on the shared CRM socket. */
const bindChatEventListeners = (sock) => {
  if (!sock) return;

  // Always off() then on() so Navbar poll / reconnect never stacks handlers
  sock.off("chat:message", onMessage);
  sock.off("chat:read", onRead);
  sock.off("presence:update", onPresence);
  sock.off("presence:online-users", onOnlineList);
  sock.off("authenticated", onAuthOk);
  sock.off("unauthenticated", onAuthFail);
  sock.off("chat:member_added", onMemberAdded);
  sock.off("chat:member_removed", onMemberRemoved);
  sock.off("chat:group_created", onGroupCreated);
  sock.off("chat:group_updated", onGroupUpdated);
  sock.off("chat:allowed_roles_updated", onAllowedRolesUpdated);
  sock.off("chat:mention", onMention);
  sock.off("chat:whatsapp_status", onWhatsAppStatus);
  sock.off("chat:message_edited", onMessageEdited);
  sock.off("chat:message_deleted", onMessageDeleted);
  sock.off("chat:conversation_deleted", handleConversationDeleted);
  sock.off("chat:chat_list_deleted", handleChatListDeleted);

  sock.on("chat:message", onMessage);
  sock.on("chat:read", onRead);
  sock.on("presence:update", onPresence);
  sock.on("presence:online-users", onOnlineList);
  sock.on("authenticated", onAuthOk);
  sock.on("unauthenticated", onAuthFail);
  sock.on("chat:member_added", onMemberAdded);
  sock.on("chat:member_removed", onMemberRemoved);
  sock.on("chat:group_created", onGroupCreated);
  sock.on("chat:group_updated", onGroupUpdated);
  sock.on("chat:allowed_roles_updated", onAllowedRolesUpdated);
  sock.on("chat:mention", onMention);
  sock.on("chat:whatsapp_status", onWhatsAppStatus);
  sock.on("chat:message_edited", onMessageEdited);
  sock.on("chat:message_deleted", onMessageDeleted);
  sock.on("chat:conversation_deleted", handleConversationDeleted);
  sock.on("chat:chat_list_deleted", handleChatListDeleted);
};

/**
 * Ensure shared CRM socket is up (JWT) and chat listeners are bound.
 * Presence / heartbeat / crm:subscribe live in sosSocket.
 */
export const connectChatSocket = (token = getToken()) => {
  const sock = connectSosSocket(token);
  if (!sock) return null;
  bindChatEventListeners(sock);
  if (sock.connected) {
    sock.emit("presence:get");
  }
  return sock;
};

export const disconnectChatSocket = () => {
  disconnectSosSocket();
};

export const getChatSocket = () => getSosSocket();

export const isChatSocketConnected = () => !!getSosSocket()?.connected;

export const joinChatRoom = (chatId) => {
  const sock = getSosSocket();
  if (!sock?.connected || !chatId) return;
  sock.emit("joinChat", { chatId });
};

export const leaveChatRoom = (chatId) => {
  const sock = getSosSocket();
  if (!sock?.connected || !chatId) return;
  sock.emit("leaveChat", { chatId });
};

export const sendChatMessageSocket = ({ message, chatId, contactUserId, mentions, mentionedUserIds }) => {
  const sock = getSosSocket();
  if (!sock?.connected) return false;
  const payload = { message };
  if (chatId) payload.chatId = chatId;
  if (contactUserId != null) payload.contactUserId = String(contactUserId);
  if (Array.isArray(mentions) && mentions.length > 0) payload.mentions = mentions;
  if (Array.isArray(mentionedUserIds) && mentionedUserIds.length > 0) {
    payload.mentionedUserIds = mentionedUserIds.map(String);
  }
  sock.emit("chat:send", payload);
  return true;
};

export const markChatReadSocket = (chatId) => {
  const sock = getSosSocket();
  if (!sock?.connected || !chatId) return;
  sock.emit("chat:read", { chatId });
};

export const requestPresence = () => {
  const sock = getSosSocket();
  if (!sock?.connected) return;
  sock.emit("presence:get");
};

export const onChatMessage = (listener) => {
  messageListeners.add(listener);
  return () => messageListeners.delete(listener);
};

export const onChatRead = (listener) => {
  readListeners.add(listener);
  return () => readListeners.delete(listener);
};

export const onPresenceUpdate = (listener) => {
  presenceListeners.add(listener);
  return () => presenceListeners.delete(listener);
};

export const onPresenceOnlineUsers = (listener) => {
  onlineListListeners.add(listener);
  return () => onlineListListeners.delete(listener);
};

export const onChatAuth = (listener) => {
  authListeners.add(listener);
  return () => authListeners.delete(listener);
};

export const onChatMemberAdded = (listener) => {
  memberAddedListeners.add(listener);
  return () => memberAddedListeners.delete(listener);
};

export const onChatMemberRemoved = (listener) => {
  memberRemovedListeners.add(listener);
  return () => memberRemovedListeners.delete(listener);
};

export const onChatGroupCreated = (listener) => {
  groupCreatedListeners.add(listener);
  return () => groupCreatedListeners.delete(listener);
};

export const onChatGroupUpdated = (listener) => {
  groupUpdatedListeners.add(listener);
  return () => groupUpdatedListeners.delete(listener);
};

export const onChatAllowedRolesUpdated = (listener) => {
  allowedRolesUpdatedListeners.add(listener);
  return () => allowedRolesUpdatedListeners.delete(listener);
};

export const onChatMention = (listener) => {
  mentionListeners.add(listener);
  return () => mentionListeners.delete(listener);
};

export const onChatWhatsAppStatus = (listener) => {
  whatsappStatusListeners.add(listener);
  return () => whatsappStatusListeners.delete(listener);
};

export const onChatMessageEdited = (listener) => {
  messageEditedListeners.add(listener);
  return () => messageEditedListeners.delete(listener);
};

export const onChatMessageDeleted = (listener) => {
  messageDeletedListeners.add(listener);
  return () => messageDeletedListeners.delete(listener);
};

export const onChatConversationDeleted = (listener) => {
  conversationDeletedListeners.add(listener);
  return () => conversationDeletedListeners.delete(listener);
};

export const onChatListDeleted = (listener) => {
  chatListDeletedListeners.add(listener);
  return () => chatListDeletedListeners.delete(listener);
};
