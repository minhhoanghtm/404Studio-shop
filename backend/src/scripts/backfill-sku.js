import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";
import "../configs/env.bootstrap.js";
import mongoose from "mongoose";
import { getMongoConnectionConfig } from "../configs/network.config.js";
import { Product, ProductVariant } from "../modules/products/product.model.js";
import { buildVariantSku, normalizeSkuValue } from "../modules/products/sku.helper.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_BACKUPS_DIR = path.resolve(__dirname, "../../../backups");

export function allocateUniqueSku(baseSku, usedSkus) {
  const cleanBase = normalizeSkuValue(baseSku) || "SP-VAR";
  let suffix = 1;
  let candidate = cleanBase;
  let hadCollision = false;

  while (usedSkus.has(candidate)) {
    hadCollision = true;
    suffix += 1;
    candidate = `${cleanBase}-${suffix}`;
  }
  usedSkus.add(candidate);
  return { sku: candidate, hadCollision };
}

export function computeBackfillPlan(products, variants) {
  const productMap = new Map(products.map((p) => [String(p._id), p]));
  const usedSkus = new Set();
  const nonCanonicalSkus = [];

  for (const v of variants) {
    if (v.sku && String(v.sku).trim() !== "") {
      const raw = String(v.sku);
      const norm = normalizeSkuValue(raw);
      usedSkus.add(norm);
      if (raw !== norm || /\s/.test(raw)) {
        nonCanonicalSkus.push({
          scope: "variant",
          variantId: String(v._id),
          size: v.size || "",
          rawSku: raw,
          normalized: norm,
        });
      }
    }
    if (Array.isArray(v.sizes)) {
      for (const sz of v.sizes) {
        if (sz.sku && String(sz.sku).trim() !== "") {
          const raw = String(sz.sku);
          const norm = normalizeSkuValue(raw);
          usedSkus.add(norm);
          if (raw !== norm || /\s/.test(raw)) {
            nonCanonicalSkus.push({
              scope: "size",
              variantId: String(v._id),
              size: sz.size || "",
              rawSku: raw,
              normalized: norm,
            });
          }
        }
      }
    }
  }

  const plan = [];
  for (const v of variants) {
    const product = productMap.get(String(v.product_id)) || { name: "San Pham", slug: "sp" };
    const color = v.colorName || v.color || "Tiêu chuẩn";

    if (Array.isArray(v.sizes) && v.sizes.length > 0) {
      v.sizes.forEach((sz, idx) => {
        if (!sz.sku || String(sz.sku).trim() === "") {
          const base = buildVariantSku(product, color, sz.size || "FS");
          const { sku, hadCollision } = allocateUniqueSku(base, usedSkus);
          plan.push({
            variantId: String(v._id),
            productName: product.name || "",
            color,
            scope: "sizes[]",
            sizeIndex: idx,
            size: sz.size || "",
            oldSku: sz.sku ?? null,
            newSku: sku,
            collision: hadCollision,
          });
        }
      });
    }

    if (!v.sku || String(v.sku).trim() === "") {
      const sizeToken = v.size && v.size !== "__MULTI__" ? v.size : "VAR";
      const base = buildVariantSku(product, color, sizeToken);
      const { sku, hadCollision } = allocateUniqueSku(base, usedSkus);
      plan.push({
        variantId: String(v._id),
        productName: product.name || "",
        color,
        scope: "variant",
        sizeIndex: null,
        size: v.size || "VAR",
        oldSku: v.sku ?? null,
        newSku: sku,
        collision: hadCollision,
      });
    }
  }

  return { plan, nonCanonicalSkus };
}

function escapeCsvCell(val) {
  const s = String(val ?? "");
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildPreviewCsv(plan) {
  const header = "variantId,tenSanPham,mau,scope,size,sku,dungDo";
  const rows = plan.map((item) =>
    [
      item.variantId,
      item.productName,
      item.color,
      item.scope,
      item.size,
      item.newSku,
      item.collision ? "Co (hau to)" : "Khong",
    ]
      .map(escapeCsvCell)
      .join(",")
  );
  return `\uFEFF${[header, ...rows].join("\n")}\n`;
}

export async function applyBackfillPlan(ProductVariantModel, plan) {
  const byVariant = new Map();
  for (const item of plan) {
    if (!byVariant.has(item.variantId)) byVariant.set(item.variantId, {});
    const setObj = byVariant.get(item.variantId);
    if (item.scope === "variant") {
      setObj.sku = item.newSku;
    } else {
      setObj[`sizes.${item.sizeIndex}.sku`] = item.newSku;
    }
  }

  let modifiedVariants = 0;
  for (const [variantId, setObj] of byVariant.entries()) {
    const res = await ProductVariantModel.updateOne({ _id: variantId }, { $set: setObj });
    if (res.modifiedCount > 0) modifiedVariants += 1;
  }
  return { modifiedVariants };
}

export async function rollbackBackfill(ProductVariantModel, entries) {
  let restoredCount = 0;
  let skippedModifiedCount = 0;

  for (const entry of entries) {
    const variant = await ProductVariantModel.findById(entry.variantId).select("_id sku sizes").lean();
    if (!variant) {
      skippedModifiedCount += 1;
      continue;
    }

    const currentSku =
      entry.scope === "variant"
        ? variant.sku ?? null
        : variant.sizes?.[entry.sizeIndex]?.sku ?? null;

    if (currentSku !== entry.newSku) {
      skippedModifiedCount += 1;
      continue;
    }

    const fieldPath = entry.scope === "variant" ? "sku" : `sizes.${entry.sizeIndex}.sku`;
    const updateOp =
      entry.oldSku === null || entry.oldSku === undefined
        ? { $unset: { [fieldPath]: "" } }
        : { $set: { [fieldPath]: entry.oldSku } };

    const res = await ProductVariantModel.updateOne({ _id: entry.variantId }, updateOp);
    if (res.modifiedCount > 0) restoredCount += 1;
  }

  return { restoredCount, skippedModifiedCount };
}

async function askConfirmation(promptText) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(promptText);
    return ["y", "yes"].includes(answer.trim().toLowerCase());
  } finally {
    rl.close();
  }
}

function getArgValue(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
  const eq = process.argv.find((a) => a.startsWith(`${flag}=`));
  return eq ? eq.slice(flag.length + 1) : null;
}

async function main() {
  const isApply = process.argv.includes("--apply");
  const isYes = process.argv.includes("--yes");
  const rollbackFile = getArgValue("--rollback");

  const { uri } = getMongoConnectionConfig(process.env, { required: true });
  const maskedUri = uri.replace(/\/\/[^@]+@/, "//***:***@");
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });

  const dbInfo = {
    database: mongoose.connection.name,
    host: mongoose.connection.host,
    uri: maskedUri,
  };
  console.log("Môi trường DB:", JSON.stringify(dbInfo));

  if (rollbackFile) {
    const resolvedPath = path.resolve(process.cwd(), rollbackFile);
    const backup = JSON.parse(fs.readFileSync(resolvedPath, "utf8"));
    console.log(`\n=== ROLLBACK SKU từ ${resolvedPath} (${backup.entries?.length || 0} mục) ===`);
    if (!isYes) {
      const ok = await askConfirmation(`Xác nhận rollback trên DB "${dbInfo.database}" (${dbInfo.host})? [y/N]: `);
      if (!ok) {
        console.log("Đã hủy rollback.");
        await mongoose.disconnect();
        return;
      }
    }
    const result = await rollbackBackfill(ProductVariant, backup.entries || []);
    console.log("Kết quả rollback:", JSON.stringify(result));
    await mongoose.disconnect();
    return;
  }

  console.log(`\n=== BACKFILL SKU (${isApply ? "APPLY MODE" : "DRY-RUN MODE"}) ===\n`);

  const products = await Product.find({}).select("_id name slug code").lean();
  const variants = await ProductVariant.find({})
    .select("_id product_id color colorName size sizes sku")
    .sort({ createdAt: 1, _id: 1 })
    .lean();

  const { plan, nonCanonicalSkus } = computeBackfillPlan(products, variants);

  console.log(`Tổng ProductVariant: ${variants.length}`);
  console.log(`Tổng SKU cần sinh mới: ${plan.length} (variant: ${plan.filter((p) => p.scope === "variant").length}, sizes[]: ${plan.filter((p) => p.scope === "sizes[]").length})`);
  console.log(`SKU đã có nhưng khác chuẩn trim/uppercase (GIỮ NGUYÊN, chỉ báo cáo): ${nonCanonicalSkus.length}`);
  if (nonCanonicalSkus.length > 0) console.table(nonCanonicalSkus.slice(0, 20));

  fs.mkdirSync(ROOT_BACKUPS_DIR, { recursive: true });
  const previewCsvPath = path.join(ROOT_BACKUPS_DIR, "backfill-sku-preview.csv");
  fs.writeFileSync(previewCsvPath, buildPreviewCsv(plan), "utf8");
  console.log(`Đã xuất file xem trước đầy đủ: ${previewCsvPath}`);

  if (plan.length > 0) {
    console.log("\n30 dòng đầu tiên:");
    console.table(plan.slice(0, 30).map(({ variantId, productName, color, scope, size, newSku, collision }) => ({
      variantId, productName, color, scope, size, sku: newSku, collision: collision ? "Có" : "Không",
    })));
    const collisions = plan.filter((p) => p.collision);
    if (collisions.length > 0) {
      console.log("\nCác dòng có đụng độ:");
      console.table(collisions.map(({ variantId, productName, color, scope, size, newSku }) => ({
        variantId, productName, color, scope, size, sku: newSku,
      })));
    }
  }

  if (!isApply) {
    console.log("\n[DRY-RUN] Chưa ghi bất kỳ thay đổi nào vào DB. Dùng --apply để thực thi sau khi được duyệt.");
    await mongoose.disconnect();
    return;
  }

  if (plan.length === 0) {
    console.log("\n[APPLY] Không có SKU nào cần cập nhật (0 thay đổi).");
    await mongoose.disconnect();
    return;
  }

  if (!isYes) {
    const ok = await askConfirmation(
      `\nCẢNH BÁO: Chuẩn bị ghi ${plan.length} SKU lên DB "${dbInfo.database}" (${dbInfo.host}). Tiếp tục? [y/N]: `
    );
    if (!ok) {
      console.log("Đã hủy --apply.");
      await mongoose.disconnect();
      return;
    }
  }

  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(ROOT_BACKUPS_DIR, `backfill-sku-${ts}.json`);
  fs.writeFileSync(
    backupPath,
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        database: dbInfo.database,
        host: dbInfo.host,
        entries: plan.map(({ variantId, scope, sizeIndex, size, oldSku, newSku }) => ({
          variantId,
          scope,
          sizeIndex,
          size,
          oldSku,
          newSku,
        })),
      },
      null,
      2
    ),
    "utf8"
  );
  console.log(`Đã lưu backup trước khi ghi: ${backupPath}`);

  const { modifiedVariants } = await applyBackfillPlan(ProductVariant, plan);
  console.log(`[APPLY] Đã cập nhật ${modifiedVariants} ProductVariant.`);

  await mongoose.disconnect();
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  main().catch(async (err) => {
    console.error("Backfill SKU error:", err);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
}
