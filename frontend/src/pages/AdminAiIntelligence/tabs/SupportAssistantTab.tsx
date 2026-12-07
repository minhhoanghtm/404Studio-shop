import React, { useEffect, useState } from 'react';
import { MessageSquare, Sparkles, RefreshCw, Copy, Send, Loader2, ShieldAlert } from 'lucide-react';
import { aiIntelligenceApi } from '@/shared/api/aiIntelligenceApi';
import { useToastStore } from '@/shared/stores/useToastStore';
import {
  translateOrderStatus,
  translateSeverity,
  translateSupportCategory,
  translateSupportSentiment,
  translateSupportStatus,
} from '@/shared/utils/formatters';

export const SupportAssistantTab: React.FC = () => {
  const { addToast } = useToastStore();
  const [conversations, setConversations] = useState<any[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<any | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [draftReply, setDraftReply] = useState('');
  const [sending, setSending] = useState(false);

  const loadConversations = async () => {
    setLoadingList(true);
    try {
      const res = await aiIntelligenceApi.getSupportConversations('all');
      setConversations(res.data || []);
    } catch {
      addToast('Không thể tải danh sách hội thoại CSKH', 'error');
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    void loadConversations();
  }, []);

  const analyze = async (id: string, regenerate = false) => {
    setSelectedId(id);
    setAnalyzing(true);
    try {
      const res = await aiIntelligenceApi.analyzeSupportConversation(id, regenerate);
      setAnalysis(res.data);
      if (regenerate) addToast('Đã tạo lại bộ gợi ý phản hồi mới', 'success');
    } catch (err: any) {
      addToast(err?.message || 'Không thể phân tích hội thoại', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSendApproved = async () => {
    if (!selectedId || !draftReply.trim()) return;
    setSending(true);
    try {
      await aiIntelligenceApi.sendSupportReply(selectedId, draftReply.trim());
      addToast('Đã gửi phản hồi được Admin duyệt vào cuộc hội thoại!', 'success');
      setDraftReply('');
      await analyze(selectedId, false);
      void loadConversations();
    } catch (err: any) {
      addToast(err?.message || 'Lỗi khi gửi tin nhắn', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Handoff Conversations */}
      <div className="lg:col-span-4 p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-xs font-bold text-[var(--text)] flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4 text-[var(--accent)]" />
            <span>Hội Thoại Cần Hỗ Trợ ({conversations.length})</span>
          </div>
          <button type="button" onClick={loadConversations} className="text-xs text-[var(--accent)] hover:underline cursor-pointer">
            Làm mới
          </button>
        </div>

        {loadingList ? (
          <div className="py-8 text-center text-xs text-[var(--text-muted)]">Đang tải...</div>
        ) : conversations.length === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--text-muted)]">
            Hiện chưa có hội thoại nào được chuyển giao cho Admin.
          </div>
        ) : (
          <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
            {conversations.map((c) => (
              <button
                key={c._id}
                type="button"
                onClick={() => analyze(c._id, false)}
                className={`w-full text-left p-3 rounded-lg border transition-all cursor-pointer ${
                  selectedId === c._id
                    ? 'bg-[var(--accent)]/10 border-[var(--accent)]'
                    : 'bg-[var(--surface)] border-[var(--border)] hover:border-[var(--accent)]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--text)] truncate">{c.customerName}</span>
                  <span className="px-1.5 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border)] font-mono text-[10px]">
                    {translateSupportStatus(c.status)}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] line-clamp-2 mt-1">{c.lastMessage || 'Chưa có tin nhắn'}</p>
                <div className="text-[10px] font-mono text-[var(--text-muted)] mt-1">
                  {c.messageCount} tin nhắn · nguồn: {c.source === 'ai_handoff' ? 'Chuyển từ Trợ lý AI' : c.source === 'manual' ? 'Khách nhắn trực tiếp' : c.source}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right: AI Analysis + Drafted Replies */}
      <div className="lg:col-span-8 p-5 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] space-y-4">
        {!selectedId ? (
          <div className="py-20 text-center text-xs text-[var(--text-muted)]">
            Chọn một hội thoại bên trái để AI tóm tắt vấn đề, kiểm tra đơn hàng và đề xuất 3 phương án trả lời.
          </div>
        ) : analyzing ? (
          <div className="py-20 text-center text-xs text-[var(--text-muted)] flex flex-col items-center gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--accent)]" />
            <span>AI đang đọc lịch sử hội thoại & truy xuất dữ liệu đơn hàng...</span>
          </div>
        ) : analysis ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
              <div>
                <h3 className="text-sm font-bold text-[var(--text)]">{analysis.customer?.name}</h3>
                <div className="flex flex-wrap gap-1.5 mt-1 text-[10px] font-mono">
                  <span className="px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)]">Phân loại: {translateSupportCategory(analysis.category)}</span>
                  <span className="px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)]">Cảm xúc: {translateSupportSentiment(analysis.sentiment)}</span>
                  <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300">Khẩn cấp: {translateSeverity(analysis.urgency)}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => analyze(selectedId, true)}
                className="px-3 py-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--accent)] text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[var(--accent)]" /> Tạo lại gợi ý
              </button>
            </div>

            {analysis.promptInjectionDetected && (
              <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-600 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Phát hiện mẫu Prompt Injection trong tin nhắn khách hàng — hệ thống đã tự động cách ly an toàn.</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-[var(--surface)] border border-[var(--border)] space-y-1">
                <div className="font-mono text-[10px] uppercase text-[var(--accent)]">Tóm tắt & Nhu cầu chính</div>
                <p className="text-[var(--text)]">{analysis.summary}</p>
                <p className="text-[var(--text-muted)]">Nhu cầu: {analysis.primaryNeed}</p>
              </div>
              <div className="p-3 rounded-lg bg-[var(--surface)] border border-[var(--border)] space-y-1">
                <div className="font-mono text-[10px] uppercase text-[var(--accent)]">Đơn hàng gần đây ({analysis.customerOrders?.length || 0})</div>
                {analysis.customerOrders?.length ? (
                  <ul className="space-y-1 text-[11px]">
                    {analysis.customerOrders.map((o: any) => (
                      <li key={o.orderId} className="font-mono">
                        #{o.orderId.slice(-6)} · {translateOrderStatus(o.status)} · {Number(o.totalPrice || 0).toLocaleString('vi-VN')}₫
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[var(--text-muted)]">Không tìm thấy đơn hàng liên kết tài khoản.</p>
                )}
              </div>
            </div>

            {/* Reply Options */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-[var(--text)] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                <span>Phương Án Trả Lời Đề Xuất (Admin duyệt trước khi gửi)</span>
              </div>
              <div className="grid grid-cols-1 gap-2.5">
                {(analysis.replyOptions || []).map((opt: any, idx: number) => (
                  <div key={idx} className="p-3 rounded-lg bg-[var(--surface)] border border-[var(--border)] space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text)]">{opt.style}</span>
                      <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">Phù hợp: {opt.suitability}%</span>
                    </div>
                    <p className="text-[var(--text)] leading-relaxed">{opt.content}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-[var(--text-muted)]">{opt.rationale}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(opt.content);
                            addToast('Đã sao chép câu trả lời', 'success');
                          }}
                          className="px-2.5 py-1 rounded border border-[var(--border)] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" /> Sao chép
                        </button>
                        <button
                          type="button"
                          onClick={() => setDraftReply(opt.content)}
                          className="px-2.5 py-1 rounded bg-[var(--accent)] text-[var(--accent-contrast)] font-semibold text-[11px] cursor-pointer"
                        >
                          Chèn vào khung soạn
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Admin-approved Reply Composer */}
            <div className="p-3.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] space-y-2">
              <div className="text-[11px] font-mono text-[var(--text-muted)]">
                Soạn / chỉnh sửa phản hồi (AI KHÔNG bao giờ tự gửi — chỉ gửi khi Admin bấm xác nhận):
              </div>
              <textarea
                rows={3}
                value={draftReply}
                onChange={(e) => setDraftReply(e.target.value)}
                placeholder="Chọn 'Chèn vào khung soạn' từ gợi ý phía trên hoặc nhập nội dung phản hồi..."
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-card)] border border-[var(--border)] text-xs text-[var(--text)]"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={sending || !draftReply.trim()}
                  onClick={handleSendApproved}
                  className="px-4 py-2 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>Duyệt & Gửi Khách Hàng</span>
                </button>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};
