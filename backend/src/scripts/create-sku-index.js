import "../configs/env.bootstrap.js";
import mongoose from "mongoose";
import { getMongoConnectionConfig } from "../configs/network.config.js";
import { ProductVariant } from "../modules/products/product.model.js";
import { normalizeSkuValue } from "../modules/products/sku.helper.js";

const INDEX_NAME = "variant_sizes_sku_unique";

async function main() {
  const { uri } = getMongoConnectionConfig(process.env, { required: true });
  const maskedUri = uri.replace(/\/\/[^@]+@/, "//***:***@");
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });

  console.log("Môi trường DB:", JSON.stringify({
    database: mongoose.connection.name,
    host: mongoose.connection.host,
    uri: maskedUri,
  }));

  const variants = await ProductVariant.find({}).select("_id sku sizes").lean();
  let missingSizeSku = 0;
  const seenSizeSkus = new Set();
  const duplicateSizeSkus = [];

  for (const v of variants) {
    for (const sz of v.sizes || []) {
      const norm = normalizeSkuValue(sz.sku);
      if (!norm) {
        missingSizeSku += 1;
      } else {
        if (seenSizeSkus.has(norm)) {
          duplicateSizeSkus.push({ variantId: String(v._id), sku: norm });
        }
        seenSizeSkus.add(norm);
      }
    }
  }

  if (missingSizeSku > 0 || duplicateSizeSkus.length > 0) {
    console.error(
      "KHÔNG THỂ TẠO INDEX: Dữ liệu chưa sạch.",
      JSON.stringify({ missingSizeSku, duplicateSizeSkus: duplicateSizeSkus.slice(0, 10) })
    );
    await mongoose.disconnect();
    process.exit(1);
  }

  console.log(`Kiểm tra dữ liệu đạt chuẩn (${variants.length} variants, ${seenSizeSkus.size} sizes[].sku duy nhất). Đang tạo index "${INDEX_NAME}"...`);

  const createdName = await ProductVariant.collection.createIndex(
    { "sizes.sku": 1 },
    {
      unique: true,
      partialFilterExpression: { "sizes.sku": { $type: "string" } },
      name: INDEX_NAME,
    }
  );

  const indexes = await ProductVariant.collection.indexes();
  console.log("Tạo index thành công:", createdName);
  console.log("Danh sách index hiện có trên product_variants:", JSON.stringify(indexes.map((i) => ({
    name: i.name,
    key: i.key,
    unique: Boolean(i.unique),
    partialFilterExpression: i.partialFilterExpression || null,
  })), null, 2));

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Create SKU index error:", err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
