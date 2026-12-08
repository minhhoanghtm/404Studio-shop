import express from "express";
import { optionalProtectedRoute, protectedRoute } from "../../middlewares/auth.middleware.js";
import {
  postRecommendSize,
  getSizeProfile,
  putSizeProfile,
  deleteSizeProfile,
} from "./sizeRecommendation.controller.js";
import {
  validateRecommendRequest,
  validateUpdateProfileRequest,
} from "./sizeRecommendation.validator.js";

const router = express.Router();

router.post("/", optionalProtectedRoute, validateRecommendRequest, postRecommendSize);
router.get("/profile", protectedRoute, getSizeProfile);
router.put("/profile", protectedRoute, validateUpdateProfileRequest, putSizeProfile);
router.delete("/profile", protectedRoute, deleteSizeProfile);

export default router;
