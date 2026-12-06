import "../configs/env.bootstrap.js";
import mongoose from "mongoose";
import { getMongoConnectionConfig } from "../configs/network.config.js";
import { assertLocalMongoUri } from "../modules/inventory/inventory.constants.js";
import { Product, ProductVariant, recomputeProductAggregates } from "../modules/products/product.model.js";
import Category from "../modules/categories/category.model.js";
import Supplier from "../modules/inventory/supplier.model.js";
import StockReceipt from "../modules/inventory/stockReceipt.model.js";
import StockReceiptItem from "../modules/inventory/stockReceiptItem.model.js";
import StockMovement from "../modules/inventory/stockMovement.model.js";

const DEMO_PRODUCTS = [
  { code: "DEMO-01", name: "Áo Sơ Mi Lụa Dài Tay", color: "Trắng Ngà", sizes: ["S", "M", "L"], price: 1850000, stock: 12, cost: 650000 },
  { code: "DEMO-02", name: "Áo Blazer Dạ Tuyết", color: "Đen", sizes: ["S", "M"], price: 3200000, stock: 6, cost: 1200000 },
  { code: "DEMO-03", name: "Quần Âu Xếp Ly Cashmere", color: "Be", sizes: ["M", "L"], price: 2100000, stock: 8, cost: 800000 },
  { code: "DEMO-04", name: "Đầm Lụa Cắt Xéo", color: "Đỏ Rượu", sizes: ["S", "M"], price: 2900000, stock: 4, cost: 1100000 },
  { code: "DEMO-05", name: "Chân Váy Chữ A Len", color: "Xám Tro", sizes: ["S", "M"], price: 1450000, stock: 10, cost: 520000 },
  { code: "DEMO-06", name: "Áo Khoác Trench Coat", color: "Nâu Đất", sizes: ["M", "L"], price: 4500000, stock: 3, cost: 1800000 },
  { code: "DEMO-07", name: "Áo Len Cổ Lọ Mỏng", color: "Kem", sizes: ["S", "M", "L"], price: 1250000, stock: 15, cost: 450000 },
  { code: "DEMO-08", name: "Quần Jeans Ống Đứng", color: "Xanh Navy", sizes: ["28", "30", "32"], price: 1650000, stock: 9, cost: 600000 },
  { code: "DEMO-09", name: "Khăn Lụa Vuông Họa Tiết", color: "Vàng", sizes: ["FREE"], price: 790000, stock: 20, cost: 250000 },
  { code: "DEMO-10", name: "Áo Gilelen Cổ Điển", color: "Xanh Rêu", sizes: ["S", "M"], price: 1350000, stock: 0, cost: 480000 },
];

async function main() {
  const isCleanup = process.argv.includes("--cleanup");
  const { uri } = getMongoConnectionConfig(process.env, { required: true });
  assertLocalMongoUri(uri);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });

  console.log("Local DB:", JSON.stringify({ database: mongoose.connection.name, host: mongoose.connection.host }));

  if (isCleanup) {
    const demoProds = await Product.find({ isDemo: true }).select("_id").lean();
    const prodIds = demoProds.map((p) => p._id);
    await Promise.all([
      StockMovement.deleteMany({ isDemo: true }),
      StockReceiptItem.deleteMany({ isDemo: true }),
      StockReceipt.deleteMany({ isDemo: true }),
      Supplier.deleteMany({ isDemo: true }),
      ProductVariant.deleteMany({ product_id: { $in: prodIds } }),
      Product.deleteMany({ isDemo: true }),
    ]);
    console.log(`Đã xóa toàn bộ dữ liệu isDemo (${prodIds.length} sản phẩm).`);
    await mongoose.disconnect();
    return;
  }

  let cat = await Category.findOne({ slug: "demo-inventory" });
  if (!cat) {
    cat = await Category.create({ name: "Demo Inventory", slug: "demo-inventory", image: "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?w=800" });
  }

  let sup = await Supplier.findOne({ code: "NCC-DEMO-01" });
  if (!sup) {
    sup = await Supplier.create({
      code: "NCC-DEMO-01",
      name: "Xưởng May Demo Atelier",
      phone: "0900000001",
      isDemo: true,
    });
  }

  const createdSkus = [];
  for (const item of DEMO_PRODUCTS) {
    const slug = `demo-${item.code.toLowerCase()}`;
    let prod = await Product.findOne({ slug });
    if (!prod) {
      prod = await Product.create({
        code: item.code,
        name: item.name,
        slug,
        category_id: cat._id,
        old_price: Math.round(item.price * 1.2),
        new_price: item.price,
        isDemo: true,
        is_active: true,
        status: "active",
      });
    }

    const sizes = item.sizes.map((sz) => {
      const sku = `${item.code}-${sz}`;
      createdSkus.push({ sku, productName: item.name, size: sz, stock: item.stock, costPrice: item.cost });
      return { size: sz, stock: item.stock, costPrice: item.cost, sku, is_active: true };
    });

    let variant = await ProductVariant.findOne({ product_id: prod._id, color: item.color });
    if (!variant) {
      variant = await ProductVariant.create({
        product_id: prod._id,
        color: item.color,
        colorName: item.color,
        image_url: "https://images.unsplash.com/photo-1591047139829-d91aecb6caea?w=800",
        sizes,
        isDefault: true,
      });
    }
    await recomputeProductAggregates(prod._id);
  }

  console.log(`Đã seed ${DEMO_PRODUCTS.length} sản phẩm isDemo (${createdSkus.length} SKU).`);
  console.table(createdSkus.slice(0, 10));
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Seed local inventory demo error:", err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
