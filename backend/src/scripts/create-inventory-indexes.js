import "../configs/env.bootstrap.js";
import mongoose from "mongoose";
import { getMongoConnectionConfig } from "../configs/network.config.js";
import { assertLocalMongoUri } from "../modules/inventory/inventory.constants.js";
import Supplier from "../modules/inventory/supplier.model.js";
import StockReceipt from "../modules/inventory/stockReceipt.model.js";
import StockReceiptItem from "../modules/inventory/stockReceiptItem.model.js";
import StockMovement from "../modules/inventory/stockMovement.model.js";
import StockMovementRetry from "../modules/inventory/stockMovementRetry.model.js";

async function main() {
  const { uri } = getMongoConnectionConfig(process.env, { required: true });
  if (process.env.ALLOW_REMOTE_INVENTORY_WRITES !== "true") {
    assertLocalMongoUri(uri);
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });

  console.log("DB:", JSON.stringify({ database: mongoose.connection.name, host: mongoose.connection.host }));

  await Promise.all([
    Supplier.createIndexes(),
    StockReceipt.createIndexes(),
    StockReceiptItem.createIndexes(),
    StockMovement.createIndexes(),
    StockMovementRetry.createIndexes(),
  ]);

  const summary = await Promise.all([
    Supplier.collection.indexes(),
    StockReceipt.collection.indexes(),
    StockReceiptItem.collection.indexes(),
    StockMovement.collection.indexes(),
  ]);

  console.log("Đã tạo index cho 4 collection kho:", JSON.stringify({
    suppliers: summary[0].map((i) => i.name),
    stockreceipts: summary[1].map((i) => i.name),
    stockreceiptitems: summary[2].map((i) => i.name),
    stockmovements: summary[3].map((i) => i.name),
  }, null, 2));

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Create inventory indexes error:", err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
