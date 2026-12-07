const CLOUDINARY_HOST_RE = /^https?:\/\/res\.cloudinary\.com\//i;

export const CLOUDINARY_RESPONSIVE_WIDTHS = [400, 800, 1200, 1600] as const;

export function isCloudinaryUrl(url?: string | null): boolean {
  return typeof url === 'string' && CLOUDINARY_HOST_RE.test(url.trim());
}

export interface CloudinaryTransformOptions {
  width?: number;
  height?: number;
  crop?: 'limit' | 'fill' | 'fit' | 'scale';
  quality?: string;
  format?: string;
}

/**
 * Injects Cloudinary f_auto,q_auto (and optional width/crop) into Cloudinary URLs.
 * Non-Cloudinary URLs are returned unchanged.
 */
export function optimizeCloudinaryUrl(
  url?: string | null,
  options: CloudinaryTransformOptions = {}
): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!isCloudinaryUrl(trimmed)) return trimmed;

  const marker = '/image/upload/';
  const idx = trimmed.indexOf(marker);
  if (idx === -1) return trimmed;

  const {
    width,
    height,
    crop = 'limit',
    quality = 'auto',
    format = 'auto',
  } = options;

  const transforms = [`f_${format}`, `q_${quality}`];
  if (width) transforms.push(`w_${Math.round(width)}`);
  if (height) transforms.push(`h_${Math.round(height)}`);
  if (width || height) transforms.push(`c_${crop}`);
  const segment = transforms.join(',');

  const prefix = trimmed.slice(0, idx + marker.length);
  const rest = trimmed.slice(idx + marker.length);

  if (/^(f_auto|q_auto|w_\d+|c_)/.test(rest)) {
    const withoutExistingTransform = rest.replace(/^[^/]+\/(?=v\d+\/)/, '');
    return `${prefix}${segment}/${withoutExistingTransform}`;
  }

  return `${prefix}${segment}/${rest}`;
}

export function buildCloudinarySrcSet(
  url?: string | null,
  widths: readonly number[] = CLOUDINARY_RESPONSIVE_WIDTHS
): string | undefined {
  if (!isCloudinaryUrl(url)) return undefined;
  return widths
    .map((w) => `${optimizeCloudinaryUrl(url, { width: w, crop: 'limit' })} ${w}w`)
    .join(', ');
}
