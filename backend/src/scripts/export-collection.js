import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "../configs/env.bootstrap.js";
import mongoose from "mongoose";
import { getMongoConnectionConfig } from "../configs/network.config.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_BACKUPS_DIR = path.resolve(__dirname, "../../../backups");

async function main() {
  const collectionName = process.argv[2] || "product_variants";
  const { uri } = getMongoConnectionConfig(process.env, { required: true });
  const maskedUri = uri.replace(/\/\/[^@]+@/, "//***:***@");

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  const db = mongoose.connection.db;

  console.log("Môi trường DB (chỉ đọc):", JSON.stringify({
    database: mongoose.connection.name,
    host: mongoose.connection.host,
    collection: collectionName,
    uri: maskedUri,
  }));

  fs.mkdirSync(ROOT_BACKUPS_DIR, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const outPath = path.join(ROOT_BACKUPS_DIR, `${collectionName}-${ts}.ndjson`);

  const writeStream = fs.createWriteStream(outPath, { encoding: "utf8" });
  const cursor = db.collection(collectionName).find({}).batchSize(200);
  let count = 0;

  for await (const doc of cursor) {
    writeStream.write(`${JSON.stringify(doc)}\n`);
    count += 1;
  }

  await new Promise((resolve, reject) => {
    writeStream.on("finish", resolve);
    writeStream.on("error", reject);
    writeStream.end();
  });

  const stats = fs.statSync(outPath);
  console.log(
    JSON.stringify({
      exportedDocuments: count,
      outputFile: outPath,
      sizeBytes: stats.size,
      sizeKB: Number((stats.size / 1024).toFixed(2)),
    })
  );

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Export collection error:", err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
