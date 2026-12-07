import express from "express";
import {
  getCollectionBySlug,
  getJournalArticleBySlug,
  getSupportInfo,
  listCollections,
  listJournalArticles,
  getBookmarkedArticles,
  toggleBookmarkArticle,
  adminListJournalArticles,
  adminCreateJournalArticle,
  adminUpdateJournalArticle,
  adminDeleteJournalArticle,
} from "./editorial.controller.js";
import { protectedRoute } from "../../middlewares/auth.middleware.js";
import { authenticate, authorize } from "../../middlewares/rbac.middleware.js";

export const collectionsRouter = express.Router();
collectionsRouter.get("/", listCollections);
collectionsRouter.get("/:slug", getCollectionBySlug);

export const journalRouter = express.Router();
journalRouter.get("/", listJournalArticles);
journalRouter.get("/bookmarks", protectedRoute, getBookmarkedArticles);
journalRouter.post("/:id/bookmark", protectedRoute, toggleBookmarkArticle);

// Admin Journal CMS endpoints
journalRouter.get("/admin", authenticate, authorize("content:manage"), adminListJournalArticles);
journalRouter.post("/admin", authenticate, authorize("content:manage"), adminCreateJournalArticle);
journalRouter.put("/admin/:id", authenticate, authorize("content:manage"), adminUpdateJournalArticle);
journalRouter.delete("/admin/:id", authenticate, authorize("content:manage"), adminDeleteJournalArticle);

journalRouter.get("/:slug", getJournalArticleBySlug);

export const supportInfoRouter = express.Router();
supportInfoRouter.get("/info", getSupportInfo);
