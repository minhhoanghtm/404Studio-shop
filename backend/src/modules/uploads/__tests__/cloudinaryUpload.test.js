import { jest } from "@jest/globals";
import sharp from "sharp";
import {
  getCloudinaryConfig,
  isCloudinaryConfigured,
} from "../../../configs/cloudinary.config.js";
import {
  buildCloudinaryBlurUrl,
  buildCloudinaryResponsiveVariants,
  buildOptimizedCloudinaryUrl,
  detectVideoMagicBytes,
  resolveCloudinaryFolder,
} from "../cloudinary.service.js";
import MediaAsset, { isBase64MediaString } from "../mediaAsset.model.js";
import { uploadSingleImage, uploadVideoController } from "../upload.controller.js";
import uploadService from "../upload.service.js";
import Category from "../../categories/category.model.js";
import Banner from "../../banners/banner.model.js";
import User from "../../users/user.model.js";

describe("Cloudinary Media Integration & Guards", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("reads Cloudinary credentials from environment without hardcoding", () => {
    const emptyCfg = getCloudinaryConfig({});
    expect(emptyCfg.configured).toBe(false);
    expect(isCloudinaryConfigured({})).toBe(false);

    const validCfg = getCloudinaryConfig({
      CLOUDINARY_CLOUD_NAME: "demo-cloud",
      CLOUDINARY_API_KEY: "123456",
      CLOUDINARY_API_SECRET: "secret-abc",
    });
    expect(validCfg.configured).toBe(true);
    expect(validCfg.cloudName).toBe("demo-cloud");
    expect(isCloudinaryConfigured({
      CLOUDINARY_CLOUD_NAME: "demo-cloud",
      CLOUDINARY_API_KEY: "123456",
      CLOUDINARY_API_SECRET: "secret-abc",
    })).toBe(true);
  });

  test("maps media groups to structured Cloudinary folders", () => {
    expect(resolveCloudinaryFolder("product")).toBe("404studio/products");
    expect(resolveCloudinaryFolder("category")).toBe("404studio/categories");
    expect(resolveCloudinaryFolder("banner")).toBe("404studio/banners");
    expect(resolveCloudinaryFolder("blog")).toBe("404studio/blog");
    expect(resolveCloudinaryFolder("avatar")).toBe("404studio/avatars");
    expect(resolveCloudinaryFolder("review")).toBe("404studio/reviews");
    expect(resolveCloudinaryFolder("ai")).toBe("404studio/ai/images");
    expect(resolveCloudinaryFolder("ai_video")).toBe("404studio/ai/videos");
    expect(resolveCloudinaryFolder("unknown")).toBe("404studio/media");
  });

  test("keeps staging uploads in the configured folder", () => {
    const staging = { APP_ENV: "staging", CLOUDINARY_FOLDER: "atelier-verite-staging" };
    expect(resolveCloudinaryFolder("product", staging)).toBe("atelier-verite-staging/products");
    expect(resolveCloudinaryFolder("ai_reference", staging)).toBe("atelier-verite-staging/ai/references");
    expect(() => resolveCloudinaryFolder("product", { APP_ENV: "staging" })).toThrow(/separate CLOUDINARY_FOLDER/);
    expect(() => resolveCloudinaryFolder("product", { APP_ENV: "staging", CLOUDINARY_FOLDER: "404studio" })).toThrow(/separate CLOUDINARY_FOLDER/);
  });

  test("builds f_auto,q_auto optimized URLs, responsive variants, and blur placeholder", () => {
    const raw = "https://res.cloudinary.com/demo/image/upload/v1700000000/404studio/products/dress.webp";
    const optimized = buildOptimizedCloudinaryUrl(raw);
    expect(optimized).toBe(
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/v1700000000/404studio/products/dress.webp"
    );

    const variants = buildCloudinaryResponsiveVariants(raw, 1200);
    expect(variants.map((v) => v.width)).toEqual([400, 800, 1200]);
    expect(variants[0].url).toContain("f_auto,q_auto,w_400,c_limit");

    const blur = buildCloudinaryBlurUrl(raw);
    expect(blur).toContain("e_blur:1000");
    expect(blur).not.toContain("data:image");
  });

  test("validates video magic bytes for MP4/MOV/WebM and rejects invalid buffers", () => {
    const mp4Buf = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    const webmBuf = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81]);
    const fakeBuf = Buffer.from("not a video file at all");

    expect(detectVideoMagicBytes(mp4Buf)).toBe("mp4");
    expect(detectVideoMagicBytes(webmBuf)).toBe("webm");
    expect(detectVideoMagicBytes(fakeBuf)).toBeNull();
  });

  test("rejects Base64 media strings in MongoDB schemas", () => {
    const b64 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    expect(isBase64MediaString(b64)).toBe(true);

    const mediaDoc = new MediaAsset({ secure_url: b64, mediaGroup: "product" });
    expect(mediaDoc.validateSync()?.errors?.secure_url).toBeDefined();

    const catDoc = new Category({ name: "Áo", image: b64, slug: "ao" });
    expect(catDoc.validateSync()?.errors?.image).toBeDefined();

    const bannerDoc = new Banner({ title: "Hero", imageUrl: b64, position: "home_hero" });
    expect(bannerDoc.validateSync()?.errors?.imageUrl).toBeDefined();

    const userDoc = new User({
      fullName: "Test User",
      email: "test@example.com",
      passWord: "hashedpassword",
      avatar_url: b64,
    });
    expect(userDoc.validateSync()?.errors?.avatar_url).toBeDefined();
  });

  test("enforces Admin/Staff RBAC for admin media types while allowing customer avatar/review uploads", async () => {
    const pngBuffer = await sharp({
      create: { width: 300, height: 300, channels: 3, background: { r: 20, g: 20, b: 20 } },
    })
      .png()
      .toBuffer();

    const makeRes = () => {
      const res = { statusCode: 200, body: null };
      res.status = (code) => {
        res.statusCode = code;
        return res;
      };
      res.json = (payload) => {
        res.body = payload;
        return res;
      };
      return res;
    };

    // Customer blocked from uploading product image
    const resForbidden = makeRes();
    await uploadSingleImage(
      {
        user: { userId: "u1", role: "customer" },
        body: { type: "product" },
        query: {},
        file: { buffer: pngBuffer, originalname: "p.png", mimetype: "image/png" },
        protocol: "http",
        get: () => "localhost:5000",
      },
      resForbidden
    );
    expect(resForbidden.statusCode).toBe(403);

    // Customer allowed to upload avatar
    jest.spyOn(uploadService, "processImage").mockResolvedValueOnce({
      duplicate: false,
      url: "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/404studio/avatars/u1.webp",
      secure_url: "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/404studio/avatars/u1.webp",
      public_id: "404studio/avatars/u1",
    });
    const resAllowed = makeRes();
    await uploadSingleImage(
      {
        user: { userId: "u1", role: "customer" },
        body: { type: "avatar" },
        query: {},
        file: { buffer: pngBuffer, originalname: "a.png", mimetype: "image/png" },
        protocol: "http",
        get: () => "localhost:5000",
      },
      resAllowed
    );
    expect(resAllowed.statusCode).toBe(200);
    expect(resAllowed.body.public_id).toBe("404studio/avatars/u1");

    // Customer blocked from uploading video
    const resVideoForbidden = makeRes();
    await uploadVideoController(
      {
        user: { userId: "u1", role: "customer" },
        body: { type: "video" },
        query: {},
        file: { buffer: Buffer.from("test"), originalname: "v.mp4", mimetype: "video/mp4" },
      },
      resVideoForbidden
    );
    expect(resVideoForbidden.statusCode).toBe(403);
  });
});
