import React, { useEffect, useRef, useState } from 'react';
import { Send, Database, Loader2, History, Copy, Check, RotateCcw, AlertTriangle } from 'lucide-react';
import { aiIntelligenceApi } from '@/shared/api/aiIntelligenceApi';
import { SafeMarkdown } from '@/shared/components/adminAi/SafeMarkdown';
import { IntelligenceCharts, ChartKind } from '../components/IntelligenceCharts';
import { useToastStore } from '@/shared/stores/useToastStore';
import { formatAiProviderError } from '@/shared/utils/formatters';

const CHART_KIND_LABEL: Record<ChartKind, string> = {
  bar: 'Biểu đồ cột',
  line: 'Biểu đồ đường',
  area: 'Biểu đồ vùng',
  pie: 'Biểu đồ tròn',
  table: 'Bảng số liệu',
};

const SAMPLE_QUESTIONS = [
  'Tổng hợp doanh thu tháng này',
  'So sánh doanh thu tháng này với tháng trước',
  'Top 5 sản phẩm bán chạy nhất tháng này?',
  'Sản phẩm nào có tỷ lệ hoàn hàng cao nhất?',
  'Tổng số đơn hàng hôm nay',
  'Doanh thu tuần này so với tuần trước tăng hay giảm?',
  'Giá trị đơn hàng trung bình trong 30 ngày?',
  'Tổng lợi nhuận và doanh thu theo từng danh mục?',
];

export const BusinessAnalystTab: React.FC = () => {
  const { addToast } = useToastStore();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [result, setResult] = useState<any | null>(null);
  const [chartOverride, setChartOverride] = useState<ChartKind | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const inFlightRef = useRef(false);

  const loadHistory = async () => {
    try {
      const res = await aiIntelligenceApi.getAnalystHistory(10);
      setHistory(res.data || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const ask = async (q?: string) => {
    if (inFlightRef.current || loading) return;
    const queryText = (q ?? question).trim();
    if (!queryText) return;
    inFlightRef.current = true;
    setQuestion(queryText);
    setLoading(true);
    setError('');
    setChartOverride(null);
    try {
      const res = await aiIntelligenceApi.queryAnalyst(queryText);
      setResult(res.data);
      void loadHistory();
    } catch (err: any) {
      const friendly = formatAiProviderError(err?.message);
      setError(friendly);
      addToast(friendly, 'error');
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-8 space-y-4">
        {/* Query Box */}
        <div className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[var(--accent)]">
            <Database className="w-4 h-4" />
            <span>Hỏi Dữ Liệu MongoDB Bằng Ngôn Ngữ Tự Nhiên (Read-Only Pipeline)</span>
          </div>
          <div className="flex gap-2">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && ask()}
              placeholder="VD: Top 5 sản phẩm bán chạy nhất tháng này?"
              className="flex-1 px-3.5 py-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text)]"
            />
            <button
              type="button"
              disabled={loading || !question.trim()}
              onClick={() => ask()}
              className="px-4 py-2.5 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>Phân tích</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => ask(q)}
                className="px-2.5 py-1 rounded-full bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer transition-colors"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Result & Visualization */}
        {loading && (
          <div className="p-10 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] text-center text-xs text-[var(--text-muted)] flex flex-col items-center gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--accent)]" />
            <span>Đang lập kế hoạch MongoDB Aggregation và tổng hợp kết quả...</span>
          </div>
        )}

        {!loading && error && (
          <div role="alert" className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-500" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => void ask()}
              className="px-3 py-1.5 rounded-lg border border-red-500/40 bg-[var(--surface)] text-[var(--text)] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Thử lại
            </button>
          </div>
        )}

        {!loading && result && (
          <div className="p-5 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
              <div className="text-[11px] font-mono text-[var(--text-muted)]">
                Tập dữ liệu: <strong className="text-[var(--text)]">{result.collection}</strong> ·{' '}
                {result.recordCount} bản ghi · {result.provider}/{result.model}
                {typeof result.executionTimeMs === 'number' && ` · ${result.executionTimeMs}ms`}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(result.answer || '');
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="px-2.5 py-1 rounded text-[10px] font-mono border border-[var(--border)] hover:border-[var(--accent)] inline-flex items-center gap-1 cursor-pointer mr-1"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  <span>{copied ? 'Đã sao chép' : 'Sao chép'}</span>
                </button>
                {(['bar', 'line', 'area', 'pie', 'table'] as ChartKind[]).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setChartOverride(kind)}
                    className={`px-2 py-1 rounded text-[10px] font-mono cursor-pointer border ${
                      (chartOverride || result.chartType) === kind
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]'
                        : 'bg-[var(--surface)] border-[var(--border)] text-[var(--text-muted)]'
                    }`}
                  >
                    {CHART_KIND_LABEL[kind]}
                  </button>
                ))}
              </div>
            </div>

            {result.providerWarning && (
              <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                <span>{result.providerWarning} — Đang hiển thị số liệu xác thực trực tiếp từ MongoDB.</span>
              </div>
            )}

            <div className="prose prose-sm max-w-none text-xs text-[var(--text)]">
              <SafeMarkdown content={result.answer || ''} />
            </div>

            {!result.insufficientData && (
              <IntelligenceCharts
                type={chartOverride || result.chartType || 'table'}
                title={result.chartTitle}
                rows={result.rows || []}
              />
            )}
          </div>
        )}
      </div>

      {/* History Column */}
      <div className="lg:col-span-4 p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] space-y-3 h-fit">
        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[var(--text-muted)]">
          <History className="w-4 h-4 text-[var(--accent)]" />
          <span>Lịch Sử Truy Vấn Gần Đây</span>
        </div>
        {history.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">Chưa có lịch sử truy vấn.</p>
        ) : (
          <div className="space-y-2">
            {history.map((item) => (
              <button
                key={item._id}
                type="button"
                onClick={() => item.payload?.question && ask(item.payload.question)}
                className="w-full text-left p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] transition-colors cursor-pointer"
              >
                <div className="text-xs text-[var(--text)] line-clamp-2">{item.payload?.question || item.summary}</div>
                <div className="text-[10px] font-mono text-[var(--text-muted)] mt-1">
                  {item.payload?.collection || 'mongo'} · {new Date(item.createdAt).toLocaleString('vi-VN')}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
