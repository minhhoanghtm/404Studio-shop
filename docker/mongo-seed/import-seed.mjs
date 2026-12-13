import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { EJSON } from "bson";
import mongoose from "mongoose";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function insertInChunks(collection, docs, chunkSize = 2500) {
  for (let i = 0; i < docs.length; i += chunkSize) {
    await collection.insertMany(docs.slice(i, i + chunkSize), { ordered: false });
  }
}

async function main() {
  const uri =
    process.env.MONGO_CONNECTIONSTRING ||
    `mongodb://${process.env.MONGO_HOST || "mongo"}:${process.env.MONGO_PORT || 27017}/${process.env.MONGO_DATABASE || "webfashion_dev"}`;

  console.log("[mongo-seed] Connecting to MongoDB...");
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  const db = mongoose.connection.db;

  const existingProducts = await db.collection("products").countDocuments();
  const force = process.env.FORCE_RESEED === "true";

  if (existingProducts > 0 && !force) {
    console.log(`[mongo-seed] Database '${db.databaseName}' already has ${existingProducts} products. Skipping seed.`);
    await mongoose.disconnect();
    return;
  }

  const gzPath = path.join(__dirname, "seed-data.ejson.gz");
  console.log(`[mongo-seed] Loading ${gzPath} into '${db.databaseName}'...`);
  const gzBuf = fs.readFileSync(gzPath);
  const rawJson = zlib.gunzipSync(gzBuf).toString("utf8");
  const dump = EJSON.parse(rawJson);

  for (const [colName, docs] of Object.entries(dump)) {
    if (!Array.isArray(docs) || docs.length === 0) continue;
    if (force) {
      await db.collection(colName).deleteMany({});
    } else {
      const count = await db.collection(colName).countDocuments();
      if (count > 0) {
        console.log(`[mongo-seed] Skipping '${colName}' (${count} existing docs).`);
        continue;
      }
    }
    await insertInChunks(db.collection(colName), docs, 2500);
    console.log(`[mongo-seed] Seeded '${colName}': ${docs.length} documents.`);
  }

  console.log("[mongo-seed] Completed successfully.");
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error("[mongo-seed] Failed:", err);
  process.exit(1);
});
