import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Compass,
  Shield,
  Feather,
  MapPin,
  Mail,
  Phone,
  Clock,
  RefreshCw,
  Truck,
  Sparkles,
} from 'lucide-react';
import { useDynamicCMSPage } from '@/shared/hooks/useDynamicCMSPage';
import { BlockRenderer } from '@/shared/cms/BlockRenderer';
import { useWebsiteSettingsStore } from '@/shared/stores/useWebsiteSettingsStore';
import { AboutContentConfig } from '@/shared/config/headerMenu';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return reduced;
}

const FadeUpBlock: React.FC<{ children: React.ReactNode; className?: string; delayMs?: number }> = ({
  children,
  className = '',
  delayMs = 0,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  const [visible, setVisible] = useState(reduced);

  useEffect(() => {
    if (reduced) {
      setVisible(true);
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [reduced]);

  return (
    <div
      ref={ref}
      style={{
        transitionProperty: reduced ? 'none' : 'opacity, transform',
        transitionDuration: reduced ? '0ms' : '650ms',
        transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
        transitionDelay: reduced ? '0ms' : `${delayMs}ms`,
        opacity: visible ? 1 : 0,
        transform: visible ? 'translate3d(0, 0, 0)' : 'translate3d(0, 18px, 0)',
      }}
      className={className}
    >
      {children}
    </div>
  );
};

export const AboutPage: React.FC = () => {
  const { sections, isDynamic } = useDynamicCMSPage('ve-chung-toi', 'about');
  const siteName = useWebsiteSettingsStore((s) => s.siteName) || 'ATELIER VÉRITÉ';
  const siteDescription = useWebsiteSettingsStore((s) => s.siteDescription);
  const address = useWebsiteSettingsStore((s) => s.address);
  const email = useWebsiteSettingsStore((s) => s.email);
  const hotline = useWebsiteSettingsStore((s) => s.hotline);
  const workingHours = useWebsiteSettingsStore((s) => s.workingHours);
  const homeContent = useWebsiteSettingsStore((s) => s.homeContent);

  const reduced = usePrefersReducedMotion();
  const [heroRevealed, setHeroRevealed] = useState(reduced);

  useEffect(() => {
    if (reduced) {
      setHeroRevealed(true);
      return;
    }
    const raf = window.requestAnimationFrame(() => setHeroRevealed(true));
    return () => window.cancelAnimationFrame(raf);
  }, [reduced]);

  if (isDynamic && sections.length > 0) {
    return (
      <div className="w-full bg-[var(--bg)] text-[var(--text)] min-h-screen py-24 px-4 sm:px-6 lg:px-8">
        <div className="max-w-5xl mx-auto space-y-12">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-4 text-xs font-mono">
            <div className="flex items-center gap-2 uppercase tracking-widest text-[var(--accent)]">
              <Link to="/" className="hover:underline">Trang chủ</Link>
              <span>/</span>
              <span className="text-[var(--text-muted)]">Về Chúng Tôi</span>
            </div>
            <span className="flex items-center gap-1 text-[var(--status-success)] bg-[var(--status-success)]/10 px-2.5 py-1 rounded border border-[var(--status-success)]/30">
              <Sparkles className="w-3 h-3" /> Đã đồng bộ CMS Backend
            </span>
          </div>

          <div className="space-y-12">
            {sections.map((sec) => (
              <section key={sec.id} className="relative">
                <BlockRenderer blocks={sec.blocks} isEditorMode={false} />
              </section>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const aboutCfg: AboutContentConfig = homeContent?.aboutContent || {};
  const heroTitle = aboutCfg.heroTitle?.trim() || `Về ${siteName}`;
  const heroImage = aboutCfg.heroImage?.trim() || '/assets/atelier/about-salon.webp';
  const storyBody =
    aboutCfg.storyBody?.trim() ||
    siteDescription?.trim() ||
    '[Điền nội dung] Giới thiệu câu chuyện hình thành, tầm nhìn và triết lý thiết kế của thương hiệu.';

  const defaultPillars = [
    {
      title: 'Phom dáng & Tỷ lệ',
      description: '[Điền nội dung] Mô tả giá trị cốt lõi thứ nhất về thiết kế và đường cắt may.',
    },
    {
      title: 'Chất liệu tuyển chọn',
      description: '[Điền nội dung] Mô tả giá trị cốt lõi thứ hai về nguồn nguyên liệu và hoàn thiện.',
    },
    {
      title: 'Trải nghiệm bền vững',
      description: '[Điền nội dung] Mô tả giá trị cốt lõi thứ ba dành cho khách hàng.',
    },
  ];

  const pillars =
    Array.isArray(aboutCfg.pillars) && aboutCfg.pillars.length >= 3
      ? aboutCfg.pillars.slice(0, 3)
      : defaultPillars;

  const craftBody =
    aboutCfg.craftBody?.trim() ||
    '[Điền nội dung] Chia sẻ quy trình chọn vải, kiểm duyệt kỹ thuật và tiêu chuẩn hoàn thiện sản phẩm.';

  const commitmentReturn =
    aboutCfg.commitmentReturn?.trim() ||
    'Hỗ trợ đổi size hoặc đổi mẫu miễn phí trong vòng 07 ngày kể từ khi nhận hàng (sản phẩm còn nguyên tem mác, chưa qua sử dụng).';

  const commitmentShipping =
    aboutCfg.commitmentShipping?.trim() ||
    'Giao hàng tiêu chuẩn toàn quốc với đóng gói bảo vệ phom dáng; miễn phí vận chuyển theo chính sách đơn hàng hiện hành.';

  const displayAddress = address?.trim() || '[Điền nội dung địa chỉ]';
  const displayEmail = email?.trim() || '[Điền nội dung email]';
  const displayPhone = hotline?.trim() || '[Điền nội dung số điện thoại]';
  const displayHours = workingHours?.trim() || '[Điền nội dung giờ làm việc]';

  const pillarIcons = [Compass, Shield, Feather];

  return (
    <div className="w-full bg-[var(--bg)] text-[var(--text)] min-h-screen py-16 sm:py-24 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-20">
        {/* Editorial 1-line Serif Header */}
        <header className="space-y-4 border-b border-[var(--border)] pb-10">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--accent)]">
            VỀ CHÚNG TÔI · {siteName}
          </p>
          <div className="overflow-hidden">
            <h1
              style={{
                transitionProperty: reduced ? 'none' : 'transform, opacity',
                transitionDuration: reduced ? '0ms' : '700ms',
                transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                opacity: heroRevealed ? 1 : 0,
                transform: heroRevealed ? 'translate3d(0, 0, 0)' : 'translate3d(0, 24px, 0)',
              }}
              className="font-serif font-light text-3xl sm:text-5xl text-[var(--text-heading)] tracking-tight leading-tight"
            >
              {heroTitle}
            </h1>
          </div>
        </header>

        {/* Large Hero Image with Clip-Path Reveal */}
        <div
          style={{
            transitionProperty: reduced ? 'none' : 'clip-path, opacity',
            transitionDuration: reduced ? '0ms' : '900ms',
            transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
            clipPath: reduced || heroRevealed ? 'inset(0% 0% 0% 0%)' : 'inset(8% 0% 8% 0%)',
            opacity: heroRevealed ? 1 : 0.85,
          }}
          className="relative aspect-[16/9] rounded-xl overflow-hidden bg-[var(--bg-alt)] border border-[var(--border)] shadow-sm"
        >
          <img
            src={heroImage}
            alt={heroTitle}
            width={1600}
            height={900}
            className="w-full h-full object-cover"
          />
        </div>

        {/* 1. Câu chuyện thương hiệu */}
        <FadeUpBlock className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          <div className="md:col-span-4">
            <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--accent)] block mb-2">
              01 · Câu chuyện
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl text-[var(--text-heading)] font-light">
              {aboutCfg.storyHeading?.trim() || 'Câu chuyện thương hiệu'}
            </h2>
          </div>
          <div className="md:col-span-8 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed font-sans space-y-4">
            <p className="whitespace-pre-line">{storyBody}</p>
          </div>
        </FadeUpBlock>

        {/* 2. Giá trị cốt lõi (3 ý ngắn) */}
        <FadeUpBlock className="space-y-8 pt-10 border-t border-[var(--border)]" delayMs={60}>
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--accent)] block mb-2">
              02 · Giá trị cốt lõi
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl text-[var(--text-heading)] font-light">
              Ba nguyên tắc định hình thiết kế
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {pillars.map((pillar, idx) => {
              const Icon = pillarIcons[idx % pillarIcons.length];
              return (
                <div
                  key={pillar.title + idx}
                  className="p-6 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-3"
                >
                  <div className="w-10 h-10 rounded-lg bg-[var(--accent)]/10 flex items-center justify-center text-[var(--accent)]">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-serif text-lg text-[var(--text-heading)]">{pillar.title}</h3>
                  <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed font-sans">
                    {pillar.description}
                  </p>
                </div>
              );
            })}
          </div>
        </FadeUpBlock>

        {/* 3. Quy trình & Chất liệu */}
        <FadeUpBlock className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start pt-10 border-t border-[var(--border)]" delayMs={80}>
          <div className="md:col-span-4">
            <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--accent)] block mb-2">
              03 · Quy trình &amp; Chất liệu
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl text-[var(--text-heading)] font-light">
              {aboutCfg.craftHeading?.trim() || 'Tiêu chuẩn hoàn thiện'}
            </h2>
          </div>
          <div className="md:col-span-8 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed font-sans space-y-4">
            <p className="whitespace-pre-line">{craftBody}</p>
            <div className="pt-2">
              <Link
                to="/products"
                className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.16em] text-[var(--accent)] hover:underline"
              >
                <span>Khám phá danh mục sản phẩm</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </FadeUpBlock>

        {/* 4. Cam kết dịch vụ (từ chính sách hiện có) */}
        <FadeUpBlock className="space-y-8 pt-10 border-t border-[var(--border)]" delayMs={100}>
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--accent)] block mb-2">
              04 · Cam kết dịch vụ
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl text-[var(--text-heading)] font-light">
              Quyền lợi khách hàng minh bạch
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-xl bg-[var(--bg-alt)] border border-[var(--border)] space-y-3">
              <div className="flex items-center gap-2.5 text-[var(--accent)] font-mono text-xs uppercase tracking-wider">
                <RefreshCw className="w-4 h-4" />
                <span>Chính sách đổi trả</span>
              </div>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{commitmentReturn}</p>
              <Link
                to="/returns-refunds"
                className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--text-heading)] hover:text-[var(--accent)] underline"
              >
                <span>Xem chi tiết đổi trả</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            <div className="p-6 rounded-xl bg-[var(--bg-alt)] border border-[var(--border)] space-y-3">
              <div className="flex items-center gap-2.5 text-[var(--accent)] font-mono text-xs uppercase tracking-wider">
                <Truck className="w-4 h-4" />
                <span>Vận chuyển &amp; Giao nhận</span>
              </div>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{commitmentShipping}</p>
              <Link
                to="/support#shipping"
                className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--text-heading)] hover:text-[var(--accent)] underline"
              >
                <span>Xem hướng dẫn giao hàng</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          </div>
        </FadeUpBlock>

        {/* 5. Liên hệ (dữ liệu từ WebsiteSettings) */}
        <FadeUpBlock className="space-y-8 pt-10 border-t border-[var(--border)]" delayMs={120}>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--accent)] block mb-2">
                05 · Liên hệ
              </span>
              <h2 className="font-serif text-2xl sm:text-3xl text-[var(--text-heading)] font-light">
                Thông tin kết nối trực tiếp
              </h2>
            </div>
            <Link
              to="/contact"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[4px] bg-[var(--text-primary)] text-[var(--bg-page)] hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)] text-xs font-mono uppercase tracking-[0.14em] transition-colors w-fit"
            >
              <span>Gửi yêu cầu tư vấn</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-2">
              <MapPin className="w-4 h-4 text-[var(--accent)]" />
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Địa chỉ</div>
              <div className="text-sm text-[var(--text-primary)]">{displayAddress}</div>
            </div>
            <div className="p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-2">
              <Mail className="w-4 h-4 text-[var(--accent)]" />
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Email</div>
              <div className="text-sm text-[var(--text-primary)] break-all">{displayEmail}</div>
            </div>
            <div className="p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-2">
              <Phone className="w-4 h-4 text-[var(--accent)]" />
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Điện thoại</div>
              <div className="text-sm text-[var(--text-primary)]">{displayPhone}</div>
            </div>
            <div className="p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-2">
              <Clock className="w-4 h-4 text-[var(--accent)]" />
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Giờ làm việc</div>
              <div className="text-sm text-[var(--text-primary)]">{displayHours}</div>
            </div>
          </div>
        </FadeUpBlock>

        {/* 6. Liên kết nhanh tới Chính sách và FAQ */}
        <FadeUpBlock className="p-8 rounded-2xl bg-[var(--bg-alt)] border border-[var(--border)] space-y-4" delayMs={140}>
          <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--accent)]">
            Liên kết nhanh · Chính sách &amp; Hỗ trợ
          </div>
          <div className="flex flex-wrap gap-3 text-xs sm:text-sm font-sans">
            <Link
              to="/support#faq"
              className="px-4 py-2 rounded-[4px] bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text-primary)] transition-colors"
            >
              Câu hỏi thường gặp (FAQ)
            </Link>
            <Link
              to="/returns-refunds"
              className="px-4 py-2 rounded-[4px] bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text-primary)] transition-colors"
            >
              Chính sách đổi trả
            </Link>
            <Link
              to="/privacy-policy"
              className="px-4 py-2 rounded-[4px] bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text-primary)] transition-colors"
            >
              Chính sách bảo mật
            </Link>
            <Link
              to="/terms-of-service"
              className="px-4 py-2 rounded-[4px] bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text-primary)] transition-colors"
            >
              Điều khoản sử dụng
            </Link>
          </div>
        </FadeUpBlock>
      </div>
    </div>
  );
};
