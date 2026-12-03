import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import mongoose from "mongoose";
import removeAccents from "remove-accents";
import sharp from "sharp";
import slugify from "slugify";
import Category from "../modules/categories/category.model.js";
import { Product, ProductVariant } from "../modules/products/product.model.js";

const args = new Map(process.argv.slice(2).map((value, index, all) => {
  if (!value.startsWith("--")) return [value, true];
  return [value.slice(2), all[index + 1]?.startsWith("--") ? true : all[index + 1] ?? true];
}));
const mode = args.has("rollback") ? "rollback" : args.has("dry-run") ? "dry-run" : "import";
const sourceDir = path.resolve(String(args.get("source") || "E:\\DB"));
const reportDir = path.resolve(String(args.get("report-dir") || "reports/product-import"));
const uploadDir = path.resolve(String(args.get("upload-dir") || "uploads/catalog-import"));
const supportedExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const runId = new Date().toISOString().replace(/[:.]/g, "-");

const catalog = [
  ["áo khoác lông vũ cổ bẻ tay dài", "Áo khoác chần bông cổ bẻ tay dài", "Áo khoác", "Trắng ngà", "Áo khoác nữ", 1290000],
  ["áo khoác nam cao cấp pc", "Áo khoác nam họa tiết dáng suông", "Áo khoác", "Đen", "Áo khoác nam", 1190000],
  ["ao khoac tommy hilfiger", "Áo khoác bomber xanh thêu họa tiết", "Áo khoác", "Xanh rêu", "Áo khoác nam", 1390000],
  ["áo khoác vải tweed phối cổ dáng suông", "Áo khoác tweed phối cổ dáng suông", "Áo khoác", "Xanh nhạt", "Áo khoác nữ", 1490000],
  ["áo kiểu nữ cổ thắt nơ thanh lịch", "Áo kiểu nữ cổ thắt nơ thanh lịch", "Áo nữ", "Xanh pastel", "Áo kiểu nữ", 549000],
  ["áo kiểu nữ màu đen dáng ngắn phối đăng ten", "Áo kiểu nữ dáng ngắn phối ren", "Áo nữ", "Đen", "Áo kiểu nữ", 629000],
  ["áo ký giả dạ 2 lớp dáng vừa", "Áo ký giả dáng vừa", "Áo khoác", "Đỏ mận", "Áo khoác nữ", 1190000],
  ["áo len nam len basulan cao cấp", "Áo polo dệt kim nam", "Áo nam", "Nâu", "Áo polo nam", 749000],
  ["áo polo nam burberry me'n", "Áo polo nam màu đỏ", "Áo nam", "Đỏ", "Áo polo nam", 699000],
  ["áo polo nam vải thun cao cấp cổ bổ trụ", "Áo polo nam cổ bổ trụ", "Áo nam", "Trắng ngà", "Áo polo nam", 599000],
  ["áo polo vải thun dáng suông", "Áo polo nam dáng suông", "Áo nam", "Xám", "Áo polo nam", 579000],
  ["áo thun đính cúc trang trí", "Áo thun nữ đính cúc trang trí", "Áo nữ", "Đen", "Áo thun nữ", 429000],
  ["áo thun ngắn tay thêu trang trí", "Áo thun nữ ngắn tay thêu trang trí", "Áo nữ", "Trắng", "Áo thun nữ", 399000],
  ["áo thun nữ cổ tròn", "Áo thun nữ cổ tròn", "Áo nữ", "Vàng", "Áo thun nữ", 359000],
  ["áo vest nữ dáng ôm cổ vuông 2 lớp", "Áo vest nữ dáng ôm cổ vuông", "Vest", "Xám than", "Vest nữ", 1290000],
  ["ao vest", "Vest nam xanh rêu", "Vest", "Xanh rêu", "Vest nam", 2490000],
  ["ba lô khóa cài", "Ba lô khóa cài", "Túi & Ba lô", "Xanh nhạt", "Ba lô", 749000],
  ["bốt cổ ngắn da thật cao cấp mũi vuông", "Bốt cổ ngắn mũi vuông", "Giày dép", "Đen", "Bốt nữ", 1190000],
  ["đầm xòe xô thêu tay dài phối thắt lưng", "Đầm xòe thêu tay dài phối thắt lưng", "Đầm", "Trắng ngà", "Đầm nữ", 1090000],
  ["dây lưng khóa cài", "Dây lưng khóa cài", "Phụ kiện", "Đen", "Dây lưng", 399000],
  ["dây lưng khóa kim", "Dây lưng khóa kim bản nhỏ", "Phụ kiện", "Đen", "Dây lưng", 349000],
  ["dép cao gót gót vuông da thật", "Dép cao gót vuông", "Giày dép", "Đen", "Dép nữ", 799000],
  ["giày đế bệt da thật cao cấp", "Giày bệt đính họa tiết", "Giày dép", "Trắng ngà", "Giày nữ", 699000],
  ["giày đế bệt", "Giày bệt phối nơ", "Giày dép", "Đen", "Giày nữ", 599000],
  ["giày tây buộc dây da thật cao cấp", "Giày tây buộc dây", "Giày dép", "Đen", "Giày nam", 1390000],
  ["may đo vest nam xanh navy", "Vest nam xanh navy", "Vest", "Xanh navy", "Vest nam", 2990000],
  ["nước hoa toronto by format edp", "Nước hoa Toronto EDP", "Nước hoa", "Trong suốt", "Nước hoa", 899000],
  ["quần âu nữ lq057 màu đen ống rộng", "Quần âu nữ ống rộng LQ057", "Quần nữ", "Đen", "Quần âu nữ", 699000],
  ["quần jeans nữ ống suông lưng cao", "Quần jeans nữ ống suông lưng cao", "Quần nữ", "Xanh denim", "Quần jeans nữ", 749000],
  ["quần kaki nữ xếp ly ống rộng form wide leg", "Quần kaki nữ xếp ly ống rộng", "Quần nữ", "Be", "Quần kaki nữ", 649000],
  ["quần ngắn nữ basic short", "Quần short nữ basic", "Quần nữ", "Đen", "Quần short nữ", 429000],
  ["quần ống suông dây lưng rời", "Quần nữ ống suông kèm dây lưng", "Quần nữ", "Xám nhạt", "Quần âu nữ", 679000],
  ["quần ống suông kẹp cá, đính cúc trang trí", "Quần nữ ống suông đính cúc", "Quần nữ", "Đen", "Quần âu nữ", 679000],
  ["quần short nam burberry", "Quần short nam họa tiết kẻ", "Quần nam", "Be", "Quần short nam", 549000],
  ["set quần áo nữ đẹp chất", "Set áo tay phồng và quần short nữ", "Set thời trang", "Xanh bạc hà", "Set nữ", 799000],
  ["túi sợi dệt gấp gọn", "Túi sợi dệt gấp gọn", "Túi & Ba lô", "Nâu", "Túi tote", 429000],
  ["túi xách da thật họa tiết dập chìm", "Túi xách họa tiết dập chìm", "Túi & Ba lô", "Xám", "Túi xách", 1090000],
  ["túi xách dáng ngang", "Túi xách dệt dáng ngang", "Túi & Ba lô", "Xanh ngọc", "Túi xách", 649000],
  ["túi xách khóa cài", "Túi xách khóa cài dáng hộp", "Túi & Ba lô", "Nâu", "Túi xách", 1190000],
  ["túi xách", "Túi xách đeo vai dáng ngang", "Túi & Ba lô", "Trắng", "Túi xách", 899000],
].map(([sourceName, name, category, color, style, price]) => ({ sourceName, name, category, color, style, price }));
const catalogBySource = new Map(catalog.map((item) => [item.sourceName.toLocaleLowerCase("vi"), item]));

const walk = async (dir) => (await Promise.all((await fs.readdir(dir, { withFileTypes: true })).map(async (entry) => {
  const absolute = path.join(dir, entry.name);
  return entry.isDirectory() ? walk(absolute) : [absolute];
}))).flat();
const groupName = (file) => path.parse(file).name.replace(/[\s_-]*\d+$/u, "").replace(/[\s_-]+/gu, " ").trim();
const normalize = (value) => value.toLocaleLowerCase("vi");
const slug = (value) => slugify(value, { lower: true, strict: true, locale: "vi" });
const sha256 = async (file) => crypto.createHash("sha256").update(await fs.readFile(file)).digest("hex");
const sizesFor = ({ style }) => {
  if (/giày|bốt|dép/i.test(style)) return ["36", "37", "38", "39"];
  if (/dây lưng/i.test(style)) return ["90 cm", "100 cm", "110 cm"];
  if (/túi|ba lô|nước hoa/i.test(style)) return ["Tiêu chuẩn"];
  if (/quần.+nam/i.test(style)) return ["30", "31", "32", "33", "34"];
  return ["S", "M", "L", "XL"];
};
const colorHex = (color) => ({
  "Đen": "#171717", "Trắng": "#F7F7F2", "Trắng ngà": "#EEE9DA", "Xanh nhạt": "#B8CDDA",
  "Xanh pastel": "#AFCBE5", "Xanh rêu": "#365D43", "Xanh bạc hà": "#A8D5BA", "Xanh ngọc": "#33A6A6",
  "Xanh navy": "#172A46", "Xanh denim": "#63819A", "Xám": "#999999", "Xám nhạt": "#C8C8C4",
  "Xám than": "#44464A", "Đỏ": "#C51D34", "Đỏ mận": "#6B243D", "Vàng": "#E4B92E",
  "Nâu": "#684536", "Be": "#D9C7A6", "Trong suốt": "#E7EDF0",
}[color] || "#777777");

const reportPathFromArgs = () => {
  const value = args.get("rollback");
  if (!value || value === true) throw new Error("Rollback requires --rollback <report.json>");
  return path.resolve(String(value));
};

const connect = async () => {
  const uri = process.env.MONGO_CONNECTIONSTRING || process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!uri) throw new Error("Missing MONGO_CONNECTIONSTRING");
  await mongoose.connect(uri);
};

const rollback = async () => {
  const savedReport = JSON.parse(await fs.readFile(reportPathFromArgs(), "utf8"));
  await connect();
  for (const id of savedReport.database?.insertedVariantIds || []) await ProductVariant.deleteOne({ _id: id });
  for (const id of savedReport.database?.insertedProductIds || []) await Product.deleteOne({ _id: id });
  for (const id of savedReport.database?.insertedCategoryIds || []) {
    if (await Product.countDocuments({ category_id: id }) === 0) await Category.deleteOne({ _id: id });
  }
  for (const file of savedReport.generatedFiles || []) await fs.unlink(path.resolve(file)).catch(() => {});
  await mongoose.disconnect();
  console.log(JSON.stringify({ rolledBack: true, report: reportPathFromArgs() }, null, 2));
};

if (mode === "rollback") {
  await rollback();
  process.exit(0);
}

const allFiles = (await walk(sourceDir)).sort((a, b) => a.localeCompare(b, "vi", { numeric: true }));
const imageFiles = allFiles.filter((file) => supportedExtensions.has(path.extname(file).toLowerCase()));
const invalidFiles = allFiles.filter((file) => !supportedExtensions.has(path.extname(file).toLowerCase()));
const grouped = new Map();
for (const file of imageFiles) {
  const name = groupName(path.basename(file));
  const key = normalize(name);
  if (!grouped.has(key)) grouped.set(key, { sourceName: name, files: [] });
  grouped.get(key).files.push(file);
}

const report = {
  runId, mode, sourceDir, startedAt: new Date().toISOString(),
  totals: { filesFound: allFiles.length, validImages: imageFiles.length, groupedProducts: grouped.size, importedProducts: 0, duplicateProducts: 0, unrecognizedImages: 0, errorImages: 0, duplicateImages: 0, createdCategories: 0 },
  products: [], invalidFiles, errors: [], reviewRequired: [], generatedFiles: [],
  database: { backupFile: null, insertedProductIds: [], insertedVariantIds: [], insertedCategoryIds: [] },
  notes: ["Giá, tồn kho, size và nội dung mô tả là dữ liệu mẫu.", "Màu được AI nhận diện từ ảnh đại diện.", "Tên thương hiệu/chất liệu không được khẳng định nếu chỉ xuất hiện trong tên tệp nguồn."],
};

await fs.mkdir(reportDir, { recursive: true });
if (mode === "import") {
  await connect();
  const backupFile = path.join(reportDir, `backup-before-${runId}.json`);
  const backup = { createdAt: new Date().toISOString(), products: await Product.find().lean(), variants: await ProductVariant.find().lean(), categories: await Category.find().lean() };
  await fs.writeFile(backupFile, JSON.stringify(backup, null, 2));
  report.database.backupFile = backupFile;
  report.generatedFiles.push(backupFile);
  await fs.mkdir(uploadDir, { recursive: true });
}

const categoryCache = new Map();
for (const [sourceKey, group] of grouped) {
  const spec = catalogBySource.get(sourceKey);
  if (!spec) {
    report.totals.unrecognizedImages += group.files.length;
    report.reviewRequired.push({ sourceName: group.sourceName, files: group.files, reason: "Không có ánh xạ sản phẩm đã xác minh" });
    continue;
  }
  const productSlug = slug(spec.name);
  const skuBase = `EDB-${String(catalog.indexOf(spec) + 1).padStart(3, "0")}`;
  const productResult = { sourceName: group.sourceName, name: spec.name, slug: productSlug, sku: skuBase, category: spec.category, color: spec.color, sourceFiles: group.files, images: [], status: mode === "dry-run" ? "planned" : "pending", sampleData: true };
  try {
    if (mode === "import") {
      const existing = await Product.findOne({ $or: [{ slug: productSlug }, { name: spec.name }] }).lean();
      const existingSku = await ProductVariant.findOne({ sku: new RegExp(`^${skuBase}-`) }).lean();
      if (existing || existingSku) {
        productResult.status = "duplicate-skipped";
        report.totals.duplicateProducts += 1;
        report.products.push(productResult);
        continue;
      }
    }
    const seenHashes = new Set();
    for (let imageIndex = 0; imageIndex < group.files.length; imageIndex += 1) {
      const sourceFile = group.files[imageIndex];
      try {
        const hash = await sha256(sourceFile);
        if (seenHashes.has(hash)) {
          report.totals.duplicateImages += 1;
          continue;
        }
        seenHashes.add(hash);
        const filename = `${productSlug}-${String(productResult.images.length + 1).padStart(2, "0")}-${hash.slice(0, 8)}.webp`;
        const absoluteOutput = path.join(uploadDir, filename);
        const publicUrl = `/uploads/catalog-import/${filename}`;
        if (mode === "import") {
          await sharp(sourceFile).rotate().resize({ width: 1600, height: 2000, fit: "inside", withoutEnlargement: true }).webp({ quality: 84, effort: 5 }).toFile(absoluteOutput);
          report.generatedFiles.push(absoluteOutput);
        }
        productResult.images.push(publicUrl);
      } catch (error) {
        report.totals.errorImages += 1;
        report.errors.push({ file: sourceFile, error: error.message });
      }
    }
    if (!productResult.images.length) throw new Error("Sản phẩm không có ảnh hợp lệ sau xử lý");
    if (mode === "import") {
      let category = categoryCache.get(spec.category);
      if (!category) {
        const categorySlug = slug(spec.category);
        category = await Category.findOne({ slug: categorySlug });
        if (!category) {
          category = await Category.create({ name: spec.category, slug: categorySlug, image: productResult.images[0] });
          report.database.insertedCategoryIds.push(String(category._id));
          report.totals.createdCategories += 1;
        }
        categoryCache.set(spec.category, category);
      }
      const sampleNotice = "Dữ liệu mẫu: giá, size và tồn kho có thể được điều chỉnh trong trang quản trị.";
      const product = await Product.create({
        name: spec.name, name_no_accents: removeAccents(spec.name).toLowerCase(), category_id: category._id, slug: productSlug,
        displayProduct: productResult.images,
        description: `${spec.name} có thiết kế ${spec.style.toLowerCase()}, tông ${spec.color.toLowerCase()}, phù hợp phối đồ hằng ngày. Đặc điểm nổi bật được mô tả theo hình ảnh nguồn; chất liệu và tính xác thực thương hiệu chưa được xác minh. ${sampleNotice}`,
        tags: [spec.category, spec.style, spec.color, "dữ liệu mẫu", "source:e-db"], style: spec.style,
        style_tags: [spec.color, spec.category], old_price: Math.ceil(spec.price * 1.18 / 1000) * 1000, new_price: spec.price,
        stock: sizesFor(spec).length * 7, weight: /túi|giày|bốt|vest/i.test(spec.style) ? 0.8 : 0.5,
        is_active: true, is_featured: false,
      });
      report.database.insertedProductIds.push(String(product._id));
      const variants = [];
      for (const [index, size] of sizesFor(spec).entries()) {
        variants.push(await ProductVariant.create({
          product_id: product._id, color: spec.color, color_code: colorHex(spec.color), color_key: slug(spec.color), size,
          stock: 7, image_url: productResult.images[0], sku: `${skuBase}-${String(index + 1).padStart(2, "0")}`,
          price: spec.price, position: index, is_active: true,
        }));
      }
      report.database.insertedVariantIds.push(...variants.map((variant) => String(variant._id)));
      productResult.status = "imported";
      productResult.productId = String(product._id);
      report.totals.importedProducts += 1;
    }
  } catch (error) {
    productResult.status = "error";
    productResult.error = error.message;
    report.errors.push({ product: spec.name, error: error.message });
    if (mode === "import" && productResult.productId) {
      await ProductVariant.deleteMany({ product_id: productResult.productId }).catch(() => {});
      await Product.deleteOne({ _id: productResult.productId }).catch(() => {});
    }
  }
  report.products.push(productResult);
}

report.finishedAt = new Date().toISOString();
const reportFile = path.join(reportDir, `product-import-${runId}.json`);
report.generatedFiles.push(reportFile);
await fs.writeFile(reportFile, JSON.stringify(report, null, 2));
if (mode === "import") await mongoose.disconnect();
console.log(JSON.stringify({ reportFile, totals: report.totals, errors: report.errors.length }, null, 2));
if (report.errors.length) process.exitCode = 2;
