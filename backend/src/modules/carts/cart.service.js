import cartRepository from "./cart.repository.js";
import { Cart, CartItem } from "./cart.model.js";
import { AppError } from "../../common/exceptions/AppError.js";
import productRepository from "../products/product.repository.js";
import pricingService from "../campaigns/pricing.service.js";
import inventoryReservationService from "../inventory/inventoryReservation.service.js";
import mongoose from "mongoose";
import { ProductVariant } from "../products/product.model.js";

class CartService {
  async addCart(userId) {
    if (!userId) throw new AppError("Không tìm thấy thông tin người dùng", 401);
    return await Cart.findOneAndUpdate({ user_id: userId }, { $setOnInsert: { total_items: 0, total_price: 0 } }, { upsert: true, returnDocument: "after" });
  }

  async getCart(userId) {
    const cart = await cartRepository.findByUserId(userId, { lean: true });
    if (!cart) {
      return null;
    }
    const { cart: recalculatedCart } = await this._recalculateCart(cart._id, false, cart);
    return recalculatedCart || cart;
  }

  async updateCart(id, _updateData, userId) {
    await this._requireOwnedCart(id, userId);
    const { cart } = await this._recalculateCart(id);
    return cart;
  }

  async deleteCart(id, userId) {
    if (!userId || !mongoose.isValidObjectId(id)) throw new AppError("Giỏ hàng không tồn tại", 404);
    const deleted = await Cart.findOneAndDelete({ _id: id, user_id: userId });
    if (!deleted) {
      throw new AppError("Giỏ hàng không tồn tại", 404);
    }
    return deleted;
  }

  async addCartItem(userId, itemData) {
    if (!userId) {
      throw new AppError("Không tìm thấy thông tin người dùng", 401);
    }

    const { product_id, quantity = 1, color, size } = itemData;
    let { variant_id } = itemData;
    if (!product_id) {
      throw new AppError("Thiếu dữ liệu sản phẩm để thêm vào giỏ hàng", 400);
    }
    if (!Number.isInteger(Number(quantity)) || Number(quantity) < 1 || Number(quantity) > 1000) throw new AppError("Số lượng không hợp lệ", 400);

    const product = await productRepository.findById(product_id);
    if (!product) {
      throw new AppError("Sản phẩm không tồn tại", 404);
    }
    const variants = await ProductVariant.find({ product_id, is_active: { $ne: false } }).lean();
    const equal = (left, right) => String(left || '').trim().toLocaleLowerCase('vi-VN') === String(right || '').trim().toLocaleLowerCase('vi-VN');
    const normalizedSize = String(size || '').trim().toUpperCase();
    let selectedVariant = null;

    if (variant_id) {
      selectedVariant = variants.find((entry) => String(entry._id) === String(variant_id));
      if (!selectedVariant) throw new AppError("Phiên bản sản phẩm không hợp lệ", 400);
      const vColor = selectedVariant.colorName || selectedVariant.color;
      if (color && !equal(vColor, color)) throw new AppError("Phiên bản màu không hợp lệ", 400);
      if (Array.isArray(selectedVariant.sizes) && selectedVariant.sizes.length > 0) {
        if (normalizedSize && !selectedVariant.sizes.some((s) => equal(s.size, normalizedSize))) {
          throw new AppError("Kích cỡ không hợp lệ cho mẫu đã chọn", 400);
        }
      } else if (size && !equal(selectedVariant.size, size)) {
        throw new AppError("Phiên bản sản phẩm không hợp lệ", 400);
      }
    } else if (variants.length) {
      const byColor = variants.filter((entry) => {
        const vColor = entry.colorName || entry.color;
        if (color && !equal(vColor, color)) return false;
        if (Array.isArray(entry.sizes) && entry.sizes.length > 0) {
          return !normalizedSize || entry.sizes.some((s) => equal(s.size, normalizedSize));
        }
        return !size || equal(entry.size, size);
      });
      if (byColor.length !== 1) throw new AppError("Vui lòng chọn màu và kích cỡ hợp lệ", 400);
      selectedVariant = byColor[0];
      variant_id = selectedVariant._id;
    }

    const resolvedSize =
      normalizedSize ||
      (selectedVariant?.sizes?.length === 1 ? selectedVariant.sizes[0].size : selectedVariant?.size || "");

    // Check real-time stock taking into account active Redis reservations
    const availableStock = await inventoryReservationService.getAvailableStock(product_id, variant_id, resolvedSize);
    if (availableStock < Number(quantity)) {
      throw new AppError(
        availableStock <= 0
          ? "Sản phẩm hiện đã hết hàng hoặc đang được giữ bởi khách hàng khác"
          : `Chỉ còn ${availableStock} sản phẩm khả dụng trong kho (yêu cầu ${quantity})`,
        400
      );
    }

    const priceInfo = await pricingService.resolvePrice(
      product,
      selectedVariant || variant_id,
      new Date(),
      userId,
      null,
      Number(quantity)
    );
    const verifiedPrice = priceInfo?.finalPrice ?? selectedVariant?.price ?? product.new_price ?? 0;

    // 1. Get or create cart in 1 query
    const cart = await Cart.findOneAndUpdate(
      { user_id: userId },
      { $setOnInsert: { total_items: 0, total_price: 0 } },
      { upsert: true, returnDocument: 'after' }
    );

    const cartId = cart._id;
    const normalizedVariantId = variant_id || null;
    const colorName = selectedVariant?.colorName || selectedVariant?.color || color || "";
    const imageUrl = selectedVariant?.images?.[0]?.url || selectedVariant?.image_url || product.thumbnail || product.displayProduct?.[0] || "";

    // Limit the accumulated quantity atomically, including concurrent additions.
    const key = { cart_id: cartId, product_id, variant_id: normalizedVariantId, size: resolvedSize };
    const increment = () => CartItem.findOneAndUpdate(
      { ...key, quantity: { $lte: Math.min(availableStock, 1000) - Number(quantity) } },
      { $inc: { quantity: Number(quantity) }, $set: { price: verifiedPrice, color_name: colorName, image_url: imageUrl } },
      { returnDocument: "after", runValidators: true }
    );
    let updated = await increment();
    if (!updated) {
      if (await CartItem.exists(key)) throw new AppError("Số lượng vượt quá tồn kho khả dụng", 400);
      try {
        updated = await CartItem.create({
          ...key,
          color_name: colorName,
          image_url: imageUrl,
          quantity: Number(quantity),
          price: verifiedPrice,
        });
      } catch (error) {
        if (error.code !== 11000) throw error;
        updated = await increment();
      }
      if (!updated) throw new AppError("Số lượng vượt quá tồn kho khả dụng", 400);
    }

    return await this._recalculateCart(cartId, false); // không cần populate khi add
  }

  async _requireOwnedCart(cartId, userId) {
    if (!userId || !mongoose.isValidObjectId(cartId) || !await Cart.exists({ _id: cartId, user_id: userId })) throw new AppError("Giỏ hàng không tồn tại", 404);
  }

  async getCartItems(cartId, userId) {
    await this._requireOwnedCart(cartId, userId);
    const recalculated = await this._recalculateCart(cartId, true);
    return recalculated.items;
  }

  async updateCartItem(itemId, updateData, userId) {
    if (!userId || !mongoose.isValidObjectId(itemId)) throw new AppError("Không tìm thấy sản phẩm trong giỏ hàng", 404);
    const cartItem = await cartRepository.findItemById(itemId);
    if (!cartItem) {
      throw new AppError("Không tìm thấy sản phẩm trong giỏ hàng", 404);
    }

    await this._requireOwnedCart(cartItem.cart_id, userId);
    const allowedKeys = new Set(["quantity", "variant_id", "size", "color"]);
    if (!updateData || Object.keys(updateData).length === 0 || Object.keys(updateData).some((key) => !allowedKeys.has(key))) {
      throw new AppError("Dữ liệu cập nhật giỏ hàng không hợp lệ", 400);
    }

    const nextQty = updateData.quantity !== undefined ? Number(updateData.quantity) : Number(cartItem.quantity);
    if (!Number.isInteger(nextQty) || nextQty < 1 || nextQty > 1000) {
      throw new AppError("Số lượng không hợp lệ", 400);
    }

    const nextVariantId = updateData.variant_id || cartItem.variant_id;
    const nextSize = updateData.size !== undefined ? String(updateData.size || "").trim().toUpperCase() : cartItem.size;
    if (updateData.variant_id && !mongoose.isValidObjectId(updateData.variant_id)) {
      throw new AppError("Biến thể sản phẩm không hợp lệ", 400);
    }
    if (nextVariantId) {
      const variant = await ProductVariant.findOne({ _id: nextVariantId, product_id: cartItem.product_id }).lean();
      if (!variant) {
        throw new AppError("Biến thể sản phẩm không tồn tại", 404);
      }
      if (Array.isArray(variant.sizes) && variant.sizes.length > 0) {
        const sizeMatch = variant.sizes.find((s) => String(s.size).toUpperCase() === nextSize && s.is_active !== false);
        if (!sizeMatch) {
          throw new AppError("Kích cỡ đã chọn không tồn tại trên biến thể này", 400);
        }
      }
    }

    // If changing variant/size into an existing cart item, merge quantities safely
    const duplicateItem = await CartItem.findOne({
      _id: { $ne: itemId },
      cart_id: cartItem.cart_id,
      product_id: cartItem.product_id,
      variant_id: nextVariantId,
      size: nextSize,
    });

    const targetQty = duplicateItem ? Number(duplicateItem.quantity || 0) + nextQty : nextQty;
    const availableStock = await inventoryReservationService.getAvailableStock(cartItem.product_id, nextVariantId, nextSize);
    if (targetQty > availableStock) {
      throw new AppError("Số lượng vượt quá tồn kho khả dụng", 400);
    }

    if (duplicateItem) {
      await CartItem.findByIdAndUpdate(duplicateItem._id, { $set: { quantity: targetQty } });
      await CartItem.findOneAndDelete({ _id: itemId, cart_id: cartItem.cart_id });
    } else {
      await CartItem.findOneAndUpdate(
        { _id: itemId, cart_id: cartItem.cart_id },
        { $set: { quantity: nextQty, variant_id: nextVariantId, size: nextSize } },
        { runValidators: true }
      );
    }
    return await this._recalculateCart(cartItem.cart_id);
  }

  async deleteCartItem(itemId, userId) {
    if (!userId || !mongoose.isValidObjectId(itemId)) throw new AppError("Không tìm thấy sản phẩm trong giỏ hàng", 404);
    const cartItem = await cartRepository.findItemById(itemId);
    if (!cartItem) {
      throw new AppError("Không tìm thấy sản phẩm trong giỏ hàng", 404);
    }

    await this._requireOwnedCart(cartItem.cart_id, userId);
    await CartItem.findOneAndDelete({ _id: itemId, cart_id: cartItem.cart_id });
    return await this._recalculateCart(cartItem.cart_id);
  }

  // Private helper to recalculate cart totals directly from server pricing at current time
  async _recalculateCart(cartId, populate = true, existingCart = null) {
    const now = new Date();
    const rawItems = await cartRepository.findItemsWithDetails({ cart_id: cartId });
    if (
      rawItems.length === 0 &&
      existingCart &&
      existingCart.total_items === 0 &&
      Number(existingCart.total_price || 0) === 0
    ) {
      return {
        items: populate ? [] : null,
        cart: existingCart,
        total: 0,
      };
    }

    const bundle = rawItems.length ? await pricingService.getActiveCampaignsBundle(now) : null;

    let totalItemsCount = 0;
    let totalPrice = 0;
    const priceBulkOps = [];

    const populatedItems = await Promise.all(
      rawItems.map(async (rawItem) => {
        const itemObj = rawItem.toObject ? rawItem.toObject() : { ...rawItem };
        const qty = Number(itemObj.quantity || 0);
        const previousPrice = Number(itemObj.price || 0);
        let currentPrice = previousPrice;

        if (itemObj.product_id) {
          const priceInfo = await pricingService.resolvePrice(
            itemObj.product_id,
            itemObj.variant_id,
            now,
            null,
            bundle,
            qty || 1
          );
          currentPrice = Number(priceInfo.finalPrice ?? previousPrice);
          const priceChanged = Math.abs(currentPrice - previousPrice) > 0.01;

          if (priceChanged && itemObj._id) {
            priceBulkOps.push({
              updateOne: {
                filter: { _id: itemObj._id },
                update: { $set: { price: currentPrice } },
              },
            });
          }

          let priceNotice = null;
          if (priceChanged && currentPrice > previousPrice && !priceInfo.isSale) {
            priceNotice = priceInfo.isQuotaExhausted
              ? `Sản phẩm "${itemObj.product_id.name || ""}" đã hết số lượng sale, áp dụng lại giá gốc ${priceInfo.originalPrice.toLocaleString("vi-VN")}đ.`
              : `Chương trình sale của sản phẩm "${itemObj.product_id.name || ""}" đã hết hạn, áp dụng lại giá gốc ${priceInfo.originalPrice.toLocaleString("vi-VN")}đ.`;
          }

          itemObj.previous_price = priceChanged ? previousPrice : undefined;
          itemObj.price = currentPrice;
          itemObj.current_price = currentPrice;
          itemObj.original_price = priceInfo.originalPrice;
          itemObj.price_changed = priceChanged;
          itemObj.price_notice = priceNotice;
          itemObj.sale_expired = Boolean(priceInfo.saleExpired);
          itemObj.sale_stock = priceInfo.saleStock ?? priceInfo.remainingQuota ?? null;
          itemObj.campaign =
            priceInfo.campaignId || priceInfo.isSale || priceInfo.isQuotaExhausted
              ? {
                  id: priceInfo.campaignId || null,
                  name: priceInfo.campaignName || null,
                  type: priceInfo.type || null,
                  remainingQuota: priceInfo.remainingQuota,
                  saleStock: priceInfo.saleStock ?? priceInfo.remainingQuota ?? null,
                  discountPercentage: priceInfo.discountPercentage,
                  isQuotaExhausted: priceInfo.isQuotaExhausted || false,
                  isSale: priceInfo.isSale,
                }
              : null;
        }

        totalItemsCount += qty;
        totalPrice += currentPrice * qty;
        return itemObj;
      })
    );

    if (priceBulkOps.length === 1) {
      await CartItem.updateOne(
        priceBulkOps[0].updateOne.filter,
        priceBulkOps[0].updateOne.update
      ).catch(() => {});
    } else if (priceBulkOps.length > 1) {
      await CartItem.bulkWrite(priceBulkOps, { ordered: false }).catch(() => {});
    }

    const totalsChanged =
      !existingCart ||
      Number(existingCart.total_items || 0) !== totalItemsCount ||
      Math.abs(Number(existingCart.total_price || 0) - totalPrice) > 0.01 ||
      priceBulkOps.length > 0;

    const updatedCart = totalsChanged
      ? await Cart.findByIdAndUpdate(
          cartId,
          { total_items: totalItemsCount, total_price: totalPrice },
          { returnDocument: "after" }
        )
      : existingCart;

    return {
      items: populate ? populatedItems : null,
      cart: updatedCart,
      total: totalPrice,
    };
  }
}

export default new CartService();
