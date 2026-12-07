import mongoose from "mongoose";
import { computeProductSemanticHash } from "../productAdminForm.service.js";
import { createAdminFormProductSchema } from "../productValidators.js";
import { VectorIndexService } from "../../ai/services/vectorIndex.service.js";

describe("AI Commerce Product Management — Schema, Validator & Vector Sync", () => {
  it("validates all new AI Commerce fields, customSizeChart, and variant costPrice", () => {
    const valid = createAdminFormProductSchema.safeParse({
      body: {
        name: "Áo Blazer Wool Cashmere",
        brand: "Atelier Vérité",
        gender: "Nữ",
        category_id: new mongoose.Types.ObjectId().toString(),
        style: "Quiet Luxury",
        occasion: ["Công sở", "Sự kiện trang trọng"],
        season: ["Thu", "Đông"],
        tags: ["blazer", "cashmere"],
        searchKeywords: ["áo khoác công sở nữ", "blazer cao cấp"],
        shortDescription: "Blazer dạ len phom suông chuẩn may đo.",
        description: "Mô tả chi tiết thiết kế blazer thủ công.",
        highlights: ["Đệm vai tinh giản", "Lót lụa thoáng khí"],
        seoTitle: "Áo Blazer Wool Cashmere | Atelier Vérité",
        seoDescription: "Khám phá áo blazer dạ wool cao cấp chuẩn phom dáng công sở.",
        seoKeywords: ["blazer nữ", "áo khoác wool"],
        canonicalUrl: "https://atelierverite.vn/products/ao-blazer-wool",
        customSizeChart: {
          unit: "cm",
          columns: ["Dài tay"],
          rows: [
            {
              size: "M",
              heightMin: 160,
              heightMax: 168,
              weightMin: 50,
              weightMax: 58,
              chest: "86-90",
              waist: "66-70",
              shoulder: "39",
              length: "70",
              extra: { "Dài tay": "59" },
            },
          ],
        },
        old_price: 5500000,
        new_price: 4900000,
        variants: [
          {
            color: "Đen",
            sizes: [{ size: "M", stock: 10, costPrice: 2100000, sku: "BLZ-DEN-M" }],
          },
        ],
      },
    });
    expect(valid.success).toBe(true);
  });

  it("only changes semantic vector hash when search-relevant fields change (skips redundant re-embedding)", () => {
    const baseProduct = {
      name: "Áo Sơ Mi Lụa",
      brand: "Atelier Vérité",
      gender: "Nữ",
      category_id: "cat1",
      style: "Minimalist",
      occasion: ["Công sở"],
      season: ["Xuân"],
      tags: ["silk"],
      searchKeywords: ["sơ mi lụa"],
      shortDescription: "Tóm tắt",
      description: "Mô tả dài",
      highlights: ["Mềm mịn"],
      weight: 0.4,
      is_featured: false,
      canonicalUrl: "",
      returnPolicy: "7 ngày",
    };
    const baseVariants = [{ color: "Trắng", sizes: [{ size: "M", stock: 5, costPrice: 300000 }] }];

    const h1 = computeProductSemanticHash(baseProduct, baseVariants);
    // Non-semantic changes (weight, is_featured, canonicalUrl, returnPolicy, costPrice)
    const h2 = computeProductSemanticHash(
      { ...baseProduct, weight: 0.8, is_featured: true, canonicalUrl: "https://x.com", returnPolicy: "14 ngày" },
      [{ color: "Trắng", sizes: [{ size: "M", stock: 2, costPrice: 450000 }] }]
    );
    expect(h1).toBe(h2);

    // Semantic change (adding occasion / searchKeywords)
    const h3 = computeProductSemanticHash(
      { ...baseProduct, occasion: ["Công sở", "Dạ tiệc"] },
      baseVariants
    );
    expect(h3).not.toBe(h1);
  });

  it("includes brand, gender, occasion, season, highlights, searchKeywords, and customSizeChart in VectorIndex document", () => {
    const svc = new VectorIndexService();
    const doc = svc.buildProductDocument(
      {
        _id: new mongoose.Types.ObjectId(),
        name: "Đầm Lụa Charmeuse",
        brand: "Atelier Vérité",
        gender: "Nữ",
        new_price: 6800000,
        old_price: 7500000,
        stock: 8,
        occasion: ["Dạ tiệc"],
        season: ["Thu", "Đông"],
        highlights: ["Canh xéo tôn dáng"],
        searchKeywords: ["đầm dự tiệc sang trọng"],
        customSizeChart: {
          unit: "cm",
          columns: [],
          rows: [{ size: "S", heightMin: 155, heightMax: 163, weightMin: 44, weightMax: 50 }],
        },
      },
      [{ color: "Đỏ Bordeaux", size: "S", stock: 8 }],
      "Đầm Dạ Tiệc"
    );

    expect(doc.content).toContain("Thương hiệu: Atelier Vérité");
    expect(doc.content).toContain("Giới tính: Nữ");
    expect(doc.content).toContain("Dịp sử dụng: Dạ tiệc");
    expect(doc.content).toContain("Mùa: Thu, Đông");
    expect(doc.content).toContain("Đặc điểm nổi bật: Canh xéo tôn dáng");
    expect(doc.content).toContain("đầm dự tiệc sang trọng");
    expect(doc.content).toContain("Bảng size: S (155-163cm, 44-50kg)");
  });
});
