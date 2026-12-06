import express from "express";
import { adminOnly, protectedRoute, optionalProtectedRoute, noAdmin } from "../../middlewares/auth.middleware.js";
import { authenticate, authorize } from "../../middlewares/rbac.middleware.js";
import { aiChatDailyQuota, aiChatLimiter } from "../../middlewares/rateLimiter.middleware.js";
import {
  assignConversation,
  closeConversation,
  getAdminConversations,
  getCustomerConversations,
  getMyAssignedConversations,
  getUnassignedConversations,
  markConversationRead,
  reopenConversation,
  transferConversation,
} from "./conversations/conversation.controller.js";
import { getAdminMessages, getCustomerMessages } from "./messages/message.controller.js";
import { sendAiMessage } from "./aiChat/aiChat.controller.js";
import { confirmPendingAction, cancelPendingAction } from "../ai/pendingAction.controller.js";
import {
  sendAdminSupportMessage,
  sendCustomerSupportMessage,
} from "./supportChat/supportChat.controller.js";
import guestSupportRouter from "./guestSupport/guestSupport.route.js";
import { getStaffStatus } from "./guestSupport/guestSupport.controller.js";

export const adminCommunicationRouter = express.Router();
// Admin & Staff CSKH (RBAC chat:reply)
adminCommunicationRouter.use(authenticate, authorize("chat:reply"));
adminCommunicationRouter.get("/conversations", getAdminConversations);
adminCommunicationRouter.get("/conversations/unassigned", getUnassignedConversations);
adminCommunicationRouter.get("/conversations/my", getMyAssignedConversations);
adminCommunicationRouter.post("/conversations/:id/assign", assignConversation);
adminCommunicationRouter.post("/conversations/:id/transfer", transferConversation);
adminCommunicationRouter.post("/conversations/:id/close", closeConversation);
adminCommunicationRouter.post("/conversations/:id/reopen", reopenConversation);
adminCommunicationRouter.post("/conversations/:id/read", markConversationRead);
adminCommunicationRouter.get("/messages/:conversationId", getAdminMessages);
adminCommunicationRouter.post("/support/send", sendAdminSupportMessage);

export const customerCommunicationRouter = express.Router();
customerCommunicationRouter.post("/ai/send", optionalProtectedRoute, noAdmin, aiChatLimiter, aiChatDailyQuota, sendAiMessage);
customerCommunicationRouter.use("/guest", guestSupportRouter);
customerCommunicationRouter.get("/staff-status", getStaffStatus);
customerCommunicationRouter.use(protectedRoute, noAdmin);
// Confirmation is intentionally a separate authenticated endpoint. Text such as
// "ok" in the chat is never an authorization to mutate account/cart state.
customerCommunicationRouter.post("/ai/actions/:id/confirm", confirmPendingAction);
customerCommunicationRouter.post("/ai/actions/:id/cancel", cancelPendingAction);
customerCommunicationRouter.post("/support/send", sendCustomerSupportMessage);
customerCommunicationRouter.get("/conversations", getCustomerConversations);
customerCommunicationRouter.get("/messages/:conversationId", getCustomerMessages);
