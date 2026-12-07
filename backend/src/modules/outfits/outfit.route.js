import express from "express";
import validate from "../../middlewares/validateZod.js";
import { protectedRoute, adminOnly } from "../../middlewares/auth.middleware.js";
import {
  createOutfitSchema,
  updateOutfitSchema,
  outfitIdParamSchema,
  listOutfitsSchema,
} from "./outfit.validator.js";
import {
  listOutfitsController,
  getOutfitByIdController,
  createOutfitController,
  updateOutfitController,
  toggleOutfitStatusController,
  deleteOutfitController,
} from "./outfit.controller.js";

const outfitRouter = express.Router();

// All /api/outfits endpoints require authenticated admin
outfitRouter.use(protectedRoute, adminOnly);

outfitRouter.get("/", validate(listOutfitsSchema), listOutfitsController);
outfitRouter.get("/:id", validate(outfitIdParamSchema), getOutfitByIdController);
outfitRouter.post("/", validate(createOutfitSchema), createOutfitController);
outfitRouter.put("/:id", validate(updateOutfitSchema), updateOutfitController);
outfitRouter.patch("/:id/toggle-status", validate(outfitIdParamSchema), toggleOutfitStatusController);
outfitRouter.delete("/:id", validate(outfitIdParamSchema), deleteOutfitController);

export default outfitRouter;
