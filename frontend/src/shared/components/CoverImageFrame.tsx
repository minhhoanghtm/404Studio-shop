import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export interface CoverImageFrameProps extends React.HTMLAttributes<HTMLDivElement> {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  loading?: 'lazy' | 'eager';
  decoding?: 'async' | 'sync' | 'auto';
  imgClassName?: string;
  onImgError?: React.ReactEventHandler<HTMLImageElement>;
  children?: React.ReactNode;
}

/**
 * Shared editorial cover-image frame:
 * - Outer frame owns overflow:hidden, border-radius, and hover detection (.av-cover-frame)
 * - Inner image scales smoothly to 1.08 on fine-pointer hover (1200ms) and eases back to 1 (1000ms)
 */
export const CoverImageFrame: React.FC<CoverImageFrameProps> = ({
  src,
  alt,
  width,
  height,
  loading = 'lazy',
  decoding = 'async',
  className,
  imgClassName,
  onImgError,
  children,
  ...rest
}) => {
  return (
    <div
      className={twMerge(clsx('av-cover-frame relative overflow-hidden rounded-xl', className))}
      {...rest}
    >
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading={loading}
        decoding={decoding}
        onError={onImgError}
        className={twMerge(
          clsx('av-cover-media block w-full h-full object-cover select-none', imgClassName)
        )}
      />
      {children}
    </div>
  );
};

export default CoverImageFrame;
