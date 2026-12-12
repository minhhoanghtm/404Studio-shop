import { v2 as cloudinary } from "cloudinary";

let configuredSignature = null;

export function getCloudinaryConfig(env = process.env) {
  if (String(env.APP_ENV || "").trim().toLowerCase() === "qa" && env.QA_ALLOW_CLOUDINARY !== "true") {
    return {
      cloudName: "",
      apiKey: "",
      apiSecret: "",
      configured: false,
    };
  }
  const cloudName = String(env.CLOUDINARY_CLOUD_NAME || "").trim();
  const apiKey = String(env.CLOUDINARY_API_KEY || "").trim();
  const apiSecret = String(env.CLOUDINARY_API_SECRET || "").trim();
  return {
    cloudName,
    apiKey,
    apiSecret,
    configured: Boolean(cloudName && apiKey && apiSecret),
  };
}

export function isCloudinaryConfigured(env = process.env) {
  return getCloudinaryConfig(env).configured;
}

export function getCloudinaryClient(env = process.env) {
  const { cloudName, apiKey, apiSecret, configured } = getCloudinaryConfig(env);
  if (!configured) {
    return null;
  }

  const signature = `${cloudName}:${apiKey}:${apiSecret.length}`;
  if (configuredSignature !== signature) {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
    configuredSignature = signature;
  }

  return cloudinary;
}

export function assertCloudinaryConfigured(env = process.env) {
  const client = getCloudinaryClient(env);
  if (!client) {
    const err = new Error(
      "Cloudinary chưa được cấu hình. Vui lòng thiết lập CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY và CLOUDINARY_API_SECRET trong biến môi trường backend."
    );
    err.code = "CLOUDINARY_NOT_CONFIGURED";
    err.statusCode = 503;
    throw err;
  }
  return client;
}

export async function checkCloudinaryHealth(env = process.env) {
  const cfg = getCloudinaryConfig(env);
  if (!cfg.configured) {
    return {
      configured: false,
      status: "not_configured",
      message: "Missing CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, or CLOUDINARY_API_SECRET",
    };
  }
  try {
    const client = getCloudinaryClient(env);
    const ping = await client.api.ping();
    return {
      configured: true,
      status: ping?.status === "ok" ? "connected" : "degraded",
      cloudName: cfg.cloudName,
    };
  } catch (error) {
    return {
      configured: true,
      status: "error",
      cloudName: cfg.cloudName,
      message: error?.message || "Cloudinary ping failed",
    };
  }
}

export default cloudinary;
