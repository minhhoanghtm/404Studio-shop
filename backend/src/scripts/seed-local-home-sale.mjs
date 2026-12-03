import mongoose from "mongoose";
import Campaign from "../modules/campaigns/campaign.model.js";
import CampaignProduct from "../modules/campaigns/campaignProduct.model.js";
import { Product } from "../modules/products/product.model.js";

const { LOCAL_DEV_MONGO_URI: uri, STOREFRONT_URL } = process.env;
const slug = "atelier-flash-sale-local";

if (!uri || !/^mongodb:\/\/(localhost|127\.0\.0\.1):\d+\/[\w-]+(?:\?.*)?$/.test(uri)) {
  throw new Error("LOCAL_DEV_MONGO_URI must identify a loopback MongoDB and an explicit database.");
}
if (!STOREFRONT_URL) {
  throw new Error("STOREFRONT_URL env is required.");
}

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  const api = await fetch(`${STOREFRONT_URL.replace(/\/$/, "")}/api/products/catalog?limit=4`);
  const { data } = await api.json();
  const ids = data?.products?.map((product) => product._id) ?? [];
  if (!ids.length || await Product.countDocuments({ _id: { $in: ids } }) !== ids.length) {
    throw new Error("The database does not match the catalog served by the local storefront.");
  }

  const products = await Product.find({ is_active: true, stock: { $gt: 0 }, new_price: { $gte: 100 } })
    .sort({ createdAt: -1, _id: -1 }).limit(4).lean();
  if (!products.length) throw new Error("No in-stock product is eligible.");

  const now = new Date();
  const previous = await Campaign.findOne({ slug, status: "active", isDeleted: false, endAt: { $gt: now } });
  if (previous) {
    console.log("The local sale is already active.");
  } else {
    const campaign = new Campaign({ slug });
    campaign.set({
      name: "Ưu đãi giới hạn Atelier",
      description: "Giảm 15% cho các thiết kế tuyển chọn trong 24 giờ.",
      type: "flash_sale",
      status: "draft",
      isDeleted: false,
      startAt: now,
      endAt: new Date(now.getTime() + 86_400_000),
      applicableProducts: products.map((product) => product._id),
    });
    await campaign.save();
    for (const product of products) {
      await CampaignProduct.updateOne(
        { campaign_id: campaign._id, product_id: product._id, variant_id: null },
        { $set: { sale_price: Math.floor(product.new_price * 0.85), quota: null, sold: 0 } },
        { upsert: true, runValidators: true },
      );
    }
    campaign.status = "active";
    await campaign.save();
    console.log(`Activated ${slug} with ${products.length} products until ${campaign.endAt.toISOString()}.`);
  }
} finally {
  await mongoose.disconnect();
}
