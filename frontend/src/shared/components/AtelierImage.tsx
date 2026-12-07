import React, { useState } from 'react';
import { buildCloudinarySrcSet, optimizeCloudinaryUrl } from '../utils/cloudinaryUrl';

interface AtelierImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src?: string;
  alt: string;
  fallbackLabel?: string;
  wrapperClassName?: string;
}

/**
 * Image component with graceful luxury placeholder fallback on missing or failed URLs.
 */
export const AtelierImage: React.FC<AtelierImageProps> = ({
  src,
  alt,
  fallbackLabel = 'ATELIER VÉRITÉ',
  className = '',
  wrapperClassName = '',
  ...rest
}) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const hasError = !src || failedSrc === src;

  if (hasError) {
    return (
      <div
        role={alt ? 'img' : undefined}
        aria-label={alt || fallbackLabel}
        aria-hidden={alt ? undefined : true}
        className={`w-full h-full flex flex-col items-center justify-center bg-[var(--bg-alt)] text-[var(--text-secondary)] select-none p-4 text-center ${wrapperClassName}`}
      >
        <div className="w-10 h-10 rounded-full border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center mb-2">
          <span className="font-serif text-xs tracking-widest text-[var(--accent)] font-semibold">
            AV
          </span>
        </div>
        <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--text-secondary)] line-clamp-2 max-w-[18ch]">
          {alt || fallbackLabel}
        </span>
      </div>
    );
  }

  const resolvedSrc = optimizeCloudinaryUrl(src);
  const resolvedSrcSet = rest.srcSet ?? buildCloudinarySrcSet(src);

  return (
    <img
      src={resolvedSrc}
      srcSet={resolvedSrcSet}
      sizes={resolvedSrcSet && !rest.sizes ? '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw' : rest.sizes}
      alt={alt}
      className={className}
      onError={() => setFailedSrc(src || '')}
      {...rest}
    />
  );
};

export default AtelierImage;
