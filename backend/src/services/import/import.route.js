import express from "express";
import multer from "multer";
import { authenticate, authorize } from "../../middlewares/rbac.middleware.js";
import { uploadLimiter } from "../../middlewares/rateLimiter.middleware.js";
import { AppError } from "../../common/exceptions/AppError.js";
import Category from "../../modules/categories/category.model.js";
import SizeChart from "../../modules/sizeCharts/sizeChart.model.js";
import {
  createAsyncImportJob,
  generateErrorReportXlsx,
  generateTemplateWorkbookBuffer,
  getImportDefinition,
  getImportJobStatus,
  getPreviewSession,
  runFrameworkImport,
} from "./importFramework.service.js";
import { MAX_IMPORT_FILE_BYTES } from "./importSecurity.js";
import "./definitions/sizeChartImport.definition.js";
import "./definitions/productImport.definition.js";
import "./definitions/stockReceiptImport.definition.js";

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMPORT_FILE_BYTES * 5, // up to 50MB for optional ZIP; .xlsx is strictly checked at 10MB in framework
    files: 2,
  },
});

const requireFeatureDef = (req, _res, next) => {
  const def = getImportDefinition(req.params.feature);
  if (!def) return next(new AppError("Chức năng import không tồn tại", 404));
  req.importDef = def;
  return next();
};

const requireDefPermission = (req, res, next) => {
  const perm = req.importDef?.permission || "product:create";
  return authorize(perm)(req, res, next);
};

router.get(
  "/:feature/template",
  authenticate,
  requireFeatureDef,
  requireDefPermission,
  async (req, res, next) => {
    try {
      let referenceData = null;
      if (req.importDef.key === "products") {
        const [cats, charts] = await Promise.all([
          Category.find().select("slug name").lean(),
          SizeChart.find().select("code name").lean(),
        ]);
        referenceData = {
          danh_muc_slug: cats.map((c) => c.slug || c.name),
          ma_bang_size: charts.map((sc) => sc.code),
          gioi_tinh: ["Nam", "Nữ", "Unisex"],
          trang_thai: ["Bật", "Tắt"],
        };
      }
      const buffer = await generateTemplateWorkbookBuffer(req.importDef, { referenceData });
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="mau-${req.importDef.key}.xlsx"`);
      return res.send(Buffer.from(buffer));
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  "/:feature",
  authenticate,
  uploadLimiter,
  requireFeatureDef,
  requireDefPermission,
  upload.fields([
    { name: "file", maxCount: 1 },
    { name: "imagesZip", maxCount: 1 },
  ]),
  async (req, res, next) => {
    try {
      const xlsxFile = req.files?.file?.[0];
      const zipFile = req.files?.imagesZip?.[0] || null;
      if (!xlsxFile) {
        throw new AppError("Vui lòng chọn tệp Excel (.xlsx)", 400);
      }

      const dryRun = String(req.query.dryRun ?? req.body?.dryRun ?? "true").toLowerCase() !== "false";
      const updateExisting = String(req.query.updateExisting ?? req.body?.updateExisting ?? "true").toLowerCase() !== "false";
      const skipErrors = String(req.query.skipErrors ?? req.body?.skipErrors ?? "false").toLowerCase() === "true";
      const fullSync = String(req.query.fullSync ?? req.body?.fullSync ?? "false").toLowerCase() === "true";
      const confirmAbnormalPrices = String(req.query.confirmAbnormalPrices ?? req.body?.confirmAbnormalPrices ?? "false").toLowerCase() === "true";
      const confirmImmediately = String(req.query.confirmImmediately ?? req.body?.confirmImmediately ?? "false").toLowerCase() === "true";
      const runAsync = String(req.query.async ?? req.body?.async ?? "false").toLowerCase() === "true";

      if (runAsync && !dryRun) {
        const jobId = createAsyncImportJob((onProgress) =>
          runFrameworkImport({
            def: req.importDef,
            fileBuffer: xlsxFile.buffer,
            fileName: xlsxFile.originalname,
            zipBuffer: zipFile?.buffer || null,
            dryRun: false,
            updateExisting,
            skipErrors,
            fullSync,
            confirmAbnormalPrices,
            confirmImmediately,
            user: req.user,
            onProgress,
          })
        );
        return res.status(202).json({ success: true, data: { jobId, status: "running" } });
      }

      const result = await runFrameworkImport({
        def: req.importDef,
        fileBuffer: xlsxFile.buffer,
        fileName: xlsxFile.originalname,
        zipBuffer: zipFile?.buffer || null,
        dryRun,
        updateExisting,
        skipErrors,
        fullSync,
        confirmAbnormalPrices,
        confirmImmediately,
        user: req.user,
      });

      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  "/:feature/confirm/:previewId",
  authenticate,
  uploadLimiter,
  requireFeatureDef,
  requireDefPermission,
  async (req, res, next) => {
    try {
      const session = getPreviewSession(req.params.previewId);
      if (!session || session.featureKey !== req.importDef.key) {
        throw new AppError("Phiên kiểm tra (preview) không tồn tại hoặc đã hết hạn", 404);
      }
      const updateExisting = String(req.body?.updateExisting ?? "true").toLowerCase() !== "false";
      const skipErrors = String(req.body?.skipErrors ?? "false").toLowerCase() === "true";
      const fullSync = String(req.body?.fullSync ?? "false").toLowerCase() === "true";
      const confirmAbnormalPrices = String(req.body?.confirmAbnormalPrices ?? "false").toLowerCase() === "true";
      const confirmImmediately = String(req.body?.confirmImmediately ?? "false").toLowerCase() === "true";
      const runAsync = String(req.body?.async ?? "false").toLowerCase() === "true";

      if (runAsync) {
        const jobId = createAsyncImportJob((onProgress) =>
          runFrameworkImport({
            def: req.importDef,
            fileBuffer: session.fileBuffer,
            fileName: session.fileName,
            zipBuffer: session.zipBuffer || null,
            dryRun: false,
            updateExisting,
            skipErrors,
            fullSync,
            confirmAbnormalPrices,
            confirmImmediately,
            user: req.user,
            onProgress,
          })
        );
        return res.status(202).json({ success: true, data: { jobId, status: "running" } });
      }

      const result = await runFrameworkImport({
        def: req.importDef,
        fileBuffer: session.fileBuffer,
        fileName: session.fileName,
        zipBuffer: session.zipBuffer || null,
        dryRun: false,
        updateExisting,
        skipErrors,
        fullSync,
        confirmAbnormalPrices,
        confirmImmediately,
        user: req.user,
      });
      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
);

router.get("/jobs/:jobId", authenticate, (req, res, next) => {
  const job = getImportJobStatus(req.params.jobId);
  if (!job) return next(new AppError("Không tìm thấy tiến trình import", 404));
  return res.status(200).json({ success: true, data: job });
});

router.get("/error-report/:previewId", authenticate, async (req, res, next) => {
  try {
    const buffer = await generateErrorReportXlsx(req.params.previewId);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", 'attachment; filename="bao-cao-loi-import.xlsx"');
    return res.send(Buffer.from(buffer));
  } catch (error) {
    next(error);
  }
});

export default router;
