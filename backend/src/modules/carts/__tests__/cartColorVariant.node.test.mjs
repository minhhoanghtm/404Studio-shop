import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import cartService from "../cart.service.js";
import productRepository from "../../products/product.repository.js";
import { ProductVariant } from "../../products/product.model.js";
import inventoryReservationService from "../../inventory/inventoryReservation.service.js";
import pricingService from "../../campaigns/pricing.service.js";
import { Cart, CartItem } from "../cart.model.js";

describe("CartService.addCartItem — variant color & colorName matching", () => {
  it("accepts both variant.color and variant.colorName and rejects mismatched colors", async () => {
    const prodId = "6b1c49d5fc6fad1dda400c5f";
    const varId = "6b1c49d5fc6fad1dda400c61";
    const userId = "6b1c49d5fc6fad1dda400c14";
    const cartId = "6b1cd075fc6fad1dda41d79d";

    const mProd = mock.method(productRepository, "findById", async () => ({
      _id: prodId,
      name: "QA Shirt",
      new_price: 2150000,
    }));
    const mVar = mock.method(ProductVariant, "find", () => ({
      lean: async () => [
        {
          _id: varId,
          product_id: prodId,
          color: "Ivory",
          colorName: "Ngà Ivory",
          sizes: [{ size: "S", stock: 10 }],
          price: 2150000,
        },
      ],
    }));
    const mStock = mock.method(inventoryReservationService, "getAvailableStock", async () => 10);
    const mPrice = mock.method(pricingService, "resolvePrice", async () => ({ finalPrice: 1612500 }));
    const mCart = mock.method(Cart, "findOneAndUpdate", async () => ({ _id: cartId, user_id: userId }));
    const mItemInc = mock.method(CartItem, "findOneAndUpdate", async () => ({
      _id: "item-1",
      cart_id: cartId,
      quantity: 1,
      price: 1612500,
    }));
    const mRecalc = mock.method(cartService, "_recalculateCart", async () => ({
      cart: { _id: cartId, total_items: 1, total_price: 1612500 },
    }));

    try {
      const resByColor = await cartService.addCartItem(userId, {
        product_id: prodId,
        variant_id: varId,
        color: "Ivory",
        size: "S",
        quantity: 1,
      });
      assert.equal(resByColor.cart.total_items, 1);

      const resByColorName = await cartService.addCartItem(userId, {
        product_id: prodId,
        variant_id: varId,
        color: "Ngà Ivory",
        size: "S",
        quantity: 1,
      });
      assert.equal(resByColorName.cart.total_items, 1);

      await assert.rejects(
        () =>
          cartService.addCartItem(userId, {
            product_id: prodId,
            variant_id: varId,
            color: "Crimson",
            size: "S",
            quantity: 1,
          }),
        (err) => err?.statusCode === 400 && /Phiên bản màu không hợp lệ/.test(err?.message || "")
      );
    } finally {
      mProd.mock.restore();
      mVar.mock.restore();
      mStock.mock.restore();
      mPrice.mock.restore();
      mCart.mock.restore();
      mItemInc.mock.restore();
      mRecalc.mock.restore();
    }
  });
});
