import express from "express";
import { authenticate, authorize } from "../../middlewares/rbac.middleware.js";
import { listSizeCharts, listAdminSizeCharts, getSizeChart, upsertSizeChart, deleteSizeChart } from "./sizeChart.controller.js";

const sizeChartRouter = express.Router();
sizeChartRouter.get("/", listSizeCharts);
sizeChartRouter.get("/:id", getSizeChart);

const adminSizeChartRouter = express.Router();
adminSizeChartRouter.get("/", authenticate, authorize("product:view"), listAdminSizeCharts);
adminSizeChartRouter.post("/", authenticate, authorize("product:create"), upsertSizeChart);
adminSizeChartRouter.put("/:id", authenticate, authorize("product:update"), upsertSizeChart);
adminSizeChartRouter.delete("/:id", authenticate, authorize("product:delete"), deleteSizeChart);

export { sizeChartRouter, adminSizeChartRouter };
