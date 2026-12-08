import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Ruler, Sparkles, X } from 'lucide-react';
import { ModalPortal, useFocusTrap, useModal } from '@/shared/context/ModalContext';
import { SizeRecommendationResult, SizeMeasurementsInput } from '@/shared/api';

interface AvailableSizeOption {
  size: string;
  inStock: boolean;
  stockCount?: number;
}

interface SmartSizeModalProps {
  isOpen: boolean;
  isLoading: boolean;
  productName: string;
  colorName: string;
  recommendation: SizeRecommendationResult | null;
  apiError: string | null;
  availableSizes: AvailableSizeOption[];
  isAuthenticated: boolean;
  initialMeasurements?: SizeMeasurementsInput | null;
  onClose: () => void;
  onConfirmSize: (size: string) => void;
  onSubmitMeasurements: (measurements: SizeMeasurementsInput, saveProfile: boolean) => Promise<void>;
}

const FIT_OPTIONS: Array<{ value: 'slim' | 'regular' | 'relaxed' | 'oversized'; label: string }> = [
  { value: 'slim', label: 'Ôm (Slim)' },
  { value: 'regular', label: 'Chuẩn (Regular)' },
  { value: 'relaxed', label: 'Thoải mái (Relaxed)' },
  { value: 'oversized', label: 'Rộng (Oversized)' },
];

export const SmartSizeModal: React.FC<SmartSizeModalProps> = ({
  isOpen,
  isLoading,
  productName,
  colorName,
  recommendation,
  apiError,
  availableSizes,
  isAuthenticated,
  initialMeasurements,
  onClose,
  onConfirmSize,
  onSubmitMeasurements,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const { overlayZIndex, isTop } = useModal({
    id: 'smart-size-modal',
    isOpen,
    onClose,
  });
  useFocusTrap(modalRef, isOpen && isTop);

  const [showManualPicker, setShowManualPicker] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [chestCm, setChestCm] = useState('');
  const [waistCm, setWaistCm] = useState('');
  const [hipsCm, setHipsCm] = useState('');
  const [footLengthCm, setFootLengthCm] = useState('');
  const [fitPreference, setFitPreference] = useState<'slim' | 'regular' | 'relaxed' | 'oversized'>('regular');
  const [saveProfile, setSaveProfile] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setShowManualPicker(false);
    setFormError(null);
    setIsConfirming(false);
    if (initialMeasurements) {
      if (initialMeasurements.heightCm) setHeightCm(String(initialMeasurements.heightCm));
      if (initialMeasurements.weightKg) setWeightKg(String(initialMeasurements.weightKg));
      if (initialMeasurements.chestCm) setChestCm(String(initialMeasurements.chestCm));
      if (initialMeasurements.waistCm) setWaistCm(String(initialMeasurements.waistCm));
      if (initialMeasurements.hipsCm) setHipsCm(String(initialMeasurements.hipsCm));
      if (initialMeasurements.footLengthCm) setFootLengthCm(String(initialMeasurements.footLengthCm));
      if (initialMeasurements.fitPreference) setFitPreference(initialMeasurements.fitPreference);
    }
  }, [isOpen, initialMeasurements]);

  if (!isOpen) return null;

  const inStockSizes = availableSizes.filter((s) => s.inStock);

  const handleConfirm = (size: string) => {
    if (isConfirming) return;
    setIsConfirming(true);
    onConfirmSize(size);
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const h = Number(heightCm);
    const w = Number(weightKg);
    if (!Number.isFinite(h) || h < 100 || h > 250) {
      setFormError('Vui lòng nhập chiều cao hợp lệ (100 - 250 cm).');
      return;
    }
    if (!Number.isFinite(w) || w < 25 || w > 250) {
      setFormError('Vui lòng nhập cân nặng hợp lệ (25 - 250 kg).');
      return;
    }
    setFormError(null);
    setIsSubmitting(true);
    try {
      await onSubmitMeasurements(
        {
          heightCm: h,
          weightKg: w,
          ...(chestCm ? { chestCm: Number(chestCm) } : {}),
          ...(waistCm ? { waistCm: Number(waistCm) } : {}),
          ...(hipsCm ? { hipsCm: Number(hipsCm) } : {}),
          ...(footLengthCm ? { footLengthCm: Number(footLengthCm) } : {}),
          fitPreference,
        },
        saveProfile
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalPortal>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="smart-size-modal-title"
        style={{ zIndex: overlayZIndex }}
        onClick={onClose}
        className="fixed inset-0 bg-[#1A1A17]/55 backdrop-blur-sm flex items-center justify-center p-4 animate-[fadeIn_200ms_ease-out]"
      >
        <div
          ref={modalRef}
          tabIndex={-1}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-sm bg-[#FAF8F3] dark:bg-[var(--bg-card)] border border-[#D9E2D8] dark:border-[var(--border)] shadow-2xl p-6 sm:p-7 text-[#1A1A17] dark:text-[var(--text-primary)] focus:outline-none"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng gợi ý kích cỡ"
            className="absolute top-4 right-4 p-1.5 rounded-full text-[#536B5B] hover:bg-[#536B5B]/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Header Eyebrow */}
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#34483B]/10 text-[#34483B] dark:text-[#A8BFA9] text-[10.5px] font-mono uppercase tracking-[0.16em] mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Smart Size</span>
          </div>

          {/* 1. Loading State */}
          {isLoading && (
            <div className="py-8 text-center space-y-3">
              <div className="w-10 h-10 mx-auto rounded-full border-2 border-[#34483B]/20 border-t-[#34483B] animate-spin" />
              <p className="font-serif text-lg text-[#34483B] dark:text-[var(--text-heading)]">
                Đang xác định kích thước phù hợp...
              </p>
              <p className="text-xs text-[#536B5B] dark:text-[var(--text-muted)]">
                Đối chiếu số đo và bảng kích thước của {productName} ({colorName}).
              </p>
            </div>
          )}

          {/* 2. API Error Fallback -> Safe Manual Picker */}
          {!isLoading && apiError && (
            <div className="space-y-4">
              <h2 id="smart-size-modal-title" className="font-serif text-xl text-[#34483B] dark:text-[var(--text-heading)]">
                Chọn kích thước thủ công
              </h2>
              <p className="text-xs text-[#536B5B] dark:text-[var(--text-secondary)] leading-relaxed">
                Hệ thống gợi ý tạm thời gián đoạn ({apiError}). Quý khách vui lòng chọn trực tiếp kích cỡ còn hàng bên dưới:
              </p>
              <div className="flex flex-wrap gap-2">
                {inStockSizes.map((s) => (
                  <button
                    key={s.size}
                    type="button"
                    onClick={() => onConfirmSize(s.size)}
                    className="min-w-[52px] px-3.5 py-2 rounded-sm border border-[#34483B]/30 bg-white dark:bg-[var(--bg-alt)] hover:border-[#34483B] hover:bg-[#34483B] hover:text-[#FAF8F3] text-xs font-mono font-medium transition-colors cursor-pointer"
                  >
                    {s.size}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 3. Out of stock all sizes */}
          {!isLoading && !apiError && recommendation?.outOfStock && (
            <div className="space-y-4">
              <h2 id="smart-size-modal-title" className="font-serif text-xl text-[#34483B] dark:text-[var(--text-heading)]">
                Mẫu {colorName} hiện đã hết hàng
              </h2>
              <p className="text-xs text-[#536B5B] dark:text-[var(--text-secondary)]">
                Tất cả kích cỡ của mẫu này hiện không còn tồn kho. Quý khách vui lòng chọn màu khác hoặc quay lại sau.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 rounded-sm bg-[#34483B] text-[#FAF8F3] text-xs font-mono uppercase tracking-[0.14em] cursor-pointer"
              >
                Đóng
              </button>
            </div>
          )}

          {/* 4. First-time user: quick profile setup */}
          {!isLoading && !apiError && recommendation?.needsProfileInput && !showManualPicker && (
            <form onSubmit={handleProfileSubmit} className="space-y-4">
              <div>
                <h2 id="smart-size-modal-title" className="font-serif text-xl text-[#34483B] dark:text-[var(--text-heading)] leading-snug">
                  Thiết lập nhanh số đo để gợi ý size
                </h2>
                <p className="mt-1 text-xs text-[#536B5B] dark:text-[var(--text-secondary)] leading-relaxed">
                  Chỉ cần chiều cao và cân nặng, AI sẽ đối chiếu với bảng kích thước của {productName}.
                </p>
              </div>

              {formError && (
                <div className="p-2.5 rounded-sm bg-red-500/10 border border-red-500/25 text-[11.5px] text-red-700 dark:text-red-400">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10.5px] font-mono uppercase tracking-wider text-[#536B5B] mb-1">
                    Chiều cao (cm) *
                  </label>
                  <input
                    type="number"
                    min={100}
                    max={250}
                    required
                    placeholder="VD: 168"
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-[var(--input-bg)] border border-[#D9E2D8] dark:border-[var(--border)] focus:border-[#34483B] focus:outline-none rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-mono uppercase tracking-wider text-[#536B5B] mb-1">
                    Cân nặng (kg) *
                  </label>
                  <input
                    type="number"
                    min={25}
                    max={250}
                    required
                    placeholder="VD: 58"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-[var(--input-bg)] border border-[#D9E2D8] dark:border-[var(--border)] focus:border-[#34483B] focus:outline-none rounded-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] font-mono uppercase tracking-wider text-[#536B5B] mb-1">
                  Độ ôm mong muốn
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {FIT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setFitPreference(opt.value)}
                      className={`px-2.5 py-1.5 text-[11px] rounded-sm border text-left transition-colors cursor-pointer ${
                        fitPreference === opt.value
                          ? 'border-[#34483B] bg-[#34483B] text-[#FAF8F3]'
                          : 'border-[#D9E2D8] dark:border-[var(--border)] bg-white dark:bg-[var(--input-bg)] text-[#34483B] dark:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="inline-flex items-center gap-1.5 text-[11px] text-[#536B5B] hover:text-[#34483B] underline cursor-pointer"
              >
                <Ruler className="w-3.5 h-3.5" />
                <span>{showAdvanced ? 'Ẩn số đo chi tiết' : 'Bổ sung số đo chi tiết (tùy chọn)'}</span>
              </button>

              {showAdvanced && (
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <input
                    type="number"
                    placeholder="Vòng ngực (cm)"
                    value={chestCm}
                    onChange={(e) => setChestCm(e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-[var(--input-bg)] border border-[#D9E2D8] rounded-sm"
                  />
                  <input
                    type="number"
                    placeholder="Vòng eo (cm)"
                    value={waistCm}
                    onChange={(e) => setWaistCm(e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-[var(--input-bg)] border border-[#D9E2D8] rounded-sm"
                  />
                  <input
                    type="number"
                    placeholder="Vòng hông (cm)"
                    value={hipsCm}
                    onChange={(e) => setHipsCm(e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-[var(--input-bg)] border border-[#D9E2D8] rounded-sm"
                  />
                  <input
                    type="number"
                    step="0.5"
                    placeholder="Chiều dài chân (cm)"
                    value={footLengthCm}
                    onChange={(e) => setFootLengthCm(e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-[var(--input-bg)] border border-[#D9E2D8] rounded-sm"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 text-[11.5px] text-[#536B5B] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={saveProfile}
                  onChange={(e) => setSaveProfile(e.target.checked)}
                  className="rounded border-[#34483B] text-[#34483B] focus:ring-[#34483B]"
                />
                <span>
                  {isAuthenticated
                    ? 'Lưu vào hồ sơ kích thước của tôi cho lần mua sau'
                    : 'Ghi nhớ số đo trên trình duyệt cho lần mua sau'}
                </span>
              </label>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 px-4 rounded-sm bg-[#34483B] hover:bg-[#2A3B30] text-[#FAF8F3] text-xs font-mono uppercase tracking-[0.14em] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? 'Đang tính toán...' : 'Đề xuất size ngay'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowManualPicker(true)}
                  className="py-2.5 px-4 rounded-sm border border-[#34483B]/35 text-[#34483B] dark:text-[var(--text-primary)] hover:border-[#34483B] text-xs font-mono uppercase tracking-[0.12em] transition-colors cursor-pointer"
                >
                  Chọn size khác
                </button>
              </div>
            </form>
          )}

          {/* 5. Recommended Size Result */}
          {!isLoading && !apiError && recommendation?.recommendedSize && !showManualPicker && (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <h2 id="smart-size-modal-title" className="font-serif text-xl text-[#34483B] dark:text-[var(--text-heading)] leading-snug">
                  Chúng tôi đã tìm được kích thước phù hợp với bạn.
                </h2>
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#536B5B]">
                  {productName} · {colorName} · {recommendation.fitType}
                </p>
              </div>

              <div className="p-5 rounded-sm bg-[#F3EFE6] dark:bg-[var(--bg-alt)] border border-[#D9E2D8] dark:border-[var(--border)] text-center space-y-2">
                <div className="font-serif text-4xl tracking-[0.08em] text-[#34483B] dark:text-[var(--text-heading)]">
                  SIZE {recommendation.recommendedSize}
                </div>
                <p className="text-xs text-[#536B5B] dark:text-[var(--text-secondary)] leading-relaxed">
                  {recommendation.reason}
                </p>
                <div className="pt-1 flex items-center justify-center gap-2 text-[10.5px] font-mono text-[#536B5B]">
                  <span>Độ tin cậy: {Math.round((recommendation.confidence || 0) * 100)}%</span>
                  <span>•</span>
                  <span className="text-[#34483B] dark:text-[#A8BFA9]">Còn hàng</span>
                </div>
              </div>

              {recommendation.needsConfirmation && (
                <div className="flex items-start gap-2 p-3 rounded-sm bg-amber-500/10 border border-amber-500/30 text-[11.5px] text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Độ tin cậy đang ở mức tham khảo. Bạn nên xác nhận lại số đo hoặc chọn size khác nếu muốn cảm giác mặc rộng/ôm hơn.
                  </span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  disabled={isConfirming}
                  onClick={() => handleConfirm(recommendation.recommendedSize!)}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-sm bg-[#34483B] hover:bg-[#2A3B30] text-[#FAF8F3] text-xs font-mono uppercase tracking-[0.14em] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Check className="w-4 h-4" />
                  <span>Sử dụng size này</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowManualPicker(true)}
                  className="py-3 px-4 rounded-sm border border-[#34483B]/35 text-[#34483B] dark:text-[var(--text-primary)] hover:border-[#34483B] text-xs font-mono uppercase tracking-[0.12em] transition-colors cursor-pointer"
                >
                  Chọn size khác
                </button>
              </div>
            </div>
          )}

          {/* 6. Manual Size Picker (when user clicks "Chọn size khác") */}
          {!isLoading && !apiError && showManualPicker && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 id="smart-size-modal-title" className="font-serif text-xl text-[#34483B] dark:text-[var(--text-heading)]">
                  Chọn kích thước còn hàng
                </h2>
                {recommendation?.recommendedSize && (
                  <button
                    type="button"
                    onClick={() => setShowManualPicker(false)}
                    className="text-[11px] text-[#536B5B] hover:text-[#34483B] underline cursor-pointer"
                  >
                    Quay lại gợi ý
                  </button>
                )}
              </div>
              <p className="text-xs text-[#536B5B] dark:text-[var(--text-secondary)]">
                Chọn kích cỡ bạn muốn thêm vào giỏ hàng cho mẫu {colorName}:
              </p>
              <div className="flex flex-wrap gap-2">
                {availableSizes.map((s) => (
                  <button
                    key={s.size}
                    type="button"
                    disabled={!s.inStock || isConfirming}
                    onClick={() => handleConfirm(s.size)}
                    className={`min-w-[56px] px-3.5 py-2.5 rounded-sm border text-xs font-mono transition-colors ${
                      s.inStock
                        ? s.size === recommendation?.recommendedSize
                          ? 'border-[#34483B] bg-[#34483B]/10 text-[#34483B] hover:bg-[#34483B] hover:text-[#FAF8F3] font-semibold cursor-pointer'
                          : 'border-[#D9E2D8] dark:border-[var(--border)] bg-white dark:bg-[var(--bg-alt)] hover:border-[#34483B] hover:bg-[#34483B] hover:text-[#FAF8F3] cursor-pointer'
                        : 'border-dashed border-gray-300 text-gray-400 opacity-50 cursor-not-allowed line-through'
                    }`}
                  >
                    {s.size}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </ModalPortal>
  );
};
