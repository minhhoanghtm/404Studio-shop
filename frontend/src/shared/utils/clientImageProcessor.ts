export type ClientUploadType =
  | 'product'
  | 'banner'
  | 'category'
  | 'avatar'
  | 'review'
  | 'blog'
  | 'ai'
  | 'general';

export const CLIENT_IMAGE_RULES: Record<
  ClientUploadType,
  {
    maxBytes: number;
    minWidth?: number;
    minHeight?: number;
    minShortEdge?: number;
    rejectBelowMin: boolean;
    minAspectRatio?: number;
    maxAspectRatio?: number;
  }
> = {
  product: {
    maxBytes: 8 * 1024 * 1024,
    minWidth: 1000,
    minHeight: 1333,
    rejectBelowMin: true,
    minAspectRatio: 0.6,
    maxAspectRatio: 1.0,
  },
  banner: {
    maxBytes: 8 * 1024 * 1024,
    minWidth: 1920,
    minHeight: 1080,
    rejectBelowMin: true,
  },
  category: {
    maxBytes: 8 * 1024 * 1024,
    minWidth: 900,
    minHeight: 1200,
    rejectBelowMin: true,
  },
  avatar: {
    maxBytes: 8 * 1024 * 1024,
    minWidth: 256,
    minHeight: 256,
    rejectBelowMin: true,
  },
  review: {
    maxBytes: 5 * 1024 * 1024,
    minShortEdge: 600,
    rejectBelowMin: false,
  },
  blog: {
    maxBytes: 8 * 1024 * 1024,
    minWidth: 800,
    minHeight: 450,
    rejectBelowMin: false,
  },
  ai: {
    maxBytes: 8 * 1024 * 1024,
    minWidth: 512,
    minHeight: 512,
    rejectBelowMin: false,
  },
  general: {
    maxBytes: 8 * 1024 * 1024,
    rejectBelowMin: false,
  },
};

const ALLOWED_CLIENT_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const MAX_CLIENT_LONGEST_EDGE = 2400;

export interface PreparedClientImage {
  file: File;
  width: number;
  height: number;
  warnings: string[];
  lowRes: boolean;
  offRatio: boolean;
}

export type ProductCropPosition = { x: number; y: number; zoom?: number };
export type SelectProductCrop = (
  source: string, name: string, width: number, height: number
) => Promise<ProductCropPosition | null>;

async function renderProductCrop(
  image: HTMLImageElement, file: File, width: number, height: number, position: ProductCropPosition
): Promise<PreparedClientImage> {
  const cropWidth = Math.min(width, height * 3 / 4) / (position.zoom ?? 1);
  const cropHeight = cropWidth * 4 / 3;
  const outputWidth = Math.max(1002, Math.min(1800, Math.floor(cropWidth / 3) * 3));
  const outputHeight = outputWidth * 4 / 3;
  const canvas = document.createElement('canvas');
  canvas.width = outputWidth;
  canvas.height = outputHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Không thể xử lý khung ảnh.');
  context.drawImage(image, (width - cropWidth) * position.x / 100,
    Math.max(0, height - cropHeight) * position.y / 100,
    cropWidth, cropHeight, 0, 0, outputWidth, outputHeight);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.88));
  if (!blob || blob.size > CLIENT_IMAGE_RULES.product.maxBytes) {
    throw new Error('Không thể xuất ảnh trong giới hạn 8MB.');
  }
  const extension = blob.type === 'image/webp' ? 'webp' : 'png';
  return {
    file: new File([blob], file.name.replace(/\.[^.]+$/, '') + '.' + extension, { type: blob.type }),
    width: outputWidth,
    height: outputHeight,
    warnings: [],
    lowRes: false,
    offRatio: false,
  };
}

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể đọc file ảnh (file lỗi hoặc bị hỏng).'));
    img.src = url;
  });
}

/**
 * Validates image type, byte size, and dimensions on client before upload,
 * and downscales images whose longest edge exceeds 2400px via <canvas>.
 */
export async function validateAndPrepareClientImage(
  file: File,
  type: ClientUploadType = 'product'
): Promise<PreparedClientImage> {
  const result = await prepareImage(file, type);
  if (!result) throw new Error('Đã hủy xử lý ảnh.');
  return result;
}

export async function prepareImage(
  file: File,
  type: ClientUploadType,
  selectCrop?: SelectProductCrop,
  alwaysCrop = false
): Promise<PreparedClientImage | null> {
  const rules = CLIENT_IMAGE_RULES[type] || CLIENT_IMAGE_RULES.general;

  if (!ALLOWED_CLIENT_MIMES.has(file.type)) {
    throw new Error('Chỉ hỗ trợ ảnh JPG, PNG, WEBP hoặc AVIF.');
  }

  if (file.size > rules.maxBytes) {
    const maxMb = Math.round(rules.maxBytes / (1024 * 1024));
    throw new Error(`Dung lượng ảnh vượt quá giới hạn tối đa ${maxMb}MB.`);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;

    if (!width || !height) {
      throw new Error('Không thể xác định kích thước ảnh.');
    }

    if (type === 'product' && selectCrop) {
      const isSmall = width < 1000 || height < 1333;
      const position = isSmall && !alwaysCrop ? { x: 50, y: 50 } : await selectCrop(objectUrl, file.name, width, height);
      return position ? await renderProductCrop(img, file, width, height, position) : null;
    }

    const warnings: string[] = [];
    let lowRes = false;
    let offRatio = false;

    if (rules.minWidth && rules.minHeight) {
      if (width < rules.minWidth || height < rules.minHeight) {
        if (rules.rejectBelowMin) {
          throw new Error(
            `Ảnh ${width}x${height} quá nhỏ, cần tối thiểu ${rules.minWidth}x${rules.minHeight}.`
          );
        }
        lowRes = true;
        warnings.push(`Ảnh độ phân giải thấp (${width}x${height}).`);
      }
    } else if (rules.minShortEdge && Math.min(width, height) < rules.minShortEdge) {
      lowRes = true;
      warnings.push(`Ảnh độ phân giải thấp (${width}x${height}).`);
    }

    const ratio = width / height;
    if (
      typeof rules.minAspectRatio === 'number' &&
      typeof rules.maxAspectRatio === 'number' &&
      (ratio < rules.minAspectRatio || ratio > rules.maxAspectRatio)
    ) {
      offRatio = true;
      warnings.push(`Tỉ lệ lệch chuẩn (${ratio.toFixed(2)}, khuyến nghị 0.6–1.0).`);
    }

    // Client-side canvas compression down to max 2400px longest edge
    const longest = Math.max(width, height);
    let finalFile = file;
    let finalWidth = width;
    let finalHeight = height;

    if (longest > MAX_CLIENT_LONGEST_EDGE && typeof document !== 'undefined') {
      const scale = MAX_CLIENT_LONGEST_EDGE / longest;
      finalWidth = Math.round(width * scale);
      finalHeight = Math.round(height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = finalWidth;
      canvas.height = finalHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, finalWidth, finalHeight);
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/webp', 0.88)
        );
        if (blob && blob.size < file.size) {
          const baseName = file.name.replace(/\.[^.]+$/, '');
          finalFile = new File([blob], `${baseName}.webp`, { type: 'image/webp' });
        }
      }
    }

    return {
      file: finalFile,
      width: finalWidth,
      height: finalHeight,
      warnings,
      lowRes,
      offRatio,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
