import React, { useEffect, useState } from 'react';
import { Sparkles, RefreshCw, Check, ShieldCheck, Loader2, AlertTriangle } from 'lucide-react';
import { aiIntelligenceApi } from '@/shared/api/aiIntelligenceApi';
import { useToastStore } from '@/shared/stores/useToastStore';
import { translateSeverity } from '@/shared/utils/formatters';

interface Props {
  currentValues: {
    name: string;
    brand: string;
    material: string;
    color: string;
    price: number;
    imageUrl: string;
    notes: string;
  };
  onApplyField: (field: string, value: any) => void;
  onApplyEmptyOnly: (draft: any) => void;
}

export const ProductAiCopilotPanel: React.FC<Props> = ({
  currentValues,
  onApplyField,
  onApplyEmptyOnly,
}) => {
  const { addToast } = useToastStore();
  const [notes, setNotes] = useState(currentValues.notes || '');
  const [loading, setLoading] = useState(false);
  const [regenField, setRegenField] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<any | null>(null);

  // Auto-load draft if navigated from AI Intelligence Center "Apply All"
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('ai_product_draft');
      if (raw) {
        setSuggestion(JSON.parse(raw));
        sessionStorage.removeItem('ai_product_draft');
      }
    } catch {
      // ignore
    }
  }, []);

  const runGenerate = async (regenerateField: string | null = null) => {
    if (!currentValues.name.trim() && !currentValues.imageUrl && !notes.trim() && !currentValues.material.trim()) {
      addToast('Hãy tải ảnh sản phẩm hoặc nhập tên/ghi chú trước khi chạy AI Copilot', 'info');
      return;
    }
    if (regenerateField) setRegenField(regenerateField);
    else setLoading(true);
    try {
      const res = await aiIntelligenceApi.generateProductContent({
        name: currentValues.name,
        brand: currentValues.brand,
        material: currentValues.material,
        color: currentValues.color,
        price: currentValues.price,
        imageUrl: currentValues.imageUrl,
        notes,
        regenerateField,
        existingDraft: regenerateField ? suggestion : null,
      });
      setSuggestion(res.data);
      addToast(regenerateField ? `Đã tạo lại đề xuất cho ${regenerateField}` : 'AI Copilot đã hoàn tất phân tích & đề xuất!', 'success');
    } catch (err: any) {
      addToast(err?.message || 'Không thể chạy AI Copilot', 'error');
    } finally {
      setLoading(false);
      setRegenField(null);
    }
  };

  const fields = [
    { key: 'name', label: 'Tên sản phẩm', regenKey: 'name' },
    { key: 'shortDescription', label: 'Mô tả ngắn', regenKey: 'shortDescription' },
    { key: 'description', label: 'Mô tả chi tiết', regenKey: 'description' },
    { key: 'highlights', label: 'Đặc điểm nổi bật', regenKey: 'highlights' },
    { key: 'tags', label: 'Thẻ sản phẩm', regenKey: 'tags' },
    { key: 'searchKeywords', label: 'Từ khóa tìm kiếm', regenKey: null },
    { key: 'style', label: 'Phong cách', regenKey: null },
    { key: 'occasion', label: 'Dịp sử dụng', regenKey: null },
    { key: 'season', label: 'Mùa phù hợp', regenKey: null },
    { key: 'seoTitle', label: 'Tiêu đề SEO', regenKey: 'seoTitle' },
    { key: 'metaDescription', label: 'Mô tả SEO', regenKey: 'metaDescription' },
    { key: 'seoKeywords', label: 'Từ khóa SEO', regenKey: 'seoKeywords' },
    { key: 'slug', label: 'Đường dẫn URL (Slug)', regenKey: 'slug' },
  ];

  return (
    <div className="space-y-4 p-5 rounded-sm bg-[var(--surface)] border border-[var(--border)] text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 font-bold text-[var(--text)]">
            <Sparkles className="w-4 h-4 text-[var(--accent)]" />
            <span>Trợ Lý Sản Phẩm AI (Phân tích ảnh, SEO, Thẻ & Dữ liệu tìm kiếm)</span>
          </div>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>Không tự bịa chất liệu/thương hiệu · Không tự ghi đè dữ liệu Admin đã nhập · Admin duyệt trước khi áp dụng.</span>
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => runGenerate(null)}
          className="px-4 py-2 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] font-bold text-xs uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          <span>{loading ? 'Đang phân tích...' : 'Phân Tích & Đề Xuất Bằng AI'}</span>
        </button>
      </div>

      <div>
        <label className="block text-[var(--text-muted)] mb-1">Ghi chú bổ sung cho AI (tùy chọn)</label>
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Nhập thêm ngữ cảnh (form dáng, dịp mặc, điểm nhấn thiết kế) để AI đề xuất chính xác hơn..."
          className="w-full px-3 py-2 rounded bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text)]"
        />
      </div>

      {suggestion && (
        <div className="space-y-3 pt-2 border-t border-[var(--border)]">
          {suggestion.warning && (
            <div className="p-2.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{suggestion.warning}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] font-mono text-[var(--text-muted)]">
              Nguồn: <strong className="text-[var(--text)]">{suggestion.provider}/{suggestion.model}</strong> ·
              Nhận diện ảnh: <strong>{suggestion.visionUsed ? 'Đã phân tích ảnh' : 'Dữ liệu văn bản'}</strong> ·
              Trùng lặp CSDL: <strong className="uppercase">{translateSeverity(suggestion.duplicateCheck?.duplicateRisk || 'low')}</strong>
              {suggestion.suggestedCategory?.name && (
                <> · Danh mục đề xuất: <strong>{suggestion.suggestedCategory.name}</strong></>
              )}
            </div>
            <button
              type="button"
              onClick={() => onApplyEmptyOnly(suggestion)}
              className="px-3 py-1.5 rounded bg-[var(--accent)] text-[var(--accent-contrast)] font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" /> Chỉ Điền Các Trường Còn Trống (An toàn)
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {fields.map(({ key, label, regenKey }) => {
              const val = suggestion[key];
              if (!val || (Array.isArray(val) && val.length === 0)) return null;
              const display = Array.isArray(val) ? val.join(', ') : String(val);
              return (
                <div key={key} className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border)] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text)]">
                      {label}
                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[var(--accent)]/15 text-[var(--accent)] font-mono text-[9px] uppercase">
                        AI đề xuất
                      </span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      {regenKey && (
                        <button
                          type="button"
                          disabled={regenField === regenKey}
                          onClick={() => runGenerate(regenKey)}
                          className="text-[10px] font-mono text-[var(--text-muted)] hover:text-[var(--accent)] inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <RefreshCw className={`w-3 h-3 ${regenField === regenKey ? 'animate-spin' : ''}`} />
                          Tạo lại
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onApplyField(key, val)}
                        className="px-2 py-0.5 rounded border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)] text-[10px] font-mono cursor-pointer"
                      >
                        Áp dụng
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] whitespace-pre-wrap line-clamp-4">{display}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
