import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Crosshair,
  Loader2,
  Star,
  UploadCloud,
  X,
} from 'lucide-react';
import { UploadedImageMetadata, uploadApi } from '../api';
import {
  ClientUploadType,
  validateAndPrepareClientImage,
} from '../utils/clientImageProcessor';

export interface ManagedImageItem extends UploadedImageMetadata {
  url: string;
  warnings?: string[];
  focalPoint?: { x: number; y: number };
}

interface AdminImageUploadManagerProps {
  items: ManagedImageItem[];
  onChange: (nextItems: ManagedImageItem[]) => void;
  uploadType?: ClientUploadType;
  maxImages?: number;
  recommendedMin?: number;
}

export const AdminImageUploadManager: React.FC<AdminImageUploadManagerProps> = ({
  items,
  onChange,
  uploadType = 'product',
  maxImages = 12,
  recommendedMin = 3,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [fileErrors, setFileErrors] = useState<Array<{ name: string; message: string }>>([]);

  const handleFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;

    setIsUploading(true);
    setFileErrors([]);

    const nextItems = [...items];
    const errors: Array<{ name: string; message: string }> = [];
    const existingHashes = nextItems.map((i) => i.hash).filter(Boolean) as string[];

    for (const rawFile of incoming) {
      if (nextItems.length >= maxImages) {
        errors.push({ name: rawFile.name, message: `Đã đạt tối đa ${maxImages} ảnh.` });
        continue;
      }

      try {
        const prepared = await validateAndPrepareClientImage(rawFile, uploadType);
        const res = await uploadApi.uploadImage(prepared.file, {
          type: uploadType,
          existingHashes,
          focalPoint: { x: 50, y: 50 },
        });
        const payload = (res as any)?.data || res;
        const url = payload?.url;
        if (!url) {
          throw new Error('Máy chủ không trả về URL ảnh.');
        }

        if (payload.hash) existingHashes.push(payload.hash);
        const mergedWarnings = Array.from(
          new Set([...(prepared.warnings || []), ...(payload.warnings || [])])
        );

        nextItems.push({
          ...payload,
          url,
          width: payload.width || prepared.width,
          height: payload.height || prepared.height,
          lowRes: payload.lowRes ?? prepared.lowRes,
          offRatio: payload.offRatio ?? prepared.offRatio,
          focalPoint: payload.focalPoint || { x: 50, y: 50 },
          warnings: mergedWarnings,
        });
      } catch (err: any) {
        errors.push({
          name: rawFile.name,
          message: err?.response?.data?.message || err?.message || 'Tải ảnh thất bại.',
        });
      }
    }

    onChange(nextItems);
    setFileErrors(errors);
    setIsUploading(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      void handleFiles(e.dataTransfer.files);
    }
  };

  const handleSetFocalPoint = (idx: number, e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)));
    const y = Math.round(Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)));
    const next = items.map((item, i) => (i === idx ? { ...item, focalPoint: { x, y } } : item));
    onChange(next);
  };

  const moveItem = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    onChange(next);
  };

  const setAsPrimary = (idx: number) => {
    if (idx === 0) return;
    const next = [...items];
    const [chosen] = next.splice(idx, 1);
    next.unshift(chosen);
    onChange(next);
  };

  const removeItem = (idx: number) => {
    onChange(items.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-4">
      {/* Drag & Drop Zone */}
      <div
        role="button"
        tabIndex={0}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        data-testid="admin-image-dropzone"
        className={`border-2 border-dashed rounded-sm p-6 text-center cursor-pointer transition-colors ${
          isDragging
            ? 'border-champagne bg-champagne/10'
            : 'border-white/15 hover:border-champagne/60 bg-noir-950/60'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/avif"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void handleFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />
        <div className="flex flex-col items-center gap-2 text-xs text-white/80">
          {isUploading ? (
            <Loader2 className="w-6 h-6 text-champagne animate-spin" />
          ) : (
            <UploadCloud className="w-6 h-6 text-champagne" />
          )}
          <span className="font-medium">
            {isUploading
              ? 'Đang kiểm tra, nén (<2400px) & tải ảnh lên...'
              : 'Kéo thả ảnh vào đây hoặc bấm để chọn file'}
          </span>
          <span className="text-[11px] text-white/50">
            JPG, PNG, WEBP, AVIF · Tối đa 8MB/ảnh · Sản phẩm tối thiểu 1000×1333 (tỉ lệ 3:4)
          </span>
        </div>
      </div>

      {/* Recommended 3-4 images warning (non-blocking) */}
      {uploadType === 'product' && items.length < recommendedMin && (
        <div
          data-testid="min-images-recommendation-warning"
          className="flex items-center gap-2 px-3 py-2 rounded-sm bg-amber-500/10 border border-amber-400/30 text-amber-300 text-xs"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Khuyến nghị tối thiểu 3–4 ảnh cho mỗi sản phẩm (hiện có {items.length} ảnh).
          </span>
        </div>
      )}

      {/* Per-file validation/upload errors */}
      {fileErrors.length > 0 && (
        <div
          data-testid="upload-file-errors"
          className="space-y-1.5 p-3 rounded-sm bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs"
        >
          {fileErrors.map((err, idx) => (
            <div key={`${err.name}-${idx}`}>
              <strong className="font-medium">{err.name}:</strong> {err.message}
            </div>
          ))}
        </div>
      )}

      {/* Preview Grid with Focal Point & Warnings */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
        {items.map((item, idx) => {
          const fp = item.focalPoint || { x: 50, y: 50 };
          return (
            <div
              key={`${item.url}-${idx}`}
              className="group rounded-sm overflow-hidden border border-white/10 bg-noir-950 flex flex-col"
            >
              <div
                onClick={(e) => handleSetFocalPoint(idx, e)}
                title="Bấm lên ảnh để chọn điểm lấy nét (focal point)"
                className="relative aspect-[3/4] cursor-crosshair overflow-hidden bg-noir-900"
              >
                <img
                  src={item.url}
                  alt={`Ảnh sản phẩm ${idx + 1}`}
                  className="w-full h-full object-cover"
                  style={{ objectPosition: `${fp.x}% ${fp.y}%` }}
                />

                {/* Focal Point Marker */}
                <span
                  aria-label={`Điểm lấy nét ${fp.x}% ${fp.y}%`}
                  className="absolute w-4 h-4 -ml-2 -mt-2 rounded-full border-2 border-champagne bg-black/50 pointer-events-none flex items-center justify-center"
                  style={{ left: `${fp.x}%`, top: `${fp.y}%` }}
                >
                  <Crosshair className="w-2.5 h-2.5 text-champagne" />
                </span>

                {idx === 0 && (
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 bg-champagne text-noir-950 font-bold text-[9px] uppercase tracking-wider rounded-sm">
                    Ảnh Chính
                  </span>
                )}

                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeItem(idx);
                    }}
                    className="absolute top-1.5 right-1.5 p-1 bg-noir-950/85 text-white/80 hover:text-red-400 rounded-full"
                    title="Xóa ảnh này"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Warnings */}
              {(item.lowRes || item.offRatio || (item.warnings && item.warnings.length > 0)) && (
                <div className="px-2 py-1.5 bg-amber-500/15 text-amber-300 text-[10px] leading-snug">
                  {item.warnings?.[0] ||
                    (item.offRatio ? 'Tỉ lệ lệch chuẩn' : 'Độ phân giải thấp')}
                </div>
              )}

              {/* Controls: reorder + set primary + focal readout */}
              <div className="px-2 py-1.5 flex items-center justify-between gap-1 border-t border-white/10 text-[10px] text-white/70">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveItem(idx, -1)}
                    disabled={idx === 0}
                    aria-label="Di chuyển ảnh sang trái"
                    className="p-1 rounded hover:bg-white/10 disabled:opacity-30"
                  >
                    <ArrowLeft className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveItem(idx, 1)}
                    disabled={idx === items.length - 1}
                    aria-label="Di chuyển ảnh sang phải"
                    className="p-1 rounded hover:bg-white/10 disabled:opacity-30"
                  >
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>

                <span className="font-mono text-[9px] text-white/45">
                  {fp.x}%/{fp.y}%
                </span>

                {idx !== 0 && (
                  <button
                    type="button"
                    onClick={() => setAsPrimary(idx)}
                    title="Đặt làm ảnh đại diện"
                    className="inline-flex items-center gap-0.5 text-champagne hover:underline"
                  >
                    <Star className="w-3 h-3" />
                    <span>Chính</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
