import React, { useState } from 'react';
import { Sparkles, Upload, RefreshCw, CheckCircle2, Copy, AlertTriangle, Loader2 } from 'lucide-react';
import { aiIntelligenceApi } from '@/shared/api/aiIntelligenceApi';
import { useToastStore } from '@/shared/stores/useToastStore';
import { translateSeverity } from '@/shared/utils/formatters';
import { useNavigate } from 'react-router-dom';

export const ProductAiTab: React.FC = () => {
  const { addToast } = useToastStore();
  const navigate = useNavigate();

  const [imageUrl, setImageUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [name, setName] = useState('');
  const [material, setMaterial] = useState('');
  const [color, setColor] = useState('');
  const [size, setSize] = useState('');
  const [brand, setBrand] = useState('');
  const [price, setPrice] = useState('');
  const [notes, setNotes] = useState('');

  const [generating, setGenerating] = useState(false);
  const [regeneratingField, setRegeneratingField] = useState<string | null>(null);
  const [result, setResult] = useState<any | null>(null);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await aiIntelligenceApi.uploadReferenceImage(file);
      const url = res?.data?.url || (res as any)?.url || '';
      if (url) {
        setImageUrl(url);
        addToast('Đã tải ảnh sản phẩm thành công', 'success');
      }
    } catch (err: any) {
      addToast(err?.message || 'Lỗi tải ảnh sản phẩm', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleGenerate = async (regenerateField: string | null = null) => {
    if (!name.trim() && !imageUrl && !notes.trim() && !material.trim()) {
      addToast('Vui lòng tải ảnh sản phẩm hoặc nhập ít nhất một thông tin cơ bản', 'info');
      return;
    }
    if (regenerateField) setRegeneratingField(regenerateField);
    else setGenerating(true);

    try {
      const res = await aiIntelligenceApi.generateProductContent({
        name,
        material,
        color,
        size,
        brand,
        price: price ? Number(price) : null,
        notes,
        imageUrl,
        regenerateField,
        existingDraft: regenerateField ? result : null,
      });
      setResult(res.data);
      addToast(regenerateField ? `Đã tạo lại trường ${regenerateField}` : 'Đã tạo nội dung sản phẩm & SEO bằng AI', 'success');
    } catch (err: any) {
      addToast(err?.message || 'Không thể tạo nội dung sản phẩm', 'error');
    } finally {
      setGenerating(false);
      setRegeneratingField(null);
    }
  };

  const handleApplyAll = () => {
    if (!result) return;
    sessionStorage.setItem('ai_product_draft', JSON.stringify(result));
    addToast('Đã lưu bản nháp AI! Chuyển sang trang Tạo Sản Phẩm để áp dụng.', 'success');
    navigate('/admin/products/new');
  };

  const copyJson = () => {
    if (!result) return;
    navigator.clipboard.writeText(JSON.stringify(result, null, 2));
    addToast('Đã sao chép toàn bộ nội dung SEO sản phẩm', 'success');
  };

  const updateField = (key: string, value: any) => {
    setResult((prev: any) => (prev ? { ...prev, [key]: value } : prev));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Input Column */}
      <div className="lg:col-span-5 p-5 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] space-y-4">
        <div>
          <h3 className="text-sm font-bold text-[var(--text)]">Đầu Vào Sản Phẩm (Vision AI + Thông Số)</h3>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            AI chỉ sử dụng đặc điểm quan sát từ ảnh và dữ liệu bạn nhập — không tự suy đoán chất liệu hay thương hiệu.
          </p>
        </div>

        {/* Image Upload */}
        <div className="p-3.5 rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text)]">Ảnh sản phẩm (tùy chọn Vision AI)</span>
            <label className="px-3 py-1.5 rounded-md bg-[var(--bg-card)] border border-[var(--border)] hover:border-[var(--accent)] text-xs cursor-pointer inline-flex items-center gap-1.5">
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5 text-[var(--accent)]" />}
              <span>{uploading ? 'Đang tải...' : 'Tải ảnh lên'}</span>
              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            </label>
          </div>
          {imageUrl && (
            <img src={imageUrl} alt="Sản phẩm" className="w-full h-44 object-cover rounded-lg border border-[var(--border)]" />
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-[var(--text-muted)] mb-1">Tên gốc / Loại sản phẩm</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Áo blazer dạ wool" className="w-full px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]" />
          </div>
          <div>
            <label className="block text-[var(--text-muted)] mb-1">Chất liệu (nếu có)</label>
            <input value={material} onChange={(e) => setMaterial(e.target.value)} placeholder="VD: Lụa tơ tằm, Cotton 100%" className="w-full px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]" />
          </div>
          <div>
            <label className="block text-[var(--text-muted)] mb-1">Màu sắc</label>
            <input value={color} onChange={(e) => setColor(e.target.value)} placeholder="VD: Đen tuyền, Kem ngà" className="w-full px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]" />
          </div>
          <div>
            <label className="block text-[var(--text-muted)] mb-1">Kích thước</label>
            <input value={size} onChange={(e) => setSize(e.target.value)} placeholder="VD: S, M, L, XL" className="w-full px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]" />
          </div>
          <div>
            <label className="block text-[var(--text-muted)] mb-1">Thương hiệu</label>
            <input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="VD: Atelier Vérité" className="w-full px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]" />
          </div>
          <div>
            <label className="block text-[var(--text-muted)] mb-1">Giá bán (VND)</label>
            <input type="number" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="VD: 2450000" className="w-full px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]" />
          </div>
        </div>

        <div className="text-xs">
          <label className="block text-[var(--text-muted)] mb-1">Thông tin bổ sung</label>
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Form dáng, dịp mặc, chi tiết may đo..." className="w-full px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]" />
        </div>

        <button
          type="button"
          disabled={generating}
          onClick={() => handleGenerate(null)}
          className="w-full py-2.5 px-4 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] font-bold text-xs uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          <span>{generating ? 'Đang tạo nội dung AI...' : 'Tạo bằng AI'}</span>
        </button>
      </div>

      {/* Output Column */}
      <div className="lg:col-span-7 p-5 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--text)]">Kết Quả Nội Dung & SEO (Chỉnh sửa trực tiếp)</h3>
            {result && (
              <p className="text-[11px] font-mono text-[var(--text-muted)]">
                Nhà cung cấp: {result.provider} · Mô hình: {result.model} · Nhận diện ảnh: {result.visionUsed ? 'Có' : 'Không'}
              </p>
            )}
          </div>
          {result && (
            <div className="flex items-center gap-2">
              <button type="button" onClick={copyJson} className="px-3 py-1.5 rounded-lg border border-[var(--border)] text-xs inline-flex items-center gap-1.5 cursor-pointer hover:border-[var(--accent)]">
                <Copy className="w-3.5 h-3.5" /> Sao chép
              </button>
              <button type="button" onClick={handleApplyAll} className="px-3.5 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer">
                <CheckCircle2 className="w-3.5 h-3.5" /> Áp dụng tất cả
              </button>
            </div>
          )}
        </div>

        {!result ? (
          <div className="py-16 text-center text-xs text-[var(--text-muted)]">
            Nhập thông tin hoặc tải ảnh sản phẩm bên trái rồi bấm <strong>Tạo bằng AI</strong>.
          </div>
        ) : (
          <div className="space-y-3 text-xs">
            {result.warning && (
              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{result.warning}</span>
              </div>
            )}

            {/* Duplicate Check Badge */}
            {result.duplicateCheck && (
              <div className={`p-3 rounded-lg border flex flex-wrap items-center justify-between gap-2 ${
                result.duplicateCheck.duplicateRisk === 'high'
                  ? 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-300'
                  : result.duplicateCheck.duplicateRisk === 'medium'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              }`}>
                <span>
                  Kiểm tra trùng lặp trên {result.duplicateCheck.checkedAgainstCount} sản phẩm DB: Rủi ro{' '}
                  <strong className="uppercase">{translateSeverity(result.duplicateCheck.duplicateRisk)}</strong> ({result.duplicateCheck.highestSimilarityPercent}% tương đồng)
                </span>
                {result.suggestedCategory && (
                  <span className="font-mono">Danh mục đề xuất: <strong>{result.suggestedCategory.name}</strong></span>
                )}
              </div>
            )}

            {[
              { key: 'name', label: 'Tên sản phẩm', multiline: false },
              { key: 'slug', label: 'Đường dẫn URL (Slug)', multiline: false },
              { key: 'shortDescription', label: 'Mô tả ngắn', multiline: true, rows: 2 },
              { key: 'description', label: 'Mô tả chi tiết (Markdown)', multiline: true, rows: 5 },
              { key: 'seoTitle', label: 'Tiêu đề SEO', multiline: false },
              { key: 'metaDescription', label: 'Mô tả SEO (Meta)', multiline: true, rows: 2 },
            ].map((field) => (
              <div key={field.key} className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="font-medium text-[var(--text)]">{field.label}</label>
                  <button
                    type="button"
                    disabled={regeneratingField === field.key}
                    onClick={() => handleGenerate(field.key)}
                    className="text-[11px] font-mono text-[var(--accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${regeneratingField === field.key ? 'animate-spin' : ''}`} />
                    Tạo lại
                  </button>
                </div>
                {field.multiline ? (
                  <textarea
                    rows={field.rows || 3}
                    value={result[field.key] || ''}
                    onChange={(e) => updateField(field.key, e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]"
                  />
                ) : (
                  <input
                    value={result[field.key] || ''}
                    onChange={(e) => updateField(field.key, e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]"
                  />
                )}
              </div>
            ))}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="font-medium text-[var(--text)] mb-1">Đặc điểm nổi bật</div>
                <ul className="list-disc pl-4 space-y-1 text-[var(--text-muted)]">
                  {(result.highlights || []).map((h: string, i: number) => <li key={i}>{h}</li>)}
                </ul>
              </div>
              <div>
                <div className="font-medium text-[var(--text)] mb-1">Thẻ &amp; Từ khóa SEO</div>
                <div className="flex flex-wrap gap-1.5">
                  {[...(result.tags || []), ...(result.seoKeywords || [])].slice(0, 12).map((t: string, i: number) => (
                    <span key={i} className="px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] font-mono text-[10px]">
                      #{t}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
