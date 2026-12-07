import { Outfit } from "./outfit.model.js";
import { Product } from "../products/product.model.js";
import { AppError } from "../../common/exceptions/AppError.js";
import { invalidateCompleteTheLookCache } from "../products/completeTheLook.service.js";

/**
 * Deduplicate product IDs while preserving order and verify they exist in DB.
 */
async function validateProductIds(productIds) {
  const uniqueIds = [...new Set(productIds.map((id) => String(id)))];
  if (uniqueIds.length < 2) {
    throw new AppError("Một bộ phối đồ cần ít nhất 2 sản phẩm khác nhau", 400);
  }

  const found = await Product.find({ _id: { $in: uniqueIds } })
    .select("_id")
    .lean();

  if (found.length !== uniqueIds.length) {
    const foundSet = new Set(found.map((p) => String(p._id)));
    const missing = uniqueIds.filter((id) => !foundSet.has(id));
    throw new AppError(`Không tìm thấy sản phẩm: ${missing.join(", ")}`, 404);
  }

  return uniqueIds;
}

function normalizeTags(tags) {
  if (!Array.isArray(tags)) return [];
  return [...new Set(tags.map((t) => String(t).trim()).filter(Boolean))];
}

export async function listOutfits({ page = 1, limit = 20, search = "", isActive } = {}) {
  const filter = {};
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: "i" } },
      { tags: { $regex: search, $options: "i" } },
    ];
  }
  if (isActive === "true") filter.isActive = true;
  if (isActive === "false") filter.isActive = false;

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Outfit.find(filter)
      .populate({
        path: "products",
        select: "_id name slug thumbnail displayProduct new_price old_price stock totalStock is_active category_id",
        populate: { path: "category_id", select: "name slug" },
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Outfit.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getOutfitById(id) {
  const outfit = await Outfit.findById(id)
    .populate({
      path: "products",
      select: "_id name slug thumbnail displayProduct new_price old_price stock totalStock is_active category_id",
      populate: { path: "category_id", select: "name slug" },
    })
    .lean();

  if (!outfit) {
    throw new AppError("Không tìm thấy bộ phối đồ", 404);
  }
  return outfit;
}

export async function createOutfit(payload) {
  const uniqueProductIds = await validateProductIds(payload.products);

  const outfit = await Outfit.create({
    name: payload.name,
    image: payload.image || "",
    products: uniqueProductIds,
    tags: normalizeTags(payload.tags),
    isActive: payload.isActive ?? true,
  });

  await invalidateCompleteTheLookCache();
  return getOutfitById(outfit._id);
}

export async function updateOutfit(id, payload) {
  const existing = await Outfit.findById(id);
  if (!existing) {
    throw new AppError("Không tìm thấy bộ phối đồ", 404);
  }

  if (payload.name !== undefined) existing.name = payload.name;
  if (payload.image !== undefined) existing.image = payload.image;
  if (payload.products !== undefined) {
    existing.products = await validateProductIds(payload.products);
  }
  if (payload.tags !== undefined) existing.tags = normalizeTags(payload.tags);
  if (payload.isActive !== undefined) existing.isActive = payload.isActive;

  await existing.save();
  await invalidateCompleteTheLookCache();
  return getOutfitById(existing._id);
}

export async function toggleOutfitStatus(id) {
  const existing = await Outfit.findById(id);
  if (!existing) {
    throw new AppError("Không tìm thấy bộ phối đồ", 404);
  }
  existing.isActive = !existing.isActive;
  await existing.save();
  await invalidateCompleteTheLookCache();
  return getOutfitById(existing._id);
}

export async function deleteOutfit(id) {
  const deleted = await Outfit.findByIdAndDelete(id).lean();
  if (!deleted) {
    throw new AppError("Không tìm thấy bộ phối đồ", 404);
  }
  await invalidateCompleteTheLookCache();
  return { deletedId: String(id) };
}
