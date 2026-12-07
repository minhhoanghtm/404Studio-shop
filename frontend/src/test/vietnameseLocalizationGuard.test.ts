import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { vi as viLocale } from '../shared/locales/vi/common';
import {
  formatAiProviderError,
  formatCurrency,
  formatDate,
  formatNumber,
  translateAiModule,
  translateAiProviderStatus,
  translateCampaignStatus,
  translateFraudReviewStatus,
  translateOrderStatus,
  translatePaymentStatus,
  translateReceiptStatus,
  translateSeverity,
  translateSupportStatus,
} from '../shared/utils/formatters';

const SRC_ROOT = path.resolve(__dirname, '..');
const FRONTEND_ROOT = path.resolve(SRC_ROOT, '..');

function collectTsxFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsxFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

function stripCommentsAndTechnicalTokens(content: string): string {
  return content
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

const DISALLOWED_UI_ENGLISH_PHRASES = [
  'AI Overview',
  'Product AI',
  'Business Analyst',
  'Inventory AI',
  'Customer Support AI',
  'Fraud Detection',
  'Review Moderation',
  'Smart Pricing',
  'AI Settings',
  'AI Intelligence Center',
  'Generate with AI',
  'Insert into Chat',
  'Regenerate Reply',
  'LIVE HOMEPAGE PREVIEW',
  'VOICES OF EXCELLENCE',
  'VOICES OF DISTINCTION',
  'FREQUENTLY BOUGHT TOGETHER',
  'RECENT ENGAGEMENTS',
  'SHOP THE LOOK',
  'PRIVATE ARCHIVE SALE',
  'ATELIER PRIVILEGE',
  'FOUR STYLE PILLARS',
  'STYLE UNIVERSE',
  'PATRON PRIVILEGE CLUB',
  'AI PRODUCT COMPARISON',
  'CUSTOMER RELATIONSHIP',
  'CONTENT & GOVERNANCE',
  'Multi-Provider AI Gateway',
  'MongoDB Verified',
  'Realtime Inspector',
  'Cohort Sequential',
];

describe('Vietnamese-only UI & formatting compliance guard', () => {
  it('sets lang="vi" and vi_VN metadata in frontend/index.html', () => {
    const html = fs.readFileSync(path.join(FRONTEND_ROOT, 'index.html'), 'utf8');
    expect(html).toMatch(/<html[^>]+lang="vi"/);
    expect(html).toContain('content="vi_VN"');
    expect(html).toContain('Cormorant+Garamond');
    expect(html).toContain('Manrope');
  });

  it('formats Vietnamese currency, decimals, dates, and AI provider errors properly', () => {
    const price = formatCurrency(1950000).replace(/\u00a0/g, ' ');
    expect(price).toBe('1.950.000 ₫');
    expect(formatNumber(12345.67, 2)).toBe('12.345,67');
    expect(formatDate('2026-12-07T08:30:00Z')).toBe('07/12/2026');

    const timeoutMsg = formatAiProviderError('Provider request timed out after 15000ms');
    const quotaMsg = formatAiProviderError('HTTP 429 rate limit exceeded');
    const genericMsg = formatAiProviderError('Unknown internal gateway failure');
    expect(timeoutMsg).not.toMatch(/timed out|provider/i);
    expect(quotaMsg).not.toMatch(/rate limit|exceeded/i);
    expect(genericMsg).toMatch(/hệ thống ai/i);

    expect(translateAiProviderStatus('CONNECTED')).toBe('Đã kết nối');
    expect(translateAiProviderStatus('NOT_CONFIGURED')).toBe('Chưa cấu hình');
    expect(translateOrderStatus('pending')).toBe('Chờ xác nhận');
    expect(translateOrderStatus('delivered')).toBe('Đã giao hàng');
    expect(translatePaymentStatus('paid')).toBe('Đã thanh toán');
    expect(translateSeverity('Critical')).toBe('Nghiêm trọng');
    expect(translateAiModule('fraud_detection')).toBe('Phát hiện gian lận');
    expect(translateSupportStatus('waiting_admin')).toBe('Chờ quản trị viên');
    expect(translateFraudReviewStatus('cleared')).toBe('Đã xác nhận an toàn');
    expect(translateCampaignStatus('active')).toBe('Đang diễn ra');
    expect(translateReceiptStatus('confirmed')).toBe('Đã xác nhận nhập kho');
  });

  it('exposes centralized Vietnamese dictionary sections without English placeholders', () => {
    expect(viLocale.common.saveChanges).toBe('Lưu thay đổi');
    expect(viLocale.common.loading).toBe('Đang tải...');
    expect(viLocale.status.outOfStock).toBe('Hết hàng');
    expect(viLocale.ai.intelligenceCenter).toBe('Trung tâm Trí tuệ AI');
    expect(viLocale.admin.dashboard).toBe('Tổng quan');
  });

  it('contains zero disallowed unlocalized English UI phrases in storefront & admin TSX views', () => {
    const targetDirs = [
      path.join(SRC_ROOT, 'pages'),
      path.join(SRC_ROOT, 'shared', 'components'),
    ];
    const files = targetDirs.flatMap((d) => (fs.existsSync(d) ? collectTsxFiles(d) : []));
    const violations: string[] = [];

    for (const file of files) {
      const cleaned = stripCommentsAndTechnicalTokens(fs.readFileSync(file, 'utf8'));
      for (const phrase of DISALLOWED_UI_ENGLISH_PHRASES) {
        if (cleaned.includes(phrase)) {
          violations.push(`${path.relative(SRC_ROOT, file)}: "${phrase}"`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
