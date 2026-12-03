import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AdminImageUploadManager } from '@/shared/components/AdminImageUploadManager';

describe('AdminImageUploadManager', () => {
  it('shows 3-4 image recommendation warning when fewer than 3 images exist and updates focal point on click', () => {
    const handleChange = vi.fn();
    render(
      <AdminImageUploadManager
        items={[
          {
            url: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=800',
            focalPoint: { x: 50, y: 50 },
            offRatio: true,
            warnings: ['Tỉ lệ lệch chuẩn (1.33, khuyến nghị 0.6–1.0).'],
          },
        ]}
        onChange={handleChange}
        uploadType="product"
      />
    );

    expect(screen.getByTestId('min-images-recommendation-warning')).toHaveTextContent(
      'Khuyến nghị tối thiểu 3–4 ảnh'
    );
    expect(screen.getByText(/Tỉ lệ lệch chuẩn/)).toBeInTheDocument();

    const img = screen.getByAltText('Ảnh sản phẩm 1');
    const container = img.parentElement!;
    vi.spyOn(container, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 200,
      right: 200,
      bottom: 200,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    fireEvent.click(container, { clientX: 60, clientY: 80 });
    expect(handleChange).toHaveBeenCalledWith([
      expect.objectContaining({ focalPoint: { x: 30, y: 40 } }),
    ]);
  });
});
