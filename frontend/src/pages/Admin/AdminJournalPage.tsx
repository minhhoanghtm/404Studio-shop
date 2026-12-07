import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { journalApi, uploadApi } from '@/shared/api';
import type { JournalArticle } from '@/shared/types';
import { useToastStore } from '@/shared/stores/useToastStore';

interface SectionDraft {
  heading: string;
  paragraph: string;
  quote: string;
  image: string;
}

interface ArticleFormState {
  id: string | null;
  title: string;
  slug: string;
  category: string;
  author: string;
  readTime: string;
  date: string;
  excerpt: string;
  coverImage: string;
  seoTitle: string;
  metaDescription: string;
  is_active: boolean;
  is_featured: boolean;
  order: number;
  sections: SectionDraft[];
}

const DEFAULT_CATEGORIES = ['Thời trang', 'Phong cách', 'Nghệ thuật', 'Chiến dịch', 'Ghi chép Atelier'];

const createEmptyForm = (): ArticleFormState => ({
  id: null,
  title: '',
  slug: '',
  category: 'Thời trang',
  author: 'Atelier Vérité',
  readTime: '5 phút đọc',
  date: '',
  excerpt: '',
  coverImage: '',
  seoTitle: '',
  metaDescription: '',
  is_active: true,
  is_featured: false,
  order: 0,
  sections: [{ heading: '', paragraph: '', quote: '', image: '' }],
});

export const AdminJournalPage: React.FC = () => {
  const addToast = useToastStore((s) => s.addToast);

  const [articles, setArticles] = useState<JournalArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<JournalArticle | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [form, setForm] = useState<ArticleFormState>(createEmptyForm);

  const loadArticles = useCallback(async () => {
    setLoading(true);
    try {
      const res = await journalApi.adminListArticles(search ? { search } : undefined);
      setArticles(Array.isArray(res?.data) ? res.data : []);
    } catch (error) {
      addToast(
        error instanceof Error ? error.message : 'Không thể tải danh sách bài viết tạp chí.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [search, addToast]);

  useEffect(() => {
    void loadArticles();
  }, [loadArticles]);

  const openCreateModal = () => {
    setForm(createEmptyForm());
    setModalOpen(true);
  };

  const openEditModal = (article: JournalArticle) => {
    setForm({
      id: String(article._id || article.id),
      title: article.title || '',
      slug: article.slug || '',
      category: article.category || 'Thời trang',
      author: article.author || 'Atelier Vérité',
      readTime: article.readTime || '5 phút đọc',
      date: article.date || '',
      excerpt: article.excerpt || '',
      coverImage: article.coverImage || '',
      seoTitle: article.seoTitle || '',
      metaDescription: article.metaDescription || '',
      is_active: article.is_active !== false,
      is_featured: Boolean(article.is_featured),
      order: Number(article.order) || 0,
      sections:
        Array.isArray(article.sections) && article.sections.length > 0
          ? article.sections.map((s) => ({
              heading: s.heading || '',
              paragraph: s.paragraph || '',
              quote: s.quote || '',
              image: s.image || '',
            }))
          : [{ heading: '', paragraph: '', quote: '', image: '' }],
    });
    setModalOpen(true);
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    try {
      const res = await uploadApi.uploadImage(file, { type: 'blog' });
      const url = res?.data?.url || res?.url || '';
      if (url) {
        setForm((prev) => ({ ...prev, coverImage: url }));
        addToast('Tải ảnh bìa thành công.', 'success');
      }
    } catch (error) {
      addToast(error instanceof Error ? error.message : 'Không thể tải ảnh bìa.', 'error');
    } finally {
      setUploadingCover(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      addToast('Vui lòng nhập tiêu đề bài viết.', 'error');
      return;
    }
    if (!form.coverImage.trim()) {
      addToast('Vui lòng tải lên hoặc nhập URL ảnh bìa.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
        category: form.category.trim() || 'Thời trang',
        author: form.author.trim() || 'Atelier Vérité',
        readTime: form.readTime.trim() || '5 phút đọc',
        ...(form.date.trim() ? { date: form.date.trim() } : {}),
        excerpt: form.excerpt.trim(),
        coverImage: form.coverImage.trim(),
        seoTitle: form.seoTitle.trim(),
        metaDescription: form.metaDescription.trim(),
        is_active: form.is_active,
        is_featured: form.is_featured,
        order: Number(form.order) || 0,
        sections: form.sections.filter((s) => s.heading.trim() || s.paragraph.trim()),
      };

      if (form.id) {
        await journalApi.adminUpdateArticle(form.id, payload);
        addToast('Cập nhật bài viết tạp chí thành công.', 'success');
      } else {
        await journalApi.adminCreateArticle(payload);
        addToast('Tạo bài viết tạp chí mới thành công.', 'success');
      }
      setModalOpen(false);
      await loadArticles();
    } catch (error) {
      addToast(error instanceof Error ? error.message : 'Không thể lưu bài viết.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggle = async (
    article: JournalArticle,
    field: 'is_active' | 'is_featured'
  ) => {
    const id = String(article._id || article.id);
    const nextVal = field === 'is_active' ? !(article.is_active !== false) : !article.is_featured;
    try {
      await journalApi.adminUpdateArticle(id, { [field]: nextVal });
      setArticles((prev) =>
        prev.map((a) =>
          String(a._id || a.id) === id ? { ...a, [field]: nextVal } : a
        )
      );
      addToast('Đã cập nhật trạng thái bài viết.', 'success');
    } catch (error) {
      addToast(error instanceof Error ? error.message : 'Không thể cập nhật bài viết.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const id = String(deleteTarget._id || deleteTarget.id);
    setDeleting(true);
    try {
      await journalApi.adminDeleteArticle(id);
      setArticles((prev) => prev.filter((a) => String(a._id || a.id) !== id));
      setDeleteTarget(null);
      addToast('Đã xóa bài viết.', 'info');
    } catch (error) {
      addToast(error instanceof Error ? error.message : 'Không thể xóa bài viết.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-[#34483B]">Quản Lý Tạp Chí (Atelier Journal)</h1>
          <p className="text-sm text-[#536B5B]">
            Soạn thảo, xuất bản, chọn bài tiêu điểm và cấu hình SEO cho Atelier Journal.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#34483B] px-5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#536B5B] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Tạo bài viết mới</span>
        </button>
      </div>

      {/* Search */}
      <div className="flex items-center gap-3 rounded-2xl border border-[#EAE5DB] bg-white px-4 py-2.5">
        <Search className="h-4 w-4 text-[#536B5B]" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm theo tiêu đề, mô tả hoặc chuyên mục..."
          className="w-full bg-transparent text-sm text-[#34483B] placeholder:text-[#536B5B]/60 focus:outline-none"
        />
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-[#EAE5DB] bg-white">
        {loading ? (
          <div className="flex items-center justify-center p-12 text-sm text-[#536B5B] gap-2">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Đang tải danh sách bài viết...</span>
          </div>
        ) : articles.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <BookOpen className="mx-auto h-8 w-8 text-[#536B5B]" />
            <p className="font-serif text-xl text-[#34483B]">Chưa có bài viết nào</p>
            <p className="text-xs text-[#536B5B]">Nhấn "Tạo bài viết mới" để xuất bản bài viết đầu tiên.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#EAE5DB] bg-[#F7F5EF] text-xs uppercase tracking-wider text-[#536B5B]">
                <tr>
                  <th className="px-4 py-3">Bài viết</th>
                  <th className="px-4 py-3">Chuyên mục</th>
                  <th className="px-4 py-3">Tiêu điểm</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE5DB]">
                {articles.map((art) => {
                  const id = String(art._id || art.id);
                  const published = art.is_active !== false;
                  return (
                    <tr key={id} className="hover:bg-[#FDFCF9]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={art.coverImage}
                            alt={art.title}
                            className="h-12 w-16 rounded-lg border border-[#EAE5DB] object-cover bg-[#F7F5EF]"
                          />
                          <div className="min-w-0">
                            <p className="font-serif text-base font-medium text-[#34483B] truncate max-w-xs">
                              {art.title}
                            </p>
                            <p className="text-xs text-[#536B5B] font-mono">/{art.slug}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#34483B]">{art.category}</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => void handleQuickToggle(art, 'is_featured')}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium cursor-pointer ${
                            art.is_featured
                              ? 'bg-[#C5AD7A]/25 text-[#34483B] border border-[#C5AD7A]'
                              : 'bg-[#F7F5EF] text-[#536B5B] border border-[#EAE5DB]'
                          }`}
                        >
                          <Star className="h-3.5 w-3.5" />
                          <span>{art.is_featured ? 'Tiêu điểm' : 'Thường'}</span>
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => void handleQuickToggle(art, 'is_active')}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium cursor-pointer ${
                            published
                              ? 'bg-[#DCE8DC] text-[#34483B]'
                              : 'bg-[#F7F5EF] text-[#536B5B]'
                          }`}
                        >
                          {published ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                          <span>{published ? 'Đã xuất bản' : 'Bản nháp'}</span>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(art)}
                            aria-label={`Sửa ${art.title}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#EAE5DB] text-[#34483B] hover:bg-[#F7F5EF] cursor-pointer"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(art)}
                            aria-label={`Xóa ${art.title}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={form.id ? 'Chỉnh sửa bài viết' : 'Tạo bài viết mới'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[3px] p-4"
        >
          <div className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-[20px] border border-[#EAE5DB] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#EAE5DB] px-6 py-4">
              <h2 className="font-serif text-2xl text-[#34483B]">
                {form.id ? 'Chỉnh sửa bài viết' : 'Tạo bài viết mới'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-[#536B5B] hover:bg-[#F7F5EF] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#34483B] mb-1">
                    Tiêu đề bài viết *
                  </label>
                  <input
                    required
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    className="w-full rounded-xl border border-[#EAE5DB] px-3.5 py-2 text-sm focus:border-[#536B5B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#34483B] mb-1">Chuyên mục</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                    className="w-full rounded-xl border border-[#EAE5DB] px-3.5 py-2 text-sm focus:border-[#536B5B] focus:outline-none"
                  >
                    {DEFAULT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#34483B] mb-1">
                    Thời gian đọc
                  </label>
                  <input
                    value={form.readTime}
                    onChange={(e) => setForm((p) => ({ ...p, readTime: e.target.value }))}
                    placeholder="VD: 5 phút đọc"
                    className="w-full rounded-xl border border-[#EAE5DB] px-3.5 py-2 text-sm focus:border-[#536B5B] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#34483B] mb-1">
                    Ảnh bìa (Cover Image) *
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      required
                      value={form.coverImage}
                      onChange={(e) => setForm((p) => ({ ...p, coverImage: e.target.value }))}
                      placeholder="URL ảnh hoặc tải lên bên cạnh..."
                      className="flex-1 rounded-xl border border-[#EAE5DB] px-3.5 py-2 text-sm focus:border-[#536B5B] focus:outline-none"
                    />
                    <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[#A8BFA9] bg-[#DCE8DC]/50 px-3.5 text-xs font-medium text-[#34483B] hover:bg-[#DCE8DC]">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{uploadingCover ? 'Đang tải...' : 'Tải ảnh lên'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        disabled={uploadingCover}
                        onChange={(e) => void handleCoverUpload(e)}
                      />
                    </label>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#34483B] mb-1">Mô tả ngắn</label>
                  <textarea
                    rows={2}
                    value={form.excerpt}
                    onChange={(e) => setForm((p) => ({ ...p, excerpt: e.target.value }))}
                    className="w-full rounded-xl border border-[#EAE5DB] px-3.5 py-2 text-sm focus:border-[#536B5B] focus:outline-none"
                  />
                </div>
              </div>

              {/* Sections */}
              <div className="space-y-3 border-t border-[#EAE5DB] pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#536B5B]">
                    Nội dung bài viết ({form.sections.length} đoạn)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        sections: [...p.sections, { heading: '', paragraph: '', quote: '', image: '' }],
                      }))
                    }
                    className="text-xs font-medium text-[#34483B] underline cursor-pointer"
                  >
                    + Thêm đoạn nội dung
                  </button>
                </div>

                {form.sections.map((sec, idx) => (
                  <div key={idx} className="rounded-xl border border-[#EAE5DB] bg-[#FDFCF9] p-3.5 space-y-2">
                    <input
                      value={sec.heading}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          sections: p.sections.map((s, i) =>
                            i === idx ? { ...s, heading: e.target.value } : s
                          ),
                        }))
                      }
                      placeholder={`Tiêu đề mục ${idx + 1}`}
                      className="w-full rounded-lg border border-[#EAE5DB] bg-white px-3 py-1.5 text-sm"
                    />
                    <textarea
                      rows={3}
                      value={sec.paragraph}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          sections: p.sections.map((s, i) =>
                            i === idx ? { ...s, paragraph: e.target.value } : s
                          ),
                        }))
                      }
                      placeholder="Nội dung đoạn..."
                      className="w-full rounded-lg border border-[#EAE5DB] bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                ))}
              </div>

              {/* SEO Metadata & Publish Options */}
              <div className="grid gap-4 border-t border-[#EAE5DB] pt-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#34483B] mb-1">SEO Title</label>
                  <input
                    value={form.seoTitle}
                    onChange={(e) => setForm((p) => ({ ...p, seoTitle: e.target.value }))}
                    placeholder="Tiêu đề hiển thị trên Google"
                    className="w-full rounded-xl border border-[#EAE5DB] px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#34483B] mb-1">
                    Meta Description
                  </label>
                  <input
                    value={form.metaDescription}
                    onChange={(e) => setForm((p) => ({ ...p, metaDescription: e.target.value }))}
                    placeholder="Mô tả SEO ngắn gọn"
                    className="w-full rounded-xl border border-[#EAE5DB] px-3.5 py-2 text-sm"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-[#34483B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                  />
                  <span>Xuất bản công khai trên Atelier Journal</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-[#34483B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_featured}
                    onChange={(e) => setForm((p) => ({ ...p, is_featured: e.target.checked }))}
                  />
                  <span>Đặt làm Khảo luận Tiêu điểm</span>
                </label>
              </div>

              <div className="flex justify-end gap-3 border-t border-[#EAE5DB] pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[#EAE5DB] px-4 py-2 text-xs font-semibold text-[#536B5B] hover:bg-[#F7F5EF] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#34483B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#536B5B] disabled:opacity-60 cursor-pointer"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{form.id ? 'Lưu thay đổi' : 'Xuất bản bài viết'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#EAE5DB] bg-white p-6 space-y-4 shadow-xl">
            <h3 className="font-serif text-2xl text-[#34483B]">Xác nhận xóa bài viết</h3>
            <p className="text-sm text-[#536B5B]">
              Bạn có chắc chắn muốn xóa bài viết <strong>{deleteTarget.title}</strong>? Hành động này không thể hoàn tác.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-[#EAE5DB] px-4 py-2 text-xs font-medium text-[#536B5B] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
              >
                {deleting ? 'Đang xóa...' : 'Xóa bài viết'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
