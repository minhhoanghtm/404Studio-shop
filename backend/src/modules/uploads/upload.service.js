import path from "path";
import { processAndStoreImage } from "./imageProcessor.service.js";

class UploadService {
  getBaseUrl(req) {
    if (!req) return "";
    return `${req.protocol}://${req.get("host")}`;
  }

  getFileUrl(req, filename) {
    const baseUrl = this.getBaseUrl(req);
    return `${baseUrl}/uploads/${filename}`;
  }

  async processImage(buffer, options = {}) {
    return processAndStoreImage(buffer, {
      ...options,
      uploadRoot: path.resolve("uploads"),
    });
  }
}

export default new UploadService();
