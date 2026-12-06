import readline from "node:readline/promises";
import "../configs/env.bootstrap.js";
import mongoose from "mongoose";
import { getMongoConnectionConfig } from "../configs/network.config.js";
import { ProductVariant } from "../modules/products/product.model.js";

const INDEX_NAME = "variant_sizes_sku_unique";

async function askConfirmation(promptText) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(promptText);
    return ["y", "yes"].includes(answer.trim().toLowerCase());
  } finally {
    rl.close();
  }
}

async function main() {
  const isYes = process.argv.includes("--yes");
  const { uri } = getMongoConnectionConfig(process.env, { required: true });
  const maskedUri = uri.replace(/\/\/[^@]+@/, "//***:***@");
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });

  const dbInfo = {
    database: mongoose.connection.name,
    host: mongoose.connection.host,
    uri: maskedUri,
  };
  console.log("Môi trường DB:", JSON.stringify(dbInfo));

  const indexes = await ProductVariant.collection.indexes();
  const target = indexes.find((i) => i.name === INDEX_NAME);
  if (!target) {
    console.log(`Index "${INDEX_NAME}" không tồn tại trên product_variants. Không có gì để xóa.`);
    await mongoose.disconnect();
    return;
  }

  if (!isYes) {
    const ok = await askConfirmation(
      `CẢNH BÁO: Xóa index "${INDEX_NAME}" trên DB "${dbInfo.database}" (${dbInfo.host})? [y/N]: `
    );
    if (!ok) {
      console.log("Đã hủy drop index.");
      await mongoose.disconnect();
      return;
    }
  }

  await ProductVariant.collection.dropIndex(INDEX_NAME);
  const remaining = await ProductVariant.collection.indexes();
  console.log(`Đã xóa index "${INDEX_NAME}". Index còn lại:`, JSON.stringify(remaining.map((i) => i.name)));

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Drop SKU index error:", err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
