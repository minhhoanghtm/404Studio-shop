import React, { useEffect, useCallback, useRef } from 'react';
import { X, ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { ModalPortal, useFocusTrap, useModal } from '../context/ModalContext';

interface ReviewLightboxProps {
  isOpen: boolean;
  onClose: () => void;
  images: string[];
  initialIndex?: number;
  authorName?: string;
  rating?: number;
}

export const ReviewLightbox: React.FC<ReviewLightboxProps> = ({
  isOpen,
  onClose,
  images,
  initialIndex = 0,
  authorName,
  rating,
}) => {
  const [currentIndex, setCurrentIndex] = React.useState(initialIndex);
  const dialogRef = useRef<HTMLDivElement>(null);

  const { overlayZIndex, isTop } = useModal({
    id: 'review-lightbox-modal',
    isOpen: isOpen && images.length > 0,
    onClose,
  });
  useFocusTrap(dialogRef, isOpen && images.length > 0 && isTop);

  useEffect(() => {
    setCurrentIndex(initialIndex);
  }, [initialIndex, isOpen]);

  const handlePrev = useCallback(() => {
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : images.length - 1));
  }, [images.length]);

  const handleNext = useCallback(() => {
    setCurrentIndex((prev) => (prev < images.length - 1 ? prev + 1 : 0));
  }, [images.length]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') handlePrev();
      if (e.key === 'ArrowRight') handleNext();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handlePrev, handleNext]);

  if (!isOpen || images.length === 0) return null;

  const currentSrc = images[currentIndex];

  return (
    <ModalPortal>
      <div
        ref={dialogRef}
        tabIndex={-1}
        style={{ zIndex: overlayZIndex }}
        className="fixed inset-0 bg-black/92 backdrop-blur-sm flex flex-col items-center justify-between p-4 sm:p-6 transition-opacity duration-200 select-none focus:outline-none"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label="Xem ảnh phóng to"
      >
      {/* Top Header Bar */}
      <div
        className="w-full flex items-center justify-between text-neutral-300 z-10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs uppercase tracking-widest text-[var(--accent)] font-semibold">
            ATELIER VÉRITÉ · ẢNH THẨM ĐỊNH
          </span>
          {images.length > 1 && (
            <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-xs font-mono text-neutral-300">
              {currentIndex + 1} / {images.length}
            </span>
          )}
        </div>

        <button
          onClick={onClose}
          className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
          aria-label="Đóng ảnh"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Image Stage */}
      <div
        className="relative flex-1 w-full flex items-center justify-center my-4 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {images.length > 1 && (
          <button
            onClick={handlePrev}
            className="absolute left-2 sm:left-6 z-20 p-3 rounded-full bg-black/60 hover:bg-black/80 text-white/80 hover:text-white border border-white/10 transition-all hover:scale-110 cursor-pointer shadow-lg"
            aria-label="Ảnh trước"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        <img
          src={currentSrc}
          alt={`Ảnh thẩm định ${currentIndex + 1}`}
          className="max-h-[78vh] max-w-[92vw] sm:max-w-[85vw] object-contain rounded-lg shadow-2xl border border-white/10 transition-transform duration-200"
        />

        {images.length > 1 && (
          <button
            onClick={handleNext}
            className="absolute right-2 sm:right-6 z-20 p-3 rounded-full bg-black/60 hover:bg-black/80 text-white/80 hover:text-white border border-white/10 transition-all hover:scale-110 cursor-pointer shadow-lg"
            aria-label="Ảnh tiếp theo"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>

      {/* Bottom Info Bar */}
      <div
        className="w-full max-w-xl text-center space-y-1.5 z-10 bg-black/40 backdrop-blur-sm py-2.5 px-4 rounded-xl border border-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        {authorName && (
          <div className="flex items-center justify-center gap-2 text-xs text-neutral-200">
            <span className="font-serif font-medium">{authorName}</span>
            {rating && (
              <span className="flex items-center text-[var(--accent)] gap-0.5">
                {[...Array(5)].map((_, i) => (
                  <Star
                    key={i}
                    className={`w-3 h-3 ${
                      i < rating ? 'fill-[var(--accent)] text-[var(--accent)]' : 'text-neutral-600'
                    }`}
                  />
                ))}
              </span>
            )}
          </div>
        )}
        <p className="text-[11px] text-neutral-400 font-mono">
          Nhấn phím Esc để đóng • Phím mũi tên để chuyển ảnh
        </p>
      </div>
    </div>
    </ModalPortal>
  );
};
