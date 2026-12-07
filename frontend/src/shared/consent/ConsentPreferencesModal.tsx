import React, { useState, useEffect } from 'react';
import { Lock, Check, Shield, Info, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useConsentStore } from './useConsentStore';
import { ConsentCategories } from './types';
import { StatusToggle } from '../components/StatusToggle';
import { AtelierButton, AtelierModal } from '../components/AtelierPrimitives';

export const ConsentPreferencesModal: React.FC = () => {
  const { isPreferencesOpen, closePreferences, consentRecord, saveCustomPreferences, rejectOptional, acceptAll } = useConsentStore();

  const [categories, setCategories] = useState<ConsentCategories>({
    necessary: true,
    analytics: false,
    personalization: false,
    marketing: false,
  });

  useEffect(() => {
    if (consentRecord) {
      setCategories(consentRecord.categories);
    } else {
      setCategories({
        necessary: true,
        analytics: false,
        personalization: false,
        marketing: false,
      });
    }
  }, [consentRecord, isPreferencesOpen]);

  const handleToggle = (key: keyof ConsentCategories) => {
    if (key === 'necessary') return; // Immutable
    setCategories((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSave = () => {
    saveCustomPreferences(categories);
  };

  return (
    <AtelierModal
      id="cookie-preferences-modal"
      isOpen={isPreferencesOpen}
      onClose={closePreferences}
      size="lg"
      mobileVariant="sheet"
      priority={160}
      title="Tùy Chỉnh Quyền Riêng Tư & Cookie"
      subtitle="Tuân thủ Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15"
      headerIcon={
        <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-fresh)]/60 flex items-center justify-center text-[var(--text-heading)]">
          <Shield className="w-5 h-5" />
        </div>
      }
      footer={
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <AtelierButton variant="outline" size="md" onClick={rejectOptional}>
            Từ chối tất cả tùy chọn
          </AtelierButton>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <AtelierButton
              variant="secondary"
              size="md"
              leftIcon={<Check className="w-4 h-4" />}
              onClick={handleSave}
            >
              Lưu tùy chọn của tôi
            </AtelierButton>
            <AtelierButton variant="primary" size="md" onClick={acceptAll}>
              Đồng ý tất cả
            </AtelierButton>
          </div>
        </div>
      }
    >
      <div className="space-y-5 divide-y divide-[var(--border)]">
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
          Quý khách có thể tự quyết định việc cho phép hay vô hiệu hóa từng nhóm công nghệ theo dõi. Các nhóm không thiết yếu được <strong>tắt mặc định</strong> và chỉ kích hoạt khi quý khách chủ động bật công tắc tương ứng.
        </p>

        {/* Category 1: Strictly Necessary */}
        <div className="pt-4 flex items-start justify-between gap-4">
          <div className="space-y-1 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-semibold text-[var(--text-heading)] font-sans">
                1. Cookie Thiết Yếu (Strictly Necessary)
              </h4>
              <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--status-success)] border border-[var(--accent-fresh)]">
                <Lock className="w-2.5 h-2.5" /> Luôn Bắt Buộc
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Cần thiết cho vận hành cơ bản của website, giỏ hàng mua sắm, phiên đăng nhập bảo mật (JWT) và bảo vệ an ninh mạng. Nhóm này không thể tắt theo luật định.
            </p>
            <div className="text-[11px] text-[var(--text-muted)] font-mono">
              Đơn vị: Atelier Vérité (First Party) • Lưu trữ: Session / 30 ngày
            </div>
          </div>
          <div className="pt-1">
            <input
              type="checkbox"
              checked={true}
              disabled
              aria-label="Cookie Thiết Yếu luôn bật"
              className="w-5 h-5 accent-[var(--accent)] opacity-60 cursor-not-allowed"
            />
          </div>
        </div>

        {/* Category 2: Analytics & Performance */}
        <div className="pt-4 flex items-start justify-between gap-4">
          <div className="space-y-1 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-semibold text-[var(--text-heading)] font-sans">
                2. Cookie Phân Tích & Hiệu Năng (Analytics)
              </h4>
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-[var(--bg-alt)] text-[var(--text-muted)] border border-[var(--border)]">
                Tùy chọn
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Đo lường số lượt truy cập ẩn danh, phân tích tốc độ phản hồi của shader ThreeUI WebGL và cải tiến trải nghiệm khách hàng. Không lưu dữ liệu định danh trực tiếp.
            </p>
            <div className="text-[11px] text-[var(--text-muted)] font-mono">
              Đơn vị: Google LLC (GA4), Telemetry nội bộ • Lưu trữ: 14 tháng
            </div>
          </div>
          <div className="pt-1">
            <StatusToggle
              checked={categories.analytics}
              onChange={() => handleToggle('analytics')}
              ariaLabel="Cookie Phân Tích & Hiệu Năng"
            />
          </div>
        </div>

        {/* Category 3: Personalization */}
        <div className="pt-4 flex items-start justify-between gap-4">
          <div className="space-y-1 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-semibold text-[var(--text-heading)] font-sans">
                3. Cookie Cá Nhân Hóa (Personalization)
              </h4>
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-[var(--bg-alt)] text-[var(--text-muted)] border border-[var(--border)]">
                Tùy chọn
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Lưu nhớ tùy chọn giao diện hiển thị, bảng số đo may đo cá nhân hóa và các gợi ý thời trang phù hợp từ trợ lý AI Stylist.
            </p>
            <div className="text-[11px] text-[var(--text-muted)] font-mono">
              Đơn vị: Atelier Vérité, OpenRouter AI Inference • Lưu trữ: 90 ngày
            </div>
          </div>
          <div className="pt-1">
            <StatusToggle
              checked={categories.personalization}
              onChange={() => handleToggle('personalization')}
              ariaLabel="Cookie Cá Nhân Hóa"
            />
          </div>
        </div>

        {/* Category 4: Marketing & Advertising */}
        <div className="pt-4 flex items-start justify-between gap-4">
          <div className="space-y-1 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-semibold text-[var(--text-heading)] font-sans">
                4. Cookie Tiếp Thị & Quảng Cáo (Marketing)
              </h4>
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-[var(--bg-alt)] text-[var(--text-muted)] border border-[var(--border)]">
                Tùy chọn
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Đo lường hiệu quả quảng bá các ấn phẩm Runway Haute Couture trên Meta (Instagram/Facebook) và TikTok. Chỉ chia sẻ mã sự kiện kỹ thuật khi quý khách đồng thuận.
            </p>
            <div className="text-[11px] text-[var(--text-muted)] font-mono">
              Đơn vị: Meta Platforms, TikTok Inc. • Lưu trữ: 90 ngày - 13 tháng
            </div>
          </div>
          <div className="pt-1">
            <StatusToggle
              checked={categories.marketing}
              onChange={() => handleToggle('marketing')}
              ariaLabel="Cookie Tiếp Thị & Quảng Cáo"
            />
          </div>
        </div>

        {/* Read more footer note */}
        <div className="pt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1">
            <Info className="w-3.5 h-3.5" /> Quý khách có thể rút lại đồng thuận bất kỳ lúc nào.
          </span>
          <Link
            to="/cookie-policy"
            onClick={closePreferences}
            className="text-[var(--accent)] hover:underline inline-flex items-center gap-1 font-medium"
          >
            Xem chi tiết danh mục Cookie <ArrowUpRight className="w-3 h-3" />
          </Link>
        </div>
      </div>
    </AtelierModal>
  );
};
