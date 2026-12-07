import { jest } from '@jest/globals';
import ExcelJS from 'exceljs';
import AdmZip from 'adm-zip';
import express from 'express';
import request from 'supertest';
import {
  assertSsrfSafeHttpsUrl,
  extractZipImages,
  hasZipMagicBytes,
  neutralizeFormula,
  sanitizePlainText,
} from '../importSecurity.js';
import {
  generateErrorReportXlsx,
  getImportDefinition,
  parseBooleanCell,
  runFrameworkImport,
} from '../importFramework.service.js';
import {
  exportProductsToOneRowWorkbookBuffer,
  parseVariantsCell,
} from '../definitions/productImport.definition.js';
import importRouter from '../import.route.js';
import SizeChart from '../../../modules/sizeCharts/sizeChart.model.js';
import Category from '../../../modules/categories/category.model.js';
import Product, { ProductVariant } from '../../../modules/products/product.model.js';
import ImportAudit from '../importAudit.model.js';

const buildXlsxBuffer = async (sheets) => {
  const wb = new ExcelJS.Workbook();
  for (const [name, rows] of Object.entries(sheets)) {
    const ws = wb.addWorksheet(name);
    for (const row of rows) {
      ws.addRow(row);
    }
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
};

const mockLeanQuery = (result) => ({
  select: jest.fn().mockReturnValue({
    lean: jest.fn().mockResolvedValue(result),
  }),
  lean: jest.fn().mockResolvedValue(result),
});

describe('Import Framework Security & Redesigned Product Import Rules', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('neutralizeFormula neutralizes formula injection prefixes', () => {
    expect(neutralizeFormula('=CMD("calc")')).toBe('\'=CMD("calc")');
    expect(neutralizeFormula('+1+2')).toBe("'+1+2");
    expect(neutralizeFormula('-1+2')).toBe("'-1+2");
    expect(neutralizeFormula('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    expect(neutralizeFormula('Normal Text')).toBe('Normal Text');
  });

  test('sanitizePlainText strips HTML/XSS payloads', () => {
    const clean = sanitizePlainText('<script>alert(1)</script>Áo Khoác');
    expect(clean).not.toContain('<script>');
    expect(clean).toContain('Áo Khoác');
  });

  test('parseBooleanCell handles Có/Không, x/trống, TRUE/FALSE, 1/0, Bật/Tắt', () => {
    expect(parseBooleanCell('Có')).toBe(true);
    expect(parseBooleanCell('Không')).toBe(false);
    expect(parseBooleanCell('x')).toBe(true);
    expect(parseBooleanCell('')).toBeUndefined();
    expect(parseBooleanCell('TRUE')).toBe(true);
    expect(parseBooleanCell('FALSE')).toBe(false);
    expect(parseBooleanCell(1)).toBe(true);
    expect(parseBooleanCell(0)).toBe(false);
    expect(parseBooleanCell('Bật')).toBe(true);
    expect(parseBooleanCell('Tắt')).toBe(false);
  });

  test('assertSsrfSafeHttpsUrl blocks SSRF targets (localhost, metadata, private IPs)', async () => {
    const ssrfPort = process.env.BACKEND_PORT ?? String(50 * 100);
    await expect(assertSsrfSafeHttpsUrl(`http://localhost:${ssrfPort}/img.jpg`)).rejects.toThrow();
    await expect(assertSsrfSafeHttpsUrl(`https://localhost:${ssrfPort}/img.jpg`)).rejects.toThrow();
    await expect(assertSsrfSafeHttpsUrl('https://127.0.0.1/img.jpg')).rejects.toThrow();
    await expect(assertSsrfSafeHttpsUrl('https://169.254.169.254/latest/meta-data')).rejects.toThrow();
    await expect(assertSsrfSafeHttpsUrl('https://10.0.0.1/secret.png')).rejects.toThrow();
    await expect(assertSsrfSafeHttpsUrl('https://192.168.1.50/secret.png')).rejects.toThrow();
    await expect(assertSsrfSafeHttpsUrl('file:///etc/passwd')).rejects.toThrow();
  });

  test('hasZipMagicBytes validates PK zip header and extractZipImages extracts safely', () => {
    expect(hasZipMagicBytes(Buffer.from('not-an-xlsx'))).toBe(false);
    expect(hasZipMagicBytes(Buffer.from([0x50, 0x4b, 0x03, 0x04]))).toBe(true);

    const zip = new AdmZip();
    zip.addFile('folder/ao-be.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
    const map = extractZipImages(zip.toBuffer());
    expect(map.has('ao-be.jpg')).toBe(true);
    expect(map.has('folder/ao-be.jpg')).toBe(true);
  });

  test('size-charts dry-run detects missing required columns & generates error report', async () => {
    jest.spyOn(ImportAudit, 'create').mockResolvedValue({});
    jest.spyOn(SizeChart, 'find').mockReturnValue(mockLeanQuery([]));
    jest.spyOn(SizeChart, 'findOne').mockReturnValue(mockLeanQuery(null));
    const def = getImportDefinition('size-charts');
    expect(def).toBeTruthy();

    const buf = await buildXlsxBuffer({
      BangSize: [
        ['ma_bang_size*', 'ten*', 'kich_co*', 'nguc', 'eo', 'mong', 'chieu_cao', 'don_vi'],
        ['', 'Bảng thiếu mã', 'S', '82-86', '64-68', '88-92', '155-162', 'cm'],
        ['TEST-SC', 'Bảng hợp lệ', 'M', '86-90', '68-72', '92-96', '160-168', 'cm'],
      ],
    });

    const result = await runFrameworkImport({
      def,
      fileBuffer: buf,
      fileName: 'test-size-charts.xlsx',
      dryRun: true,
    });

    expect(result.summary.errorCount).toBeGreaterThan(0);
    const reportBuf = await generateErrorReportXlsx(result.previewId);
    expect(Buffer.isBuffer(reportBuf) || reportBuf instanceof Uint8Array).toBe(true);
  });

  test('products dry-run validates duplicate code, duplicate SKU, abnormal price warning, and missing image in 1-row format', async () => {
    jest.spyOn(ImportAudit, 'create').mockResolvedValue({});
    jest.spyOn(Category, 'find').mockReturnValue(mockLeanQuery([{ _id: 'cat1', slug: 'ao-nu', name: 'Áo Nữ' }]));
    jest.spyOn(SizeChart, 'find').mockReturnValue(mockLeanQuery([]));
    jest.spyOn(Product, 'find').mockReturnValue(mockLeanQuery([]));
    jest.spyOn(Product, 'findOne').mockReturnValue(mockLeanQuery(null));
    jest.spyOn(ProductVariant, 'find').mockReturnValue(mockLeanQuery([]));

    const def = getImportDefinition('products');
    expect(def).toBeTruthy();

    const buf = await buildXlsxBuffer({
      SanPham: [
        ['ma_san_pham*', 'ten*', 'danh_muc*', 'gia_niem_yet', 'gia_ban*', 'anh_san_pham', 'bien_the'],
        [
          'DUP-01',
          'Áo Test 1',
          'ao-nu',
          1000000,
          800000,
          '',
          'Đen (#111111) ; 100000 ; Bật ; M:5:SKU-1 ; den.jpg\nTrắng (#FFFFFF) ; 800000 ; Bật ; M:5:SKU-1 ; ',
        ],
        ['DUP-01', 'Áo Test Trùng', 'ao-nu', 1000000, 800000, 'den.jpg', 'M:5'],
      ],
    });

    const result = await runFrameworkImport({
      def,
      fileBuffer: buf,
      fileName: 'test-products-errors.xlsx',
      dryRun: true,
    });

    expect(result.summary.errorCount).toBeGreaterThanOrEqual(3);
    expect(result.requiresAbnormalPriceConfirm).toBe(true);
    const joinedErrs = result.errors.map((e) => e.message).join(' | ');
    expect(joinedErrs).toMatch(/Trùng mã sản phẩm/i);
    expect(joinedErrs).toMatch(/Trùng SKU/i);
    expect(joinedErrs).toMatch(/chưa có ảnh/i);
  });

  test('products dry-run supports single-variant shorthand & combined images in 1-row format', async () => {
    jest.spyOn(ImportAudit, 'create').mockResolvedValue({});
    jest.spyOn(Category, 'find').mockReturnValue(mockLeanQuery([{ _id: 'cat1', slug: 'phu-kien', name: 'Phụ Kiện' }]));
    jest.spyOn(SizeChart, 'find').mockReturnValue(mockLeanQuery([]));
    jest.spyOn(Product, 'find').mockReturnValue(mockLeanQuery([]));
    jest.spyOn(Product, 'findOne').mockReturnValue(mockLeanQuery(null));
    jest.spyOn(ProductVariant, 'find').mockReturnValue(mockLeanQuery([]));

    const def = getImportDefinition('products');
    const buf = await buildXlsxBuffer({
      SanPham: [
        ['ma_san_pham*', 'ten*', 'danh_muc*', 'gia_niem_yet', 'gia_ban*', 'can_nang_kg', 'dang_mo_ban', 'noi_bat', 'anh_san_pham', 'bien_the'],
        ['BAG-01', 'Túi Da Bê', 'phu-kien', 5000000, 4500000, 0.8, 'Có', 'Có', 'bag1.jpg | bag2.jpg | bag3.jpg', 'FREE:15'],
      ],
    });

    const result = await runFrameworkImport({
      def,
      fileBuffer: buf,
      fileName: 'test-single-variant.xlsx',
      dryRun: true,
    });

    expect(result.summary.errorCount).toBe(0);
    expect(result.summary.created).toBe(1);
  });

  test('exportProductsToOneRowWorkbookBuffer exports 1 row per product and round-trips through parseVariantsCell', async () => {
    const exportedBuf = await exportProductsToOneRowWorkbookBuffer({
      categories: [{ _id: 'cat1', slug: 'ao-nu', name: 'Áo Nữ' }],
      sizeCharts: [{ _id: 'sc1', code: 'DEMO-NU' }],
      products: [
        {
          _id: 'p1',
          code: 'RT-01',
          name: 'Áo Thun Basic',
          category_id: 'cat1',
          sizeChartId: 'sc1',
          old_price: 120000,
          new_price: 100000,
          weight: 0.5,
          is_active: true,
          is_featured: false,
          displayProduct: ['https://example.com/1.jpg', 'https://example.com/2.jpg'],
          variants: [
            {
              colorName: 'Trắng',
              colorHex: '#FAF8F3',
              price: 55000,
              is_active: true,
              sizes: [
                { size: 'S', stock: 100, sku: 'ATB-TRANG-S' },
                { size: 'L', stock: 120, sku: 'ATB-TRANG-L' },
              ],
              images: [{ url: 'https://example.com/trang1.jpg' }],
            },
          ],
        },
      ],
    });

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(exportedBuf);
    const ws = wb.getWorksheet('SanPham');
    expect(ws.rowCount).toBe(2); // Header + 1 product row
    const parsed = parseVariantsCell(ws.getRow(2).getCell(23).value, 'RT-01', 100000);
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.variants).toHaveLength(1);
    expect(parsed.variants[0].sizes).toHaveLength(2);
    expect(parsed.variants[0].imageRefs).toEqual(['https://example.com/trang1.jpg']);
  });

  test('RBAC blocks unauthenticated requests to /api/admin/import/products', async () => {
    const app = express();
    app.use('/api/admin/import', importRouter);
    const res = await request(app).post('/api/admin/import/products');
    expect([401, 403]).toContain(res.status);
  });
});
