import fs from "node:fs/promises";
import path from "node:path";
import sharp from "../backend/node_modules/sharp/lib/index.js";

const sourceDir = process.argv[2] || "E:\\DB";
const outputDir = process.argv[3] || path.resolve("tmp", "product-contact-sheets");
const supported = new Set([".jpg", ".jpeg", ".png", ".webp"]);

const walk = async (dir) => {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const absolute = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(absolute) : [absolute];
  }));
  return nested.flat();
};

const productKey = (filename) => path.parse(filename).name
  .replace(/[\s_-]*\d+$/u, "")
  .replace(/[\s_-]+/gu, " ")
  .trim();

const files = (await walk(sourceDir))
  .filter((file) => supported.has(path.extname(file).toLowerCase()))
  .sort((a, b) => a.localeCompare(b, "vi", { numeric: true }));
const firstByProduct = [...files.reduce((map, file) => {
  const key = productKey(path.basename(file)).toLocaleLowerCase("vi");
  if (!map.has(key)) map.set(key, file);
  return map;
}, new Map()).values()];

await fs.mkdir(outputDir, { recursive: true });
const cellWidth = 320;
const cellHeight = 390;
const columns = 4;
const perSheet = 16;

for (let offset = 0; offset < firstByProduct.length; offset += perSheet) {
  const page = firstByProduct.slice(offset, offset + perSheet);
  const rows = Math.ceil(page.length / columns);
  const composites = [];
  for (let index = 0; index < page.length; index += 1) {
    const file = page[index];
    const left = (index % columns) * cellWidth;
    const top = Math.floor(index / columns) * cellHeight;
    const image = await sharp(file).rotate().resize(290, 310, { fit: "contain", background: "#f5f2ec" }).webp().toBuffer();
    const label = `${offset + index + 1}. ${productKey(path.basename(file))}`.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    const svg = Buffer.from(`<svg width="300" height="62" xmlns="http://www.w3.org/2000/svg"><rect width="300" height="62" fill="#ffffff"/><text x="8" y="23" font-family="Arial" font-size="15" fill="#111">${label}</text><text x="8" y="46" font-family="Arial" font-size="12" fill="#555">${path.extname(file)} · ${path.basename(file)}</text></svg>`);
    composites.push({ input: image, left: left + 15, top: top + 10 });
    composites.push({ input: svg, left: left + 10, top: top + 320 });
  }
  const out = path.join(outputDir, `products-${String(offset / perSheet + 1).padStart(2, "0")}.jpg`);
  await sharp({ create: { width: columns * cellWidth, height: rows * cellHeight, channels: 3, background: "#dedbd4" } })
    .composite(composites)
    .jpeg({ quality: 88 })
    .toFile(out);
  console.log(out);
}

console.log(JSON.stringify({ imageCount: files.length, productCount: firstByProduct.length }));
