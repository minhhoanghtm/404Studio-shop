import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { buildCloudinarySrcSet, isCloudinaryUrl, optimizeCloudinaryUrl } from '@/shared/utils/cloudinaryUrl';
import { AtelierImage } from '@/shared/components/AtelierImage';

describe('Cloudinary URL optimization & AtelierImage', () => {
  const sample = 'https://res.cloudinary.com/demo/image/upload/v1700000000/404studio/products/coat.webp';

  it('detects Cloudinary URLs and injects f_auto,q_auto without duplicating', () => {
    expect(isCloudinaryUrl(sample)).toBe(true);
    expect(isCloudinaryUrl('https://images.unsplash.com/photo-123')).toBe(false);

    const optimized = optimizeCloudinaryUrl(sample);
    expect(optimized).toBe(
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/v1700000000/404studio/products/coat.webp'
    );

    const resized = optimizeCloudinaryUrl(optimized, { width: 800 });
    expect(resized).toBe(
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_800,c_limit/v1700000000/404studio/products/coat.webp'
    );
  });

  it('builds responsive srcSet for Cloudinary URLs and leaves others untouched', () => {
    const srcSet = buildCloudinarySrcSet(sample);
    expect(srcSet).toContain('w_400,c_limit');
    expect(srcSet).toContain('w_1600,c_limit');
    expect(buildCloudinarySrcSet('/uploads/local.webp')).toBeUndefined();
  });

  it('renders AtelierImage with optimized Cloudinary src and srcSet', () => {
    render(<AtelierImage src={sample} alt="Atelier Coat" />);
    const img = screen.getByAltText('Atelier Coat') as HTMLImageElement;
    expect(img.getAttribute('src')).toContain('f_auto,q_auto');
    expect(img.getAttribute('srcset')).toContain('400w');
    expect(img.getAttribute('srcset')).toContain('1600w');
  });
});
