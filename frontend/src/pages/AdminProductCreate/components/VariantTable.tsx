import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Layers, AlertCircle, Copy, History } from 'lucide-react';
import { AdminImageUploadManager } from '@/shared/components/AdminImageUploadManager';
import { ProductVariantItem } from '../../AdminProducts/types';
import { formatCurrency } from '@/shared/utils/formatters';
import { StatusToggle } from '@/shared/components';
import { DeleteActionButton } from '@/shared/components/AdminActionButton';
import { useInventoryConfig } from '@/shared/contexts/InventoryConfigContext';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { PERMISSIONS } from '@/shared/config/routePermissions';

interface VariantTableProps {
  variants: ProductVariantItem[];
  onChange: React.Dispatch<React.SetStateAction<ProductVariantItem[]>>;
  basePrice: number;
  productSlug: string;
}

function VariantImages({ urls, onChange }: { urls: string[]; onChange: (urls: string[]) => void }) {
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const maxImages = 12;

  const addLink = () => {
    const url = link.trim();
    if (!URL.canParse(url) || new URL(url).protocol !== 'https:') {
      setError('Vui lòng nhập đường dẫn ảnh HTTPS.');
      return;
    }
    if (urls.includes(url)) {
      setError('Ảnh này đã có trong danh sách.');
      return;
    }
    onChange([...urls, url]);
    setLink('');
    setError('');
  };

  return (
    <details className="min-w-48">
      <summary className="cursor-pointer py-2">Ảnh biến thể ({urls.length})</summary>
      <div className="w-60 space-y-2">
        <label className="block">
          <span className="sr-only">Link ảnh biến thể</span>
          <input
            type="text"
            inputMode="url"
            value={link}
            onChange={(event) => { setLink(event.target.value); setError(''); }}
            placeholder="https://..."
            className="w-full rounded-sm border border-white/10 bg-noir-950 px-2 py-2"
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <AdminImageUploadManager
          items={urls.map((url) => ({ url }))}
          onChange={(items) => onChange(items.map((item) => item.url))}
          maxImages={maxImages}
          recommendedMin={0}
          cropOnPreview
          beforeUploadButton={
            <button type="button" disabled={!link.trim() || urls.length >= maxImages} onClick={addLink}
              className="rounded-sm border border-white/10 px-3 py-2 disabled:opacity-50">
              Thêm link
            </button>
          }
        />
      </div>
    </details>
  );
}

export const VariantTable: React.FC<VariantTableProps> = ({
  variants,
  onChange,
  basePrice,
  productSlug,
}) => {
  const { config: inventoryConfig } = useInventoryConfig();
  const { user, permissions } = useAuthStore();
  const isAdminUser = user?.role === 'admin' || user?.vipTier === 'admin';
  const canViewInventory =
    inventoryConfig.enabled &&
    (isAdminUser || permissions.includes(PERMISSIONS.INVENTORY_VIEW));
  const [newRowId, setNewRowId] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const normalizeColor = (value: string) => value
    .replace(/\([^)]*\)/g, ' ')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd')
    .toLowerCase().replace(/[^a-z0-9]+/g, '').trim();

  const colorCode = (value: string) => {
    const words = value.replace(/\([^)]*\)/g, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toUpperCase().match(/[A-Z0-9]+/g) || [];
    const first = words.at(0) || 'MAU';
    return words.length <= 1 ? first.slice(0, 6) : `${first.charAt(0)}${words.slice(1).join('')}`.slice(0, 6);
  };

  // Generate standardized SKU: product-word initials / normalized color / size.
  const generateSku = (slug: string, color: string, size: string) => {
    const cleanSlug = (slug || 'san-pham').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd')
      .toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).slice(0, 6).map((word) => word.charAt(0)).join('').toUpperCase() || 'SP';
    const cleanColor = colorCode(color);
    const cleanSize = (size || 'FS').toUpperCase();
    return `${cleanSlug}-${cleanColor || 'VAR'}-${cleanSize}`;
  };

  const handleAddSingle = () => {
    const formRowId = crypto.randomUUID();
    setValidationError(null);
    setNewRowId(formRowId);
    onChange((current) => [...current, {
      formRowId,
      color: current.length === 0 ? 'Tiêu chuẩn' : '',
      size: '',
      sizes: [{ rowId: crypto.randomUUID(), size: '', stock: 0 }],
      stock: 0,
      image_url: '',
      imageUrls: [],
      is_active: true,
    }]);
  };

  // Update variant field
  const handleUpdateVariant = (index: number, field: keyof ProductVariantItem, value: any) => {
    setValidationError(null);
    const updated = [...variants];
    const target = { ...updated[index] };

    if (field === 'stock') {
      const num = typeof value === 'number' ? value : parseInt(value, 10);
      if (isNaN(num) || num < 0) {
        target.stock = 0;
      } else {
        target.stock = Math.floor(num); // integers only
      }
    } else if (field === 'price') {
      target.price = value === '' ? undefined : Number(value);
      target.requiresSharedPrice = false;
    } else if (field === 'color' || field === 'size') {
      const newColorVal = field === 'color' ? String(value) : target.color;
      const newSizeVal = field === 'size' ? String(value) : target.size;

      // Duplicate check across other variants
      const isDuplicate = updated.some(
        (v, idx) =>
          idx !== index &&
          normalizeColor(v.color) === normalizeColor(newColorVal)
      );

      if (isDuplicate) {
        setValidationError(`Mẫu "${newColorVal}" bị trùng với dòng khác.`);
      }

      (target as any)[field] = value;
      target.color_key = normalizeColor(newColorVal);
      target.sku = generateSku(productSlug, newColorVal, newSizeVal);
    } else {
      (target as any)[field] = value;
    }

    updated[index] = target;
    onChange(updated);
  };

  // Remove variant
  const handleRemoveVariant = (index: number) => {
    setValidationError(null);
    const updated = variants.filter((_, idx) => idx !== index);
    onChange(updated);
  };

  // Total stock calculation
  const totalStock = variants.reduce((sum, v) => sum + (v.sizes?.reduce((total, size) => total + size.stock, 0) ?? v.stock), 0);

  return (
    <div className="space-y-6">
      {/* Header & Total Stock Stat */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-noir-900 border border-white/10 rounded-sm">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-champagne" />
            <h3 className="text-xs uppercase tracking-wider text-white font-semibold">
              Quản Lý Biến Thể Sản Phẩm (Màu Sắc & Kích Cỡ)
            </h3>
          </div>
          <p className="text-[11px] text-platinum-dark mt-0.5">
            Mỗi tổ hợp Màu sắc + Size tạo thành một biến thể SKU độc lập với số lượng tồn kho riêng.
          </p>
        </div>

        {/* Aggregated Total Stock Badge */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <span className="text-[10px] uppercase font-mono text-platinum-dark block">Tổng Tồn Kho Tự Động</span>
            <span className="text-base font-mono font-bold text-emerald-400">
              {totalStock.toLocaleString('vi-VN')} đơn vị
            </span>
          </div>
          <div className="px-2.5 py-1 bg-emerald-950/60 border border-emerald-800 text-emerald-400 text-[10px] uppercase font-mono tracking-wider rounded-sm">
            {variants.length} biến thể
          </div>
        </div>
      </div>

      {/* Validation Alert */}
      {validationError && (
        <div className="p-3 bg-red-950/40 border border-red-800 text-red-200 text-xs rounded-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {/* Variants List Table */}
      <div className="bg-noir-900 border border-white/10 rounded-sm overflow-hidden">
        {variants.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Layers className="w-8 h-8 text-platinum-dark/40 mx-auto" />
            <h4 className="text-xs font-medium text-white">Chưa có biến thể nào được tạo</h4>
            <p className="text-[11px] text-platinum-dark max-w-sm mx-auto">
              Sản phẩm thời trang cao cấp cần có các kích cỡ và màu sắc tùy chọn cho khách quý patron.
            </p>
            <button
              type="button"
              onClick={handleAddSingle}
              className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/15 text-xs text-white rounded-sm transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> Thêm dòng biến thể mới
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-platinum-dark uppercase tracking-wider bg-white/5 font-mono text-[11px]">
                <tr>
                  <th className="py-3 px-3 w-12 text-center">STT</th>
                  <th className="py-3 px-3">Mẫu</th>
                  <th className="py-3 px-3">Kích cỡ / SKU / Tồn kho</th>
                  <th className="py-3 px-3">Đơn Giá Dự Kiến</th>
                  <th className="py-3 px-3">Ảnh Biến Thể</th>
                  <th className="py-3 px-3">Trạng Thái</th>
                  <th className="py-3 px-3 text-right">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 font-sans">
                {variants.map((variant, idx) => (
                  <tr key={variant.formRowId} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3 px-3 text-center font-mono text-xs text-platinum-dark">
                      {idx + 1}
                    </td>
                    {/* Color */}
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full border border-white/30" style={{ backgroundColor: variant.color_code || '#1E1E24' }} /><input
                        type="text"
                        autoFocus={Boolean(newRowId && variant.formRowId === newRowId)}
                        placeholder="Nhập mẫu"
                        value={variant.color}
                        aria-label={`Mẫu biến thể ${idx + 1}`}
                        onChange={(e) => handleUpdateVariant(idx, 'color', e.target.value)}
                        className="w-28 px-2 py-1.5 bg-noir-950 border border-white/10 rounded-sm text-xs text-white focus:border-champagne focus:outline-none"
                      /></div>
                    </td>

                    <td className="px-3 py-3 align-top">
                      <div className="space-y-2">
                        {variant.sizes?.map((entry, sizeIndex) => {
                          const sku = entry.sku || (entry.size.trim() && variant.color.trim()
                            ? generateSku(productSlug, variant.color, entry.size)
                            : '');
                          const updateSize = (changes: Partial<typeof entry>) => {
                            onChange((current) => current.map((item) => item.formRowId === variant.formRowId
                              ? { ...item, sizes: item.sizes?.map((size) => size.rowId === entry.rowId ? { ...size, ...changes } : size) }
                              : item));
                          };
                          return (
                            <div key={entry.rowId} className="flex items-center gap-2">
                              <input type="text" placeholder="Kích cỡ" value={entry.size}
                                aria-label={`Kích cỡ ${sizeIndex + 1} của mẫu ${idx + 1}`}
                                onChange={(event) => updateSize({ size: event.target.value, sku: undefined })}
                                className="w-20 rounded-sm border border-white/10 bg-noir-950 px-2 py-1.5" />
                              <input readOnly value={sku} placeholder="SKU"
                                aria-label={`SKU kích cỡ ${sizeIndex + 1} của mẫu ${idx + 1}`}
                                className="w-28 bg-transparent font-mono" />
                              <button type="button" title="Sao chép SKU" disabled={!sku} onClick={() => navigator.clipboard?.writeText(sku)}>
                                <Copy className="h-3 w-3" />
                              </button>
                              <input type="number" min={0} step={1} value={entry.stock}
                                aria-label={`Tồn kho kích cỡ ${sizeIndex + 1} của mẫu ${idx + 1}`}
                                onChange={(event) => updateSize({ stock: Number(event.target.value) })}
                                className="w-16 rounded-sm border border-white/10 bg-noir-950 px-2 py-1.5" />
                              {(isAdminUser || canViewInventory) && (
                                <input
                                  type="number"
                                  min={0}
                                  step={1000}
                                  value={entry.costPrice ?? ''}
                                  placeholder="Giá vốn"
                                  title="Giá vốn nhập kho (Chỉ hiển thị với Admin)"
                                  aria-label={`Giá vốn kích cỡ ${sizeIndex + 1} của mẫu ${idx + 1}`}
                                  onChange={(event) => updateSize({ costPrice: Math.max(0, Number(event.target.value) || 0) })}
                                  className="w-24 rounded-sm border border-white/10 bg-noir-950 px-2 py-1.5 text-[11px] font-mono text-champagne"
                                />
                              )}
                              {canViewInventory && (
                                <>
                                  {sku && (
                                    <Link
                                      to={`/admin/inventory/movements?sku=${encodeURIComponent(sku)}`}
                                      title="Xem lịch sử kho của SKU này"
                                      className="inline-flex items-center gap-0.5 text-[10px] font-mono text-[var(--accent)] hover:underline whitespace-nowrap"
                                    >
                                      <History className="w-3 h-3" />
                                      <span>Lịch sử kho</span>
                                    </Link>
                                  )}
                                </>
                              )}
                              <DeleteActionButton title="Xóa kích cỡ" onClick={() => onChange((current) =>
                                current.map((item) => item.formRowId === variant.formRowId
                                  ? { ...item, sizes: item.sizes?.filter((size) => size.rowId !== entry.rowId) }
                                  : item))} />
                            </div>
                          );
                        })}
                        <button type="button" className="inline-flex items-center gap-1 px-2 py-1"
                          onClick={() => {
                            const rowId = crypto.randomUUID();
                            onChange((current) => current.map((item) => item.formRowId === variant.formRowId
                              ? { ...item, sizes: [...(item.sizes ?? []), { rowId, size: '', stock: 0 }] }
                              : item));
                          }}>
                          <Plus className="h-3 w-3" /> Thêm kích cỡ
                        </button>
                      </div>
                    </td>

                    {/* Price */}
                    <td className="py-3 px-3 font-mono">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        aria-label={`Đơn giá dự kiến biến thể ${idx + 1}`}
                        value={variant.price ?? ''}
                        placeholder={formatCurrency(basePrice)}
                        onChange={(e) => handleUpdateVariant(idx, 'price', e.target.value)}
                        className="w-28 rounded-sm border border-white/10 bg-noir-950 px-2 py-1.5 text-xs text-white focus:border-champagne focus:outline-none"
                      />
                    </td>

                    <td className="py-3 px-3 align-top">
                      <VariantImages
                        urls={variant.imageUrls ?? (variant.image_url ? [variant.image_url] : [])}
                        onChange={(imageUrls) => onChange((current) => current.map((item) =>
                          item.formRowId === variant.formRowId
                            ? { ...item, imageUrls, image_url: imageUrls[0] ?? '' }
                            : item
                        ))}
                      />
                    </td>

                    <td className="py-3 px-3">
                      <div className="inline-flex items-center gap-2 text-[11px]">
                        <StatusToggle
                          size="sm"
                          color="success"
                          checked={variant.is_active !== false}
                          onChange={(val) => handleUpdateVariant(idx, 'is_active', val)}
                          ariaLabel="Trạng thái mở bán biến thể"
                        />
                        <span className="font-mono text-[var(--text-primary)] dark:text-platinum-light font-medium">
                          {variant.is_active !== false ? 'Bật' : 'Tắt'}
                        </span>
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-3 text-right">
                      <DeleteActionButton
                        onClick={() => handleRemoveVariant(idx)}
                        title="Xóa biến thể này"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="p-3 bg-noir-950/40 border-t border-white/10 flex items-center justify-between">
              <button
                type="button"
                onClick={handleAddSingle}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-platinum-light hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded-sm transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-champagne" />
                <span>Thêm dòng biến thể mới</span>
              </button>
              <span className="text-[11px] text-platinum-dark font-mono">
                Tổng {variants.length} biến thể
              </span>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
