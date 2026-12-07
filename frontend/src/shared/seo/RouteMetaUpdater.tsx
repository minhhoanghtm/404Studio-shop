import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useWebsiteSettingsStore } from '../stores/useWebsiteSettingsStore';

interface RouteMetaEntry {
  title: string;
  description: string;
  robots?: 'index, follow' | 'noindex, nofollow';
}

const DEFAULT_META: RouteMetaEntry = {
  title: 'ATELIER VÉRITÉ — Thời Trang Haute Couture & May Mặc Kiến Trúc Đương Đại',
  description:
    'Thương hiệu thời trang Haute Couture đương đại Atelier Vérité — May đo kiến trúc, chất liệu tuyển chọn và phụ kiện thủ công cao cấp.',
  robots: 'index, follow',
};

const EXACT_ROUTES: Record<string, RouteMetaEntry> = {
  '/': DEFAULT_META,
  '/products': {
    title: 'Kho Lưu Trữ Tác Phẩm | Atelier Vérité',
    description:
      'Khám phá bộ sưu tập trang phục may đo kiến trúc, thời trang nữ, thời trang nam, phụ kiện da và Haute Couture tại Atelier Vérité.',
    robots: 'index, follow',
  },
  '/collections': {
    title: 'Bộ Sưu Tập & Chiến Dịch | Atelier Vérité',
    description: 'Các bộ sưu tập thời trang theo mùa và phiên bản giới hạn từ Atelier Vérité.',
    robots: 'index, follow',
  },
  '/lookbooks': {
    title: 'Lookbook Editorial | Atelier Vérité',
    description: 'Ấn phẩm hình ảnh nghệ thuật và phom dáng may đo mới nhất của Atelier Vérité.',
    robots: 'index, follow',
  },
  '/about': {
    title: 'Câu Chuyện Maison & Triết Lý Thủ Công | Atelier Vérité',
    description: 'Hành trình kiến tạo phong cách Quiet Luxury và chuẩn mực may đo tại Atelier Vérité.',
    robots: 'index, follow',
  },
  '/journal': {
    title: 'Tạp Chí Thời Trang Atelier | Atelier Vérité',
    description: 'Góc nhìn chất liệu, lịch sử phom dáng và đối thoại nghệ thuật đương đại.',
    robots: 'index, follow',
  },
  '/vouchers': {
    title: 'Đặc Quyền & Phiếu Ưu Đãi | Atelier Vérité',
    description: 'Ưu đãi dành riêng cho khách hàng và hội viên Atelier Vérité.',
    robots: 'index, follow',
  },
  '/sale': {
    title: 'Đợt Phát Hành Đặc Biệt | Atelier Vérité',
    description: 'Các thiết kế chọn lọc với mức giá đặc quyền theo mùa từ Atelier Vérité.',
    robots: 'index, follow',
  },
  '/contact': {
    title: 'Liên Hệ Salon & Boutique | Atelier Vérité',
    description: 'Kết nối trực tiếp với Salon Atelier Vérité để đặt lịch tư vấn may đo cá nhân.',
    robots: 'index, follow',
  },
  '/support': {
    title: 'Chăm Sóc Khách Hàng & Hướng Dẫn | Atelier Vérité',
    description: 'Giải đáp chính sách đổi trả, bảo quản chất liệu và hỗ trợ đơn hàng Atelier Vérité.',
    robots: 'index, follow',
  },
  '/privacy-policy': {
    title: 'Chính Sách Bảo Mật | Atelier Vérité',
    description: 'Cam kết bảo vệ dữ liệu cá nhân và quyền riêng tư của khách hàng Atelier Vérité.',
    robots: 'index, follow',
  },
  '/terms-of-service': {
    title: 'Điều Khoản Sử Dụng | Atelier Vérité',
    description: 'Quy định sử dụng dịch vụ và giao dịch trực tuyến tại Atelier Vérité.',
    robots: 'index, follow',
  },
  '/cookie-policy': {
    title: 'Chính Sách Cookie | Atelier Vérité',
    description: 'Quản lý tùy chọn cookie và nguyên tắc Chặn trước (Prior Consent) tại Atelier Vérité.',
    robots: 'index, follow',
  },
  '/returns-refunds': {
    title: 'Chính Sách Đổi Trả & Hoàn Tiền | Atelier Vérité',
    description: 'Quy trình đổi size, hoàn trả và bảo hành thiết kế tại Atelier Vérité.',
    robots: 'index, follow',
  },
  '/data-privacy': {
    title: 'Trung Tâm Quyền Riêng Tư Dữ Liệu | Atelier Vérité',
    description: 'Thực thi quyền kiểm soát, xuất và xóa dữ liệu cá nhân theo Luật 91/2025/QH15.',
    robots: 'index, follow',
  },
  '/cart': {
    title: 'Túi Mua Sắm | Atelier Vérité',
    description: 'Kiểm tra sản phẩm đã chọn và áp dụng mã ưu đãi trước khi thanh toán.',
    robots: 'noindex, nofollow',
  },
  '/checkout': {
    title: 'Hoàn Tất Đơn Hàng | Atelier Vérité',
    description: 'Thanh toán an toàn với báo giá xác thực từ máy chủ Atelier Vérité.',
    robots: 'noindex, nofollow',
  },
  '/login': {
    title: 'Đăng Nhập Tài Khoản Patron | Atelier Vérité',
    description: 'Đăng nhập để quản lý đơn hàng, sổ địa chỉ và đặc quyền thành viên.',
    robots: 'noindex, nofollow',
  },
  '/register': {
    title: 'Đăng Ký Thành Viên | Atelier Vérité',
    description: 'Tạo tài khoản Atelier Vérité để nhận đặc quyền và theo dõi đơn hàng.',
    robots: 'noindex, nofollow',
  },
  '/search': {
    title: 'Tìm Kiếm Thiết Kế | Atelier Vérité',
    description: 'Tìm kiếm sản phẩm và bộ sưu tập tại Atelier Vérité.',
    robots: 'noindex, nofollow',
  },
};

function resolveRouteMeta(pathname: string): RouteMetaEntry {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (EXACT_ROUTES[clean]) return EXACT_ROUTES[clean];

  if (clean.startsWith('/admin')) {
    return {
      title: 'Cổng Quản Trị Điều Hành | Atelier Vérité',
      description: 'Hệ thống quản trị vận hành nội bộ Atelier Vérité Ops OS.',
      robots: 'noindex, nofollow',
    };
  }
  if (
    clean.startsWith('/account') ||
    clean.startsWith('/orders') ||
    clean.startsWith('/payment') ||
    clean.startsWith('/order-') ||
    clean === '/forgot-password' ||
    clean === '/verify-otp' ||
    clean.startsWith('/reset-password') ||
    clean === '/wishlist'
  ) {
    return {
      title: 'Không Gian Khách Hàng Patron | Atelier Vérité',
      description: 'Quản lý hồ sơ, đơn hàng và đặc quyền hội viên Atelier Vérité.',
      robots: 'noindex, nofollow',
    };
  }
  if (clean.startsWith('/products/')) {
    return {
      title: 'Chi Tiết Thiết Kế | Atelier Vérité',
      description: 'Thông số phom dáng, chất liệu, màu sắc và kích cỡ thiết kế Atelier Vérité.',
      robots: 'index, follow',
    };
  }
  if (clean.startsWith('/collections/')) {
    return {
      title: 'Bộ Sưu Tập Chọn Lọc | Atelier Vérité',
      description: 'Chi tiết bộ sưu tập thời trang cao cấp Atelier Vérité.',
      robots: 'index, follow',
    };
  }
  if (clean.startsWith('/journal/')) {
    return {
      title: 'Bài Viết Editorial | Atelier Vérité',
      description: 'Tạp chí phong cách và kỹ nghệ chế tác Atelier Vérité.',
      robots: 'index, follow',
    };
  }
  return DEFAULT_META;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertIconLink(rel: 'icon' | 'apple-touch-icon', href: string) {
  if (typeof document === 'undefined' || !href) return;
  let link = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', rel);
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function applyBrandName(text: string, siteName: string): string {
  const brand = siteName.trim() || 'Atelier Vérité';
  return text
    .replace(/ATELIER VÉRITÉ/g, brand.toUpperCase())
    .replace(/Atelier Vérité/g, brand);
}

export const RouteMetaUpdater: React.FC = () => {
  const { pathname } = useLocation();
  const siteName = useWebsiteSettingsStore((s) => s.siteName);
  const siteDescription = useWebsiteSettingsStore((s) => s.siteDescription);
  const logoUrl = useWebsiteSettingsStore((s) => s.logoUrl);
  const faviconUrl = useWebsiteSettingsStore((s) => s.faviconUrl);
  const metaTitle = useWebsiteSettingsStore((s) => s.metaTitle);
  const metaDescription = useWebsiteSettingsStore((s) => s.metaDescription);

  useEffect(() => {
    const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
    const baseMeta = resolveRouteMeta(pathname);
    const title =
      clean === '/' && metaTitle
        ? applyBrandName(metaTitle, siteName)
        : applyBrandName(baseMeta.title, siteName);
    const description =
      clean === '/' && (metaDescription || siteDescription)
        ? applyBrandName(metaDescription || siteDescription, siteName)
        : applyBrandName(baseMeta.description, siteName);

    document.title = title;
    upsertMeta('name', 'description', description);
    upsertMeta('name', 'robots', baseMeta.robots || 'index, follow');
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    if (typeof window !== 'undefined' && window.location?.origin) {
      upsertCanonical(`${window.location.origin}${pathname}`);
    }
  }, [pathname, siteName, siteDescription, metaTitle, metaDescription]);

  useEffect(() => {
    const tabIcon = faviconUrl || logoUrl;
    if (tabIcon) {
      upsertIconLink('icon', tabIcon);
      upsertIconLink('apple-touch-icon', tabIcon);
    }
  }, [faviconUrl, logoUrl]);

  return null;
};
