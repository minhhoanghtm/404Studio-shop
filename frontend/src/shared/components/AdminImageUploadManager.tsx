import React, { useEffect, useRef, useState } from 'react';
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
  prepareImage,
  ProductCropPosition,
  SelectProductCrop,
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
  cropOnPreview?: boolean;
  beforeUploadButton?: React.ReactNode;
}

export const AdminImageUploadManager: React.FC<AdminImageUploadManagerProps> = ({
  items,
  onChange,
  uploadType = 'product',
  maxImages = 12,
  recommendedMin = 3,
  cropOnPreview = false,
  beforeUploadButton,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadStatusText, setUploadStatusText] = useState<string | null>(null);
  const [fileErrors, setFileErrors] = useState<Array<{ name: string; message: string }>>([]);
  const [crop, setCrop] = useState<{ source: string; name: string; width: number; height: number } | null>(null);
  const cropDialog = useRef<HTMLDialogElement>(null);
  const [position, setPosition] = useState<ProductCropPosition>({ x: 50, y: 50 });
  const resolveCrop = useRef<((position: ProductCropPosition | null) => void) | null>(null);
  const active = useRef(false);
  const mounted = useRef(true);
  const latest = useRef({ items, onChange });
  useEffect(() => { latest.current = { items, onChange }; }, [items, onChange]);
  useEffect(() => {
    if (crop) cropDialog.current?.showModal();
  }, [crop]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      resolveCrop.current?.(null);
      resolveCrop.current = null;
    };
  }, []);

  const selectCrop: SelectProductCrop = (source, name, width, height) => {
    if (!mounted.current) return Promise.resolve(null);
    return new Promise((resolve) => {
      resolveCrop.current = resolve;
      setPosition({ x: 50, y: 50 });
      setCrop({ source, name, width, height });
    });
  };

  const finishCrop = (selection: ProductCropPosition | null) => {
    cropDialog.current?.close();
    resolveCrop.current?.(selection);
    resolveCrop.current = null;
    setCrop(null);
  };

  const editImageCrop = async (item: ManagedImageItem) => {
    if (active.current) return;
    active.current = true;
    setIsUploading(true);
    setFileErrors([]);
    try {
      let blob: Blob;
      try {
        const response = await fetch(item.url);
        if (!response.ok) throw new Error();
        blob = await response.blob();
      } catch {
        throw new Error('Không thể đọc ảnh từ link này. Hãy tải ảnh từ máy để cắt.');
      }
      const prepared = await prepareImage(new File([blob], 'Ảnh biến thể', { type: blob.type }), uploadType, selectCrop, true);
      if (!prepared || !mounted.current) return;
      const result = await uploadApi.uploadImage(prepared.file, { type: uploadType });
      const payload = result?.data ?? result;
      if (!payload?.url) throw new Error('Máy chủ không trả về URL ảnh.');
      if (mounted.current) {
        const current = latest.current;
        const index = current.items.findIndex((image) => image.url === item.url);
        if (index >= 0) current.onChange(current.items.map((image, i) => i === index ? payload : image));
      }
    } catch (error) {
      if (mounted.current) setFileErrors([{ name: 'Ảnh biến thể', message: error instanceof Error ? error.message : 'Không thể cắt ảnh.' }]);
    } finally {
      active.current = false;
      if (mounted.current) setIsUploading(false);
    }
  };

  const zoom = position.zoom ?? 1;
  const frameWidth = crop ? Math.min(1, crop.height * 3 / 4 / crop.width) / zoom : 1;
  const frameHeight = crop ? Math.min(1, crop.width * 4 / 3 / crop.height) / zoom : 1;

  const handleFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList || []);
    if (!incoming.length || active.current) return;

    active.current = true;
    setIsUploading(true);
    setUploadProgress(0);
    setUploadStatusText(null);
    setFileErrors([]);

    const uploads: ManagedImageItem[] = [];
    const errors: Array<{ name: string; message: string }> = [];
    const existingHashes = items.map((i) => i.hash).filter(Boolean) as string[];

    for (let idx = 0; idx < incoming.length; idx += 1) {
      const rawFile = incoming[idx];
      if (!mounted.current) break;
      if (latest.current.items.length + uploads.length >= maxImages) {
        errors.push({ name: rawFile.name, message: `Đã đạt tối đa ${maxImages} ảnh.` });
        continue;
      }

      try {
        const prepared = await prepareImage(rawFile, uploadType, selectCrop);
        if (!prepared || !mounted.current) continue;
        const res = await uploadApi.uploadImage(prepared.file, {
          type: uploadType,
          existingHashes,
          focalPoint: { x: 50, y: 50 },
          onProgress: (pct) => {
            if (!mounted.current) return;
            const overall = Math.round(((idx + pct / 100) / incoming.length) * 100);
            setUploadProgress(overall);
          },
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

        uploads.push({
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

    active.current = false;
    if (!mounted.current) return;
    if (uploads.length) {
      const current = latest.current;
      const available = Math.max(0, maxImages - current.items.length);
      current.onChange([...current.items, ...uploads.slice(0, available)]);
      if (available < uploads.length) {
        errors.push({ name: 'Thư viện ảnh', message: `Đã đạt tối đa ${maxImages} ảnh.` });
      }
    }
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
      {beforeUploadButton ? (
        <div className="flex flex-wrap items-center gap-2">
          {beforeUploadButton}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="hidden"
            onChange={(event) => {
              if (event.target.files?.length) void handleFiles(event.target.files);
              event.target.value = '';
            }}
          />
          <button type="button" disabled={isUploading || items.length >= maxImages}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-sm border border-white/10 px-3 py-2 disabled:opacity-50">
            <UploadCloud className="h-4 w-4" />
            {isUploading ? 'Đang xử lý…' : 'Tải lên'}
          </button>
        </div>
      ) : <div
        role="button"
        tabIndex={0}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => { if (!active.current) fileInputRef.current?.click(); }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (!active.current) fileInputRef.current?.click();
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
            {crop ? 'Đang chờ chọn vùng cắt' : isUploading
              ? `Đang kiểm tra, tối ưu & tải ảnh lên (${uploadProgress}%)...`
              : 'Kéo thả ảnh vào đây hoặc bấm để chọn file'}
          </span>
          {isUploading && (
            <div className="w-full max-w-xs h-1.5 bg-white/10 rounded-full overflow-hidden mt-1">
              <div
                className="h-full bg-champagne transition-all duration-150"
                style={{ width: `${Math.max(5, uploadProgress)}%` }}
              />
            </div>
          )}
          <span className="text-[11px] text-white/50">
            JPG, PNG, WEBP, AVIF · Tối đa 8MB/ảnh
            {uploadType === 'product' && ' · Khung 3:4 · Ảnh nhỏ được phóng tự động'}
          </span>
        </div>
      </div>}

      {crop && (
        <dialog ref={cropDialog} aria-label="Cắt ảnh 3:4"
          onCancel={(event) => { event.preventDefault(); finishCrop(null); }}
          className="w-[min(92vw,44rem)] max-h-[90dvh] space-y-3 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5 text-[var(--text-primary)] backdrop:bg-black/60">
          <h3 className="text-sm font-medium">Cắt ảnh 3:4</h3>
          <p className="break-all text-xs">{crop.name}</p>
          <button type="button" aria-label="Chọn vùng ảnh muốn giữ"
            className="relative mx-auto block overflow-hidden"
            onClick={(event) => {
              if (event.detail === 0) return;
              const rect = event.currentTarget.getBoundingClientRect();
              const center = (point: number, fraction: number) => fraction >= 1
                ? 50
                : Math.max(0, Math.min(100, (point - fraction / 2) / (1 - fraction) * 100));
              setPosition({
                zoom,
                x: center((event.clientX - rect.left) / rect.width, frameWidth),
                y: center((event.clientY - rect.top) / rect.height, frameHeight),
              });
            }}>
            <img
              src={crop.source}
              alt="Ảnh gốc để chọn vùng cắt"
              className="block max-h-[52dvh] max-w-full object-contain"
            />
            <span aria-hidden="true" className="pointer-events-none absolute border-2 border-white shadow-[0_0_0_999px_rgba(0,0,0,.55)]"
              style={{
                left: `${position.x * (1 - frameWidth)}%`,
                top: `${position.y * (1 - frameHeight)}%`,
                width: `${frameWidth * 100}%`,
                height: `${frameHeight * 100}%`,
              }} />
          </button>
          <p className="text-xs">Bấm vào phần sản phẩm bạn muốn giữ trong khung.</p>
          <label className="block text-xs">
            Thu phóng
            <input type="range" min={1} max={3} step={0.05} value={zoom}
              onChange={(event) => setPosition({ ...position, zoom: Number(event.target.value) })}
              className="mt-1 block w-full" />
          </label>
          {(['x', 'y'] as const).map((axis) => (
            <label key={axis} className="block text-xs">
              {axis === 'x' ? 'Dịch ngang' : 'Dịch dọc'}
              <input type="range" min={0} max={100} value={position[axis]}
                disabled={(axis === 'x' ? frameWidth : frameHeight) >= 1}
                onChange={(event) => setPosition({ ...position, [axis]: Number(event.target.value) })}
                className="mt-1 block w-full" />
            </label>
          ))}
          <div className="flex flex-wrap gap-2 text-xs">
            <button type="button" onClick={() => finishCrop(null)} className="border border-white/15 px-3 py-2">Hủy</button>
            <button type="button" onClick={() => finishCrop(position)} className="bg-champagne px-3 py-2 text-noir-950">Cắt và tải lên</button>
          </div>
        </dialog>
      )}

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
      <div className={cropOnPreview ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4'}>
        {items.map((item, idx) => {
          const fp = item.focalPoint || { x: 50, y: 50 };
          return (
            <div
              key={`${item.url}-${idx}`}
              className="group rounded-sm overflow-hidden border border-white/10 bg-noir-950 flex flex-col"
            >
              {cropOnPreview ? (
                <button type="button" disabled={isUploading} onClick={() => void editImageCrop(item)}
                  aria-label={`Mở ảnh biến thể ${idx + 1} để cắt`} className="aspect-[3/4] w-full overflow-hidden">
                  <img src={item.url} alt={`Ảnh biến thể ${idx + 1}`} className="h-full w-full object-cover" />
                </button>
              ) : <div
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
              </div>}

              {/* Warnings */}
              {!cropOnPreview && (item.lowRes || item.offRatio || (item.warnings && item.warnings.length > 0)) && (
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

                {!cropOnPreview && <span className="font-mono text-[9px] text-white/45">
                  {fp.x}%/{fp.y}%
                </span>}
                {cropOnPreview && <button type="button" onClick={() => removeItem(idx)} aria-label="Xóa ảnh biến thể">
                  <X className="h-3 w-3" />
                </button>}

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
