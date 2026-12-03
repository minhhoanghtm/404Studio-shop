import express from "express";
import {
  getCollectionBySlug,
  getJournalArticleBySlug,
  getSupportInfo,
  listCollections,
  listJournalArticles,
} from "./editorial.controller.js";

export const collectionsRouter = express.Router();
collectionsRouter.get("/", listCollections);
collectionsRouter.get("/:slug", getCollectionBySlug);

export const journalRouter = express.Router();
journalRouter.get("/", listJournalArticles);
journalRouter.get("/:slug", getJournalArticleBySlug);

export const supportInfoRouter = express.Router();
supportInfoRouter.get("/info", getSupportInfo);
