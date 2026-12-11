import fs from "node:fs";
import path from "node:path";

const dir = "frontend/dist/assets";
const files = fs.readdirSync(dir).map((f) => ({
  name: f,
  kb: Number((fs.statSync(path.join(dir, f)).size / 1024).toFixed(1)),
}));
files.sort((a, b) => b.kb - a.kb);
console.log("Top 15 largest chunks in frontend/dist/assets:");
for (const f of files.slice(0, 15)) {
  console.log(`  ${String(f.kb).padStart(7)} kB | ${f.name}`);
}
const totalKb = files.reduce((s, f) => s + f.kb, 0).toFixed(1);
console.log(`Total dist/assets: ${totalKb} kB across ${files.length} files`);
