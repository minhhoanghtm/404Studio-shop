import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AdminLayout } from '../Admin/AdminLayout';
import { ProductForm } from '../AdminProductCreate/components/ProductForm';
import { AdminProductFormValues, ProductVariantItem } from '../AdminProducts/types';
import { productsApi, adminApi } from '@/shared/api';
import { inventoryApi } from '@/shared/api/inventoryApi';
import { useInventoryConfig } from '@/shared/contexts/InventoryConfigContext';
import { useToastStore } from '@/shared/stores/useToastStore';
import { RotateCw, AlertCircle, ArrowLeft } from 'lucide-react';
import { AtelierButton, AtelierInput, AtelierModal } from '@/shared/components/AtelierPrimitives';

export const AdminProductEditPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { addToast } = useToastStore();
  const { config: inventoryConfig, remoteWriteBlocked } = useInventoryConfig();

  const [initialData, setInitialData] = useState<Partial<AdminProductFormValues> | null>(null);
  const initialStockBySkuRef = useRef<Map<string, number>>(new Map());
  const [pendingSubmitValues, setPendingSubmitValues] = useState<AdminProductFormValues | null>(null);
  const [pendingStockChanges, setPendingStockChanges] = useState<Array<{ sku: string; oldStock: number; newStock: number }>>([]);
  const [adjustReason, setAdjustReason] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    const fetchProduct = async () => {
      if (!id) return;
      setIsLoading(true);
      setFetchError(null);
      try {
        const res = await productsApi.getProductDetail(id);
        const data = res?.data?.data || res?.data || (res as any);

        if (data) {
          // Map backend variants (supports grouped sizes[] and legacy flat rows) to frontend format
          const mappedVariants: ProductVariantItem[] = [];
          if (Array.isArray(data.variants)) {
            for (const v of data.variants) {
              const vColor = v.colorName || v.color || 'Tiêu chuẩn';
              const vHex = v.colorHex || v.color_code;
              const storedUrls: string[] = Array.isArray(v.images)
                ? v.images.map((image: { url?: string } | string) => typeof image === 'string' ? image : image.url).filter(Boolean)
                : [];
              const imageUrls = storedUrls.length ? storedUrls : v.image_url ? [v.image_url] : [];
              const vImg = imageUrls[0] ?? '';
              if (Array.isArray(v.sizes) && v.sizes.length > 0) {
                for (const s of v.sizes) {
                  mappedVariants.push({
                    id: v._id || v.id,
                    _id: v._id || v.id,
                    product_id: v.product_id,
                    color: vColor,
                    color_code: vHex,
                    size: s.size || 'FREE',
                    stock: Number(s.stock ?? 0),
                    sizes: [{ rowId: crypto.randomUUID(), size: s.size || 'FREE', stock: Number(s.stock ?? 0), costPrice: Number(s.costPrice ?? 0), sku: s.sku || v.sku }],
                    image_url: vImg,
                    imageUrls,
                    price: v.price ?? undefined,
                    salePrice: v.salePrice ?? null,
                    isDefault: Boolean(v.isDefault),
                    sku: s.sku || v.sku,
                    is_active: v.is_active !== false,
                  });
                }
              } else {
                mappedVariants.push({
                  id: v._id || v.id,
                  _id: v._id || v.id,
                  product_id: v.product_id,
                  color: vColor,
                  color_code: vHex,
                  size: v.size || 'M',
                  stock: Number(v.stock || 0),
                  image_url: vImg,
                  imageUrls,
                  price: v.price ?? undefined,
                  sku: `${data.slug || 'sp'}-${vColor.substring(0, 3).toUpperCase()}-${v.size || 'FS'}`,
                  is_active: v.is_active !== false,
                });
              }
            }
          }

          setInitialData({
            id: data._id || data.id,
            _id: data._id || data.id,
            name: data.name || '',
            slug: data.slug || '',
            code: data.code || '',
            brand: data.brand || '',
            gender: data.gender || 'Unisex',
            style: data.style || '',
            style_tags: Array.isArray(data.style_tags) ? data.style_tags : [],
            occasion: Array.isArray(data.occasion) ? data.occasion : [],
            season: Array.isArray(data.season) ? data.season : [],
            tags: Array.isArray(data.tags) ? data.tags : [],
            searchKeywords: Array.isArray(data.searchKeywords) ? data.searchKeywords : [],
            shortDescription: data.shortDescription || '',
            highlights: Array.isArray(data.highlights) ? data.highlights : [],
            seoTitle: data.seoTitle || '',
            seoDescription: data.seoDescription || '',
            seoKeywords: Array.isArray(data.seoKeywords) ? data.seoKeywords : [],
            canonicalUrl: data.canonicalUrl || '',
            customSizeChart: data.customSizeChart || { unit: 'cm', columns: [], rows: [] },
            aiMetadata: data.aiMetadata || { aiSuggestedFields: [], lastGeneratedAt: null },
            category_id: typeof data.category_id === 'object' ? data.category_id._id : data.category_id || '',
            sizeChartId: data.sizeChartId && typeof data.sizeChartId === 'object' ? data.sizeChartId._id : data.sizeChartId || '',
            description: data.description || '',
            fitDescription: data.fitDescription || '',
            material: data.material || '',
            composition: data.composition || '',
            origin: data.origin || '',
            craftDetails: Array.isArray(data.craftDetails) ? data.craftDetails : [],
            careInstructions: Array.isArray(data.careInstructions)
              ? data.careInstructions
              : typeof data.careInstructions === 'string' && data.careInstructions.trim()
              ? data.careInstructions.split(/\r?\n|\|/).map((s: string) => s.trim()).filter(Boolean)
              : [],
            returnPolicy: data.returnPolicy || '',
            sizeGuideTip: data.sizeGuideTip || '',
            old_price: Number(data.old_price || data.oldPrice || data.price || 0),
            new_price: Number(data.new_price || data.price || 0),
            stock: Number(data.stock || 0),
            weight: Number(data.weight || 0.5),
            is_active: data.is_active ?? true,
            is_featured: data.is_featured ?? false,
            displayProduct: Array.isArray(data.displayProduct) && data.displayProduct.length > 0
              ? data.displayProduct
              : [data.image || 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=800&q=80'],
            variants: mappedVariants,
          });
          const stockMap = new Map<string, number>();
          for (const mv of mappedVariants) {
            if (mv.sku) stockMap.set(mv.sku.trim().toUpperCase(), Number(mv.stock || 0));
          }
          initialStockBySkuRef.current = stockMap;
        } else {
          setFetchError('Không tìm thấy thông tin sản phẩm trong cơ sở dữ liệu.');
        }
      } catch (err: any) {
        setFetchError(err?.message || 'Không thể tải thông tin sản phẩm từ máy chủ.');
      } finally {
        setIsLoading(false);
      }
    };

    fetchProduct();
  }, [id]);

  const executeProductUpdate = async (values: AdminProductFormValues, stockAdjustments: Array<{ sku: string; oldStock: number; newStock: number }> = [], reason = '') => {
    if (!id) return;
    setIsSaving(true);
    try {
      for (const adj of stockAdjustments) {
        await inventoryApi.adjustStockManual({
          sku: adj.sku,
          newStock: adj.newStock,
          reason,
        });
      }

      const payload = {
        name: values.name,
        brand: values.brand,
        gender: values.gender,
        style: values.style,
        style_tags: values.style_tags,
        occasion: values.occasion,
        season: values.season,
        tags: values.tags,
        searchKeywords: values.searchKeywords,
        shortDescription: values.shortDescription,
        highlights: values.highlights,
        seoTitle: values.seoTitle,
        seoDescription: values.seoDescription,
        seoKeywords: values.seoKeywords,
        canonicalUrl: values.canonicalUrl,
        customSizeChart: values.customSizeChart,
        aiMetadata: values.aiMetadata,
        category_id: values.category_id,
        description: values.description,
        old_price: values.old_price,
        new_price: values.new_price,
        weight: values.weight,
        displayProduct: values.displayProduct,
        is_active: values.is_active,
        is_featured: values.is_featured,
        sizeChartId: values.sizeChartId ?? null,
        fitDescription: values.fitDescription,
        material: values.material,
        composition: values.composition,
        origin: values.origin,
        craftDetails: values.craftDetails,
        careInstructions: Array.isArray(values.careInstructions)
          ? values.careInstructions.join('\n')
          : values.careInstructions || '',
        returnPolicy: values.returnPolicy,
        sizeGuideTip: values.sizeGuideTip,
        variants: values.variants.map((v) => ({
          color: v.color,
          color_code: v.color_code,
          sizes: v.sizes?.map(({ size, stock, costPrice, sku }) => ({
            size: size.trim(),
            stock,
            costPrice: costPrice ?? 0,
            sku,
          })),
          is_active: v.is_active,
          image_url: v.image_url,
          imageUrls: v.imageUrls,
          price: v.price,
          salePrice: v.salePrice,
        })),
      };

      await adminApi.updateAdminFormProduct(id, payload);
      addToast(`Cập nhật sản phẩm "${values.name}" thành công!`, 'success');
      navigate('/admin/products');
    } catch (err: any) {
      const errorDetail = err?.response?.data?.message || err?.message || 'Không thể cập nhật sản phẩm';
      addToast(`Lỗi khi cập nhật sản phẩm: ${errorDetail}`, 'error');
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateProduct = async (values: AdminProductFormValues) => {
    if (inventoryConfig.enabled) {
      const changed: Array<{ sku: string; oldStock: number; newStock: number }> = [];
      for (const v of values.variants) {
        if (Array.isArray(v.sizes) && v.sizes.length > 0) {
          for (const s of v.sizes) {
            const sku = (s.sku || '').trim().toUpperCase();
            if (!sku) continue;
            const prev = initialStockBySkuRef.current.get(sku);
            if (prev !== undefined && prev !== Number(s.stock ?? 0)) {
              changed.push({ sku, oldStock: prev, newStock: Number(s.stock ?? 0) });
            }
          }
        }
      }
      if (changed.length > 0) {
        setPendingSubmitValues(values);
        setPendingStockChanges(changed);
        setAdjustReason('');
        return;
      }
    }
    await executeProductUpdate(values);
  };

  return (
    <AdminLayout
      title="Chỉnh Sửa Sản Phẩm"
      subtitle="Cập nhật thông tin chi tiết, điều chỉnh biến thể màu sắc, kích cỡ và tồn kho thực tế"
    >
      <div className="max-w-6xl mx-auto space-y-6">
        {isLoading ? (
          <div className="p-16 text-center space-y-3 bg-noir-900 border border-white/10 rounded-sm">
            <RotateCw className="w-8 h-8 text-champagne animate-spin mx-auto" />
            <p className="text-xs text-platinum-dark">Đang nạp dữ liệu sản phẩm từ máy chủ...</p>
          </div>
        ) : fetchError ? (
          <div className="p-8 bg-red-950/40 border border-red-800 rounded-sm space-y-4 text-center">
            <AlertCircle className="w-8 h-8 text-red-400 mx-auto" />
            <h4 className="text-sm font-semibold text-white">Không Thể Tải Sản Phẩm</h4>
            <p className="text-xs text-red-200">{fetchError}</p>
            <button
              type="button"
              onClick={() => navigate('/admin/products')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-white/10 border border-white/20 text-xs font-mono uppercase tracking-wider text-white rounded-lg shadow-xs hover:shadow-sm hover:bg-white/20 transition-all cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay Lại Danh Sách</span>
            </button>
          </div>
        ) : initialData ? (
          <ProductForm
            initialValues={initialData}
            onSubmit={handleUpdateProduct}
            isLoading={isSaving}
            isEdit={true}
          />
        ) : null}

        <AtelierModal
          id="admin-product-stock-adjust-modal"
          isOpen={Boolean(pendingSubmitValues && pendingStockChanges.length > 0)}
          onClose={() => {
            setPendingSubmitValues(null);
            setPendingStockChanges([]);
          }}
          size="sm"
          title="Lý Do Điều Chỉnh Tồn Kho"
          subtitle="Ghi nhận bút toán manual_adjust vào sổ biến động kho"
          preventClose={isSaving}
          closeOnBackdrop={!isSaving}
          footer={
            <div className="flex items-center justify-end gap-2.5">
              <AtelierButton
                variant="outline"
                size="md"
                disabled={isSaving}
                onClick={() => {
                  setPendingSubmitValues(null);
                  setPendingStockChanges([]);
                }}
              >
                Hủy
              </AtelierButton>
              <AtelierButton
                variant="primary"
                size="md"
                loading={isSaving}
                loadingText="Đang lưu..."
                disabled={!adjustReason.trim() || remoteWriteBlocked}
                onClick={async () => {
                  if (!pendingSubmitValues) return;
                  const vals = pendingSubmitValues;
                  const changes = pendingStockChanges;
                  const rsn = adjustReason.trim();
                  setPendingSubmitValues(null);
                  setPendingStockChanges([]);
                  await executeProductUpdate(vals, changes, rsn);
                }}
              >
                Ghi Sổ &amp; Lưu Sản Phẩm
              </AtelierButton>
            </div>
          }
        >
          <div className="space-y-4 text-xs">
            <p className="text-[var(--text-secondary)] leading-relaxed">
              Bạn đang thay đổi trực tiếp số lượng tồn của {pendingStockChanges.length} SKU. Hệ thống sẽ ghi bút toán{' '}
              <code className="font-mono text-[var(--text-heading)]">manual_adjust</code> vào sổ biến động kho:
            </p>
            <ul className="space-y-1.5 font-mono text-[11px] bg-[var(--bg-alt)] p-3 rounded-xl border border-[var(--border)]">
              {pendingStockChanges.map((c) => (
                <li key={c.sku}>
                  {c.sku}: {c.oldStock} → <strong className="text-[var(--text-heading)]">{c.newStock}</strong>
                </li>
              ))}
            </ul>
            <AtelierInput
              label="Lý do điều chỉnh"
              required
              value={adjustReason}
              onChange={(e) => setAdjustReason(e.target.value)}
              placeholder="Nhập lý do điều chỉnh (bắt buộc)..."
            />
          </div>
        </AtelierModal>
      </div>
    </AdminLayout>
  );
};
