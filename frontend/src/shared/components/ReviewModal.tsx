import React, { useState, useRef, useEffect } from 'react';
import { Star, Upload, X, CheckCircle2, RotateCw, AlertCircle, Image as ImageIcon, ShieldCheck } from 'lucide-react';
import { reviewsApi } from '../api';
import { useToastStore } from '../stores/useToastStore';

interface ReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  productId: string;
  productName: string;
  orderId: string;
  onSuccess?: () => void;
}

interface SelectedImage {
  id: string;
  file: File;
  previewUrl: string;
  sizeFormatted: string;
  progress: number;
}

export const ReviewModal: React.FC<ReviewModalProps> = ({
  isOpen,
  onClose,
  productId,
  productName,
  orderId,
  onSuccess,
}) => {
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [selectedImages, setSelectedImages] = useState<SelectedImage[]>([]);
  const [consentToDisplay, setConsentToDisplay] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const addToast = useToastStore((s) => s.addToast);

  // Reset form when modal opens
  useEffect(() => {
    if (isOpen) {
      setRating(5);
      setHoverRating(0);
      setComment('');
      setSelectedImages([]);
      setConsentToDisplay(false);
      setErrorMessage('');
      setIsLoading(false);
      setIsSuccess(false);
    }
  }, [isOpen]);

  // Clean up object URLs on unmount or images change
  useEffect(() => {
    return () => {
      selectedImages.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    };
  }, [selectedImages]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onClose]);

  if (!isOpen) return null;

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const processFiles = (files: FileList | File[]) => {
    setErrorMessage('');
    const validExtensions = ['image/jpeg', 'image/png', 'image/webp'];
    const maxSizeBytes = 5 * 1024 * 1024; // 5MB
    const fileArray = Array.from(files);

    const availableSlots = 3 - selectedImages.length;
    if (availableSlots <= 0) {
      setErrorMessage('Quý khách chỉ có thể tải lên tối đa 3 hình ảnh cho mỗi đánh giá.');
      return;
    }

    if (fileArray.length > availableSlots) {
      setErrorMessage(`Quý khách chỉ có thể chọn thêm tối đa ${availableSlots} ảnh nữa (tổng 3 ảnh).`);
    }

    const filesToAdd = fileArray.slice(0, availableSlots);
    const newItems: SelectedImage[] = [];

    for (const file of filesToAdd) {
      if (!validExtensions.includes(file.type)) {
        setErrorMessage(`Tệp "${file.name}" không hợp lệ. Chỉ chấp nhận định dạng JPG, PNG hoặc WebP.`);
        return;
      }
      if (file.size > maxSizeBytes) {
        setErrorMessage(`Tệp "${file.name}" vượt quá dung lượng tối đa 5MB (${formatFileSize(file.size)}).`);
        return;
      }

      newItems.push({
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        sizeFormatted: formatFileSize(file.size),
        progress: 100, // Ready for upload
      });
    }

    setSelectedImages((prev) => [...prev, ...newItems]);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFiles(e.target.files);
      // Reset input value so re-selecting same file triggers onChange
      e.target.value = '';
    }
  };

  const handleRemoveImage = (idToRemove: string) => {
    setSelectedImages((prev) => {
      const item = prev.find((img) => img.id === idToRemove);
      if (item) URL.revokeObjectURL(item.previewUrl);
      return prev.filter((img) => img.id !== idToRemove);
    });
    setErrorMessage('');
  };

  const getRatingLabel = (stars: number): string => {
    switch (stars) {
      case 5:
        return 'Tuyệt hảo — Vượt trên kỳ vọng';
      case 4:
        return 'Rất hài lòng — Đường may & chất vải chuẩn mực';
      case 3:
        return 'Hài lòng — Đúng với mong đợi';
      case 2:
        return 'Cần cải thiện — Chưa thật sự vừa vặn';
      case 1:
        return 'Chưa hài lòng — Không như kỳ vọng';
      default:
        return '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (rating < 1 || rating > 5) {
      setErrorMessage('Vui lòng chọn số sao đánh giá (từ 1 đến 5 sao).');
      return;
    }

    if (!comment.trim()) {
      setErrorMessage('Vui lòng chia sẻ cảm nhận thực tế về chất liệu, đường may hoặc phom dáng sản phẩm.');
      return;
    }

    if (comment.length > 500) {
      setErrorMessage(`Nội dung đánh giá không được vượt quá 500 ký tự (hiện tại: ${comment.length} ký tự).`);
      return;
    }

    if (!consentToDisplay) {
      setErrorMessage('Quý khách vui lòng đánh dấu đồng ý cho Atelier dùng ảnh này trên website.');
      return;
    }

    if (!orderId) {
      setErrorMessage('Không xác định được mã đơn hàng đã nhận. Vui lòng thử lại từ trang lịch sử đơn hàng.');
      return;
    }

    setIsLoading(true);

    try {
      const formData = new FormData();
      formData.append('productId', productId);
      formData.append('orderId', orderId);
      formData.append('rating', String(rating));
      formData.append('comment', comment.trim());
      formData.append('consentToDisplay', 'true');

      selectedImages.forEach((img) => {
        formData.append('images', img.file);
      });

      await reviewsApi.createReview(formData);

      setIsLoading(false);
      setIsSuccess(true);
      addToast({
        type: 'success',
        title: 'Gửi đánh giá thành công',
        message: 'Trân trọng cảm ơn quý khách. Đánh giá đang chờ ban kiểm duyệt phê duyệt.',
      });

      if (onSuccess) {
        onSuccess();
      }
    } catch (err: any) {
      setIsLoading(false);
      const serverMsg =
        err?.data?.message ||
        err?.response?.data?.message ||
        err?.message ||
        'Có lỗi xảy ra khi gửi đánh giá. Vui lòng kiểm tra lại.';
      setErrorMessage(serverMsg);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-fade-in"
      onClick={() => {
        if (!isLoading) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Modal viết đánh giá"
    >
      <div
        className="relative w-full max-w-xl bg-[var(--surface)] border border-[var(--border)] shadow-2xl rounded-2xl p-6 sm:p-8 space-y-6 my-auto transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        {isSuccess ? (
          /* ================= SUCCESS STATE ================= */
          <div className="py-6 sm:py-8 text-center space-y-5 animate-fade-in">
            <div className="w-16 h-16 rounded-full bg-[var(--accent)]/15 border border-[var(--accent)]/40 text-[var(--accent)] mx-auto flex items-center justify-center shadow-inner">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div className="space-y-2">
              <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-[var(--accent)] font-semibold">
                ATELIER VÉRITÉ · TIÊU CHUẨN THẨM ĐỊNH
              </span>
              <h3 className="font-serif text-2xl sm:text-3xl text-[var(--text)] font-medium">
                Đánh Giá Đang Chờ Duyệt
              </h3>
            </div>

            <p className="text-xs sm:text-sm text-[var(--text-muted)] font-light leading-relaxed max-w-md mx-auto">
              Trân trọng cảm ơn quý khách đã thẩm định và gửi cảm nhận chân thực cùng hình ảnh cho tác phẩm{' '}
              <strong className="text-[var(--text)] font-medium">{productName}</strong>.
              Ban biên tập Atelier sẽ duyệt nội dung trước khi hiển thị công khai trên website.
            </p>

            <div className="pt-4 flex justify-center">
              <button
                type="button"
                onClick={onClose}
                className="px-8 py-3 bg-[var(--accent)] hover:bg-[#9E7B15] text-[var(--accent-contrast)] text-xs uppercase tracking-widest font-semibold rounded-xl transition-all shadow-md cursor-pointer"
              >
                Hoàn Tất &amp; Đóng
              </button>
            </div>
          </div>
        ) : (
          /* ================= FORM STATE ================= */
          <div className="space-y-6">
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-4 border-b border-[var(--border)]">
              <div>
                <span className="text-[10px] uppercase font-mono tracking-[0.25em] text-[var(--accent)] font-semibold block mb-1">
                  ATELIER VÉRITÉ · CẢM NHẬN HỘI VIÊN
                </span>
                <h3 className="font-serif text-xl sm:text-2xl text-[var(--text)] font-medium">
                  Viết Đánh Giá Sản Phẩm
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5 line-clamp-1 font-light">
                  {productName}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                disabled={isLoading}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg-alt)] transition-colors cursor-pointer disabled:opacity-40"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Error Banner */}
            {errorMessage && (
              <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400 flex items-start gap-2.5 animate-fade-in">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5 text-xs">
              {/* 1. Star Rating Selector */}
              <div className="p-4 rounded-xl bg-[var(--bg-alt)] border border-[var(--border)] text-center space-y-2">
                <label className="block text-[11px] uppercase tracking-wider font-mono text-[var(--text-muted)]">
                  Mức độ hài lòng của quý khách <span className="text-[var(--accent)]">*</span>
                </label>
                <div className="flex items-center justify-center gap-2 pt-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      onClick={() => setRating(star)}
                      className="p-1 focus:outline-none transition-transform hover:scale-125 cursor-pointer"
                      aria-label={`${star} sao`}
                    >
                      <Star
                        className={`w-7 h-7 sm:w-8 sm:h-8 transition-colors ${
                          (hoverRating || rating) >= star
                            ? 'text-[var(--accent)] fill-[var(--accent)]'
                            : 'text-[var(--border)]'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <p className="text-xs font-serif text-[var(--accent)] font-medium">
                  {getRatingLabel(hoverRating || rating)}
                </p>
              </div>

              {/* 2. Comment Textarea (max 500 chars) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] uppercase tracking-wider font-mono text-[var(--text-muted)]">
                    Nhận xét chi tiết <span className="text-[var(--accent)]">*</span>
                  </label>
                  <span
                    className={`text-[10px] font-mono ${
                      comment.length > 500
                        ? 'text-red-500 font-bold'
                        : comment.length >= 450
                        ? 'text-amber-500'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {comment.length} / 500 ký tự
                  </span>
                </div>
                <textarea
                  rows={4}
                  maxLength={500}
                  value={comment}
                  onChange={(e) => {
                    setComment(e.target.value);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="Chia sẻ trải nghiệm thực tế về chất liệu, độ thoải mái khi mặc, đường may và độ hoàn thiện của sản phẩm..."
                  className="w-full p-3.5 text-xs bg-[var(--bg-alt)] border border-[var(--border)] focus:border-[var(--accent)] text-[var(--text)] placeholder-[var(--text-muted)] focus:outline-none rounded-xl transition-colors leading-relaxed resize-none"
                  required
                />
              </div>

              {/* 3. Image Upload Section (max 3 images, drag & drop, delete individual) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] uppercase tracking-wider font-mono text-[var(--text-muted)] flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Hình ảnh thực tế (Tối đa 3 ảnh)</span>
                  </label>
                  <span className="text-[10px] font-mono text-[var(--text-muted)]">
                    {selectedImages.length} / 3 ảnh
                  </span>
                </div>

                {/* Drag & Drop Zone */}
                {selectedImages.length < 3 && (
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`p-5 rounded-xl border-2 border-dashed transition-all cursor-pointer text-center space-y-2 ${
                      isDragging
                        ? 'border-[var(--accent)] bg-[var(--accent)]/10'
                        : 'border-[var(--border)] hover:border-[var(--accent)]/50 bg-[var(--bg-alt)]/50'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={handleFileInputChange}
                    />
                    <Upload className="w-6 h-6 text-[var(--accent)] mx-auto opacity-80" />
                    <div className="space-y-1">
                      <p className="text-xs text-[var(--text)] font-medium">
                        Kéo thả ảnh vào đây, hoặc <span className="text-[var(--accent)] underline">chọn từ thiết bị</span>
                      </p>
                      <p className="text-[10px] text-[var(--text-muted)] font-mono">
                        Định dạng: JPG, PNG, WebP • Tối đa 5MB mỗi ảnh
                      </p>
                    </div>
                  </div>
                )}

                {/* Previews Grid */}
                {selectedImages.length > 0 && (
                  <div className="grid grid-cols-3 gap-3 pt-2">
                    {selectedImages.map((img) => (
                      <div
                        key={img.id}
                        className="relative group rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--bg-alt)] aspect-square shadow-sm"
                      >
                        <img
                          src={img.previewUrl}
                          alt="Xem trước ảnh"
                          className="w-full h-full object-cover transition-transform group-hover:scale-105"
                        />
                        {/* Remove Button */}
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(img.id)}
                          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/70 hover:bg-red-600 text-white transition-colors cursor-pointer shadow-md"
                          title="Xóa ảnh này"
                          aria-label="Xóa ảnh này"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                        {/* File Size & Progress Info */}
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-1.5 text-[9px] font-mono text-white/90">
                          <div className="flex justify-between items-center">
                            <span className="truncate max-w-[65px]">{img.file.name}</span>
                            <span>{img.sizeFormatted}</span>
                          </div>
                          {/* Progress bar */}
                          <div className="w-full bg-white/20 h-1 rounded-full overflow-hidden mt-1">
                            <div
                              className="bg-[var(--accent)] h-full transition-all duration-300"
                              style={{ width: `${img.progress}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 4. Mandatory Consent Checkbox */}
              <div className="p-3.5 rounded-xl bg-[var(--bg-alt)] border border-[var(--border)] space-y-2">
                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={consentToDisplay}
                    onChange={(e) => {
                      setConsentToDisplay(e.target.checked);
                      if (e.target.checked && errorMessage.includes('đồng ý')) {
                        setErrorMessage('');
                      }
                    }}
                    className="w-4 h-4 rounded mt-0.5 accent-[var(--accent)] cursor-pointer shrink-0"
                    required
                  />
                  <div className="text-xs text-[var(--text)] leading-relaxed">
                    <span className="font-medium">
                      Tôi đồng ý cho Atelier dùng ảnh này trên website
                    </span>
                    <span className="text-[var(--accent)] ml-1 font-semibold">*</span>
                    <p className="text-[11px] text-[var(--text-muted)] font-light mt-0.5">
                      Ảnh và cảm nhận sẽ được đăng tải công khai cùng chứng thực Khách hàng đã mua hàng.
                    </p>
                  </div>
                </label>
              </div>

              {/* 5. Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isLoading}
                  className="px-5 py-2.5 rounded-xl border border-[var(--border)] text-xs uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg-alt)] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Hủy Bỏ
                </button>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="px-6 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[#9E7B15] text-xs uppercase tracking-widest font-semibold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isLoading ? (
                    <>
                      <RotateCw className="w-4 h-4 animate-spin" />
                      <span>Đang Tải Lên...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Gửi Đánh Giá</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
