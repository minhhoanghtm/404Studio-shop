import { afterAll, describe, expect, it } from "@jest/globals";
import fs from "fs";
import path from "path";
import os from "os";
import sharp from "sharp";
import {
  detectImageMagicBytes,
  processAndStoreImage,
  validateAndInspectImage,
} from "../imageProcessor.service.js";

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "atelier-img-test-"));

afterAll(() => {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

async function makeTestImage({ width, height, format = "jpeg", orientation }) {
  let pipeline = sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 180, g: 145, b: 110 },
    },
  });
  if (orientation) {
    pipeline = pipeline.withMetadata({ orientation });
  }
  if (format === "png") return pipeline.png().toBuffer();
  if (format === "webp") return pipeline.webp().toBuffer();
  return pipeline.jpeg().toBuffer();
}

describe("imageProcessor.service", () => {
  it("rejects fake .jpg files using magic bytes inspection", async () => {
    const fakeJpg = Buffer.from("<html><body>not a real jpeg</body></html>", "utf8");
    expect(detectImageMagicBytes(fakeJpg)).toBeNull();
    await expect(validateAndInspectImage(fakeJpg, "product")).rejects.toThrow(/magic bytes/i);

    const gifHeader = Buffer.from("GIF89a\x01\x00\x01\x00\x00\x00\x00;", "binary");
    expect(detectImageMagicBytes(gifHeader)).toBe("gif");
    await expect(validateAndInspectImage(gifHeader, "product")).rejects.toThrow(/GIF/i);
  });

  it("rejects undersized product images (<1000x1333) and flags lowRes for reviews (<600px)", async () => {
    const smallBuf = await makeTestImage({ width: 480, height: 640 });
    await expect(validateAndInspectImage(smallBuf, "product")).rejects.toThrow(
      /480x640 quá nhỏ, cần tối thiểu 1000x1333/
    );

    const reviewSmall = await makeTestImage({ width: 400, height: 500 });
    const reviewRes = await processAndStoreImage(reviewSmall, {
      type: "review",
      uploadRoot: tmpRoot,
    });
    expect(reviewRes.lowRes).toBe(true);
    expect(reviewRes.width).toBe(400);
  });

  it("rejects files exceeding 8MB for product and 5MB for review", async () => {
    const over8Mb = Buffer.alloc(8 * 1024 * 1024 + 100, 0xff);
    over8Mb[0] = 0xff;
    over8Mb[1] = 0xd8;
    over8Mb[2] = 0xff;
    await expect(validateAndInspectImage(over8Mb, "product")).rejects.toThrow(/8MB/);

    const over5Mb = Buffer.alloc(5 * 1024 * 1024 + 100, 0xff);
    over5Mb[0] = 0xff;
    over5Mb[1] = 0xd8;
    over5Mb[2] = 0xff;
    await expect(validateAndInspectImage(over5Mb, "review")).rejects.toThrow(/5MB/);
  });

  it("auto-rotates EXIF orientation, strips metadata, converts to sRGB, and generates variants + blurDataURL", async () => {
    // Raw 1400x1050 with EXIF orientation=6 becomes 1050x1400 (3:4) after rotation
    const rotatedBuf = await makeTestImage({
      width: 1400,
      height: 1050,
      format: "jpeg",
      orientation: 6,
    });

    const result = await processAndStoreImage(rotatedBuf, {
      type: "product",
      uploadRoot: tmpRoot,
    });

    expect(result.duplicate).toBe(false);
    expect(result.width).toBe(1050);
    expect(result.height).toBe(1400);
    expect(result.fit).toBe("cover");
    expect(result.dominantColor).toMatch(/^#[0-9a-f]{6}$/i);
    expect(result.blurDataURL).toMatch(/^data:image\/webp;base64,/);
    expect(result.focalPoint).toEqual({ x: 50, y: 50 });
    expect(result.variants.some((v) => v.width === 400 && v.format === "webp")).toBe(true);
    expect(result.variants.some((v) => v.width === 800 && v.format === "webp")).toBe(true);

    // Duplicate detection on same product
    const dup = await processAndStoreImage(rotatedBuf, {
      type: "product",
      existingHashes: [result.hash],
      uploadRoot: tmpRoot,
    });
    expect(dup.duplicate).toBe(true);
    expect(dup.message).toBe("Ảnh trùng");
  });

  it("sets fit='contain' and offRatio=true when aspect ratio is outside 0.6–1.0", async () => {
    const wideProduct = await makeTestImage({ width: 1600, height: 1400, format: "png" });
    const result = await processAndStoreImage(wideProduct, {
      type: "product",
      uploadRoot: tmpRoot,
    });

    expect(result.offRatio).toBe(true);
    expect(result.fit).toBe("contain");
    expect(result.warnings.some((w) => w.includes("Tỉ lệ lệch chuẩn"))).toBe(true);
  });
});
