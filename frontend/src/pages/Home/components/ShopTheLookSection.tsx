import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Plus, Check, X } from 'lucide-react';
import { formatCurrency } from '../../../shared/utils/formatters';
import { useCartStore } from '../../../shared/stores/useCartStore';

interface HotspotProduct {
  id: string;
  slug: string;
  name: string;
  category: string;
  badge: string;
  price: number;
  originalPrice?: number;
  image: string;
  colorName: string;
  colorHex: string;
  xPercent: number; // percentage from left
  yPercent: number; // percentage from top
  placement: 'top' | 'bottom' | 'left' | 'right';
}

interface CuratedLook {
  id: string;
  lookCode: string;
  title: string;
  subtitle: string;
  modelImage: string;
  hotspots: HotspotProduct[];
}

const CURATED_LOOKS: CuratedLook[] = [
  {
    id: 'look-fw26-01',
    lookCode: 'BỘ PHỐI 01 · SÀN DIỄN FW26',
    title: 'Cấu Trúc Kiến Trúc & Chi Tiết Lụa',
    subtitle: 'Sự giao thoa giữa phom dáng ve áo cứng cáp và độ rủ mềm mại của lụa charmeuse',
    modelImage: 'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&fm=webp&w=1200&h=1600&q=85',
    hotspots: [
      {
        id: 'hs-coat',
        slug: 'sculpted-wool-coat',
        name: 'Áo Khoác Dạ Kiến Trúc Len Nguyên Chất',
        category: 'Haute Couture FW26',
        badge: 'Runway FW26',
        price: 58500000,
        originalPrice: 67000000,
        image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&fm=webp&w=400&q=80',
        colorName: 'Đen Mã Não',
        colorHex: '#121215',
        xPercent: 52,
        yPercent: 26,
        placement: 'right',
      },
      {
        id: 'hs-blazer',
        slug: 'sculptural-corset-blazer',
        name: 'Áo Blazer Corset Điêu Khắc Peplum',
        category: 'Áo khoác & Măng tô',
        badge: 'Thủ công mỹ nghệ',
        price: 47500000,
        image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&fm=webp&w=400&q=80',
        colorName: 'Đen Dạ Khúc',
        colorHex: '#0B0B0D',
        xPercent: 46,
        yPercent: 48,
        placement: 'left',
      },
      {
        id: 'hs-tote',
        slug: 'obsidian-leather-tote',
        name: 'Túi Da Box Calfskin Lưu Trữ Độc Bản',
        category: 'Đồ da & Phụ kiện',
        badge: 'Đánh số series',
        price: 34000000,
        image: 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&fm=webp&w=400&q=80',
        colorName: 'Đen Thuộc Mộc',
        colorHex: '#181716',
        xPercent: 33,
        yPercent: 68,
        placement: 'right',
      },
    ],
  },
  {
    id: 'look-fw26-02',
    lookCode: 'BỘ PHỐI 02 · DẠ TIỆC GALA',
    title: 'Đầm Lụa Canh Xéo & Phụ Kiện Vàng Khối',
    subtitle: 'Nét thướt tha kinh điển của tơ tằm dệt Lyon kết hợp ánh kim loại điêu khắc',
    modelImage: 'https://images.unsplash.com/photo-1566174053879-31528523f8ae?auto=format&fit=crop&fm=webp&w=1200&h=1600&q=85',
    hotspots: [
      {
        id: 'hs-dress',
        slug: 'liquid-silk-evening-dress',
        name: 'Đầm Dạ Hội Lụa Tơ Tằm Cắt Xéo',
        category: 'Đầm dạ hội',
        badge: 'Bản giới hạn',
        price: 74000000,
        image: 'https://images.unsplash.com/photo-1566174053879-31528523f8ae?auto=format&fit=crop&fm=webp&w=400&q=80',
        colorName: 'Kem Champagne',
        colorHex: '#EAE2D0',
        xPercent: 54,
        yPercent: 42,
        placement: 'right',
      },
      {
        id: 'hs-jewelry',
        slug: 'liquid-silk-evening-dress',
        name: 'Khuyên Tai Giọt Lệ Đồng Khối Mạ Vàng',
        category: 'Trang sức điêu khắc',
        badge: 'Độc bản',
        price: 18500000,
        image: 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&fm=webp&w=400&q=80',
        colorName: 'Vàng Cổ Điển',
        colorHex: '#D4AF37',
        xPercent: 48,
        yPercent: 20,
        placement: 'left',
      },
      {
        id: 'hs-clutch',
        slug: 'obsidian-leather-tote',
        name: 'Ví Cầm Tay Minaudière Kim Loại',
        category: 'Phụ kiện dạ tiệc',
        badge: 'Atelier Archive',
        price: 26000000,
        image: 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&fm=webp&w=400&q=80',
        colorName: 'Đen Mã Não',
        colorHex: '#121215',
        xPercent: 36,
        yPercent: 72,
        placement: 'right',
      },
    ],
  },
];

export const ShopTheLookSection: React.FC = () => {
  const [activeLookIndex, setActiveLookIndex] = useState(0);
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(
    CURATED_LOOKS[0].hotspots[0].id
  );
  const [addedHotspotId, setAddedHotspotId] = useState<string | null>(null);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
      : false
  );

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const addItem = useCartStore((s) => s.addItem);
  const currentLook = CURATED_LOOKS[activeLookIndex];
  const selectedHotspot =
    currentLook.hotspots.find((h) => h.id === selectedHotspotId) || null;

  const handleQuickAdd = (product: HotspotProduct, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    addItem({
      productId: product.id,
      productSlug: product.slug,
      name: product.name,
      price: product.price,
      quantity: 1,
      selectedColor: product.colorName,
      selectedColorHex: product.colorHex,
      selectedSize: '38 FR (M)',
      image: product.image,
    });
    setAddedHotspotId(product.id);
    setTimeout(() => setAddedHotspotId(null), 1800);
  };

  return (
    <section
      id="shop-the-look"
      data-testid="section-shop-the-look"
      aria-labelledby="shop-the-look-heading"
      className="w-full bg-[#141311] text-[#FAF8F3] py-14 sm:py-20 lg:py-24 border-b border-white/10 transition-colors duration-300"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between pb-6 mb-8 sm:mb-12 border-b border-white/15 gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex items-center gap-3 text-[11px] font-mono uppercase tracking-[0.24em] text-[#F5E4A8]">
              <span className="font-bold">10</span>
              <span className="w-6 h-px bg-[#F5E4A8]/60" aria-hidden="true" />
              <span className="font-medium tracking-[0.22em]">
                PHỐI ĐỒ HOÀN CHỈNH · BỘ TRANG PHỤC MẪU
              </span>
            </div>
            <h2
              id="shop-the-look-heading"
              className="font-serif text-[clamp(1.75rem,4vw,3rem)] tracking-[-0.02em] font-normal text-[#FAF8F3]"
            >
              Một diện mạo, trọn vẹn tinh thần Maison
            </h2>
            <p className="text-xs sm:text-sm text-[#FAF8F3]/75 font-light leading-relaxed">
              Khám phá bản phối trang phục sàn diễn trọn vẹn. Chạm vào 3 điểm nhấp nháy trên người mẫu để mở thẻ sản phẩm và sở hữu từng thiết kế riêng lẻ.
            </p>
          </div>

          {/* Look Switcher Pills */}
          <div className="flex items-center gap-2 self-start md:self-end shrink-0 bg-black/40 p-1.5 rounded-full border border-white/10">
            {CURATED_LOOKS.map((look, idx) => (
              <button
                key={look.id}
                type="button"
                onClick={() => {
                  setActiveLookIndex(idx);
                  setSelectedHotspotId(look.hotspots[0].id);
                }}
                className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-mono uppercase tracking-[0.16em] transition-all cursor-pointer inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8] ${
                  activeLookIndex === idx
                    ? 'bg-[#F5E4A8] text-[#12110F] font-bold shadow-md'
                    : 'text-[#FAF8F3]/70 hover:text-white'
                }`}
              >
                {look.lookCode.split('·')[0].trim()}
              </button>
            ))}
          </div>
        </div>

        {/* 2-Column Split: Left 7 Cols (Model with 3 Pulsing Hotspots) + Right 5 Cols (Items Breakdown) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Column: Big Look Photo with 3 Pulsing Hotspots */}
          <div className="lg:col-span-7 relative aspect-[3/4] sm:aspect-[4/5] rounded-[3px] overflow-hidden border border-white/15 bg-[#181714] shadow-2xl">
            <img
              src={currentLook.modelImage}
              alt={currentLook.title}
              width={1200}
              height={1600}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover object-top"
            />
            {/* Subtle Gradient Shadow for Hotspot Legibility */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/25 pointer-events-none"
            />

            {/* Look Metadata Badge */}
            <div className="absolute top-4 left-4 z-10 pointer-events-none">
              <span className="text-[10px] font-mono uppercase tracking-[0.2em] px-3 py-1 bg-black/70 text-[#F5E4A8] border border-white/15 backdrop-blur-md rounded-[2px]">
                {currentLook.lookCode}
              </span>
            </div>

            {/* 3 CHẤM NHẤP NHÁY (3 Pulsing Hotspot Pins) */}
            {currentLook.hotspots.map((hotspot) => {
              const isSelected = selectedHotspotId === hotspot.id;
              return (
                <div
                  key={hotspot.id}
                  style={{ left: `${hotspot.xPercent}%`, top: `${hotspot.yPercent}%` }}
                  className="absolute z-20 -translate-x-1/2 -translate-y-1/2"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedHotspotId(isSelected ? null : hotspot.id)}
                    aria-label={`Xem sản phẩm: ${hotspot.name}`}
                    aria-expanded={isSelected}
                    className="group/pin relative min-w-[44px] min-h-[44px] sm:w-10 sm:h-10 flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8] focus-visible:ring-offset-2 focus-visible:ring-offset-black rounded-full"
                  >
                    {/* Concentric Animated Radar Ping (suppressed on reduced motion) */}
                    {!reducedMotion && (
                      <span className="absolute inset-0 rounded-full bg-[#F5E4A8] opacity-75 animate-ping pointer-events-none" />
                    )}
                    {/* Soft Ambient Glow (suppressed on reduced motion) */}
                    {!reducedMotion && (
                      <span className="absolute -inset-1 rounded-full bg-[#F5E4A8]/40 animate-pulse pointer-events-none" />
                    )}
                    {/* Center Core Pin */}
                    <span
                      className={`relative z-10 w-4 h-4 rounded-full border-2 transition-transform duration-200 shadow-xl flex items-center justify-center ${
                        isSelected
                          ? 'bg-[#F5E4A8] border-white scale-125 ring-4 ring-[#F5E4A8]/40'
                          : 'bg-[#FAF8F3] border-[#12110F] hover:scale-125'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#12110F]" />
                    </span>
                  </button>

                  {/* Desktop Inline Floating Popover Card when Hotspot Clicked */}
                  {isSelected && (
                    <div
                      className={`hidden sm:block absolute z-30 w-72 p-3.5 rounded-[3px] bg-[#181714]/95 text-[#FAF8F3] border border-[#F5E4A8]/50 shadow-2xl backdrop-blur-md transition-all ${
                        hotspot.placement === 'left'
                          ? 'right-full mr-3 top-1/2 -translate-y-1/2'
                          : 'left-full ml-3 top-1/2 -translate-y-1/2'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-2 pb-2 border-b border-white/10">
                        <span className="text-[9px] font-mono uppercase tracking-[0.18em] text-[#F5E4A8] truncate">
                          {hotspot.category}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedHotspotId(null);
                          }}
                          aria-label="Đóng thẻ sản phẩm"
                          className="text-white/60 hover:text-white"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-3 mb-3">
                        <img
                          src={hotspot.image}
                          alt={hotspot.name}
                          width={60}
                          height={60}
                          loading="lazy"
                          decoding="async"
                          className="w-14 h-14 rounded-[2px] object-cover border border-white/15 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <h4 className="font-serif text-xs leading-snug line-clamp-2 text-[#FAF8F3] mb-1">
                            {hotspot.name}
                          </h4>
                          <span className="font-mono text-xs font-semibold text-[#F5E4A8]">
                            {formatCurrency(hotspot.price)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-1 border-t border-white/10">
                        <Link
                          to={`/products/${hotspot.slug}`}
                          className="flex-1 py-1.5 text-center text-[10px] font-mono uppercase tracking-[0.16em] text-[#FAF8F3] hover:text-[#F5E4A8] border border-white/20 rounded-[2px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8]"
                        >
                          Chi tiết
                        </Link>
                        <button
                          type="button"
                          onClick={(e) => handleQuickAdd(hotspot, e)}
                          className="px-3 py-1.5 text-[10px] font-mono uppercase tracking-[0.16em] bg-[#F5E4A8] text-[#12110F] hover:bg-white rounded-[2px] font-bold transition-colors flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8]"
                        >
                          {addedHotspotId === hotspot.id ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Đã thêm</span>
                            </>
                          ) : (
                            <>
                              <Plus className="w-3 h-3" />
                              <span>Thêm giỏ</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Mobile Docked Popover Card (when a hotspot is selected on mobile) */}
            {selectedHotspot && (
              <div className="sm:hidden absolute inset-x-3 bottom-3 z-30 p-3 pr-14 rounded-[3px] bg-[#181714]/95 text-[#FAF8F3] border border-[#F5E4A8]/60 shadow-2xl backdrop-blur-md">
                <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-white/10">
                  <span className="text-[9px] font-mono uppercase tracking-[0.18em] text-[#F5E4A8]">
                    {selectedHotspot.badge} · {selectedHotspot.category}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedHotspotId(null)}
                    aria-label="Đóng"
                    className="text-white/60 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <Link
                    to={`/products/${selectedHotspot.slug}`}
                    className="flex items-center gap-2.5 min-w-0 flex-1"
                  >
                    <img
                      src={selectedHotspot.image}
                      alt={selectedHotspot.name}
                      width={44}
                      height={44}
                      loading="lazy"
                      decoding="async"
                      className="w-10 h-10 rounded-[2px] object-cover border border-white/15 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <h4 className="font-serif text-xs text-[#FAF8F3] truncate">
                        {selectedHotspot.name}
                      </h4>
                      <span className="font-mono text-xs font-semibold text-[#F5E4A8]">
                        {formatCurrency(selectedHotspot.price)}
                      </span>
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={(e) => handleQuickAdd(selectedHotspot, e)}
                    className="px-3 py-1.5 text-[10px] font-mono uppercase tracking-[0.16em] bg-[#F5E4A8] text-[#12110F] font-bold rounded-[2px] shrink-0"
                  >
                    {addedHotspotId === selectedHotspot.id ? 'Đã thêm' : 'Thêm giỏ'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: 3 Items Breakdown List & Mobile Popover Panel */}
          <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="space-y-1">
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#F5E4A8]">
                  DANH MỤC THIẾT KẾ TRONG BẢN PHỐI
                </span>
                <h3 className="font-serif text-2xl text-[#FAF8F3]">
                  {currentLook.title}
                </h3>
                <p className="text-xs text-[#FAF8F3]/70 font-light leading-relaxed">
                  {currentLook.subtitle}
                </p>
              </div>

              {/* List of 3 Hotspot Products */}
              <div className="space-y-3 pt-2">
                {currentLook.hotspots.map((item, idx) => {
                  const isSelected = selectedHotspotId === item.id;
                  return (
                    <div
                      key={item.id}
                      onClick={() => setSelectedHotspotId(item.id)}
                      className={`p-4 rounded-[3px] border transition-all duration-200 cursor-pointer flex items-center justify-between gap-4 ${
                        isSelected
                          ? 'bg-[#1C1A17] border-[#F5E4A8] shadow-lg ring-1 ring-[#F5E4A8]/30 -translate-x-1'
                          : 'bg-[#161512] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="relative shrink-0">
                          <img
                            src={item.image}
                            alt={item.name}
                            width={56}
                            height={56}
                            loading="lazy"
                            decoding="async"
                            className="w-14 h-14 rounded-[2px] object-cover border border-white/15"
                          />
                          <span className="absolute -top-1.5 -left-1.5 w-4 h-4 rounded-full bg-[#F5E4A8] text-[#12110F] text-[9px] font-mono font-bold flex items-center justify-center shadow">
                            0{idx + 1}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className="block text-[9px] font-mono uppercase tracking-[0.16em] text-[#F5E4A8] truncate">
                            {item.badge}
                          </span>
                          <h4 className="font-serif text-sm text-[#FAF8F3] line-clamp-1">
                            {item.name}
                          </h4>
                          <span className="block font-mono text-xs font-semibold text-[#FAF8F3]/90 pt-0.5">
                            {formatCurrency(item.price)}
                          </span>
                        </div>
                      </div>

                      {/* Quick Add Button */}
                      <button
                        type="button"
                        onClick={(e) => handleQuickAdd(item, e)}
                        aria-label={`Thêm ${item.name} vào giỏ hàng`}
                        className={`min-w-[44px] min-h-[44px] rounded-full border flex items-center justify-center shrink-0 transition-all ${
                          addedHotspotId === item.id
                            ? 'bg-green-600 border-green-600 text-white'
                            : 'border-white/20 text-[#FAF8F3] hover:border-[#F5E4A8] hover:text-[#F5E4A8]'
                        }`}
                      >
                        {addedHotspotId === item.id ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <Plus className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Total Look Purchase Bar */}
            <div className="p-5 rounded-[3px] bg-[#181714] border border-white/15 space-y-3">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-[#FAF8F3]/70 uppercase tracking-[0.16em]">
                  Tổng giá trị bản phối (3 món)
                </span>
                <span className="font-serif text-lg font-bold text-[#F5E4A8]">
                  {formatCurrency(
                    currentLook.hotspots.reduce((sum, item) => sum + item.price, 0)
                  )}
                </span>
              </div>
              <p className="text-[11px] text-[#FAF8F3]/60 font-light leading-relaxed">
                Đặc quyền miễn phí vận chuyển hỏa tốc bằng xe riêng chuyên dụng cùng cố vấn trang phục tận nơi.
              </p>
              <div className="pt-1 flex items-center gap-3">
                <Link
                  to="/collections"
                  className="w-full min-h-[44px] py-2.5 rounded-[2px] bg-[#FAF8F3] text-[#12110F] hover:bg-[#D4AF37] hover:text-[#121217] text-[11px] font-mono uppercase tracking-[0.18em] font-semibold transition-all duration-200 flex items-center justify-center gap-2 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8]"
                >
                  <span>Khám phá toàn bộ Lookbook</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
