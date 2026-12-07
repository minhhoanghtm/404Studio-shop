import crypto from "node:crypto";
import ExcelJS from "exceljs";
import ImportAudit from "./importAudit.model.js";
import {
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_ROWS,
  extractZipImages,
  hasZipMagicBytes,
  neutralizeFormula,
  normalizeHeaderKey,
  sanitizePlainText,
} from "./importSecurity.js";

const definitions = new Map();
const previewStore = new Map();
const jobStore = new Map();

export function registerImportDefinition(def) {
  definitions.set(def.key, def);
  return def;
}

export function getImportDefinition(key) {
  return definitions.get(key) || null;
}

function parseCellValue(raw) {
  if (raw === null || raw === undefined) return "";
  if (raw instanceof Date) return raw;
  if (typeof raw === "object") {
    if (raw.text !== undefined) return String(raw.text);
    if (raw.richText) return raw.richText.map((r) => r.text || "").join("");
    if (raw.result !== undefined) return raw.result;
  }
  return raw;
}

export function parseVietnameseDate(val) {
  if (val === null || val === undefined || val === "") return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val;
  const str = String(val).trim();
  // dd/mm/yyyy hh:mm or dd/mm/yyyy
  const m = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/);
  if (m) {
    const [, dd, mm, yyyy, hh = "0", min = "0"] = m;
    const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd), Number(hh), Number(min), 0);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const iso = new Date(str);
  return Number.isNaN(iso.getTime()) ? null : iso;
}

export function parseBooleanCell(val, defaultValue = undefined) {
  if (val === null || val === undefined || val === "") return defaultValue;
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val !== 0;
  const norm = normalizeHeaderKey(String(val));
  if (["co", "x", "true", "1", "bat", "yes", "y"].includes(norm)) return true;
  if (["khong", "false", "0", "tat", "no", "n"].includes(norm)) return false;
  return defaultValue;
}

/**
 * Generate an Excel template workbook from a declarative import definition.
 */
export async function generateTemplateWorkbookBuffer(def, options = {}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Atelier Vérité";
  wb.created = new Date();

  // 1. HuongDan sheet
  const guide = wb.addWorksheet("HuongDan");
  guide.columns = [
    { header: "Mục / Sheet", key: "section", width: 24 },
    { header: "Cột / Quy tắc", key: "item", width: 32 },
    { header: "Bắt buộc", key: "req", width: 12 },
    { header: "Mô tả & Ví dụ", key: "desc", width: 65 },
  ];
  guide.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  guide.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A1A17" } };
  guide.views = [{ state: "frozen", ySplit: 1 }];

  const generalRules = [
    ["Quy tắc chung", "Nhiều giá trị", "Tùy chọn", "Ngăn cách các giá trị bằng dấu | (ví dụ: S:5|M:10|L:0 hoặc silk|couture)."],
    ["Quy tắc chung", "Định dạng ngày", "Tùy chọn", "dd/mm/yyyy hh:mm (ví dụ: 10/12/2026 18:00)."],
    ["Quy tắc chung", "Đường dẫn ảnh", "Bắt buộc*", "Dùng URL https:// hợp lệ hoặc tên file ảnh nằm trong file ZIP đính kèm."],
    ["Quy tắc chung", "Dòng ví dụ", "Tự động", "Các dòng có mã bắt đầu bằng 'VD-' chỉ là ví dụ minh họa và sẽ được hệ thống tự bỏ qua khi nhập."],
  ];
  for (const r of generalRules) guide.addRow({ section: r[0], item: r[1], req: r[2], desc: r[3] });

  for (const sheetDef of def.sheets) {
    for (const col of sheetDef.columns) {
      guide.addRow({
        section: sheetDef.name,
        item: col.required ? `${col.key}*` : col.key,
        req: col.required ? "Có (*)" : "Không",
        desc: `${col.comment || col.label || ""}${col.example ? ` | Ví dụ: ${col.example}` : ""}`,
      });
    }
  }

  // 2. Data sheets
  for (const sheetDef of def.sheets) {
    const ws = wb.addWorksheet(sheetDef.name);
    ws.views = [{ state: "frozen", ySplit: 1 }];
    ws.columns = sheetDef.columns.map((col) => ({
      header: col.required ? `${col.key}*` : col.key,
      key: col.key,
      width: col.width || 22,
    }));

    const headerRow = ws.getRow(1);
    headerRow.height = 24;
    sheetDef.columns.forEach((col, idx) => {
      const cell = headerRow.getCell(idx + 1);
      cell.font = {
        bold: true,
        color: { argb: col.required ? "FFFAF8F3" : "FF1A1A17" },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: col.required ? "FF7B5F13" : "FFEBE5D8" },
      };
      cell.alignment = { vertical: "middle", horizontal: "left" };
      if (col.comment) {
        cell.note = col.comment;
      }
      if (col.numberFormat) {
        ws.getColumn(idx + 1).numFmt = col.numberFormat;
      }
    });

    // Example row(s) starting with VD-
    const exampleRows = options.exampleRows?.[sheetDef.name] || [
      Object.fromEntries(sheetDef.columns.map((c) => [c.key, c.example ?? ""])),
    ];
    for (const ex of exampleRows) {
      const row = ws.addRow(ex);
      row.font = { italic: true, color: { argb: "FF78716C" } };
    }

    // Data validation dropdowns for enum columns or hidden DanhMuc sheet refs (rows 2..500)
    sheetDef.columns.forEach((col, idx) => {
      const colLetter = ws.getColumn(idx + 1).letter;
      if (col.refFormula && options.referenceData) {
        for (let r = 2; r <= 500; r += 1) {
          ws.getCell(`${colLetter}${r}`).dataValidation = {
            type: "list",
            allowBlank: !col.required,
            formulae: [col.refFormula],
            showErrorMessage: false,
          };
        }
      } else if (Array.isArray(col.enumValues) && col.enumValues.length > 0) {
        const formula = `"${col.enumValues.join(",")}"`;
        for (let r = 2; r <= 500; r += 1) {
          ws.getCell(`${colLetter}${r}`).dataValidation = {
            type: "list",
            allowBlank: !col.required,
            formulae: [formula],
            showErrorMessage: true,
          };
        }
      }
    });
  }

  // 3. Optional hidden reference sheet (DanhMuc)
  if (options.referenceData && typeof options.referenceData === "object") {
    const refWs = wb.addWorksheet("DanhMuc", { state: "hidden" });
    const keys = Object.keys(options.referenceData);
    refWs.columns = keys.map((k) => ({ header: k, key: k, width: 28 }));
    const maxLen = Math.max(0, ...keys.map((k) => (options.referenceData[k] || []).length));
    for (let i = 0; i < maxLen; i += 1) {
      const rowObj = {};
      for (const k of keys) rowObj[k] = options.referenceData[k]?.[i] ?? "";
      refWs.addRow(rowObj);
    }
  }

  return await wb.xlsx.writeBuffer();
}

export function parseWorkbookByDefinition(wb, def) {
  const errors = [];
  const parsed = {};
  let totalRows = 0;

  const sheetMap = new Map();
  wb.eachSheet((ws) => {
    sheetMap.set(normalizeHeaderKey(ws.name), ws);
  });

  for (const sheetDef of def.sheets) {
    const targetNorm = normalizeHeaderKey(sheetDef.name);
    const ws = sheetMap.get(targetNorm);
    if (!ws) {
      if (sheetDef.required) {
        errors.push({
          sheet: sheetDef.name,
          row: 1,
          column: "",
          message: `Thiếu sheet bắt buộc "${sheetDef.name}"`,
          suggestion: `Tải file mẫu mới nhất để có đầy đủ sheet ${sheetDef.name}.`,
        });
      }
      parsed[sheetDef.name] = [];
      continue;
    }

    const headerRow = ws.getRow(1);
    const colIndexToKey = new Map();
    const presentKeys = new Set();

    headerRow.eachCell((cell, colNum) => {
      const norm = normalizeHeaderKey(parseCellValue(cell.value));
      const matchedCol = sheetDef.columns.find((c) => normalizeHeaderKey(c.key) === norm);
      if (matchedCol) {
        colIndexToKey.set(colNum, matchedCol);
        presentKeys.add(matchedCol.key);
      }
    });

    for (const col of sheetDef.columns) {
      if (col.required && !presentKeys.has(col.key)) {
        errors.push({
          sheet: sheetDef.name,
          row: 1,
          column: col.key,
          message: `Thiếu cột bắt buộc "${col.key}" trong sheet ${sheetDef.name}`,
          suggestion: `Thêm cột "${col.key}*" vào dòng tiêu đề (dòng 1).`,
        });
      }
    }

    const rows = [];
    ws.eachRow((row, rowNum) => {
      if (rowNum === 1) return;
      const obj = { __row: rowNum };
      let hasAnyValue = false;

      for (const [colNum, colDef] of colIndexToKey.entries()) {
        const rawVal = parseCellValue(row.getCell(colNum).value);
        if (rawVal !== "" && rawVal !== null && rawVal !== undefined) hasAnyValue = true;
        if (colDef.type === "string" || colDef.type === "text" || colDef.type === "url") {
          obj[colDef.key] = sanitizePlainText(rawVal);
        } else {
          obj[colDef.key] = rawVal;
        }
      }

      if (!hasAnyValue) return;

      // Skip VD- example rows
      const firstCodeKey = sheetDef.columns[0]?.key;
      const firstVal = String(obj[firstCodeKey] || "").trim().toUpperCase();
      if (firstVal.startsWith("VD-")) return;

      totalRows += 1;
      const rowLimit = def.maxRows || MAX_IMPORT_ROWS;
      if (totalRows > rowLimit) return;

      // Per-cell validation
      for (const colDef of sheetDef.columns) {
        const val = obj[colDef.key];
        const strVal = val === null || val === undefined ? "" : String(val).trim();
        if (colDef.required && !strVal) {
          errors.push({
            sheet: sheetDef.name,
            row: rowNum,
            column: colDef.key,
            message: `Thiếu giá trị bắt buộc ở cột "${colDef.key}"`,
            suggestion: colDef.example ? `Ví dụ hợp lệ: ${colDef.example}` : "Nhập giá trị không để trống.",
          });
          continue;
        }
        if (!strVal) continue;

        if (colDef.type === "number" || colDef.type === "integer") {
          const num = Number(String(val).replace(/,/g, ""));
          if (!Number.isFinite(num) || (colDef.type === "integer" && !Number.isInteger(num))) {
            errors.push({
              sheet: sheetDef.name,
              row: rowNum,
              column: colDef.key,
              message: `Giá trị "${strVal}" phải là ${colDef.type === "integer" ? "số nguyên" : "số"}`,
              suggestion: "Chỉ nhập chữ số, không kèm chữ cái.",
            });
          } else if (colDef.min !== undefined && num < colDef.min) {
            errors.push({
              sheet: sheetDef.name,
              row: rowNum,
              column: colDef.key,
              message: `Giá trị ${num} nhỏ hơn mức tối thiểu (${colDef.min})`,
              suggestion: `Nhập số >= ${colDef.min}.`,
            });
          } else {
            obj[colDef.key] = num;
          }
        } else if (colDef.type === "date") {
          const dt = parseVietnameseDate(val);
          if (!dt) {
            errors.push({
              sheet: sheetDef.name,
              row: rowNum,
              column: colDef.key,
              message: `Ngày "${strVal}" không đúng định dạng dd/mm/yyyy hh:mm`,
              suggestion: "Dùng định dạng dd/mm/yyyy hh:mm (ví dụ: 10/12/2026 18:00).",
            });
          } else {
            obj[colDef.key] = dt;
          }
        } else if (Array.isArray(colDef.enumValues) && colDef.enumValues.length > 0) {
          const normVal = normalizeHeaderKey(strVal);
          const matched = colDef.enumValues.find((ev) => normalizeHeaderKey(ev) === normVal);
          if (!matched) {
            errors.push({
              sheet: sheetDef.name,
              row: rowNum,
              column: colDef.key,
              message: `Giá trị "${strVal}" không hợp lệ`,
              suggestion: `Chọn một trong: ${colDef.enumValues.join(", ")}`,
            });
          } else {
            obj[colDef.key] = matched;
          }
        }
      }

      rows.push(obj);
    });

    parsed[sheetDef.name] = rows;
  }

  const rowLimit = def.maxRows || MAX_IMPORT_ROWS;
  if (totalRows > rowLimit) {
    errors.push({
      sheet: def.sheets[0]?.name || "",
      row: rowLimit + 1,
      column: "",
      message: `Vượt quá giới hạn ${rowLimit} dòng mỗi lần nhập (tìm thấy ${totalRows} dòng)`,
      suggestion: `Chia nhỏ file thành từng lô tối đa ${rowLimit} dòng.`,
    });
  }

  return { parsed, errors, totalRows };
}

export async function runFrameworkImport({
  def,
  fileBuffer,
  fileName = "import.xlsx",
  zipBuffer = null,
  dryRun = true,
  updateExisting = true,
  skipErrors = false,
  fullSync = false,
  confirmAbnormalPrices = false,
  confirmImmediately = false,
  user = null,
  onProgress = null,
}) {
  if (!Buffer.isBuffer(fileBuffer) || fileBuffer.length === 0) {
    throw new Error("File Excel rỗng hoặc không đọc được");
  }
  if (fileBuffer.length > MAX_IMPORT_FILE_BYTES) {
    throw new Error("Dung lượng file Excel vượt quá giới hạn 10MB");
  }
  if (!hasZipMagicBytes(fileBuffer)) {
    throw new Error("Định dạng file không hợp lệ (magic bytes không phải .xlsx)");
  }

  const zipImages = zipBuffer ? extractZipImages(zipBuffer) : new Map();

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(fileBuffer);

  const { parsed, errors: parseErrors, totalRows } = parseWorkbookByDefinition(wb, def);
  const warnings = [];
  const errors = [...parseErrors];

  const ctx = {
    dryRun,
    updateExisting,
    skipErrors,
    fullSync,
    confirmAbnormalPrices,
    confirmImmediately,
    zipImages,
    errors,
    warnings,
    onProgress,
    user,
  };

  if (typeof def.validateCrossSheet === "function") {
    await def.validateCrossSheet(parsed, ctx);
  }

  let result = { created: 0, updated: 0, skipped: 0, previewItems: [], diffs: [] };
  const hasBlockingErrors = errors.length > 0 && !skipErrors;

  if (!hasBlockingErrors || dryRun) {
    result = await def.processRows(parsed, ctx);
  }

  if (!dryRun && typeof def.invalidateCache === "function") {
    await def.invalidateCache().catch(() => {});
  }

  const previewId = crypto.randomUUID();
  const reportPayload = {
    previewId,
    featureKey: def.key,
    dryRun,
    canConfirm: errors.length === 0 || (skipErrors && (result.created + result.updated) > 0),
    requiresAbnormalPriceConfirm: Boolean(result.requiresAbnormalPriceConfirm),
    summary: {
      totalRows,
      created: result.created || 0,
      updated: result.updated || 0,
      skipped: result.skipped || 0,
      errorCount: errors.length,
      warningCount: warnings.length,
    },
    errors,
    warnings,
    diffs: (result.diffs || []).slice(0, 50),
    previewItems: (result.previewItems || []).slice(0, 8),
  };

  previewStore.set(previewId, {
    ...reportPayload,
    fileBuffer,
    zipBuffer,
    fileName,
    createdAt: Date.now(),
  });

  if (user?.userId || user?._id) {
    await ImportAudit.create({
      userId: user.userId || user._id,
      userEmail: user.email || "",
      featureKey: def.key,
      fileName: neutralizeFormula(fileName),
      dryRun,
      status: errors.length > 0 && !skipErrors ? "failed" : "completed",
      summary: {
        total: totalRows,
        created: result.created || 0,
        updated: result.updated || 0,
        skipped: result.skipped || 0,
        errorCount: errors.length,
        warningCount: warnings.length,
      },
    }).catch(() => {});
  }

  return reportPayload;
}

export function getPreviewSession(previewId) {
  return previewStore.get(previewId) || null;
}

export function createAsyncImportJob(runner) {
  const jobId = crypto.randomUUID();
  const state = { jobId, status: "running", progress: 0, result: null, error: null };
  jobStore.set(jobId, state);
  Promise.resolve()
    .then(() =>
      runner((pct) => {
        state.progress = Math.min(100, Math.max(0, Math.round(pct)));
      })
    )
    .then((res) => {
      state.status = "completed";
      state.progress = 100;
      state.result = res;
    })
    .catch((err) => {
      state.status = "failed";
      state.error = err?.message || "Lỗi xử lý import";
    });
  return jobId;
}

export function getImportJobStatus(jobId) {
  return jobStore.get(jobId) || null;
}

export async function generateErrorReportXlsx(previewId) {
  const session = previewStore.get(previewId);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("BaoCaoLoi");
  ws.columns = [
    { header: "Sheet", key: "sheet", width: 18 },
    { header: "Dòng", key: "row", width: 10 },
    { header: "Cột", key: "column", width: 22 },
    { header: "Lỗi", key: "message", width: 48 },
    { header: "Gợi ý sửa", key: "suggestion", width: 48 },
  ];
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF7F1D1D" } };
  ws.views = [{ state: "frozen", ySplit: 1 }];

  for (const err of session?.errors || []) {
    const r = ws.addRow({
      sheet: neutralizeFormula(err.sheet || ""),
      row: err.row || "",
      column: neutralizeFormula(err.column || ""),
      message: neutralizeFormula(err.message || ""),
      suggestion: neutralizeFormula(err.suggestion || ""),
    });
    r.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF2F2" } };
  }

  return await wb.xlsx.writeBuffer();
}
