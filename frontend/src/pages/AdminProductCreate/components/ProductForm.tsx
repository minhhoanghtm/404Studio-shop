import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Save, ArrowLeft, Plus, Image as ImageIcon, Tag, CheckCircle2, AlertCircle } from 'lucide-react';
import { AdminProductFormValues, CategoryOption, ProductVariantItem } from '../../AdminProducts/types';
import { VariantTable } from './VariantTable';
import { SearchableProductSelect } from './SearchableProductSelect';
import { categoriesApi } from '@/shared/api';
import { formatCurrency } from '@/shared/utils/formatters';
import { StatusToggle } from '@/shared/components';
import { AdminImageUploadManager, ManagedImageItem } from '@/shared/components/AdminImageUploadManager';

interface ProductFormProps {
  initialValues?: Partial<AdminProductFormValues>;
  onSubmit: (values: AdminProductFormValues) => Promise<void>;
  isLoading?: boolean;
  isEdit?: boolean;
}

export const ProductForm: React.FC<ProductFormProps> = ({
  initialValues,
  onSubmit,
  isLoading = false,
  isEdit = false,
}) => {
  const navigate = useNavigate();

  // Basic Information
  const [name, setName] = useState(initialValues?.name || '');
  const [categoryId, setCategoryId] = useState(initialValues?.category_id || '');
  const [description, setDescription] = useState(initialValues?.description || '');
  const [oldPrice, setOldPrice] = useState(initialValues?.old_price || 45000000);
  const [newPrice, setNewPrice] = useState(initialValues?.new_price || 42000000);
  const [weight, setWeight] = useState(initialValues?.weight || 0.5);
  const [isActive, setIsActive] = useState(initialValues?.is_active ?? true);
  const [isFeatured, setIsFeatured] = useState(initialValues?.is_featured ?? false);
  const [sizeChartId, setSizeChartId] = useState(initialValues?.sizeChartId || '');
  const [sizeCharts, setSizeCharts] = useState<Array<{ _id: string; code: string; name: string }>>([]);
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

  // The edit page fetches asynchronously; keep local fields aligned if its source changes.
  useEffect(() => {
    if (!initialValues) return;
    setName(initialValues.name || '');
    setCategoryId(initialValues.category_id || '');
    setDescription(initialValues.description || '');
    setOldPrice(initialValues.old_price ?? 45000000);
    setNewPrice(initialValues.new_price ?? 42000000);
    setWeight(initialValues.weight ?? 0.5);
    setIsActive(initialValues.is_active ?? true);
    setIsFeatured(initialValues.is_featured ?? false);
    setSizeChartId(initialValues.sizeChartId || '');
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
        const size = { rowId: crypto.randomUUID(), size: variant.size, stock: variant.stock, sku: variant.sku };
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


  // Load real categories from backend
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
        // Fallback standard luxury categories if network disconnected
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

  // Add new image URL
  const handleAddImage = () => {
    if (newImageUrl.trim()) {
      setDisplayProduct([...displayProduct, newImageUrl.trim()]);
      setNewImageUrl('');
    }
  };

  // Remove image
  const handleRemoveImage = (index: number) => {
    if (displayProduct.length > 1) {
      setDisplayProduct(displayProduct.filter((_, idx) => idx !== index));
    }
  };

  // Submit form
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage('Tên sản phẩm là bắt buộc.');
      return;
    }

    if (!categoryId) {
      setErrorMessage('Vui lòng chọn danh mục cho sản phẩm.');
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

    // Validate variants
    if (!isEdit && variants.length === 0) {
      setErrorMessage('Vui lòng thêm ít nhất một biến thể trước khi lưu sản phẩm mới.');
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

      // Check duplicate color + size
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

    // Prepare payload conforming 100% to backend schema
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
      // Kept only for local variant SKU previews; it is never submitted by this form.
      slug: initialValues?.slug || '',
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
      craftDetails: craftDetailsText
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean),
      careInstructions: careInstructionsText
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean),
      returnPolicy: returnPolicy.trim() || undefined,
      sizeGuideTip: sizeGuideTip.trim() || undefined,
    };

    try {
      await onSubmit(formValues);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Có lỗi xảy ra khi lưu sản phẩm. Vui lòng kiểm tra lại dữ liệu.');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/10">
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

      {/* Global Error Banner */}
      {errorMessage && (
        <div className="p-4 bg-red-950/40 border border-red-800 text-red-200 text-xs rounded-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Basic Information Section */}
      <div className="p-6 bg-noir-900 border border-white/10 rounded-sm space-y-6">
        <div className="flex items-center gap-2 pb-3 border-b border-white/10">
          <Tag className="w-4 h-4 text-champagne" />
          <h3 className="text-xs uppercase tracking-wider text-white font-semibold">
            1. Thông Tin Cơ Bản Sản Phẩm
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Product Name */}
          <div className="space-y-1.5 md:col-span-2">
            <label className="text-xs text-platinum-light font-medium block">
              Tên Sản Phẩm Thời Trang <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Áo Khoác Dạ Len Biella Cashmere Coat..."
              className="w-full px-3 py-2.5 text-xs bg-noir-950 border border-white/10 rounded-sm text-white focus:border-champagne focus:outline-none"
            />
          </div>

          {/* Category Dropdown */}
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

          {/* Pricing: Old Price (MSRP) & New Price (Selling) */}
          <div className="space-y-1.5">
            <label className="text-xs text-platinum-light font-medium block">
              Giá Niêm Yết Gốc (VNĐ)
            </label>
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

          {/* Weight */}
          <div className="space-y-1.5">
            <label className="text-xs text-platinum-light font-medium block">
              Trọng Lượng Đóng Gói (kg)
            </label>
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

          {/* Status Switches */}
          <div className="flex flex-wrap items-center gap-6 pt-4">
            <div className="flex items-center gap-2.5">
              <StatusToggle
                size="sm"
                color="success"
                checked={isActive}
                onChange={setIsActive}
                ariaLabel="Đang Mở Bán (Active)"
              />
              <span className="text-xs text-[var(--text-primary)] font-medium">Đang Mở Bán (Active)</span>
            </div>

            <div className="flex items-center gap-2.5">
              <StatusToggle
                size="sm"
                color="accent"
                checked={isFeatured}
                onChange={setIsFeatured}
                ariaLabel="Sản Phẩm Tiêu Biểu (Featured Runway)"
              />
              <span className="text-xs text-[var(--text-primary)] font-medium">Sản Phẩm Tiêu Biểu (Featured Runway)</span>
            </div>
          </div>

          {/* Description */}
          <div className="space-y-1.5 md:col-span-2">
            <label className="text-xs text-platinum-light font-medium block">
              Mô Tả Chi Tiết & Tinh Thần Thiết Kế
            </label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Chất liệu lụa tơ tằm dệt tay vùng Lyon, canh xéo kiến trúc, chi tiết ve áo thủ công..."
              className="w-full px-3 py-2.5 text-xs bg-noir-950 border border-white/10 rounded-sm text-white focus:border-champagne focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Product Images Section */}
      <div className="p-6 bg-noir-900 border border-white/10 rounded-sm space-y-6">
        <div className="flex items-center gap-2 pb-3 border-b border-white/10">
          <ImageIcon className="w-4 h-4 text-champagne" />
          <h3 className="text-xs uppercase tracking-wider text-white font-semibold">
            2. Thư Viện Hình Ảnh Sản Phẩm (Lookbook & Gallery)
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

      {/* Detail Content & Size Chart Section */}
      <div className="p-6 bg-noir-900 border border-white/10 rounded-sm space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-white/10">
          <Tag className="w-4 h-4 text-champagne" />
          <h3 className="text-xs uppercase tracking-wider text-white font-semibold">
            3. Thông Tin Chế Tác, Chất Liệu &amp; Bảng Size
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <label className="space-y-1">
            <span className="text-[10px] uppercase font-mono text-platinum-dark">Mã sản phẩm (code)</span>
            <input
              type="text"
              value={initialValues?.code ?? ''}
              readOnly
              placeholder="Tự tạo khi lưu"
              className="w-full px-3 py-2 bg-noir-950 border border-white/10 rounded-sm text-white"
            />
          </label>
          <div className="space-y-1">
            <label id="product-size-chart-label" htmlFor="product-size-chart" className="text-[10px] uppercase font-mono text-platinum-dark">Bảng size</label>
            <SearchableProductSelect
              id="product-size-chart"
              value={sizeChartId}
              onChange={setSizeChartId}
              options={[
                { value: '', label: 'Mặc định' },
                ...sizeCharts.map((chart) => ({ value: chart._id, label: `${chart.code} — ${chart.name}` })),
              ]}
            />
          </div>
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
          <label className="space-y-1 md:col-span-2">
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
          <label className="space-y-1 md:col-span-1">
            <span className="text-[10px] uppercase font-mono text-platinum-dark">Chi tiết chế tác (mỗi dòng 1 ý)</span>
            <textarea
              rows={3}
              value={craftDetailsText}
              onChange={(e) => setCraftDetailsText(e.target.value)}
              className="w-full px-3 py-2 bg-noir-950 border border-white/10 rounded-sm text-white"
            />
          </label>
          <label className="space-y-1 md:col-span-1">
            <span className="text-[10px] uppercase font-mono text-platinum-dark">Hướng dẫn bảo quản (mỗi dòng 1 ý)</span>
            <textarea
              rows={3}
              value={careInstructionsText}
              onChange={(e) => setCareInstructionsText(e.target.value)}
              className="w-full px-3 py-2 bg-noir-950 border border-white/10 rounded-sm text-white"
            />
          </label>
          <label className="space-y-1 md:col-span-1">
            <span className="text-[10px] uppercase font-mono text-platinum-dark">Gợi ý chọn size / Đổi trả riêng</span>
            <textarea
              rows={3}
              value={sizeGuideTip}
              onChange={(e) => setSizeGuideTip(e.target.value)}
              placeholder="Gợi ý chọn size..."
              className="w-full px-3 py-2 bg-noir-950 border border-white/10 rounded-sm text-white"
            />
          </label>
        </div>
      </div>

      {/* Multi-Variant & Inventory Management Section */}
      <VariantTable
        variants={variants}
        onChange={setVariants}
        basePrice={newPrice}
        productSlug={initialValues?.slug || name}
      />

      {/* Total Stock Summary & Final Confirmation Card */}
      <div className="p-6 bg-noir-900 border border-white/10 rounded-sm flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-emerald-950/80 border border-emerald-800 flex items-center justify-center text-emerald-400">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs uppercase tracking-wider font-semibold text-white">
              Sẵn Sàng Lưu Trữ Dữ Liệu Sản Phẩm
            </h4>
            <p className="text-[11px] text-platinum-dark mt-0.5">
              Tổng tồn kho tự động được tính là <span className="font-mono font-bold text-emerald-400">{totalStock}</span> sản phẩm qua <span className="font-mono text-champagne">{variants.length}</span> biến thể độc lập.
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
