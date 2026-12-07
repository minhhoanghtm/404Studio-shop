import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { JournalPage } from '@/pages/Journal/JournalPage';
import { JournalDetailPage } from '@/pages/Journal/JournalDetailPage';
import { journalApi } from '@/shared/api';
import { useAuthStore } from '@/shared/stores/useAuthStore';

const makeArticle = (idx: number, overrides: Record<string, any> = {}) => ({
  _id: `art-${idx}`,
  id: `art-${idx}`,
  slug: `bai-viet-${idx}`,
  title: `Khảo luận Thời trang ${idx}`,
  excerpt: `Mô tả tóm tắt bài viết số ${idx}.`,
  category: idx % 2 === 0 ? 'Phong cách' : 'Thời trang',
  author: 'Atelier Vérité',
  date: '07/12/2026',
  readTime: '5 phút đọc',
  coverImage: `/img-${idx}.jpg`,
  is_featured: idx === 1,
  sections: [
    { heading: 'Chương mở đầu', paragraph: 'Nội dung chi tiết về nghệ thuật cắt may.', quote: 'Tinh giản là đỉnh cao.' },
  ],
  ...overrides,
});

describe('Atelier Journal — Editorial Magazine', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    useAuthStore.setState({ isAuthenticated: false, user: null });
  });

  it('renders hero, featured carousel when >1 featured, category filter, bookmark isolation, and Load More', async () => {
    const f1 = makeArticle(1, { is_featured: true });
    const f2 = makeArticle(2, { is_featured: true });
    const a3 = makeArticle(3);
    const a4 = makeArticle(4);

    const listSpy = vi
      .spyOn(journalApi, 'getArticlesPaginated')
      .mockResolvedValueOnce({
        success: true,
        data: {
          articles: [f1, a3],
          featured: [f1, f2],
          categories: ['Thời trang', 'Phong cách'],
          pagination: { page: 1, limit: 6, total: 3, hasMore: true },
        },
      } as any)
      .mockResolvedValueOnce({
        success: true,
        data: {
          articles: [a4],
          featured: [],
          categories: ['Thời trang', 'Phong cách'],
          pagination: { page: 2, limit: 6, total: 3, hasMore: false },
        },
      } as any)
      .mockResolvedValueOnce({
        success: true,
        data: {
          articles: [a4],
          featured: [],
          categories: ['Thời trang', 'Phong cách'],
          pagination: { page: 1, limit: 6, total: 1, hasMore: false },
        },
      } as any);

    render(
      <MemoryRouter>
        <JournalPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Tạp chí chuyên đề')).toBeInTheDocument();
    expect(screen.getByText('ATELIER JOURNAL')).toBeInTheDocument();
    expect(screen.getByText('KHẢO LUẬN TIÊU ĐIỂM')).toBeInTheDocument();
    expect(screen.getByText('01 / 02')).toBeInTheDocument();

    // Advance featured carousel
    fireEvent.click(screen.getByRole('button', { name: 'Bài tiêu điểm tiếp theo' }));
    expect(screen.getByText('02 / 02')).toBeInTheDocument();

    // Bookmark click saves locally without navigating
    const bookmarkBtn = screen.getByTestId('bookmark-btn-art-3');
    fireEvent.click(bookmarkBtn);
    expect(bookmarkBtn).toHaveAttribute('aria-pressed', 'true');

    // Load More appends page 2
    fireEvent.click(screen.getByRole('button', { name: /XEM THÊM BÀI VIẾT/i }));
    expect(await screen.findByText('Khảo luận Thời trang 4')).toBeInTheDocument();
    expect(screen.getByText('Khảo luận Thời trang 3')).toBeInTheDocument();

    // Filter category "Phong cách"
    fireEvent.click(screen.getByRole('tab', { name: 'Phong cách' }));
    await waitFor(() => {
      expect(listSpy).toHaveBeenLastCalledWith({ page: 1, limit: 6, category: 'Phong cách' });
    });
  });

  it('hides carousel controls when only 1 featured article exists and handles API error retry', async () => {
    const f1 = makeArticle(1, { is_featured: true });
    const spy = vi
      .spyOn(journalApi, 'getArticlesPaginated')
      .mockRejectedValueOnce(new Error('Mất kết nối máy chủ'))
      .mockResolvedValueOnce({
        success: true,
        data: {
          articles: [f1],
          featured: [f1],
          categories: ['Thời trang'],
          pagination: { page: 1, limit: 6, total: 1, hasMore: false },
        },
      } as any);

    render(
      <MemoryRouter>
        <JournalPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Không thể tải bài viết')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));

    expect(await screen.findByText('KHẢO LUẬN TIÊU ĐIỂM')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bài tiêu điểm tiếp theo' })).not.toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('renders JournalDetailPage with reading progress bar, SEO title, share copy, and related articles', async () => {
    const mainArt = makeArticle(1, {
      seoTitle: 'Nghệ thuật Lụa Tự Nhiên SEO',
      relatedArticles: [makeArticle(2)],
    });
    vi.spyOn(journalApi, 'getArticleBySlug').mockResolvedValue({
      success: true,
      data: mainArt,
    } as any);

    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });

    render(
      <MemoryRouter initialEntries={['/journal/bai-viet-1']}>
        <Routes>
          <Route path="/journal/:slug" element={<JournalDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Khảo luận Thời trang 1' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Tiến độ đọc bài viết' })).toBeInTheDocument();
    expect(document.title).toContain('Nghệ thuật Lụa Tự Nhiên SEO');
    expect(screen.getByText('Bài viết liên quan')).toBeInTheDocument();
    expect(screen.getByText('Khảo luận Thời trang 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sao chép liên kết/i }));
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalled();
    });
  });
});
