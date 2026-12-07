import { jest, describe, test, expect, beforeEach } from "@jest/globals";
import mongoose from "mongoose";
import { Product, ProductVariant } from "../product.model.js";
import productRepository from "../product.repository.js";
import { buildVariantSku, nextAvailableVariantSku } from "../sku.helper.js";
import {
  computeBackfillPlan,
  applyBackfillPlan,
  rollbackBackfill,
} from "../../../scripts/backfill-sku.js";

describe("SKU Validation, Generation & Backfill", () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  test("buildVariantSku handles Vietnamese accents (đ, ă, ơ), multi-word color, and FREE size", () => {
    const sku1 = buildVariantSku({ name: "Đầm Lụa Tơ Tằm Cao Cấp", slug: "dam-lua-to-tam-cao-cap" }, "Đỏ Rượu", "FREE");
    expect(sku1).toBe("DLTTCC-DRUOU-FREE");

    const sku2 = buildVariantSku({ name: "Áo Khoác Dạ Kẻ", slug: "ao-khoac-da-ke" }, "Xanh Navy Đậm", "M");
    expect(sku2).toBe("AKDK-XNAVYD-M");
  });

  test("nextAvailableVariantSku checks both ProductVariant.sku and sizes.sku and reservedSkus", async () => {
    const existsMock = jest
      .spyOn(ProductVariant, "exists")
      .mockResolvedValueOnce({ _id: "v1" }) // baseSku exists in DB
      .mockResolvedValueOnce(null); // baseSku-2 is free

    const reserved = new Set();
    const first = await nextAvailableVariantSku(ProductVariant, "ATB-DEN-M", reserved);
    expect(first).toBe("ATB-DEN-M-2");
    expect(existsMock).toHaveBeenNthCalledWith(1, {
      $or: [{ sku: "ATB-DEN-M" }, { "sizes.sku": "ATB-DEN-M" }],
    });

    // Second call with same reserved set skips ATB-DEN-M-2 without even hitting DB for -2
    existsMock.mockResolvedValueOnce(null);
    const second = await nextAvailableVariantSku(ProductVariant, "ATB-DEN-M-2", reserved);
    expect(second).toBe("ATB-DEN-M-2-2");
  });

  test("ProductVariant pre('validate') auto-generates missing/empty sizes[].sku and rejects duplicates in same doc", async () => {
    jest.spyOn(mongoose.model("Product"), "findById").mockReturnValue({
      select: () => ({
        lean: async () => ({ name: "Áo Sơ Mi Lụa", slug: "ao-so-mi-lua" }),
      }),
    });
    jest.spyOn(ProductVariant, "exists").mockResolvedValue(null);

    const docWithMissing = new ProductVariant({
      product_id: new mongoose.Types.ObjectId(),
      color: "Trắng Ngà",
      image_url: "https://example.com/a.jpg",
      sizes: [
        { size: "S", stock: 5, sku: "" },
        { size: "M", stock: 3 },
      ],
    });

    await docWithMissing.validate();
    expect(docWithMissing.sizes[0].sku).toBe("ASML-TNGA-S");
    expect(docWithMissing.sizes[1].sku).toBe("ASML-TNGA-M");

    const docWithDup = new ProductVariant({
      product_id: new mongoose.Types.ObjectId(),
      color: "Đen",
      image_url: "https://example.com/b.jpg",
      sizes: [
        { size: "S", stock: 2, sku: "dup-sku" },
        { size: "M", stock: 4, sku: " DUP-SKU " },
      ],
    });

    await expect(docWithDup.validate()).rejects.toThrow(/Trùng SKU "DUP-SKU"/);
  });

  test("computeBackfillPlan adds -2 suffix on collision, preserves existing SKUs, and is idempotent", async () => {
    const p1 = { _id: "p1", name: "Váy Xòe Tơ", slug: "vay-xoe-to" };
    const products = [p1];
    const variants = [
      {
        _id: "v1",
        product_id: "p1",
        color: "Tiêu chuẩn",
        size: "FREE",
        sku: "",
        sizes: [{ size: "FREE", stock: 5, sku: "existing-lower" }],
      },
      {
        _id: "v2",
        product_id: "p1",
        color: "Tiêu chuẩn",
        size: "FREE",
        sku: null,
        sizes: [{ size: "FREE", stock: 2, sku: "" }],
      },
    ];

    const { plan, nonCanonicalSkus } = computeBackfillPlan(products, variants);
    expect(nonCanonicalSkus).toHaveLength(1);
    expect(nonCanonicalSkus[0].rawSku).toBe("existing-lower");

    // Existing SKU is untouched; 3 missing SKUs get generated with collision suffixes
    expect(plan.map((p) => ({ v: p.variantId, scope: p.scope, sku: p.newSku, col: p.collision }))).toEqual([
      { v: "v1", scope: "variant", sku: "VXT-TCHUAN-FREE", col: false },
      { v: "v2", scope: "sizes[]", sku: "VXT-TCHUAN-FREE-2", col: true },
      { v: "v2", scope: "variant", sku: "VXT-TCHUAN-FREE-3", col: true },
    ]);

    // Simulate apply in memory and re-run -> 0 changes (idempotent)
    const mockModel = {
      updateOne: jest.fn(async ({ _id }, { $set }) => {
        const target = variants.find((v) => v._id === _id);
        for (const [k, val] of Object.entries($set)) {
          if (k === "sku") target.sku = val;
          else if (k.startsWith("sizes.")) {
            const idx = Number(k.split(".")[1]);
            target.sizes[idx].sku = val;
          }
        }
        return { modifiedCount: 1 };
      }),
    };

    const applied = await applyBackfillPlan(mockModel, plan);
    expect(applied.modifiedVariants).toBe(2);

    const secondPass = computeBackfillPlan(products, variants);
    expect(secondPass.plan).toHaveLength(0);
    // Existing SKU was never modified
    expect(variants[0].sizes[0].sku).toBe("existing-lower");
  });

  test("rollbackBackfill only reverts SKUs that still equal newSku and skips manually edited ones", async () => {
    const dbDocs = {
      v1: { _id: "v1", sku: "NEW-1", sizes: [{ size: "S", sku: "NEW-S" }] },
      v2: { _id: "v2", sku: "MANUALLY-EDITED", sizes: [{ size: "M", sku: "NEW-M" }] },
    };

    const mockModel = {
      findById: jest.fn((id) => ({
        select: () => ({
          lean: async () => dbDocs[id] || null,
        }),
      })),
      updateOne: jest.fn(async ({ _id }, op) => {
        const doc = dbDocs[_id];
        if (op.$unset) {
          for (const k of Object.keys(op.$unset)) {
            if (k === "sku") delete doc.sku;
            else if (k.startsWith("sizes.")) delete doc.sizes[Number(k.split(".")[1])].sku;
          }
        }
        return { modifiedCount: 1 };
      }),
    };

    const entries = [
      { variantId: "v1", scope: "variant", sizeIndex: null, size: "FREE", oldSku: null, newSku: "NEW-1" },
      { variantId: "v2", scope: "variant", sizeIndex: null, size: "FREE", oldSku: null, newSku: "NEW-2" },
      { variantId: "v2", scope: "sizes[]", sizeIndex: 0, size: "M", oldSku: null, newSku: "NEW-M" },
    ];

    const res = await rollbackBackfill(mockModel, entries);
    expect(res).toEqual({ restoredCount: 2, skippedModifiedCount: 1 });
    expect(dbDocs.v1.sku).toBeUndefined();
    expect(dbDocs.v2.sku).toBe("MANUALLY-EDITED");
    expect(dbDocs.v2.sizes[0].sku).toBeUndefined();
  });

  test("productRepository.findVariantByIdAndUpdate with sizes/$push/$set loads and saves via pre('validate')", async () => {
    const saveMock = jest.fn(async function () {
      return this;
    });
    const fakeDoc = {
      _id: "var1",
      product_id: "prod1",
      color: "Đen",
      sizes: [{ size: "S", stock: 2, sku: "EX-S" }],
      save: saveMock,
    };

    jest.spyOn(ProductVariant, "findById").mockResolvedValue(fakeDoc);
    const bypassSpy = jest.spyOn(ProductVariant, "findByIdAndUpdate").mockResolvedValue(null);

    await productRepository.findVariantByIdAndUpdate("var1", {
      $push: { sizes: { size: "M", stock: 3, sku: "" } },
    });

    expect(bypassSpy).not.toHaveBeenCalled();
    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(fakeDoc.sizes).toHaveLength(2);
    expect(fakeDoc.sizes[1].size).toBe("M");
  });
});
