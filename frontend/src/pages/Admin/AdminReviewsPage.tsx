import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Star,
  ShieldCheck,
  Check,
  X,
  Pin,
  PinOff,
  FileEdit,
  Eye,
  GripVertical,
  Search,
  Filter,
  AlertCircle,
  RotateCw,
  MessageSquare,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Calendar,
  Package,
  User as UserIcon,
} from 'lucide-react';
import { AdminLayout } from './AdminLayout';
import { reviewsApi } from '@/shared/api';
import { useToastStore } from '@/shared/stores/useToastStore';
import { formatDate } from '@/shared/utils/formatters';
import { ReviewLightbox } from '@/shared/components/ReviewLightbox';

interface AdminReviewItem {
  _id: string;
  id?: string;
  user?: {
    _id?: string;
    id?: string;
    fullName?: string;
    name?: string;
    email?: string;
    phone?: string;
    role?: string;
    avatar?: string;
  };
  product?: {
    _id?: string;
    id?: string;
    name?: string;
    slug?: string;
    image?: string;
    price?: number;
  };
  order?: {
    _id?: string;
    id?: string;
    status?: string;
    createdAt?: string;
    total_price?: number;
  };
  rating: number;
  comment: string;
  images: string[];
  status: 'pending' | 'approved' | 'rejected';
  featured: boolean;
  featuredOrder?: number;
  staffNote?: string;
  consentToDisplay: boolean;
  createdAt: string;
  moderatedBy?: {
    fullName?: string;
    email?: string;
  };
  moderatedAt?: string;
}

type TabType = 'pending' | 'approved' | 'featured' | 'rejected';

export const AdminReviewsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabType>('pending');
  const [reviews, setReviews] = useState<AdminReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [ratingFilter, setRatingFilter] = useState<number | 'all'>('all');
  const [hasImageFilter, setHasImageFilter] = useState(false);

  // Tab counters
  const [counts, setCounts] = useState({
    pending: 0,
    approved: 0,
    featured: 0,
    rejected: 0,
  });

  // Action modals state
  const [rejectModalItem, setRejectModalItem] = useState<AdminReviewItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [isRejecting, setIsRejecting] = useState(false);

  const [staffNoteModalItem, setStaffNoteModalItem] = useState<AdminReviewItem | null>(null);
  const [staffNoteText, setStaffNoteText] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);

  // Lightbox preview for customer uploaded images
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxImages, setLightboxImages] = useState<string[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [lightboxAuthor, setLightboxAuthor] = useState('');
  const [lightboxRating, setLightboxRating] = useState(5);

  // Homepage Preview Modal
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // Drag and drop state for Featured tab
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [isReordering, setIsReordering] = useState(false);

  const addToast = useToastStore((s) => s.addToast);

  // Format short name for user (e.g., "Minh H.")
  const formatShortName = (item: AdminReviewItem): string => {
    const raw = item.user?.fullName || item.user?.name || 'Khách Hàng';
    const parts = raw.trim().split(/\s+/);
    if (parts.length <= 1) return raw;
    return `${parts[0]} ${parts[parts.length - 1].charAt(0).toUpperCase()}.`;
  };

  // Fetch reviews based on active tab
  const fetchReviews = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Fetch current tab reviews
      const filterParams: any = { limit: 100 };
      if (activeTab === 'featured') {
        filterParams.featured = true;
      } else {
        filterParams.status = activeTab;
      }

      const res = await reviewsApi.getAdminReviews(filterParams);
      const data = res?.data || res;
      const list = data?.reviews || (Array.isArray(data) ? data : []);

      // If featured tab, sort by featuredOrder
      if (activeTab === 'featured') {
        list.sort((a: AdminReviewItem, b: AdminReviewItem) => (a.featuredOrder || 999) - (b.featuredOrder || 999));
      }

      setReviews(list);

      // 2. Fetch counts for all tabs in background
      const [pendingRes, approvedRes, featuredRes, rejectedRes] = await Promise.allSettled([
        reviewsApi.getAdminReviews({ status: 'pending', limit: 1 }),
        reviewsApi.getAdminReviews({ status: 'approved', limit: 1 }),
        reviewsApi.getAdminReviews({ featured: true, limit: 1 }),
        reviewsApi.getAdminReviews({ status: 'rejected', limit: 1 }),
      ]);

      setCounts({
        pending: pendingRes.status === 'fulfilled' ? pendingRes.value?.data?.pagination?.total ?? (pendingRes.value?.data?.reviews?.length || 0) : 0,
        approved: approvedRes.status === 'fulfilled' ? approvedRes.value?.data?.pagination?.total ?? (approvedRes.value?.data?.reviews?.length || 0) : 0,
        featured: featuredRes.status === 'fulfilled' ? featuredRes.value?.data?.pagination?.total ?? (featuredRes.value?.data?.reviews?.length || 0) : 0,
        rejected: rejectedRes.status === 'fulfilled' ? rejectedRes.value?.data?.pagination?.total ?? (rejectedRes.value?.data?.reviews?.length || 0) : 0,
      });
    } catch (err: any) {
      addToast({
        type: 'error',
        title: 'Không thể tải danh sách đánh giá',
        message: err?.message || 'Lỗi kết nối máy chủ.',
      });
    } finally {
      setLoading(false);
    }
  }, [activeTab, addToast]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  // Handle ESC key to close open modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isPreviewOpen) setIsPreviewOpen(false);
        if (rejectModalItem) setRejectModalItem(null);
        if (staffNoteModalItem) setStaffNoteModalItem(null);
        if (lightboxOpen) setLightboxOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPreviewOpen, rejectModalItem, staffNoteModalItem, lightboxOpen]);

  // Filtered reviews by search and star rating
  const filteredReviews = useMemo(() => {
    return reviews.filter((item) => {
      // Rating filter
      if (ratingFilter !== 'all' && item.rating !== ratingFilter) {
        return false;
      }
      // Image filter
      if (hasImageFilter && (!item.images || item.images.length === 0)) {
        return false;
      }
      // Search query (author, comment, product name)
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const authorName = formatShortName(item).toLowerCase();
        const fullAuthor = (item.user?.fullName || item.user?.name || '').toLowerCase();
        const comment = (item.comment || '').toLowerCase();
        const productName = (item.product?.name || '').toLowerCase();
        const note = (item.staffNote || '').toLowerCase();
        return (
          authorName.includes(query) ||
          fullAuthor.includes(query) ||
          comment.includes(query) ||
          productName.includes(query) ||
          note.includes(query)
        );
      }
      return true;
    });
  }, [reviews, ratingFilter, hasImageFilter, searchQuery]);

  // Moderation Action: Approve
  const handleApprove = async (item: AdminReviewItem) => {
    try {
      await reviewsApi.moderateReview(item._id, { status: 'approved' });
      addToast({
        type: 'success',
        title: 'Đã phê duyệt đánh giá',
        message: `Đánh giá của ${formatShortName(item)} đã được duyệt hiển thị công khai.`,
      });
      fetchReviews();
    } catch (err: any) {
      addToast({
        type: 'error',
        title: 'Lỗi phê duyệt',
        message: err?.data?.message || err?.message || 'Không thể duyệt đánh giá.',
      });
    }
  };

  // Moderation Action: Reject with Confirmation
  const handleOpenRejectModal = (item: AdminReviewItem) => {
    setRejectModalItem(item);
    setRejectReason(item.staffNote || '');
  };

  const handleConfirmReject = async () => {
    if (!rejectModalItem) return;
    setIsRejecting(true);
    try {
      await reviewsApi.moderateReview(rejectModalItem._id, {
        status: 'rejected',
        featured: false, // Automatically unpin if rejected
        staffNote: rejectReason.trim() || 'Không đạt tiêu chuẩn kiểm duyệt của ban biên tập.',
      });
      addToast({
        type: 'success',
        title: 'Đã từ chối đánh giá',
        message: `Đánh giá của ${formatShortName(rejectModalItem)} đã được chuyển sang trạng thái từ chối.`,
      });
      setRejectModalItem(null);
      setRejectReason('');
      fetchReviews();
    } catch (err: any) {
      addToast({
        type: 'error',
        title: 'Lỗi khi từ chối đánh giá',
        message: err?.data?.message || err?.message || 'Không thể cập nhật trạng thái.',
      });
    } finally {
      setIsRejecting(false);
    }
  };

  // Moderation Action: Pin / Unpin to Homepage
  const handleToggleFeatured = async (item: AdminReviewItem) => {
    // Rule: Chỉ cho ghim đánh giá đã duyệt và đã đồng ý hiển thị
    if (!item.featured) {
      if (item.status !== 'approved') {
        addToast({
          type: 'error',
          title: 'Không thể ghim lên trang chủ',
          message: 'Chỉ có thể ghim đánh giá đã được phê duyệt.',
        });
        return;
      }
      if (!item.consentToDisplay) {
        addToast({
          type: 'error',
          title: 'Khách hàng chưa đồng ý hiển thị',
          message: 'Đánh giá này chưa có sự đồng ý chia sẻ ảnh trên website từ khách hàng.',
        });
        return;
      }
      if (counts.featured >= 8 && activeTab !== 'featured') {
        addToast({
          type: 'info',
          title: 'Đã đạt giới hạn tối đa (8 mục)',
          message: 'Trang chủ chỉ hiển thị tối đa 8 đánh giá nổi bật. Vui lòng bỏ ghim bớt một mục trước.',
        });
        return;
      }
    }

    try {
      const willBeFeatured = !item.featured;
      await reviewsApi.moderateReview(item._id, {
        featured: willBeFeatured,
        featuredOrder: willBeFeatured ? counts.featured + 1 : 999,
      });

      addToast({
        type: 'success',
        title: willBeFeatured ? 'Đã ghim lên trang chủ' : 'Đã bỏ ghim khỏi trang chủ',
        message: willBeFeatured
          ? `Đánh giá của ${formatShortName(item)} sẽ xuất hiện trên carousel trang chủ.`
          : `Đã hạ đánh giá của ${formatShortName(item)} khỏi trang chủ.`,
      });
      fetchReviews();
    } catch (err: any) {
      addToast({
        type: 'error',
        title: 'Lỗi ghim đánh giá',
        message: err?.data?.message || err?.message || 'Có lỗi xảy ra.',
      });
    }
  };

  // Moderation Action: Staff Note
  const handleOpenStaffNote = (item: AdminReviewItem) => {
    setStaffNoteModalItem(item);
    setStaffNoteText(item.staffNote || '');
  };

  const handleSaveStaffNote = async () => {
    if (!staffNoteModalItem) return;
    setIsSavingNote(true);
    try {
      await reviewsApi.moderateReview(staffNoteModalItem._id, {
        staffNote: staffNoteText.trim(),
      });
      addToast({
        type: 'success',
        title: 'Đã lưu ghi chú nội bộ',
        message: 'Ghi chú thẩm định đã được cập nhật thành công.',
      });
      setStaffNoteModalItem(null);
      setStaffNoteText('');
      fetchReviews();
    } catch (err: any) {
      addToast({
        type: 'error',
        title: 'Lỗi lưu ghi chú',
        message: err?.data?.message || err?.message || 'Không thể lưu ghi chú.',
      });
    } finally {
      setIsSavingNote(false);
    }
  };

  // Drag and drop reordering on Featured tab
  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;

    const updated = [...reviews];
    const draggedItem = updated[draggedIndex];
    updated.splice(draggedIndex, 1);
    updated.splice(index, 0, draggedItem);

    // Re-assign 1-based order
    const reordered = updated.map((rev, idx) => ({
      ...rev,
      featuredOrder: idx + 1,
    }));

    setDraggedIndex(index);
    setReviews(reordered);
  };

  const handleDragEnd = async () => {
    setDraggedIndex(null);
    setIsReordering(true);
    try {
      const payload = reviews.map((r, idx) => ({
        id: r._id,
        featuredOrder: idx + 1,
      }));
      await reviewsApi.reorderFeaturedReviews(payload);
      addToast({
        type: 'success',
        title: 'Đã cập nhật thứ tự hiển thị',
        message: 'Thứ tự đánh giá nổi bật trên trang chủ đã được lưu.',
      });
    } catch (err: any) {
      addToast({
        type: 'error',
        title: 'Lỗi lưu thứ tự',
        message: err?.message || 'Không thể đồng bộ thứ tự lên máy chủ.',
      });
    } finally {
      setIsReordering(false);
    }
  };

  // Open Lightbox for full image viewing
  const handleOpenLightbox = (imgs: string[], index: number, author: string, rating: number) => {
    setLightboxImages(imgs);
    setLightboxIndex(index);
    setLightboxAuthor(author);
    setLightboxRating(rating);
    setLightboxOpen(true);
  };

  return (
    <AdminLayout
      title="Kiểm Duyệt Đánh Giá Khách Hàng"
      subtitle="Thẩm định chất lượng nhận xét, hình ảnh thực tế và điều phối hiển thị trang chủ Haute Couture"
    >
      <div className="space-y-6">
        {/* ================= TOP TABS BAR ================= */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'pending', label: 'Chờ duyệt', count: counts.pending, color: 'text-amber-500' },
              { id: 'approved', label: 'Đã duyệt', count: counts.approved, color: 'text-emerald-500' },
              { id: 'featured', label: 'Nổi bật (Trang chủ)', count: `${counts.featured}/8`, color: 'text-[var(--accent)]', icon: Sparkles },
              { id: 'rejected', label: 'Đã từ chối', count: counts.rejected, color: 'text-rose-500' },
            ].map((tab) => {
              const isActive = activeTab === tab.id;
              const Icon = (tab as any).icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as TabType)}
                  className={`px-4 py-2.5 rounded-xl text-xs font-medium transition-all flex items-center gap-2 cursor-pointer border ${
                    isActive
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)] shadow-md font-semibold'
                      : 'bg-[var(--surface)] text-[var(--text-muted)] border-[var(--border)] hover:border-[var(--accent)]/50 hover:text-[var(--text)]'
                  }`}
                >
                  {Icon && <Icon className="w-3.5 h-3.5" />}
                  <span>{tab.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      isActive
                        ? 'bg-black/20 text-white'
                        : 'bg-[var(--bg-alt)] border border-[var(--border)] text-[var(--text-muted)]'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Action on Featured Tab: Homepage Preview */}
          {activeTab === 'featured' && (
            <button
              type="button"
              onClick={() => setIsPreviewOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[var(--surface)] hover:bg-[var(--bg-alt)] border border-[var(--border)] hover:border-[var(--accent)] text-xs text-[var(--text)] rounded-xl transition-all cursor-pointer shadow-sm"
            >
              <Eye className="w-4 h-4 text-[var(--accent)]" />
              <span>Xem Trước Trang Chủ</span>
            </button>
          )}
        </div>

        {/* ================= SEARCH & FILTER CONTROLS ================= */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs">
          {/* Search box */}
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              placeholder="Tìm theo tên khách, nội dung, sản phẩm, ghi chú..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 rounded-lg bg-[var(--bg-alt)] border border-[var(--border)] text-[var(--text)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] transition-colors"
            />
          </div>

          {/* Star Filter */}
          <div className="md:col-span-4 flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
            <span className="text-[11px] font-mono text-[var(--text-muted)] mr-1 shrink-0 uppercase">Số sao:</span>
            <button
              onClick={() => setRatingFilter('all')}
              className={`px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors shrink-0 ${
                ratingFilter === 'all'
                  ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-semibold'
                  : 'bg-[var(--bg-alt)] text-[var(--text-muted)] border-[var(--border)] hover:border-[var(--accent)]'
              }`}
            >
              Tất cả
            </button>
            {[5, 4, 3, 2, 1].map((s) => (
              <button
                key={s}
                onClick={() => setRatingFilter(s)}
                className={`px-2 py-1.5 rounded-lg border text-xs cursor-pointer flex items-center gap-1 transition-colors shrink-0 ${
                  ratingFilter === s
                    ? 'bg-[var(--text)] text-[var(--bg)] border-[var(--text)] font-semibold'
                    : 'bg-[var(--bg-alt)] text-[var(--text-muted)] border-[var(--border)] hover:border-[var(--accent)]'
                }`}
              >
                <span>{s}</span>
                <Star className="w-3 h-3 fill-[var(--accent)] text-[var(--accent)]" />
              </button>
            ))}
          </div>

          {/* Has Image filter */}
          <div className="md:col-span-3 flex items-center justify-start md:justify-end">
            <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-[var(--text)]">
              <input
                type="checkbox"
                checked={hasImageFilter}
                onChange={(e) => setHasImageFilter(e.target.checked)}
                className="w-4 h-4 rounded accent-[var(--accent)] cursor-pointer"
              />
              <span>Chỉ hiện bài có ảnh</span>
            </label>
          </div>
        </div>

        {/* Tab Notice for Featured Tab */}
        {activeTab === 'featured' && (
          <div className="p-3.5 rounded-xl bg-[var(--accent)]/10 border border-[var(--accent)]/30 text-xs text-[var(--text)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span>
                <strong>Quản lý hiển thị Trang Chủ:</strong> Kéo thả các thẻ bằng thanh nắm <strong>⋮⋮</strong> để sắp xếp thứ tự ưu tiên (Vị trí 1 đến 8). Tối đa 8 đánh giá nổi bật.
              </span>
            </div>
            {isReordering && (
              <div className="flex items-center gap-2 text-xs font-mono text-[var(--accent)]">
                <RotateCw className="w-3.5 h-3.5 animate-spin" />
                <span>Đang lưu thứ tự...</span>
              </div>
            )}
          </div>
        )}

        {/* ================= REVIEWS GRID / LIST ================= */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="p-6 rounded-2xl bg-[var(--surface)] border border-[var(--border)] animate-pulse space-y-4">
                <div className="h-5 bg-neutral-200 dark:bg-neutral-800 w-1/3 rounded" />
                <div className="h-4 bg-neutral-200 dark:bg-neutral-800 w-2/3 rounded" />
                <div className="h-20 bg-neutral-200 dark:bg-neutral-800 rounded" />
              </div>
            ))}
          </div>
        ) : filteredReviews.length === 0 ? (
          <div className="p-16 rounded-2xl bg-[var(--surface)] border border-[var(--border)] text-center space-y-3">
            <MessageSquare className="w-10 h-10 mx-auto text-[var(--accent)] opacity-40" />
            <h4 className="font-serif text-xl text-[var(--text)]">Không có đánh giá nào</h4>
            <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
              Không tìm thấy đánh giá nào thỏa mãn điều kiện lọc trong mục{' '}
              <strong className="text-[var(--text)]">{activeTab}</strong>.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredReviews.map((item, index) => {
              const shortName = formatShortName(item);
              const isApproved = item.status === 'approved';
              const isRejected = item.status === 'rejected';
              const isPending = item.status === 'pending';
              const canBeFeatured = isApproved && item.consentToDisplay;

              return (
                <div
                  key={item._id}
                  draggable={activeTab === 'featured'}
                  onDragStart={() => handleDragStart(index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  className={`relative p-5 sm:p-6 rounded-2xl bg-[var(--surface)] border transition-all space-y-4 shadow-xs hover:shadow-md ${
                    item.featured
                      ? 'border-[var(--accent)]/60 bg-[var(--accent)]/[0.03]'
                      : isApproved
                      ? 'border-[var(--border)] hover:border-emerald-500/40'
                      : isRejected
                      ? 'border-rose-500/30 bg-rose-500/[0.02]'
                      : 'border-amber-500/40 bg-amber-500/[0.02]'
                  } ${draggedIndex === index ? 'opacity-40 scale-95 border-dashed border-[var(--accent)]' : ''}`}
                >
                  {/* Card Header: User & Badges */}
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border)]">
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Drag Handle if on Featured Tab */}
                      {activeTab === 'featured' && (
                        <div
                          className="cursor-grab active:cursor-grabbing p-1.5 rounded-lg bg-[var(--bg-alt)] hover:bg-[var(--accent)]/20 text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors shrink-0"
                          title="Kéo thả để sắp xếp thứ tự"
                        >
                          <GripVertical className="w-4 h-4" />
                        </div>
                      )}

                      <div className="w-9 h-9 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/30 flex items-center justify-center font-serif text-xs font-bold uppercase shrink-0">
                        {shortName.slice(0, 2)}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-serif font-medium text-sm text-[var(--text)] truncate">
                            {shortName}
                          </span>
                          <span className="text-[10px] font-mono text-[var(--text-muted)]">
                            ({item.user?.email || 'Hội viên Maison'})
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] font-mono mt-0.5">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {item.createdAt ? formatDate(item.createdAt) : 'Gần đây'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Status & Featured Badge */}
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <div className="flex items-center gap-1">
                        {item.featured && (
                          <span className="px-2 py-0.5 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] text-[10px] font-mono font-bold uppercase flex items-center gap-1 shadow-xs">
                            <Pin className="w-3 h-3 fill-current" />
                            <span>Vị trí #{item.featuredOrder || index + 1}</span>
                          </span>
                        )}

                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase border ${
                            isApproved
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                              : isRejected
                              ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                              : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                          }`}
                        >
                          {isApproved ? 'Đã duyệt' : isRejected ? 'Đã từ chối' : 'Chờ duyệt'}
                        </span>
                      </div>

                      {/* Consent status badge */}
                      <span
                        className={`text-[10px] font-mono flex items-center gap-1 ${
                          item.consentToDisplay
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-neutral-400 dark:text-neutral-500'
                        }`}
                        title={
                          item.consentToDisplay
                            ? 'Khách hàng đã đồng ý cho phép dùng ảnh trên website'
                            : 'Khách hàng chưa tick đồng ý dùng ảnh'
                        }
                      >
                        <ShieldCheck className="w-3 h-3" />
                        <span>{item.consentToDisplay ? 'Đồng ý đăng website' : 'Chưa đồng ý công khai'}</span>
                      </span>
                    </div>
                  </div>

                  {/* Product Info Row */}
                  <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[var(--bg-alt)] border border-[var(--border)] text-xs">
                    {item.product?.image && (
                      <img
                        src={item.product.image}
                        alt=""
                        className="w-10 h-12 object-cover rounded bg-[var(--surface)] border border-[var(--border)] shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--accent)] block">
                        Sản phẩm thẩm định
                      </span>
                      <p className="font-serif text-[var(--text)] font-medium truncate">
                        {item.product?.name || 'Sản phẩm Haute Couture'}
                      </p>
                      {item.order?._id && (
                        <span className="text-[10px] font-mono text-[var(--text-muted)] block">
                          Đơn hàng: #{item.order._id.slice(-8).toUpperCase()}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Rating Stars & Comment Text */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <div className="flex items-center text-[var(--accent)] gap-0.5">
                        {[...Array(5)].map((_, i) => (
                          <Star
                            key={i}
                            className={`w-3.5 h-3.5 ${
                              i < (item.rating || 5)
                                ? 'fill-[var(--accent)] text-[var(--accent)]'
                                : 'text-neutral-300 dark:text-neutral-700'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="font-mono text-xs font-semibold text-[var(--text)]">
                        {item.rating} / 5 Sao
                      </span>
                    </div>

                    <p className="text-xs text-[var(--text)] font-light leading-relaxed whitespace-pre-line bg-[var(--bg-page)]/40 p-3 rounded-xl border border-[var(--border)]">
                      {item.comment}
                    </p>
                  </div>

                  {/* Customer Uploaded Images */}
                  {Array.isArray(item.images) && item.images.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1">
                        Ảnh thực tế đính kèm ({item.images.length}/3 ảnh):
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {item.images.map((src, imgIdx) => (
                          <button
                            key={imgIdx}
                            type="button"
                            onClick={() => handleOpenLightbox(item.images, imgIdx, shortName, item.rating)}
                            className="relative group rounded-xl overflow-hidden border border-[var(--border)] hover:border-[var(--accent)] transition-all cursor-pointer shadow-xs aspect-square w-16 h-16 sm:w-20 sm:h-20"
                          >
                            <img
                              src={src}
                              alt=""
                              className="w-full h-full object-cover transition-transform group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                              <Maximize2 className="w-4 h-4" />
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Staff Internal Note (if present) */}
                  {item.staffNote && (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                      <span className="text-[10px] font-mono uppercase tracking-wider font-bold block">
                        Ghi chú nội bộ Maison:
                      </span>
                      <p className="font-light leading-relaxed">{item.staffNote}</p>
                    </div>
                  )}

                  {/* ================= ACTION BUTTONS ================= */}
                  <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-xs">
                    {/* Left: Staff Note Dialog trigger */}
                    <button
                      type="button"
                      onClick={() => handleOpenStaffNote(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text-muted)] hover:text-[var(--text)] bg-[var(--bg-alt)] transition-colors cursor-pointer"
                      title="Thêm hoặc sửa ghi chú nội bộ"
                    >
                      <FileEdit className="w-3.5 h-3.5 text-[var(--accent)]" />
                      <span>{item.staffNote ? 'Sửa Ghi Chú' : 'Ghi Chú'}</span>
                    </button>

                    {/* Right: Moderation Actions (Approve, Reject, Pin/Unpin) */}
                    <div className="flex items-center gap-2">
                      {/* Pin/Unpin Button */}
                      <button
                        type="button"
                        onClick={() => handleToggleFeatured(item)}
                        disabled={!canBeFeatured && !item.featured}
                        title={
                          item.featured
                            ? 'Bỏ ghim khỏi trang chủ'
                            : !canBeFeatured
                            ? 'Chỉ có thể ghim đánh giá ĐÃ DUYỆT và ĐÃ ĐỒNG Ý hiển thị trên website'
                            : 'Ghim lên danh sách nổi bật trang chủ (Tối đa 8 mục)'
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all text-xs font-medium cursor-pointer border ${
                          item.featured
                            ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)] hover:opacity-90 shadow-sm'
                            : canBeFeatured
                            ? 'bg-[var(--surface)] text-[var(--accent)] border-[var(--accent)]/40 hover:bg-[var(--accent)]/15'
                            : 'bg-[var(--bg-alt)] text-[var(--text-muted)]/50 border-[var(--border)] cursor-not-allowed opacity-50'
                        }`}
                      >
                        {item.featured ? (
                          <>
                            <PinOff className="w-3.5 h-3.5" />
                            <span>Bỏ Ghim</span>
                          </>
                        ) : (
                          <>
                            <Pin className="w-3.5 h-3.5" />
                            <span>Ghim Trang Chủ</span>
                          </>
                        )}
                      </button>

                      {/* Reject button */}
                      {!isRejected && (
                        <button
                          type="button"
                          onClick={() => handleOpenRejectModal(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                          title="Từ chối đánh giá này"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Từ Chối</span>
                        </button>
                      )}

                      {/* Approve button */}
                      {!isApproved && (
                        <button
                          type="button"
                          onClick={() => handleApprove(item)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium transition-colors cursor-pointer shadow-sm"
                          title="Phê duyệt đánh giá để hiển thị công khai"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Duyệt</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ================= MODAL: REJECT CONFIRMATION ================= */}
      {rejectModalItem && (
        <div
          className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
          onClick={() => {
            if (!isRejecting) setRejectModalItem(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6 shadow-2xl space-y-5 animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-500 flex items-center justify-center shrink-0">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-serif text-lg text-[var(--text)] font-semibold">
                  Xác Nhận Từ Chối Đánh Giá
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Đánh giá của <strong className="text-[var(--text)]">{formatShortName(rejectModalItem)}</strong> sẽ bị ẩn khỏi trang sản phẩm và trang chủ.
                </p>
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <label className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Lý do từ chối (Lưu vào ghi chú nội bộ):
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Nhập lý do từ chối (ví dụ: Hình ảnh mờ, nội dung không liên quan đến sản phẩm, ngôn từ không phù hợp...)..."
                className="w-full p-3 rounded-xl bg-[var(--bg-alt)] border border-[var(--border)] focus:border-rose-500 text-[var(--text)] focus:outline-none text-xs leading-relaxed"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[var(--border)] text-xs">
              <button
                type="button"
                onClick={() => setRejectModalItem(null)}
                disabled={isRejecting}
                className="px-4 py-2 rounded-xl border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer disabled:opacity-50"
              >
                Hủy Bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                disabled={isRejecting}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-medium transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isRejecting ? (
                  <>
                    <RotateCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang xử lý...</span>
                  </>
                ) : (
                  <>
                    <X className="w-3.5 h-3.5" />
                    <span>Xác Nhận Từ Chối</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: STAFF NOTE ================= */}
      {staffNoteModalItem && (
        <div
          className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
          onClick={() => {
            if (!isSavingNote) setStaffNoteModalItem(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6 shadow-2xl space-y-5 animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
              <div className="flex items-center gap-2">
                <FileEdit className="w-4 h-4 text-[var(--accent)]" />
                <h3 className="font-serif text-lg text-[var(--text)] font-semibold">
                  Ghi Chú Nội Bộ Maison
                </h3>
              </div>
              <button
                onClick={() => setStaffNoteModalItem(null)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[var(--text-muted)]">
              Ghi chú phục vụ đối soát nội bộ giữa các điều phối viên và kiểm duyệt viên. Không hiển thị công khai cho khách hàng.
            </p>

            <div className="space-y-1.5 text-xs">
              <label className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Nội dung ghi chú:
              </label>
              <textarea
                rows={4}
                value={staffNoteText}
                onChange={(e) => setStaffNoteText(e.target.value)}
                placeholder="Ví dụ: Đã đối soát hóa đơn mua tại Salon Paris, ảnh phối đồ chất lượng cao nên ghim trang chủ..."
                className="w-full p-3 rounded-xl bg-[var(--bg-alt)] border border-[var(--border)] focus:border-[var(--accent)] text-[var(--text)] focus:outline-none text-xs leading-relaxed"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[var(--border)] text-xs">
              <button
                type="button"
                onClick={() => setStaffNoteModalItem(null)}
                disabled={isSavingNote}
                className="px-4 py-2 rounded-xl border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={handleSaveStaffNote}
                disabled={isSavingNote}
                className="px-5 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[#9E7B15] font-semibold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSavingNote ? (
                  <>
                    <RotateCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <span>Lưu Ghi Chú</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: HOMEPAGE CAROUSEL PREVIEW ================= */}
      {isPreviewOpen && (
        <div
          className="fixed inset-0 z-[9999] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-fade-in"
          onClick={() => setIsPreviewOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-4xl bg-[var(--bg-page)] border border-[var(--border)] rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-[var(--border)]">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-[var(--accent)] font-semibold block">
                  LIVE HOMEPAGE PREVIEW · SECTION 12
                </span>
                <h3 className="font-serif text-2xl text-[var(--text)] font-medium">
                  Mô Phỏng Trình Chiếu Đánh Giá Nổi Bật Trang Chủ
                </h3>
              </div>
              <button
                type="button"
                aria-label="Đóng xem trước"
                onClick={() => setIsPreviewOpen(false)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] bg-[var(--surface)] hover:bg-[var(--bg-alt)] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 sm:p-10 rounded-2xl bg-[#0B0B0E] text-white border border-neutral-800 space-y-8">
              <div className="text-center space-y-2 max-w-lg mx-auto">
                <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-[#C5A059] block">
                  VOICES OF EXCELLENCE
                </span>
                <h4 className="font-serif text-2xl sm:text-3xl text-neutral-100">
                  Cảm Nhận Từ Giới Mộ Điệu
                </h4>
              </div>

              {reviews.filter((r) => r.featured).length === 0 ? (
                <div className="text-center py-10 text-neutral-400 text-xs">
                  Hiện chưa có đánh giá nào được ghim vào mục Nổi bật.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {reviews
                    .filter((r) => r.featured)
                    .slice(0, 8)
                    .map((item, idx) => (
                      <div
                        key={item._id}
                        className="p-5 rounded-xl bg-neutral-900/90 border border-neutral-800 space-y-3 relative flex flex-col justify-between"
                      >
                        <div className="space-y-3">
                          <div className="flex justify-between items-center text-xs">
                            <span className="px-2 py-0.5 rounded-full bg-[#C5A059]/20 text-[#C5A059] font-mono text-[10px] font-bold">
                              #{idx + 1}
                            </span>
                            <div className="flex text-[#C5A059]">
                              {[...Array(5)].map((_, s) => (
                                <Star
                                  key={s}
                                  className={`w-3 h-3 ${
                                    s < item.rating ? 'fill-current text-[#C5A059]' : 'text-neutral-700'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>

                          <p className="text-xs text-neutral-300 font-light leading-relaxed line-clamp-4 italic">
                            "{item.comment}"
                          </p>

                          {Array.isArray(item.images) && item.images.length > 0 && (
                            <div className="flex gap-2">
                              {item.images.slice(0, 2).map((img, i) => (
                                <img
                                  key={i}
                                  src={img}
                                  alt=""
                                  className="w-12 h-12 rounded object-cover border border-neutral-700"
                                />
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="pt-3 border-t border-neutral-800 flex items-center justify-between text-[11px] text-neutral-400">
                          <span className="font-serif text-neutral-200 font-medium">
                            {formatShortName(item)}
                          </span>
                          <span className="text-[10px] font-mono">
                            {item.product?.name ? item.product.name.slice(0, 20) + '...' : 'Atelier'}
                          </span>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Review Lightbox for full view */}
      <ReviewLightbox
        isOpen={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        images={lightboxImages}
        initialIndex={lightboxIndex}
        authorName={lightboxAuthor}
        rating={lightboxRating}
      />
    </AdminLayout>
  );
};
