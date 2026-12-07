import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import sharp from "sharp";
import AdminVideoJob from "../models/adminVideoJob.model.js";
import { isCloudinaryConfigured } from "../../../configs/cloudinary.config.js";
import uploadService from "../../uploads/upload.service.js";

const VIDEO_DIR = path.resolve(process.cwd(), "uploads", "videos");
const UPLOADS_DIR = path.resolve(process.cwd(), "uploads");
const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const AUDIO_EXTENSIONS = new Set([".mp3", ".wav", ".m4a", ".aac", ".ogg"]);

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const cleanText = (value, maxLength) => String(value || "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, maxLength);
const escapeXml = (value) => cleanText(value, 500)
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&apos;");

export function validateVideoRequest(payload = {}) {
  const imageUrls = Array.isArray(payload.imageUrls)
    ? payload.imageUrls.map((item) => String(item || "").trim()).filter(Boolean)
    : [];
  if (!imageUrls.length || imageUrls.length > 12) {
    const error = new Error("Video cần từ 1 đến 12 ảnh nguồn.");
    error.code = "INVALID_VIDEO_IMAGES";
    throw error;
  }

  const width = clamp(Number(payload.width) || 1080, 720, 1920);
  const height = clamp(Number(payload.height) || 1350, 720, 1920);
  if (width * height > 2_600_000) {
    const error = new Error("Kích thước video vượt giới hạn an toàn.");
    error.code = "INVALID_VIDEO_SIZE";
    throw error;
  }
  const durationPerImage = clamp(Number(payload.durationPerImage) || 3, 1, 10);
  const fps = [24, 25, 30].includes(Number(payload.fps)) ? Number(payload.fps) : 30;
  const musicUrl = String(payload.musicUrl || "").trim();
  if (musicUrl && payload.musicLicenseConfirmed !== true) {
    const error = new Error("Cần xác nhận quyền sử dụng nhạc trước khi tạo video.");
    error.code = "MUSIC_LICENSE_CONFIRMATION_REQUIRED";
    throw error;
  }

  return {
    imageUrls,
    title: cleanText(payload.title, 160),
    subtitle: cleanText(payload.subtitle, 240),
    logoUrl: String(payload.logoUrl || "").trim(),
    musicUrl,
    musicLicenseConfirmed: Boolean(payload.musicLicenseConfirmed),
    durationPerImage,
    width,
    height,
    fps,
  };
}

export function resolveOwnedAssetPath(assetUrl, { allowedExtensions = IMAGE_EXTENSIONS } = {}) {
  if (!assetUrl) return null;
  let pathname = String(assetUrl).trim();
  if (/^https?:\/\//i.test(pathname)) {
    pathname = new URL(pathname).pathname;
  }
  pathname = decodeURIComponent(pathname).replace(/\\/g, "/");
  if (!pathname.startsWith("/uploads/")) {
    const error = new Error("Chỉ được dùng tài nguyên đã lưu trong thư viện uploads của 404Studio.");
    error.code = "UNTRUSTED_VIDEO_ASSET";
    throw error;
  }
  const relative = pathname.replace(/^\/uploads\//, "");
  const resolved = path.resolve(UPLOADS_DIR, relative);
  const uploadsPrefix = `${UPLOADS_DIR}${path.sep}`;
  if (!resolved.startsWith(uploadsPrefix) || !allowedExtensions.has(path.extname(resolved).toLowerCase())) {
    const error = new Error("Định dạng hoặc đường dẫn tài nguyên video không hợp lệ.");
    error.code = "INVALID_VIDEO_ASSET";
    throw error;
  }
  if (!fs.existsSync(resolved)) {
    const error = new Error("Không tìm thấy tài nguyên video trong thư viện uploads.");
    error.code = "VIDEO_ASSET_NOT_FOUND";
    throw error;
  }
  return resolved;
}

export function buildFfmpegArgs({ slidePaths, musicPath = null, durationPerImage, width, height, fps, outputPath }) {
  const args = ["-y"];
  for (const slidePath of slidePaths) {
    args.push("-loop", "1", "-t", String(durationPerImage), "-i", slidePath);
  }
  const totalDuration = slidePaths.length * durationPerImage;
  const audioInputIndex = slidePaths.length;
  if (musicPath) args.push("-stream_loop", "-1", "-i", musicPath);
  else args.push("-f", "lavfi", "-t", String(totalDuration), "-i", "anullsrc=r=44100:cl=stereo");

  const filters = slidePaths.map((_, index) =>
    `[${index}:v]fps=${fps},scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p[v${index}]`
  );
  filters.push(`${slidePaths.map((_, index) => `[v${index}]`).join("")}concat=n=${slidePaths.length}:v=1:a=0[vout]`);

  args.push(
    "-filter_complex", filters.join(";"),
    "-map", "[vout]",
    "-map", `${audioInputIndex}:a:0`,
    ...(musicPath ? ["-af", "volume=0.18"] : []),
    "-c:v", "libx264",
    "-preset", "medium",
    "-crf", "20",
    "-c:a", "aac",
    "-b:a", "160k",
    "-pix_fmt", "yuv420p",
    "-r", String(fps),
    "-t", String(totalDuration),
    "-shortest",
    "-movflags", "+faststart",
    "-progress", "pipe:1",
    "-nostats",
    outputPath
  );
  return args;
}

export class AdminVideoGenerationService {
  constructor({ model = AdminVideoJob, spawnProcess = spawn } = {}) {
    this.model = model;
    this.spawnProcess = spawnProcess;
  }

  async createJob({ adminId, payload }) {
    const requestParams = validateVideoRequest(payload);
    const jobId = `VID_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
    const job = new this.model({ jobId, adminId, requestParams, status: "QUEUED", progress: 0 });
    await job.save();
    return job;
  }

  async renderSlide({ imagePath, logoPath, title, subtitle, width, height, outputPath }) {
    const composites = [];
    if (logoPath) {
      const logo = await sharp(logoPath).resize({ width: Math.min(240, Math.round(width * 0.22)), withoutEnlargement: true }).png().toBuffer();
      composites.push({ input: logo, top: Math.round(height * 0.05), left: Math.round(width * 0.05) });
    }
    if (title || subtitle) {
      const titleSize = Math.round(width * 0.052);
      const subtitleSize = Math.round(width * 0.027);
      const overlay = Buffer.from(`
        <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
          <rect x="0" y="${Math.round(height * 0.67)}" width="${width}" height="${Math.round(height * 0.33)}" fill="rgba(0,0,0,0.62)"/>
          <text x="50%" y="${Math.round(height * 0.79)}" text-anchor="middle" fill="#ffffff" font-family="DejaVu Sans" font-size="${titleSize}" font-weight="700">${escapeXml(title)}</text>
          <text x="50%" y="${Math.round(height * 0.86)}" text-anchor="middle" fill="#f0e8d8" font-family="DejaVu Sans" font-size="${subtitleSize}" font-weight="400">${escapeXml(subtitle)}</text>
        </svg>`);
      composites.push({ input: overlay, top: 0, left: 0 });
    }
    await sharp(imagePath, { limitInputPixels: 40_000_000, failOn: "error" })
      .resize(width, height, { fit: "cover", position: "centre" })
      .composite(composites)
      .png()
      .toFile(outputPath);
  }

  runFfmpeg(args, { totalDuration, onProgress }) {
    return new Promise((resolve, reject) => {
      const child = this.spawnProcess(process.env.FFMPEG_PATH || "ffmpeg", args, { windowsHide: true });
      let stdoutBuffer = "";
      let stderr = "";
      child.stdout?.on("data", (chunk) => {
        stdoutBuffer += chunk.toString();
        const lines = stdoutBuffer.split(/\r?\n/);
        stdoutBuffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.startsWith("out_time_ms=")) continue;
          const microseconds = Number(line.split("=")[1]);
          if (Number.isFinite(microseconds)) {
            const progress = clamp(Math.round(20 + (microseconds / 1_000_000 / totalDuration) * 75), 20, 95);
            onProgress?.(progress);
          }
        }
      });
      child.stderr?.on("data", (chunk) => { stderr = `${stderr}${chunk.toString()}`.slice(-16_000); });
      child.on("error", (error) => reject(error));
      child.on("close", (code) => code === 0 ? resolve() : reject(new Error(`FFmpeg exited with code ${code}: ${stderr.slice(-500)}`)));
    });
  }

  async processJob(jobId, { onProgress } = {}) {
    const job = await this.model.findOne({ jobId });
    if (!job) throw new Error("VIDEO_JOB_NOT_FOUND");
    const params = validateVideoRequest(job.requestParams || {});
    const safeJobId = String(jobId).replace(/[^a-zA-Z0-9_-]/g, "");
    const workDir = path.join(VIDEO_DIR, `.work_${safeJobId}`);
    const outputName = `${safeJobId}.mp4`;
    const outputPath = path.join(VIDEO_DIR, outputName);
    const updateProgress = async (progress) => {
      const next = clamp(Number(progress) || 0, 0, 100);
      await this.model.updateOne({ jobId }, { $set: { progress: next } });
      await onProgress?.(next);
    };

    await fsp.mkdir(workDir, { recursive: true });
    await fsp.mkdir(VIDEO_DIR, { recursive: true });
    await this.model.updateOne({ jobId }, { $set: { status: "PROCESSING", progress: 5, startedAt: new Date(), errorCode: null, errorMessage: null } });
    try {
      const imagePaths = params.imageUrls.map((url) => resolveOwnedAssetPath(url));
      const logoPath = params.logoUrl ? resolveOwnedAssetPath(params.logoUrl) : null;
      const musicPath = params.musicUrl ? resolveOwnedAssetPath(params.musicUrl, { allowedExtensions: AUDIO_EXTENSIONS }) : null;
      const slidePaths = [];
      for (let index = 0; index < imagePaths.length; index += 1) {
        const slidePath = path.join(workDir, `slide_${String(index).padStart(2, "0")}.png`);
        await this.renderSlide({
          imagePath: imagePaths[index],
          logoPath,
          title: params.title,
          subtitle: params.subtitle,
          width: params.width,
          height: params.height,
          outputPath: slidePath,
        });
        slidePaths.push(slidePath);
        await updateProgress(Math.round(5 + ((index + 1) / imagePaths.length) * 15));
      }

      const totalDuration = params.durationPerImage * slidePaths.length;
      const args = buildFfmpegArgs({ ...params, slidePaths, musicPath, outputPath });
      await this.runFfmpeg(args, { totalDuration, onProgress: updateProgress });
      const stat = await fsp.stat(outputPath);

      let outputUrl = `/uploads/videos/${outputName}`;
      let storageKey = `uploads/videos/${outputName}`;
      let publicId = null;

      if (isCloudinaryConfigured()) {
        const videoBuffer = await fsp.readFile(outputPath);
        const cloudVideo = await uploadService.processVideo(videoBuffer, {
          type: "ai_video",
          uploadedBy: job.adminId || null,
          originalName: outputName,
          mimeType: "video/mp4",
        });
        outputUrl = cloudVideo.secure_url || cloudVideo.url;
        storageKey = cloudVideo.public_id || storageKey;
        publicId = cloudVideo.public_id || null;
        await fsp.unlink(outputPath).catch(() => {});
      }

      await this.model.updateOne({ jobId }, { $set: {
        status: "COMPLETED",
        progress: 100,
        outputUrl,
        storageKey,
        ...(publicId ? { public_id: publicId } : {}),
        mimeType: "video/mp4",
        byteSize: stat.size,
        durationSeconds: totalDuration,
        completedAt: new Date(),
      } });
      await onProgress?.(100);
      return { jobId, outputUrl, storageKey, public_id: publicId, byteSize: stat.size, durationSeconds: totalDuration };
    } catch (error) {
      const errorCode = error.code || (error.code === "ENOENT" ? "FFMPEG_NOT_INSTALLED" : "VIDEO_GENERATION_FAILED");
      const safeMessage = errorCode === "FFMPEG_NOT_INSTALLED"
        ? "FFmpeg chưa được cài đặt hoặc FFMPEG_PATH không hợp lệ."
        : error.code && String(error.code).startsWith("VIDEO_")
          ? error.message
          : "Không thể dựng video. Kiểm tra FFmpeg và tài nguyên đầu vào trong log máy chủ.";
      await this.model.updateOne({ jobId }, { $set: { status: "FAILED", errorCode, errorMessage: safeMessage, completedAt: new Date() } });
      const wrapped = new Error(safeMessage);
      wrapped.code = errorCode;
      throw wrapped;
    } finally {
      await fsp.rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}

const adminVideoGenerationService = new AdminVideoGenerationService();
export default adminVideoGenerationService;
