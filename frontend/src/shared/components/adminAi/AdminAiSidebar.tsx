import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import {
  X,
  Send,
  Sparkles,
  Maximize2,
  Minimize2,
  Square,
  Plus,
  History,
  Search,
  Trash2,
  Check,
  Loader2,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Expand,
} from 'lucide-react';
import { useAdminAiStore, AdminAiWindowMode } from '../../stores/useAdminAiStore';
import { adminAiApi } from '../../api/adminAiApi';
import {
  AdminAiKpiCard,
  AdminAiChartCard,
  AdminAiConfirmationCard,
  AdminAiProductListCard,
  AdminAiPosterCard,
} from './cards/AdminAiCards';
import { SafeMarkdown } from './SafeMarkdown';

const QUICK_PROMPTS = [
  'Tổng hợp doanh thu tháng này',
  'So sánh doanh thu với tháng trước',
  'Phân tích sản phẩm bán chậm',
  'Dự báo tồn kho',
  'Lập chiến dịch Flash Sale',
  'Phân tích lợi nhuận',
  'Tạo mô tả sản phẩm SEO',
];

function formatMessageTime(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const AdminAiSidebar: React.FC = () => {
  const location = useLocation();
  const {
    isSidebarOpen,
    isExpanded,
    windowMode = isExpanded ? 'expanded' : 'floating',
    messages,
    isLoading,
    processingSteps = [],
    closeSidebar,
    toggleExpanded,
    setWindowMode,
    newConversation,
    loadConversation,
    deleteConversation,
    sendMessage,
    cancelRequest,
    retryMessage,
  } = useAdminAiStore() as any;

  const [input, setInput] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [historyList, setHistoryList] = useState<any[]>([]);
  const [historySearch, setHistorySearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading, processingSteps?.length]);

  // Auto-resize textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [input]);

  const fetchHistory = async () => {
    setIsHistoryLoading(true);
    try {
      const res = await adminAiApi.getConversations();
      if (res?.data) {
        setHistoryList(res.data);
      }
    } catch {
      // ignore silently
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const handleToggleHistory = () => {
    const nextState = !showHistory;
    setShowHistory(nextState);
    setConfirmDeleteId(null);
    if (nextState) {
      void fetchHistory();
    }
  };

  const handleDeleteHistoryItem = async (id: string) => {
    const ok = typeof deleteConversation === 'function'
      ? await deleteConversation(id)
      : await adminAiApi.deleteConversation(id).then(() => true).catch(() => false);
    if (ok) {
      setHistoryList((prev) => prev.filter((item) => item._id !== id));
      setConfirmDeleteId(null);
    }
  };

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return historyList;
    return historyList.filter((item) =>
      String(item.title || 'Cuộc hội thoại').toLowerCase().includes(q)
    );
  }, [historyList, historySearch]);

  if (!isSidebarOpen) return null;

  const currentMode: AdminAiWindowMode =
    windowMode || (isExpanded ? 'expanded' : 'floating');

  const containerSizeClass =
    currentMode === 'fullscreen'
      ? 'inset-0 w-full h-full rounded-none'
      : currentMode === 'expanded'
        ? 'inset-y-0 right-0 w-full lg:w-[860px] sm:rounded-l-2xl'
        : 'inset-y-0 right-0 w-full sm:w-[460px] sm:top-3 sm:bottom-3 sm:right-3 sm:rounded-2xl';

  const handleSend = async (customText?: string) => {
    const text = (customText !== undefined ? customText : input).trim();
    if (!text || isLoading) return;
    if (customText === undefined) {
      setInput('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    }
    await sendMessage(text, { path: location.pathname });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const cycleWindowMode = (target: AdminAiWindowMode) => {
    if (typeof setWindowMode === 'function') {
      setWindowMode(target);
    } else if (typeof toggleExpanded === 'function') {
      toggleExpanded();
    }
  };

  return (
    <div
      style={{ fontFamily: 'Manrope, sans-serif' }}
      className={`fixed z-[110] flex flex-col bg-[#F2F5F0] border border-[#EAE5DB] shadow-[0_20px_60px_rgba(52,72,59,0.16)] overflow-hidden transition-all duration-300 text-[#34483B] ${containerSizeClass}`}
    >
      {/* 1. HEADER — AI ADMIN + MULTI-AI (Zero route/context display) */}
      <header className="shrink-0 bg-[#FFFFFF] border-b border-[#EAE5DB] px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#DCE8DC] border border-[#A8BFA9]/50 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-[#34483B]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold tracking-[0.04em] text-[#34483B] truncate">
                AI ADMIN
              </h2>
              <span className="text-[10px] font-semibold uppercase tracking-[0.08em] px-2 py-0.5 rounded-full bg-[#DCE8DC] text-[#34483B] border border-[#A8BFA9]/40">
                MULTI-AI
              </span>
            </div>
            <p className="text-[11px] text-[#536B5B]/80 truncate">
              Trợ lý điều hành 404 Studio
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleToggleHistory}
            title="Lịch sử hội thoại"
            aria-label="Lịch sử hội thoại"
            className={`p-2 rounded-xl border text-xs transition-colors cursor-pointer ${
              showHistory
                ? 'bg-[#DCE8DC] border-[#A8BFA9] text-[#34483B]'
                : 'bg-[#FFFFFF] border-transparent hover:bg-[#F7F5EF] text-[#536B5B]'
            }`}
          >
            <History className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setShowHistory(false);
              newConversation();
            }}
            title="Cuộc hội thoại mới"
            aria-label="Cuộc hội thoại mới"
            className="p-2 rounded-xl hover:bg-[#F7F5EF] text-[#536B5B] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() =>
              cycleWindowMode(currentMode === 'expanded' ? 'floating' : 'expanded')
            }
            title={currentMode === 'expanded' ? 'Thu gọn cửa sổ' : 'Mở rộng cửa sổ'}
            aria-label={currentMode === 'expanded' ? 'Thu gọn cửa sổ' : 'Mở rộng cửa sổ'}
            className={`hidden sm:inline-flex p-2 rounded-xl transition-colors cursor-pointer ${
              currentMode === 'expanded'
                ? 'bg-[#DCE8DC] text-[#34483B]'
                : 'hover:bg-[#F7F5EF] text-[#536B5B]'
            }`}
          >
            {currentMode === 'expanded' ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              cycleWindowMode(currentMode === 'fullscreen' ? 'floating' : 'fullscreen')
            }
            title={currentMode === 'fullscreen' ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            aria-label={currentMode === 'fullscreen' ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            className={`hidden sm:inline-flex p-2 rounded-xl transition-colors cursor-pointer ${
              currentMode === 'fullscreen'
                ? 'bg-[#DCE8DC] text-[#34483B]'
                : 'hover:bg-[#F7F5EF] text-[#536B5B]'
            }`}
          >
            <Expand className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={closeSidebar}
            title="Đóng AI ADMIN"
            aria-label="Đóng AI ADMIN"
            className="p-2 rounded-xl hover:bg-red-50 text-[#536B5B] hover:text-red-700 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* 2. BODY: HISTORY PANEL OR CHAT STREAM */}
      {showHistory ? (
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F2F5F0]">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#536B5B]">
              Lịch sử hội thoại
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowHistory(false);
                newConversation();
              }}
              className="px-2.5 py-1 rounded-lg bg-[#536B5B] text-white text-[11px] font-semibold hover:bg-[#34483B] transition-colors cursor-pointer"
            >
              + Phiên mới
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#536B5B]/70 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Tìm kiếm cuộc hội thoại..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#FFFFFF] border border-[#EAE5DB] text-xs text-[#34483B] placeholder:text-[#536B5B]/60 focus:outline-none focus:border-[#536B5B]"
            />
          </div>

          {isHistoryLoading ? (
            <div className="flex items-center justify-center py-8 text-xs text-[#536B5B] gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Đang tải lịch sử...</span>
            </div>
          ) : filteredHistory.length === 0 ? (
            <div className="text-center py-10 text-xs text-[#536B5B]/80 bg-[#FFFFFF] rounded-2xl border border-[#EAE5DB]">
              {historySearch.trim()
                ? 'Không tìm thấy cuộc hội thoại phù hợp.'
                : 'Chưa có cuộc hội thoại nào được lưu.'}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredHistory.map((item) => (
                <div
                  key={item._id}
                  className="p-3 rounded-xl bg-[#FFFFFF] border border-[#EAE5DB] hover:border-[#A8BFA9] transition-colors flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      void loadConversation(item._id);
                      setShowHistory(false);
                    }}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#34483B] truncate">
                      {item.title || 'Cuộc hội thoại mới'}
                    </div>
                    <div className="text-[10px] text-[#536B5B]/75 mt-0.5 tabular-nums">
                      {item.updatedAt
                        ? new Date(item.updatedAt).toLocaleString('vi-VN')
                        : 'Vừa xong'}
                    </div>
                  </button>

                  {confirmDeleteId === item._id ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleDeleteHistoryItem(item._id)}
                        aria-label="Xác nhận xóa"
                        className="px-2 py-1 rounded-lg bg-red-600 text-white text-[10px] font-semibold hover:bg-red-700 cursor-pointer flex items-center gap-1"
                      >
                        <Check className="w-3 h-3" />
                        <span>Xóa</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 rounded-lg bg-[#F7F5EF] text-[#536B5B] text-[10px] hover:bg-[#EAE5DB] cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item._id)}
                      title="Xóa cuộc hội thoại"
                      aria-label="Xóa cuộc hội thoại"
                      className="p-1.5 rounded-lg text-[#536B5B]/70 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {messages.map((msg: any, idx: number) => {
            const isUser = msg.role === 'user';
            const timeLabel = formatMessageTime(msg.createdAt);

            if (isUser) {
              return (
                <div key={idx} className="flex flex-col items-end gap-1">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm px-4 py-2.5 bg-[#536B5B] text-[#FFFFFF] text-[13px] leading-relaxed shadow-[0_2px_8px_rgba(52,72,59,0.12)]">
                    {msg.content}
                  </div>
                  {timeLabel && (
                    <span className="text-[10px] text-[#536B5B]/70 tabular-nums px-1">
                      {timeLabel}
                    </span>
                  )}
                </div>
              );
            }

            return (
              <div key={idx} className="flex items-start gap-2.5">
                <div className="w-7 h-7 rounded-xl bg-[#DCE8DC] border border-[#A8BFA9]/50 flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#34483B]" />
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="rounded-[20px] rounded-tl-sm bg-[#FFFFFF] border border-[#EAE5DB] px-4 py-3 shadow-[0_2px_12px_rgba(52,72,59,0.04)] text-[13px] text-[#34483B] leading-relaxed">
                    {msg.content && <SafeMarkdown content={msg.content} />}

                    {msg.cardType === 'kpi_metrics' && msg.cardData && (
                      <AdminAiKpiCard data={msg.cardData} />
                    )}
                    {(msg.cardType === 'chart_line' ||
                      msg.cardType === 'chart_bar' ||
                      msg.cardType === 'chart_pie' ||
                      msg.cardType === 'chart_comparison') &&
                      msg.cardData && (
                        <AdminAiChartCard
                          data={msg.cardData}
                          type={
                            msg.cardType === 'chart_bar'
                              ? 'bar'
                              : msg.cardType === 'chart_pie'
                                ? 'pie'
                                : msg.cardType === 'chart_comparison'
                                  ? 'comparison'
                                  : 'line'
                          }
                        />
                      )}
                    {msg.chartCardType && msg.chartData && (
                      <AdminAiChartCard
                        data={msg.chartData}
                        type={msg.chartCardType === 'chart_bar' ? 'bar' : 'line'}
                      />
                    )}
                    {msg.cardType === 'product_list' && msg.cardData && (
                      <AdminAiProductListCard data={msg.cardData} />
                    )}
                    {(msg.cardType === 'poster_preview' || msg.cardType === 'image_error') &&
                      msg.cardData && <AdminAiPosterCard data={msg.cardData} />}
                    {msg.cardType === 'confirmation_required' &&
                      (msg.actionProposal || msg.cardData) && (
                        <AdminAiConfirmationCard
                          data={msg.actionProposal || msg.cardData}
                          onEditPrompt={(prompt) => setInput(prompt)}
                        />
                      )}

                    {msg.isError && msg.retryPrompt && typeof retryMessage === 'function' && (
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => void retryMessage(msg.retryPrompt, { path: location.pathname })}
                        className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F7F5EF] hover:bg-[#DCE8DC] border border-[#EAE5DB] text-xs font-medium text-[#34483B] transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Thử lại</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 px-1 text-[10px] text-[#536B5B]/75 tabular-nums">
                    {timeLabel && <span>{timeLabel}</span>}
                    {msg.providerUsed && msg.providerUsed !== 'auto' && (
                      <span className="uppercase tracking-wider">• {msg.providerUsed}</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* REAL AI PROCESSING TIMELINE (Strictly driven by real backend/Socket.IO state) */}
          {isLoading && (
            <div className="flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-xl bg-[#DCE8DC] border border-[#A8BFA9]/50 flex items-center justify-center shrink-0 mt-0.5">
                <Loader2 className="w-3.5 h-3.5 text-[#34483B] animate-spin" />
              </div>

              <div className="flex-1 rounded-[20px] rounded-tl-sm bg-[#FFFFFF] border border-[#EAE5DB] px-4 py-3 shadow-[0_2px_12px_rgba(52,72,59,0.04)] space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[#34483B]">
                  <span>Đang xử lý yêu cầu</span>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#DCE8DC]/70 text-[#536B5B]">
                    Thời gian thực
                  </span>
                </div>

                {Array.isArray(processingSteps) && processingSteps.length > 0 ? (
                  <div className="space-y-1.5 pt-0.5">
                    {processingSteps.map((step: any, idx: number) => (
                      <div key={`${step.stage}-${idx}`} className="flex items-center gap-2 text-xs">
                        {step.status === 'done' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#536B5B] shrink-0" />
                        ) : step.status === 'error' ? (
                          <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                        ) : (
                          <Loader2 className="w-3.5 h-3.5 text-[#C5AD7A] animate-spin shrink-0" />
                        )}
                        <span
                          className={
                            step.status === 'done'
                              ? 'text-[#536B5B]'
                              : step.status === 'error'
                                ? 'text-red-700 font-medium'
                                : 'text-[#34483B] font-medium'
                          }
                        >
                          {step.label}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-xs text-[#536B5B]">
                    <Loader2 className="w-3.5 h-3.5 text-[#C5AD7A] animate-spin shrink-0" />
                    <span>Đang kết nối và phân tích dữ liệu trực tiếp...</span>
                  </div>
                )}
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      )}

      {/* 3. QUICK PROMPTS + INPUT AREA (No image attachment) */}
      {!showHistory && (
        <div className="shrink-0 bg-[#FFFFFF] border-t border-[#EAE5DB] px-3.5 pt-2.5 pb-3 space-y-2.5">
          {/* Quick Prompts */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isLoading}
                onClick={() => void handleSend(prompt)}
                className="shrink-0 px-3 py-1.5 rounded-full bg-[#F7F5EF] hover:bg-[#DCE8DC]/70 border border-[#EAE5DB] text-[11px] font-medium text-[#34483B] transition-colors cursor-pointer disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <div className="flex items-end gap-2 bg-[#F7F5EF] border border-[#EAE5DB] focus-within:border-[#536B5B] rounded-2xl px-3 py-2 transition-colors">
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Nhập câu hỏi hoặc yêu cầu điều hành cho AI ADMIN..."
              className="flex-1 bg-transparent text-[13px] text-[#34483B] placeholder:text-[#536B5B]/60 resize-none focus:outline-none max-h-32 leading-relaxed py-1"
            />

            {isLoading && typeof cancelRequest === 'function' ? (
              <button
                type="button"
                onClick={cancelRequest}
                title="Dừng xử lý"
                aria-label="Dừng xử lý"
                className="p-2 rounded-xl bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer shrink-0"
              >
                <Square className="w-4 h-4 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                disabled={!input.trim() || isLoading}
                onClick={() => void handleSend()}
                title="Gửi yêu cầu"
                aria-label="Gửi yêu cầu"
                className="p-2 rounded-xl bg-[#536B5B] hover:bg-[#34483B] text-white transition-colors cursor-pointer disabled:opacity-40 shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
