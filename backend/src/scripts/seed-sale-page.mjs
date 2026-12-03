import mongoose from "mongoose";
import Campaign from "../modules/campaigns/campaign.model.js";
import CampaignProduct from "../modules/campaigns/campaignProduct.model.js";
import { Product } from "../modules/products/product.model.js";
import saleService from "../modules/sales/sale.service.js";

const uri = process.env.LOCAL_DEV_MONGO_URI;
if (process.env.NODE_ENV !== "development" ||
    !/^mongodb:\/\/(localhost|127\.0\.0\.1):\d+\/[\w-]*(dev|test|qa)[\w-]*(?:\?.*)?$/i.test(uri || "")) {
  throw new Error("Require NODE_ENV=development and a loopback dev/test/QA database.");
}

const prefix = "atelier-sale-page-fixture-";
const seedRows = [
  { key: "three-days", name: "Sale cuối mùa", offset: 0, duration: 3 * 86400_000, first: 0, count: 35 },
  { key: "two-minutes", name: "Ưu đãi 2 phút", offset: 0, duration: 120_000, first: 35, count: 2 },
  { key: "upcoming", name: "Sale sắp ra mắt", offset: 86400_000, duration: 86400_000, first: 37, count: 2 },
];
try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  if (process.argv.includes("--remove")) {
    const ids = (await Campaign.find({ slug: { $in: seedRows.map((row) => prefix + row.key) } }).select("_id").lean()).map((row) => row._id);
    await CampaignProduct.deleteMany({ campaign_id: { $in: ids } });
    await Campaign.deleteMany({ _id: { $in: ids } });
    console.log(`Removed ${ids.length} local sale fixtures.`);
  } else {
    const products = await Product.find({ is_active: true, new_price: { $gt: 100 }, stock: { $gt: 0 } })
      .sort({ _id: 1 }).limit(39).lean();
    if (products.length !== 39) throw new Error("Seed the development catalog with at least 39 in-stock products first.");
    const now = Date.now();
    for (const row of seedRows) {
      const startAt = new Date(now + row.offset);
      const campaign = await Campaign.findOneAndUpdate({ slug: prefix + row.key }, {
        $set: { name: row.name, type: "flash_sale", status: "draft", startAt,
          endAt: new Date(startAt.getTime() + row.duration), isDeleted: false },
      }, { upsert: true, new: true, runValidators: true });
      const selected = products.slice(row.first, row.first + row.count);
      await CampaignProduct.bulkWrite(selected.map((product, index) => ({
        updateOne: {
          filter: { campaign_id: campaign._id, product_id: product._id, variant_id: null },
          update: { $set: { sale_price: Math.floor(product.new_price * [0.85, 0.75, 0.65][index % 3]), quota: 8 + index },
            $setOnInsert: { sold: 0 } },
          upsert: true,
        },
      })));
      await CampaignProduct.deleteMany({ campaign_id: campaign._id, product_id: { $nin: selected.map((item) => item._id) } });
      await Campaign.updateOne({ _id: campaign._id }, { status: row.offset ? "scheduled" : "active" });
    }
    console.log("Created or refreshed three development sale fixtures.");
  }
  await saleService.invalidateActiveSaleCache();
} finally {
  await mongoose.disconnect();
}
