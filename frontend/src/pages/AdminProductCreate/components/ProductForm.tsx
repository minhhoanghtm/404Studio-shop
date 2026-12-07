import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Save,
  ArrowLeft,
  Plus,
  Image as ImageIcon,
  Tag,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  FileText,
  SlidersHorizontal,
  Layers,
  Ruler,
} from 'lucide-react';
import {
  AdminProductFormValues,
  CategoryOption,
  CustomSizeChartData,
  OCCASION_OPTIONS,
  ProductVariantItem,
  SEASON_OPTIONS,
  STYLE_OPTIONS,
} from '../../AdminProducts/types';
import { VariantTable } from './VariantTable';
import { SearchableProductSelect } from './SearchableProductSelect';
import { ProductSeoPanel } from './ProductSeoPanel';
import { CustomSizeChartEditor } from './CustomSizeChartEditor';
import { ProductAiCopilotPanel } from './ProductAiCopilotPanel';
import { categoriesApi } from '@/shared/api';
import { formatCurrency } from '@/shared/utils/formatters';
import { StatusToggle } from '@/shared/components';
import { AdminImageUploadManager, ManagedImageItem } from '@/shared/components/AdminImageUploadManager';
import { useToastStore } from '@/shared/stores/useToastStore';

interface ProductFormProps {
  initialValues?: Partial<AdminProductFormValues>;
  onSubmit: (values: AdminProductFormValues) => Promise<void>;
  isLoading?: boolean;
  isEdit?: boolean;
}

type FormSectionTab = 'basic' | 'seo' | 'attributes' | 'images' | 'variants' | 'sizeChart' | 'ai' | 'all';

const splitCommaList = (text: string) =>
  [...new Set(text.split(',').map((s) => s.trim()).filter(Boolean))];

const splitLines = (text: string) =>
  text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);

export const ProductForm: React.FC<ProductFormProps> = ({
  initialValues,
  onSubmit,
  isLoading = false,
  isEdit = false,
}) => {
  const navigate = useNavigate();
  const { addToast } = useToastStore();

  const [activeTab, setActiveTab] = useState<FormSectionTab>('basic');

  // Basic Information
  const [name, setName] = useState(initialValues?.name || '');
  const [slug, setSlug] = useState(initialValues?.slug || '');
  const [brand, setBrand] = useState(initialValues?.brand || '');
  const [gender, setGender] = useState<'Nam' | 'Nữ' | 'Unisex' | ''>(initialValues?.gender || 'Unisex');
  const [categoryId, setCategoryId] = useState(initialValues?.category_id || '');
  const [shortDescription, setShortDescription] = useState(initialValues?.shortDescription || '');
  const [description, setDescription] = useState(initialValues?.description || '');
  const [highlightsText, setHighlightsText] = useState((initialValues?.highlights || []).join('\n'));
  const [oldPrice, setOldPrice] = useState(initialValues?.old_price || 45000000);
  const [newPrice, setNewPrice] = useState(initialValues?.new_price || 42000000);
  const [weight, setWeight] = useState(initialValues?.weight || 0.5);
  const [isActive, setIsActive] = useState(initialValues?.is_active ?? true);
  const [isFeatured, setIsFeatured] = useState(initialValues?.is_featured ?? false);

  // Attributes & AI Commerce Metadata
  const [style, setStyle] = useState(initialValues?.style || '');
  const [occasion, setOccasion] = useState<string[]>(initialValues?.occasion || []);
  const [season, setSeason] = useState<string[]>(initialValues?.season || []);
  const [tagsText, setTagsText] = useState((initialValues?.tags || []).join(', '));
  const [searchKeywordsText, setSearchKeywordsText] = useState((initialValues?.searchKeywords || []).join(', '));

  // SEO Manager
  const [seoTitle, setSeoTitle] = useState(initialValues?.seoTitle || '');
  const [seoDescription, setSeoDescription] = useState(initialValues?.seoDescription || '');
  const [seoKeywordsText, setSeoKeywordsText] = useState((initialValues?.seoKeywords || []).join(', '));
  const [canonicalUrl, setCanonicalUrl] = useState(initialValues?.canonicalUrl || '');

  // Track which fields came from AI Copilot vs manual Admin input
  const [aiSuggestedFields, setAiSuggestedFields] = useState<Set<string>>(
    () => new Set(initialValues?.aiMetadata?.aiSuggestedFields || [])
  );

  const markManual = (field: string) => {
    setAiSuggestedFields((prev) => {
      if (!prev.has(field)) return prev;
      const next = new Set(prev);
      next.delete(field);
      return next;
    });
  };

  const markAi = (field: string) => {
    setAiSuggestedFields((prev) => new Set(prev).add(field));
  };

  // Craft & Size Chart
  const [sizeChartId, setSizeChartId] = useState(initialValues?.sizeChartId || '');
  const [sizeCharts, setSizeCharts] = useState<Array<{ _id: string; code: string; name: string }>>([]);
  const [customSizeChart, setCustomSizeChart] = useState<CustomSizeChartData>(
    initialValues?.customSizeChart || { unit: 'cm', columns: [], rows: [] }
  );
  const [fitDescription, setFitDescription] = useState(initialValues?.fitDescription || '');
  const [material, setMaterial] = useState(initialValues?.material || '');
  const [composition, setComposition] = useState(initialValues?.composition || '');
  const [origin, setOrigin] = useState(initialValues?.origin || '');
  const [craftDetailsText, setCraftDetailsText] = useState((initialValues?.craftDetails || []).join('\n'));
  const [careInstructionsText, setCareInstructionsText] = useState((initialValues?.careInstructions || []).join('\n'));
  const [returnPolicy, setReturnPolicy] = useState(initialValues?.returnPolicy || '');
  const [sizeGuideTip, setSizeGuideTip] = useState(initialValues?.sizeGuideTip || '');

  // Images
  const [displayProduct, setDisplayProduct] = useState<string[]>(
    initialValues?.displayProduct && initialValues.displayProduct.length > 0
      ? initialValues.displayProduct
      : []
  );
  const [imageItems, setImageItems] = useState<ManagedImageItem[]>(() =>
    (initialValues?.displayProduct && initialValues.displayProduct.length > 0
      ? initialValues.displayProduct
      : []
    ).map((url) => ({ url, focalPoint: { x: 50, y: 50 } }))
  );
  const [newImageUrl, setNewImageUrl] = useState('');

  const handleImageItemsChange = (nextItems: ManagedImageItem[]) => {
    setImageItems(nextItems);
    setDisplayProduct(nextItems.map((i) => i.url));
  };

  // Variants & Inventory
  const [variants, setVariants] = useState<ProductVariantItem[]>([]);

  // Categories list
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    import('@/shared/api/client').then(({ api }) => {
      api
        .get('/size-charts')
        .then((res: any) => {
          const list = res?.data ?? res ?? [];
          if (Array.isArray(list)) setSizeCharts(list);
        })
        .catch(() => {});
    });
  }, []);

  useEffect(() => {
    if (!initialValues) return;
    setName(initialValues.name || '');
    setSlug(initialValues.slug || '');
    setBrand(initialValues.brand || '');
    setGender(initialValues.gender || 'Unisex');
    setCategoryId(initialValues.category_id || '');
    setShortDescription(initialValues.shortDescription || '');
    setDescription(initialValues.description || '');
    setHighlightsText((initialValues.highlights || []).join('\n'));
    setOldPrice(initialValues.old_price ?? 45000000);
    setNewPrice(initialValues.new_price ?? 42000000);
    setWeight(initialValues.weight ?? 0.5);
    setIsActive(initialValues.is_active ?? true);
    setIsFeatured(initialValues.is_featured ?? false);
    setStyle(initialValues.style || '');
    setOccasion(initialValues.occasion || []);
    setSeason(initialValues.season || []);
    setTagsText((initialValues.tags || []).join(', '));
    setSearchKeywordsText((initialValues.searchKeywords || []).join(', '));
    setSeoTitle(initialValues.seoTitle || '');
    setSeoDescription(initialValues.seoDescription || '');
    setSeoKeywordsText((initialValues.seoKeywords || []).join(', '));
    setCanonicalUrl(initialValues.canonicalUrl || '');
    setAiSuggestedFields(new Set(initialValues.aiMetadata?.aiSuggestedFields || []));
    setSizeChartId(initialValues.sizeChartId || '');
    setCustomSizeChart(initialValues.customSizeChart || { unit: 'cm', columns: [], rows: [] });
    setFitDescription(initialValues.fitDescription || '');
    setMaterial(initialValues.material || '');
    setComposition(initialValues.composition || '');
    setOrigin(initialValues.origin || '');
    setCraftDetailsText((initialValues.craftDetails || []).join('\n'));
    setCareInstructionsText((initialValues.careInstructions || []).join('\n'));
    setReturnPolicy(initialValues.returnPolicy || '');
    setSizeGuideTip(initialValues.sizeGuideTip || '');
    const nextDisplayProduct = initialValues.displayProduct || [];
    setDisplayProduct(nextDisplayProduct);
    setImageItems(nextDisplayProduct.map((url) => ({ url, focalPoint: { x: 50, y: 50 } })));
    if (initialValues.variants) {
      const grouped = new Map<string, ProductVariantItem>();
      for (const variant of initialValues.variants) {
        const key = variant.color.trim().toLowerCase();
        const size = {
          rowId: crypto.randomUUID(),
          size: variant.size,
          stock: variant.stock,
          costPrice: (variant as any).costPrice ?? 0,
          sku: variant.sku,
        };
        const urls = variant.imageUrls ?? (variant.image_url ? [variant.image_url] : []);
        const existing = grouped.get(key);
        if (existing) {
          existing.sizes?.push(size);
          existing.imageUrls = [...new Set([...existing.imageUrls ?? [], ...urls])];
          if (existing.price !== variant.price) existing.requiresSharedPrice = true;
        } else {
          grouped.set(key, { ...variant, formRowId: crypto.randomUUID(), sizes: [size], imageUrls: urls });
        }
      }
      setVariants([...grouped.values()]);
    }
  }, [initialValues]);

  // Compute Total Stock automatically: TotalStock = SUM(VariantStock)
  const totalStock = variants.length > 0
    ? variants.reduce((sum, v) => sum + (v.sizes?.reduce((total, size) => total + size.stock, 0) ?? v.stock), 0)
    : Number(initialValues?.stock) || 0;

  useEffect(() => {
    const fetchCats = async () => {
      try {
        const res = await categoriesApi.getCategories();
        const cats = res?.data;
        if (cats && Array.isArray(cats)) {
          setCategories(cats);
          if (cats.length > 0) {
            const firstId = cats[0]._id || cats[0].id || '';
            setCategoryId((prev) => prev || firstId);
          }
        }
      } catch {
        const fallback = [
          { _id: '64f1a2b00000000000000001', name: 'Áo Khoác Haute', slug: 'outerwear' },
          { _id: '64f1a2b00000000000000002', name: 'Đầm Dạ Tiệc', slug: 'gowns' },
          { _id: '64f1a2b00000000000000003', name: 'Đồ May Đo Nam', slug: 'tailoring' },
          { _id: '64f1a2b00000000000000004', name: 'Phụ Kiện Da Thật', slug: 'accessories' },
        ];
        setCategories(fallback);
        setCategoryId((prev) => prev || '64f1a2b00000000000000001');
      } finally {
        setCategoriesLoading(false);
      }
    };
    fetchCats();
  }, []);

  const toggleMulti = (list: string[], setter: React.Dispatch<React.SetStateAction<string[]>>, val: string, fieldKey: string) => {
    markManual(fieldKey);
    setter(list.includes(val) ? list.filter((i) => i !== val) : [...list, val]);
  };

  // Human-in-the-loop AI apply helpers (never overwrite automatically without explicit click)
  const handleApplyAiField = (field: string, value: any) => {
    switch (field) {
      case 'name':
        setName(String(value));
        markAi('name');
        break;
      case 'shortDescription':
        setShortDescription(String(value));
        markAi('shortDescription');
        break;
      case 'description':
        setDescription(String(value));
        markAi('description');
        break;
      case 'highlights':
        setHighlightsText(Array.isArray(value) ? value.join('\n') : String(value));
        markAi('highlights');
        break;
      case 'tags':
        setTagsText(Array.isArray(value) ? value.join(', ') : String(value));
        markAi('tags');
        break;
      case 'searchKeywords':
        setSearchKeywordsText(Array.isArray(value) ? value.join(', ') : String(value));
        markAi('searchKeywords');
        break;
      case 'style':
        setStyle(String(value));
        markAi('style');
        break;
      case 'occasion':
        setOccasion(Array.isArray(value) ? value : [String(value)]);
        markAi('occasion');
        break;
      case 'season':
        setSeason(Array.isArray(value) ? value : [String(value)]);
        markAi('season');
        break;
      case 'seoTitle':
        setSeoTitle(String(value));
        markAi('seoTitle');
        break;
      case 'metaDescription':
        setSeoDescription(String(value));
        markAi('seoDescription');
        break;
      case 'seoKeywords':
        setSeoKeywordsText(Array.isArray(value) ? value.join(', ') : String(value));
        markAi('seoKeywords');
        break;
      case 'slug':
        if (!isEdit) {
          setSlug(String(value));
          markAi('slug');
        }
        break;
      default:
        break;
    }
    addToast(`Đã áp dụng đề xuất AI cho trường "${field}"`, 'success');
  };

  const handleApplyAiEmptyOnly = (draft: any) => {
    let appliedCount = 0;
    if (!name.trim() && draft.name) { setName(draft.name); markAi('name'); appliedCount += 1; }
    if (!shortDescription.trim() && draft.shortDescription) { setShortDescription(draft.shortDescription); markAi('shortDescription'); appliedCount += 1; }
    if (!description.trim() && draft.description) { setDescription(draft.description); markAi('description'); appliedCount += 1; }
    if (!highlightsText.trim() && Array.isArray(draft.highlights) && draft.highlights.length) { setHighlightsText(draft.highlights.join('\n')); markAi('highlights'); appliedCount += 1; }
    if (!tagsText.trim() && Array.isArray(draft.tags) && draft.tags.length) { setTagsText(draft.tags.join(', ')); markAi('tags'); appliedCount += 1; }
    if (!searchKeywordsText.trim() && Array.isArray(draft.searchKeywords) && draft.searchKeywords.length) { setSearchKeywordsText(draft.searchKeywords.join(', ')); markAi('searchKeywords'); appliedCount += 1; }
    if (!style.trim() && draft.style) { setStyle(draft.style); markAi('style'); appliedCount += 1; }
    if (occasion.length === 0 && Array.isArray(draft.occasion) && draft.occasion.length) { setOccasion(draft.occasion); markAi('occasion'); appliedCount += 1; }
    if (season.length === 0 && Array.isArray(draft.season) && draft.season.length) { setSeason(draft.season); markAi('season'); appliedCount += 1; }
    if (!seoTitle.trim() && draft.seoTitle) { setSeoTitle(draft.seoTitle); markAi('seoTitle'); appliedCount += 1; }
    if (!seoDescription.trim() && draft.metaDescription) { setSeoDescription(draft.metaDescription); markAi('seoDescription'); appliedCount += 1; }
    if (!seoKeywordsText.trim() && Array.isArray(draft.seoKeywords) && draft.seoKeywords.length) { setSeoKeywordsText(draft.seoKeywords.join(', ')); markAi('seoKeywords'); appliedCount += 1; }
    if (!isEdit && !slug.trim() && draft.slug) { setSlug(draft.slug); markAi('slug'); appliedCount += 1; }
    if (!categoryId && draft.suggestedCategory?._id) { setCategoryId(draft.suggestedCategory._id); appliedCount += 1; }
    addToast(
      appliedCount > 0
        ? `Đã điền an toàn ${appliedCount} trường còn trống từ AI Copilot (giữ nguyên dữ liệu Admin đã nhập).`
        : 'Tất cả các trường đều đã có dữ liệu Admin — không ghi đè trường nào.',
      'success'
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage('Tên sản phẩm là bắt buộc.');
      setActiveTab('basic');
      return;
    }

    if (!categoryId) {
      setErrorMessage('Vui lòng chọn danh mục cho sản phẩm.');
      setActiveTab('basic');
      return;
    }

    if (newPrice < 0 || oldPrice < 0) {
      setErrorMessage('Giá bán sản phẩm không được là số âm.');
      return;
    }

    if (newPrice > oldPrice) {
      setErrorMessage('Giá bán khuyến mãi không được lớn hơn giá niêm yết.');
      return;
    }

    if (!isEdit && variants.length === 0) {
      setErrorMessage('Vui lòng thêm ít nhất một biến thể trước khi lưu sản phẩm mới.');
      setActiveTab('variants');
      return;
    }
    if (variants.length > 0) {
      for (const v of variants) {
        if (!v.color.trim()) {
          setErrorMessage('Tất cả các biến thể phải có thông tin màu sắc.');
          return;
        }
        const sizes = v.sizes ?? [];
        if (!sizes.length || sizes.some((entry) => !entry.size.trim())) {
          setErrorMessage(`Vui lòng nhập ít nhất một kích cỡ hợp lệ cho mẫu ${v.color}.`);
          return;
        }
        if (new Set(sizes.map((entry) => entry.size.trim().toUpperCase())).size !== sizes.length) {
          setErrorMessage(`Mẫu ${v.color} có kích cỡ bị trùng.`);
          return;
        }
        if (v.requiresSharedPrice) {
          setErrorMessage(`Các kích cỡ cũ của mẫu ${v.color} có đơn giá khác nhau. Vui lòng nhập đơn giá chung.`);
          return;
        }
        if (v.price != null && (!Number.isFinite(v.price) || v.price < 0 || v.price >= oldPrice)) {
          setErrorMessage(`Đơn giá của mẫu ${v.color} phải từ 0 và thấp hơn giá niêm yết gốc.`);
          return;
        }
        if (sizes.some((entry) => !Number.isInteger(entry.stock) || entry.stock < 0 || entry.stock > 1_000_000)) {
          setErrorMessage(`Số lượng tồn kho của biến thể ${v.color} không hợp lệ.`);
          return;
        }
      }

      const pairSet = new Set<string>();
      for (const v of variants) {
        const key = v.color.trim().toLowerCase();
        if (pairSet.has(key)) {
          setErrorMessage(`Mẫu "${v.color}" bị trùng.`);
          return;
        }
        pairSet.add(key);
      }
    }

    const primaryImage = displayProduct[0] || '';
    const sanitizedVariants = variants.map((v) => ({
      ...v,
      stock: Math.max(0, Math.floor(v.stock)),
      image_url: v.imageUrls ? (v.imageUrls[0] ?? '') : v.image_url || primaryImage,
    }));

    const formValues: AdminProductFormValues = {
      id: initialValues?.id || initialValues?._id,
      _id: initialValues?._id || initialValues?.id,
      name: name.trim(),
      slug: slug.trim() || initialValues?.slug || '',
      brand: brand.trim() || undefined,
      gender,
      style: style.trim() || undefined,
      occasion,
      season,
      tags: splitCommaList(tagsText),
      searchKeywords: splitCommaList(searchKeywordsText),
      shortDescription: shortDescription.trim() || undefined,
      highlights: splitLines(highlightsText),
      seoTitle: seoTitle.trim() || undefined,
      seoDescription: seoDescription.trim() || undefined,
      seoKeywords: splitCommaList(seoKeywordsText),
      canonicalUrl: canonicalUrl.trim() || undefined,
      customSizeChart,
      aiMetadata: {
        aiSuggestedFields: Array.from(aiSuggestedFields),
        lastGeneratedAt: aiSuggestedFields.size > 0 ? new Date().toISOString() : null,
      },
      category_id: categoryId,
      description: description.trim(),
      old_price: Number(oldPrice),
      new_price: Number(newPrice),
      stock: totalStock,
      weight: Number(weight) || 0.5,
      is_active: isActive,
      is_featured: isFeatured,
      displayProduct,
      variants: sanitizedVariants,
      sizeChartId: sizeChartId || undefined,
      fitDescription: fitDescription.trim() || undefined,
      material: material.trim() || undefined,
      composition: composition.trim() || undefined,
      origin: origin.trim() || undefined,
      craftDetails: splitLines(craftDetailsText),
      careInstructions: splitLines(careInstructionsText),
      returnPolicy: returnPolicy.trim() || undefined,
      sizeGuideTip: sizeGuideTip.trim() || undefined,
    };

    try {
      await onSubmit(formValues);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Có lỗi xảy ra khi lưu sản phẩm. Vui lòng kiểm tra lại dữ liệu.');
    }
  };

  const showSection = (tab: FormSectionTab) => activeTab === 'all' || activeTab === tab;

  const TABS: Array<{ id: FormSectionTab; label: string; icon: React.ComponentType<any> }> = [
    { id: 'basic', label: 'Thông tin cơ bản', icon: Tag },
    { id: 'seo', label: 'Mô tả & SEO', icon: FileText },
    { id: 'attributes', label: 'Thuộc tính sản phẩm', icon: SlidersHorizontal },
    { id: 'images', label: 'Hình ảnh', icon: ImageIcon },
    { id: 'variants', label: `Biến thể (${variants.length})`, icon: Layers },
    { id: 'sizeChart', label: 'Bảng size', icon: Ruler },
    { id: 'ai', label: 'AI Copilot', icon: Sparkles },
  ];

  const sourceBadge = (field: string) =>
    aiSuggestedFields.has(field) ? (
      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[var(--accent)]/15 text-[var(--accent)] font-mono text-[9px] uppercase">
        AI đề xuất
      </span>
    ) : null;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/10">
        <button
          type="button"
          onClick={() => navigate('/admin/products')}
          className="inline-flex items-center gap-2 text-xs uppercase font-medium text-platinum-dark hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay Lại Danh Sách Sản Phẩm</span>
        </button>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/admin/products')}
            className="px-4 py-2 border border-[var(--border)] hover:border-[var(--accent)] bg-[var(--bg-card)] text-xs font-mono uppercase tracking-wider text-[var(--text-primary)] hover:text-[var(--accent)] rounded-lg shadow-xs hover:shadow-sm transition-all cursor-pointer"
          >
            Hủy Bỏ
          </button>
          <button
            type="submit"
            disabled={isLoading}
            className="px-6 py-2 bg-[var(--accent)] text-[var(--accent-contrast)] border border-[var(--accent)] font-bold text-xs font-mono uppercase tracking-wider rounded-lg hover:brightness-105 transition-all shadow-md hover:shadow-lg flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{isLoading ? 'Đang Lưu...' : isEdit ? 'Cập Nhật Sản Phẩm' : 'Khởi Tạo Sản Phẩm'}</span>
          </button>
        </div>
      </div>

      {/* Section Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
        <div className="flex flex-wrap items-center gap-1.5">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-2 rounded-lg text-[11px] font-mono uppercase tracking-wider inline-flex items-center gap-1.5 border transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)] font-bold'
                    : 'bg-[var(--bg-card)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text)] hover:border-[var(--accent)]/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setActiveTab(activeTab === 'all' ? 'basic' : 'all')}
          className="px-2.5 py-1.5 rounded border border-[var(--border)] text-[10px] font-mono uppercase text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
        >
          {activeTab === 'all' ? 'Chế độ theo tab' : 'Xem tất cả mục'}
        </button>
      </div>

      {/* Global Error Banner */}
      {errorMessage && (
        <div className="p-4 bg-red-950/40 border border-red-800 text-red-200 text-xs rounded-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* 1. Basic Information Section */}
      {showSection('basic') && (
        <div className="p-6 bg-noir-900 border border-white/10 rounded-sm space-y-6">
          <div className="flex items-center gap-2 pb-3 border-b border-white/10">
            <Tag className="w-4 h-4 text-champagne" />
            <h3 className="text-xs uppercase tracking-wider text-white font-semibold">
              1. Thông Tin Cơ Bản Sản Phẩm
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs text-platinum-light font-medium block">
                Tên Sản Phẩm Thời Trang <span className="text-red-400">*</span> {sourceBadge('name')}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => { setName(e.target.value); markManual('name'); }}
                placeholder="VD: Áo Khoác Dạ Len Biella Cashmere Coat..."
                className="w-full px-3 py-2.5 text-xs bg-noir-950 border border-white/10 rounded-sm text-white focus:border-champagne focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label id="product-category-label" htmlFor="product-category" className="text-xs text-platinum-light font-medium block">
                Danh Mục Phân Loại <span className="text-red-400">*</span>
              </label>
              <SearchableProductSelect
                id="product-category"
                value={categoryId}
                onChange={setCategoryId}
                disabled={categoriesLoading}
                options={categories.flatMap((cat) => {
                  const value = cat._id || cat.id;
                  return value ? [{ value, label: cat.name }] : [];
                })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs text-platinum-light font-medium block">Thương Hiệu (Brand)</label>
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="VD: Atelier Vérité"
                  className="w-full px-3 py-2.5 text-xs bg-noir-950 border border-white/10 rounded-sm text-white focus:border-champagne focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-platinum-light font-medium block">Giới Tính (Gender)</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as any)}
                  className="w-full px-3 py-2.5 text-xs bg-noir-950 border border-white/10 rounded-sm text-white focus:border-champagne focus:outline-none"
                >
                  <option value="Unisex">Unisex</option>
                  <option value="Nữ">Nữ</option>
                  <option value="Nam">Nam</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-platinum-light font-medium block">Giá Niêm Yết Gốc (VNĐ)</label>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  step="1000"
                  value={oldPrice}
                  onChange={(e) => setOldPrice(Math.max(0, parseFloat(e.target.value || '0')))}
                  className="w-full pl-3 pr-16 py-2.5 text-xs bg-noir-950 border border-white/10 rounded-sm text-white font-mono focus:border-champagne focus:outline-none"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-platinum-dark font-mono">
                  {formatCurrency(oldPrice)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-platinum-light font-medium block">
                Giá Bán Khuyến Mãi Thực Tế (VNĐ) <span className="text-red-400">*</span>
              </label>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  step="1000"
                  value={newPrice}
                  onChange={(e) => setNewPrice(Math.max(0, parseFloat(e.target.value || '0')))}
                  className="w-full pl-3 pr-16 py-2.5 text-xs bg-noir-950 border border-white/10 rounded-sm text-champagne font-mono font-bold focus:border-champagne focus:outline-none"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-platinum-dark font-mono">
                  {formatCurrency(newPrice)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-platinum-light font-medium block">Trọng Lượng Đóng Gói (kg)</label>
              <input
                type="text"
                inputMode="decimal"
                min="0.1"
                step="0.1"
                value={weight}
                onChange={(e) => setWeight(Math.max(0.1, Number.parseFloat(e.target.value.replace(',', '.')) || 0.5))}
                className="w-full px-3 py-2.5 text-xs bg-noir-950 border border-white/10 rounded-sm text-white font-mono focus:border-champagne focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-4">
              <div className="flex items-center gap-2.5">
                <StatusToggle size="sm" color="success" checked={isActive} onChange={setIsActive} ariaLabel="Đang Mở Bán (Active)" />
                <span className="text-xs text-[var(--text-primary)] font-medium">Đang Mở Bán (Active)</span>
              </div>
              <div className="flex items-center gap-2.5">
                <StatusToggle size="sm" color="accent" checked={isFeatured} onChange={setIsFeatured} ariaLabel="Sản Phẩm Tiêu Biểu (Featured Runway)" />
                <span className="text-xs text-[var(--text-primary)] font-medium">Sản Phẩm Tiêu Biểu (Featured Runway)</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. Description & SEO Section */}
      {showSection('seo') && (
        <div className="p-6 bg-noir-900 border border-white/10 rounded-sm space-y-5">
          <div className="flex items-center gap-2 pb-3 border-b border-white/10">
            <FileText className="w-4 h-4 text-champagne" />
            <h3 className="text-xs uppercase tracking-wider text-white font-semibold">
              2. Mô Tả Sản Phẩm, Điểm Nổi Bật &amp; SEO Manager
            </h3>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs text-platinum-light font-medium block">
                Mô Tả Ngắn (Short Description) {sourceBadge('shortDescription')}
              </label>
              <textarea
                rows={2}
                value={shortDescription}
                onChange={(e) => { setShortDescription(e.target.value); markManual('shortDescription'); }}
                placeholder="1-2 câu tóm lược điểm đắt giá nhất của thiết kế..."
                className="w-full px-3 py-2.5 text-xs bg-noir-950 border border-white/10 rounded-sm text-white focus:border-champagne focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-platinum-light font-medium block">
                Mô Tả Chi Tiết (Long Description) {sourceBadge('description')}
              </label>
              <textarea
                rows={5}
                value={description}
                onChange={(e) => { setDescription(e.target.value); markManual('description'); }}
                placeholder="Chất liệu lụa tơ tằm dệt tay vùng Lyon, canh xéo kiến trúc, chi tiết ve áo thủ công..."
                className="w-full px-3 py-2.5 text-xs bg-noir-950 border border-white/10 rounded-sm text-white focus:border-champagne focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-platinum-light font-medium block">
                Đặc Điểm Nổi Bật (Product Highlights — mỗi dòng 1 ý) {sourceBadge('highlights')}
              </label>
              <textarea
                rows={3}
                value={highlightsText}
                onChange={(e) => { setHighlightsText(e.target.value); markManual('highlights'); }}
                placeholder="Phom dáng đứng tôn vai&#10;Đường may thủ công sắc nét&#10;Dễ phối đồ công sở & dạo phố"
                className="w-full px-3 py-2.5 text-xs bg-noir-950 border border-white/10 rounded-sm text-white focus:border-champagne focus:outline-none"
              />
            </div>

            <ProductSeoPanel
              productName={name}
              seoTitle={seoTitle}
              onSeoTitleChange={(v) => { setSeoTitle(v); markManual('seoTitle'); }}
              seoDescription={seoDescription}
              onSeoDescriptionChange={(v) => { setSeoDescription(v); markManual('seoDescription'); }}
              slug={slug}
              onSlugChange={(v) => { setSlug(v); markManual('slug'); }}
              isEdit={isEdit}
              seoKeywordsText={seoKeywordsText}
              onSeoKeywordsTextChange={(v) => { setSeoKeywordsText(v); markManual('seoKeywords'); }}
              canonicalUrl={canonicalUrl}
              onCanonicalUrlChange={setCanonicalUrl}
              aiSuggestedFields={aiSuggestedFields}
            />
          </div>
        </div>
      )}

      {/* 3. Product Attributes & Craftsmanship Section */}
      {showSection('attributes') && (
        <div className="p-6 bg-noir-900 border border-white/10 rounded-sm space-y-5">
          <div className="flex items-center gap-2 pb-3 border-b border-white/10">
            <SlidersHorizontal className="w-4 h-4 text-champagne" />
            <h3 className="text-xs uppercase tracking-wider text-white font-semibold">
              3. Thuộc Tính AI Commerce, Chất Liệu &amp; Chế Tác
            </h3>
          </div>

          {/* Style, Occasion, Season, Tags, Search Keywords */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-mono text-platinum-dark block">
                Phong cách (Style) {sourceBadge('style')}
              </label>
              <select
                value={style}
                onChange={(e) => { setStyle(e.target.value); markManual('style'); }}
                className="w-full px-3 py-2 bg-noir-950 border border-white/10 rounded-sm text-white"
              >
                <option value="">-- Chọn phong cách --</option>
                {STYLE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-mono text-platinum-dark block">Mã sản phẩm (code)</label>
              <input
                type="text"
                value={initialValues?.code ?? ''}
                readOnly
                placeholder="Tự tạo khi lưu"
                className="w-full px-3 py-2 bg-noir-950 border border-white/10 rounded-sm text-white"
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label className="text-[10px] uppercase font-mono text-platinum-dark block">
                Dịp sử dụng (Occasion — chọn nhiều) {sourceBadge('occasion')}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {OCCASION_OPTIONS.map((opt) => {
                  const selected = occasion.includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => toggleMulti(occasion, setOccasion, opt, 'occasion')}
                      className={`px-2.5 py-1 rounded-full text-[11px] border cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)] font-semibold'
                          : 'bg-[var(--surface)] border-[var(--border)] text-[var(--text-muted)]'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label className="text-[10px] uppercase font-mono text-platinum-dark block">
                Mùa (Season — chọn nhiều) {sourceBadge('season')}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {SEASON_OPTIONS.map((opt) => {
                  const selected = season.includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => toggleMulti(season, setSeason, opt, 'season')}
                      className={`px-2.5 py-1 rounded-full text-[11px] border cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)] font-semibold'
                          : 'bg-[var(--surface)] border-[var(--border)] text-[var(--text-muted)]'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-mono text-platinum-dark block">
                Product Tags (phân cách dấu phẩy) {sourceBadge('tags')}
              </label>
              <input
                value={tagsText}
                onChange={(e) => { setTagsText(e.target.value); markManual('tags'); }}
                placeholder="minimalist, quiet-luxury, blazer, wool"
                className="w-full px-3 py-2 bg-noir-950 border border-white/10 rounded-sm text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-mono text-platinum-dark block">
                Search Keywords cho Vector Search / RAG (phân cách dấu phẩy) {sourceBadge('searchKeywords')}
              </label>
              <input
                value={searchKeywordsText}
                onChange={(e) => { setSearchKeywordsText(e.target.value); markManual('searchKeywords'); }}
                placeholder="áo khoác đi làm, áo vest nữ công sở, áo dạ mùa đông"
                className="w-full px-3 py-2 bg-noir-950 border border-white/10 rounded-sm text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs pt-2 border-t border-white/10">
            <label className="space-y-1">
              <span className="text-[10px] uppercase font-mono text-platinum-dark">Xuất xứ</span>
              <input
                type="text"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                placeholder="VD: Việt Nam / Paris Atelier"
                className="w-full px-3 py-2 bg-noir-950 border border-white/10 rounded-sm text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase font-mono text-platinum-dark">Chất liệu chính</span>
              <input
                type="text"
                value={material}
                onChange={(e) => setMaterial(e.target.value)}
                placeholder="VD: Len Cashmere"
                className="w-full px-3 py-2 bg-noir-950 border border-white/10 rounded-sm text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase font-mono text-platinum-dark">Thành phần chi tiết</span>
              <input
                type="text"
                value={composition}
                onChange={(e) => setComposition(e.target.value)}
                placeholder="VD: 80% Wool, 20% Silk"
                className="w-full px-3 py-2 bg-noir-950 border border-white/10 rounded-sm text-white"
              />
            </label>
            <label className="space-y-1 md:col-span-3">
              <span className="text-[10px] uppercase font-mono text-platinum-dark">Mô tả phom dáng (fitDescription)</span>
              <input
                type="text"
                value={fitDescription}
                onChange={(e) => setFitDescription(e.target.value)}
                placeholder="Phom dáng suông nhẹ, tôn vai..."
                className="w-full px-3 py-2 bg-noir-950 border border-white/10 rounded-sm text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase font-mono text-platinum-dark">Chi tiết chế tác (mỗi dòng 1 ý)</span>
              <textarea rows={3} value={craftDetailsText} onChange={(e) => setCraftDetailsText(e.target.value)} className="w-full px-3 py-2 bg-noir-950 border border-white/10 rounded-sm text-white" />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase font-mono text-platinum-dark">Hướng dẫn bảo quản (mỗi dòng 1 ý)</span>
              <textarea rows={3} value={careInstructionsText} onChange={(e) => setCareInstructionsText(e.target.value)} className="w-full px-3 py-2 bg-noir-950 border border-white/10 rounded-sm text-white" />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] uppercase font-mono text-platinum-dark">Chính sách đổi trả riêng</span>
              <textarea rows={3} value={returnPolicy} onChange={(e) => setReturnPolicy(e.target.value)} placeholder="Đổi size miễn phí trong 7 ngày..." className="w-full px-3 py-2 bg-noir-950 border border-white/10 rounded-sm text-white" />
            </label>
          </div>
        </div>
      )}

      {/* 4. Product Images Section */}
      {showSection('images') && (
        <div className="p-6 bg-noir-900 border border-white/10 rounded-sm space-y-6">
          <div className="flex items-center gap-2 pb-3 border-b border-white/10">
            <ImageIcon className="w-4 h-4 text-champagne" />
            <h3 className="text-xs uppercase tracking-wider text-white font-semibold">
              4. Thư Viện Hình Ảnh Sản Phẩm (Lookbook &amp; Gallery)
            </h3>
          </div>

          <div className="space-y-4">
            <div className="flex gap-2">
              <input
                type="text"
                value={newImageUrl}
                onChange={(e) => setNewImageUrl(e.target.value)}
                placeholder="Dán đường dẫn ảnh HTTPS (VD: https://images.unsplash.com/...)..."
                className="flex-1 px-3 py-2 text-xs bg-noir-950 border border-white/10 rounded-sm text-white focus:border-champagne focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const trimmed = newImageUrl.trim();
                  if (!trimmed) return;
                  handleImageItemsChange([...imageItems, { url: trimmed, focalPoint: { x: 50, y: 50 } }]);
                  setNewImageUrl('');
                }}
                className="px-4 py-2 bg-white/10 hover:bg-white/15 text-xs text-white rounded-sm transition-colors flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm Ảnh</span>
              </button>
            </div>

            <AdminImageUploadManager
              items={imageItems}
              onChange={handleImageItemsChange}
              uploadType="product"
              maxImages={12}
              recommendedMin={3}
            />
          </div>
        </div>
      )}

      {/* 5. Multi-Variant & Inventory Management Section */}
      {showSection('variants') && (
        <VariantTable
          variants={variants}
          onChange={setVariants}
          basePrice={newPrice}
          productSlug={slug || initialValues?.slug || name}
        />
      )}

      {/* 6. Size Chart Section */}
      {showSection('sizeChart') && (
        <div className="p-6 bg-noir-900 border border-white/10 rounded-sm space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-white/10">
            <Ruler className="w-4 h-4 text-champagne" />
            <h3 className="text-xs uppercase tracking-wider text-white font-semibold">
              6. Hệ Thống Bảng Size Có Cấu Trúc
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1">
              <label id="product-size-chart-label" htmlFor="product-size-chart" className="text-[10px] uppercase font-mono text-platinum-dark">
                Bảng size mẫu dùng chung (tùy chọn)
              </label>
              <SearchableProductSelect
                id="product-size-chart"
                value={sizeChartId}
                onChange={setSizeChartId}
                options={[
                  { value: '', label: 'Dùng bảng size cấu trúc riêng bên dưới' },
                  ...sizeCharts.map((chart) => ({ value: chart._id, label: `${chart.code} — ${chart.name}` })),
                ]}
              />
            </div>
            <label className="space-y-1">
              <span className="text-[10px] uppercase font-mono text-platinum-dark">Gợi ý chọn size cho khách</span>
              <input
                type="text"
                value={sizeGuideTip}
                onChange={(e) => setSizeGuideTip(e.target.value)}
                placeholder="VD: Form dáng rộng nhẹ, nên chọn lùi 1 size nếu thích ôm vừa."
                className="w-full px-3 py-2 bg-noir-950 border border-white/10 rounded-sm text-white"
              />
            </label>
          </div>
          <CustomSizeChartEditor value={customSizeChart} onChange={setCustomSizeChart} />
        </div>
      )}

      {/* 7. Embedded AI Copilot Section */}
      {showSection('ai') && (
        <ProductAiCopilotPanel
          currentValues={{
            name,
            brand,
            material,
            color: variants[0]?.color || '',
            price: newPrice,
            imageUrl: displayProduct[0] || '',
            notes: shortDescription || fitDescription || '',
          }}
          onApplyField={handleApplyAiField}
          onApplyEmptyOnly={handleApplyAiEmptyOnly}
        />
      )}

      {/* Total Stock Summary & Final Confirmation Card */}
      <div className="p-6 bg-noir-900 border border-white/10 rounded-sm flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-emerald-950/80 border border-emerald-800 flex items-center justify-center text-emerald-400">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs uppercase tracking-wider font-semibold text-white">
              Sẵn Sàng Lưu Trữ Dữ Liệu Sản Phẩm (AI Commerce Ready)
            </h4>
            <p className="text-[11px] text-platinum-dark mt-0.5">
              Tổng tồn kho: <span className="font-mono font-bold text-emerald-400">{totalStock}</span> sản phẩm qua{' '}
              <span className="font-mono text-champagne">{variants.length}</span> biến thể ·{' '}
              <span className="font-mono">{aiSuggestedFields.size}</span> trường áp dụng từ AI.
            </p>
          </div>
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full sm:w-auto px-8 py-3 bg-[var(--accent)] text-[var(--accent-contrast)] border border-[var(--accent)] font-bold text-xs font-mono uppercase tracking-widest rounded-lg hover:brightness-105 transition-all flex items-center justify-center gap-2 shadow-md hover:shadow-lg disabled:opacity-50 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{isLoading ? 'Đang Xử Lý...' : isEdit ? 'Cập Nhật Sản Phẩm' : 'Hoàn Tất & Lưu Sản Phẩm'}</span>
        </button>
      </div>
    </form>
  );
};
