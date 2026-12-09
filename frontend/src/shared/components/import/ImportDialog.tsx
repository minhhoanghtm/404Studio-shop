import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileArchive,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { api, getAccessToken } from '@/shared/api/client';
import { useToastStore } from '@/shared/stores/useToastStore';
import { AtelierButton, AtelierModal } from '@/shared/components/AtelierPrimitives';
import { getApiBaseUrl } from '@/shared/config/env';

export interface ImportDialogProps {
  isOpen: boolean;
  onClose: () => void;
  feature: 'products' | 'size-charts' | 'stock-receipts' | string;
  title?: string;
  supportsZip?: boolean;
  supportsAsync?: boolean;
  canConfirmImmediately?: boolean;
  remoteWriteBlocked?: boolean;
  onSuccess?: () => void;
}

interface ImportErrorRow {
  sheet?: string;
  row?: number;
  column?: string;
  value?: unknown;
  message: string;
  suggestion?: string;
}

interface DryRunDiff {
  code: string;
  name: string;
  changes: Array<{ field: string; old: unknown; new: unknown }>;
}

interface DryRunResult {
  previewId: string;
  dryRun: boolean;
  canConfirm?: boolean;
  requiresAbnormalPriceConfirm?: boolean;
  summary: {
    totalRows: number;
    created: number;
    updated: number;
    skipped: number;
    errorCount: number;
    warningCount?: number;
  };
  warnings?: Array<string | { sheet?: string; row?: number; column?: string; message: string }>;
  diffs?: DryRunDiff[];
  errors: ImportErrorRow[];
  previewItems?: Array<Record<string, unknown>>;
}

export const ImportDialog: React.FC<ImportDialogProps> = ({
  isOpen,
  onClose,
  feature,
  title = 'Nhập dữ liệu từ Excel',
  supportsZip = false,
  supportsAsync = false,
  canConfirmImmediately = false,
  remoteWriteBlocked = false,
  onSuccess,
}) => {
  const { addToast } = useToastStore();
  const xlsxInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);

  const [xlsxFile, setXlsxFile] = useState<File | null>(null);
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [updateExisting, setUpdateExisting] = useState(true);
  const [skipErrors, setSkipErrors] = useState(false);
  const [fullSync, setFullSync] = useState(false);
  const [confirmAbnormalPrices, setConfirmAbnormalPrices] = useState(false);
  const [confirmImmediately, setConfirmImmediately] = useState(false);

  const [isChecking, setIsChecking] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [dryRunResult, setDryRunResult] = useState<DryRunResult | null>(null);
  const [jobProgress, setJobProgress] = useState<{
    status: string;
    percent: number;
    processed: number;
    total: number;
    message?: string;
  } | null>(null);
  const [finalResult, setFinalResult] = useState<DryRunResult | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setXlsxFile(null);
      setZipFile(null);
      setDryRunResult(null);
      setFinalResult(null);
      setJobProgress(null);
      setIsChecking(false);
      setIsImporting(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleDownloadTemplate = async () => {
    try {
      const token = getAccessToken();
      const resp = await fetch(`${getApiBaseUrl()}/admin/import/${encodeURIComponent(feature)}/template`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!resp.ok) throw new Error('Không thể tải file mẫu');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mau-${feature}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      addToast('Đã tải file mẫu Excel', 'success');
    } catch (err: any) {
      addToast(err?.message || 'Không thể tải file mẫu', 'error');
    }
  };

  const handleDownloadErrorReport = async () => {
    if (!dryRunResult?.previewId) return;
    try {
      const token = getAccessToken();
      const resp = await fetch(
        `/api/admin/import/error-report/${encodeURIComponent(dryRunResult.previewId)}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: 'include',
        }
      );
      if (!resp.ok) throw new Error('Không thể tải báo cáo lỗi');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bao-cao-loi-${feature}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      addToast(err?.message || 'Không thể tải báo cáo lỗi', 'error');
    }
  };

  const handleDryRun = async () => {
    if (!xlsxFile) {
      addToast('Vui lòng chọn file Excel (.xlsx)', 'error');
      return;
    }
    setIsChecking(true);
    setDryRunResult(null);
    setFinalResult(null);
    try {
      const formData = new FormData();
      formData.append('file', xlsxFile);
      if (zipFile) formData.append('imagesZip', zipFile);

      setConfirmAbnormalPrices(false);
      const res = await api.post<DryRunResult>(
        `/admin/import/${encodeURIComponent(feature)}?dryRun=true&updateExisting=${updateExisting}&skipErrors=${skipErrors}&fullSync=${fullSync}&confirmImmediately=${confirmImmediately}`,
        formData
      );
      const data = (res as any)?.data ?? res;
      setDryRunResult(data);
    } catch (err: any) {
      addToast(err?.message || 'Kiểm tra file thất bại', 'error');
    } finally {
      setIsChecking(false);
    }
  };

  const pollJobUntilDone = async (jobId: string) => {
    let attempts = 0;
    while (attempts < 180) {
      attempts += 1;
      await new Promise((r) => setTimeout(r, 800));
      const res = await api.get(`/admin/import/jobs/${encodeURIComponent(jobId)}`);
      const job = (res as any)?.data ?? res;
      setJobProgress({
        status: job.status,
        percent: job.percent ?? 0,
        processed: job.processed ?? 0,
        total: job.total ?? 0,
        message: job.message,
      });
      if (job.status === 'completed') {
        setFinalResult(job.result);
        addToast('Import dữ liệu hoàn tất!', 'success');
        onSuccess?.();
        return;
      }
      if (job.status === 'failed') {
        throw new Error(job.error || 'Quá trình import gặp lỗi');
      }
    }
    throw new Error('Hết thời gian chờ tiến trình import');
  };

  const handleConfirmImport = async () => {
    if (!dryRunResult?.previewId) return;
    setIsImporting(true);
    try {
      const res = await api.post(
        `/admin/import/${encodeURIComponent(feature)}/confirm/${encodeURIComponent(dryRunResult.previewId)}`,
        { updateExisting, skipErrors, fullSync, confirmAbnormalPrices, confirmImmediately, async: supportsAsync }
      );
      const data = (res as any)?.data ?? res;
      if (data?.jobId) {
        setJobProgress({
          status: 'running',
          percent: 5,
          processed: 0,
          total: dryRunResult.summary.totalRows,
        });
        await pollJobUntilDone(data.jobId);
      } else {
        setFinalResult(data);
        addToast('Import dữ liệu thành công!', 'success');
        onSuccess?.();
      }
    } catch (err: any) {
      addToast(err?.response?.data?.message || err?.message || 'Import thất bại', 'error');
    } finally {
      setIsImporting(false);
    }
  };

  const canConfirm =
    Boolean(dryRunResult) &&
    !finalResult &&
    !remoteWriteBlocked &&
    (!dryRunResult!.requiresAbnormalPriceConfirm || confirmAbnormalPrices) &&
    (dryRunResult!.canConfirm ??
      (dryRunResult!.summary.errorCount === 0 ||
        (skipErrors && dryRunResult!.summary.created + dryRunResult!.summary.updated > 0)));

  const isBusy = isChecking || isImporting;

  return (
    <AtelierModal
      id={`import-dialog-${feature}`}
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      mobileVariant="sheet"
      title={title}
      subtitle="Kiểm tra dữ liệu trước khi ghi nhận vào hệ thống"
      preventClose={isBusy}
      closeOnBackdrop={!isBusy}
      headerIcon={
        <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-fresh)]/60 flex items-center justify-center text-[var(--text-heading)]">
          <FileSpreadsheet className="w-5 h-5" />
        </div>
      }
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <AtelierButton
            variant="outline"
            size="md"
            onClick={onClose}
            disabled={isBusy}
          >
            Đóng
          </AtelierButton>
          <AtelierButton
            variant="secondary"
            size="md"
            onClick={handleDryRun}
            disabled={!xlsxFile || isBusy}
            loading={isChecking}
            loadingText="Đang kiểm tra..."
          >
            Kiểm tra (Dry-run)
          </AtelierButton>
          <AtelierButton
            variant="primary"
            size="md"
            onClick={handleConfirmImport}
            disabled={!canConfirm || isBusy}
            loading={isImporting}
            loadingText="Đang nhập..."
          >
            Xác nhận nhập
          </AtelierButton>
        </div>
      }
    >
        <div className="space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-[var(--bg-alt)] border border-[var(--border)] rounded-sm">
            <div className="space-y-0.5">
              <p className="font-semibold text-[var(--text-primary)]">1. Tải file mẫu chuẩn</p>
              <p className="text-[var(--text-muted)]">
                Bao gồm sheet Hướng dẫn, các cột bắt buộc và dữ liệu tham chiếu.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="px-3.5 py-2 border border-[var(--border)] bg-[var(--bg-card)] hover:border-[var(--accent)] text-[var(--text-primary)] font-mono uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Tải file mẫu (.xlsx)</span>
            </button>
          </div>

          <div className={`grid gap-3 ${supportsZip ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
            <div
              onClick={() => xlsxInputRef.current?.click()}
              className="p-4 border border-dashed border-[var(--border)] hover:border-[var(--accent)] rounded-sm cursor-pointer transition-colors space-y-1.5"
            >
              <input
                ref={xlsxInputRef}
                type="file"
                accept=".xlsx"
                className="hidden"
                onChange={(e) => {
                  setXlsxFile(e.target.files?.[0] || null);
                  setDryRunResult(null);
                  setFinalResult(null);
                }}
              />
              <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                <Upload className="w-4 h-4 text-[var(--accent)]" />
                <span>{xlsxFile ? xlsxFile.name : 'Chọn file Excel (.xlsx) *'}</span>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Tối đa 10MB, tối đa 1.000 dòng mỗi lần nhập.
              </p>
            </div>

            {supportsZip && (
              <div
                onClick={() => zipInputRef.current?.click()}
                className="p-4 border border-dashed border-[var(--border)] hover:border-[var(--accent)] rounded-sm cursor-pointer transition-colors space-y-1.5"
              >
                <input
                  ref={zipInputRef}
                  type="file"
                  accept=".zip"
                  className="hidden"
                  onChange={(e) => {
                    setZipFile(e.target.files?.[0] || null);
                    setDryRunResult(null);
                    setFinalResult(null);
                  }}
                />
                <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                  <FileArchive className="w-4 h-4 text-[var(--accent)]" />
                  <span>{zipFile ? zipFile.name : 'Chọn file ảnh ZIP (tuỳ chọn)'}</span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Dùng khi sheet AnhMau tham chiếu tên file nội bộ (vd: ao-be-1.jpg).
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-5 text-[var(--text-secondary)]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={updateExisting}
                onChange={(e) => setUpdateExisting(e.target.checked)}
              />
              <span>Cập nhật nếu mã đã tồn tại</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={skipErrors}
                onChange={(e) => setSkipErrors(e.target.checked)}
              />
              <span>Bỏ qua dòng lỗi (vẫn nhập các dòng hợp lệ)</span>
            </label>
            {feature === 'products' && (
              <label
                className="inline-flex items-center gap-2 cursor-pointer"
                title="Đặt trạng thái Tắt và tồn kho 0 cho mẫu/size không có trong file (không xóa cứng)"
              >
                <input
                  type="checkbox"
                  checked={fullSync}
                  onChange={(e) => setFullSync(e.target.checked)}
                />
                <span>Đồng bộ đầy đủ (tắt mẫu/size vắng mặt)</span>
              </label>
            )}
            {feature === 'stock-receipts' && canConfirmImmediately && (
              <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-[var(--accent)]">
                <input
                  type="checkbox"
                  checked={confirmImmediately}
                  onChange={(e) => setConfirmImmediately(e.target.checked)}
                />
                <span>Nhập và cộng kho ngay</span>
              </label>
            )}
          </div>
          {remoteWriteBlocked && (
            <p className="text-[11px] font-semibold text-red-500">
              Vui lòng tick &quot;Tôi hiểu đây là dữ liệu thật&quot; trên banner cảnh báo DB từ xa trước khi xác nhận nhập kho.
            </p>
          )}

          {dryRunResult && (
            <div className="space-y-3 p-4 bg-[var(--bg-alt)] border border-[var(--border)] rounded-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3 font-mono">
                  <span>Tổng dòng: <strong>{dryRunResult.summary.totalRows}</strong></span>
                  <span className="text-emerald-500">
                    Hợp lệ: <strong>{dryRunResult.summary.created + dryRunResult.summary.updated}</strong>
                  </span>
                  <span className={dryRunResult.summary.errorCount > 0 ? 'text-red-500' : 'text-[var(--text-muted)]'}>
                    Lỗi: <strong>{dryRunResult.summary.errorCount}</strong>
                  </span>
                  <span>Tạo mới: <strong>{dryRunResult.summary.created}</strong></span>
                  <span>Cập nhật: <strong>{dryRunResult.summary.updated}</strong></span>
                </div>
                {dryRunResult.summary.errorCount > 0 && (
                  <button
                    type="button"
                    onClick={handleDownloadErrorReport}
                    className="px-2.5 py-1 border border-red-500/40 text-red-400 hover:bg-red-500/10 rounded-sm inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Tải báo cáo lỗi (.xlsx)</span>
                  </button>
                )}
              </div>

              {dryRunResult.errors?.length > 0 && (
                <div className="max-h-48 overflow-y-auto border border-[var(--border)] bg-[var(--bg-card)]">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-[var(--bg-alt)] text-[var(--text-muted)] uppercase font-mono">
                      <tr>
                        <th className="p-2">Sheet</th>
                        <th className="p-2">Dòng</th>
                        <th className="p-2">Cột</th>
                        <th className="p-2">Lỗi &amp; Gợi ý</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {dryRunResult.errors.slice(0, 50).map((err, i) => (
                        <tr key={i}>
                          <td className="p-2 font-mono">{err.sheet || '—'}</td>
                          <td className="p-2 font-mono">{err.row ?? '—'}</td>
                          <td className="p-2 font-mono">{err.column || '—'}</td>
                          <td className="p-2">
                            <p className="text-red-400">{err.message}</p>
                            {err.suggestion && (
                              <p className="text-[var(--text-muted)]">Gợi ý: {err.suggestion}</p>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {dryRunResult.warnings && dryRunResult.warnings.length > 0 && (
                <div className="p-3 border border-amber-500/40 bg-amber-500/10 space-y-1.5 text-[11px] text-amber-200">
                  <p className="font-mono uppercase text-[10px] tracking-wider font-semibold text-amber-300">
                    Cảnh báo ({dryRunResult.warnings.length})
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {dryRunResult.warnings.slice(0, 10).map((w, idx) => (
                      <li key={idx}>
                        {typeof w === 'string'
                          ? w
                          : `[${w.sheet || ''} Dòng ${w.row ?? ''}] ${w.message}`}
                      </li>
                    ))}
                  </ul>
                  {dryRunResult.requiresAbnormalPriceConfirm && (
                    <label className="mt-2 pt-2 border-t border-amber-500/30 flex items-center gap-2 font-semibold text-amber-100 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={confirmAbnormalPrices}
                        onChange={(e) => setConfirmAbnormalPrices(e.target.checked)}
                      />
                      <span>Tôi đã kiểm tra và xác nhận nhập các mẫu có giá lệch &gt;50%</span>
                    </label>
                  )}
                </div>
              )}

              {dryRunResult.diffs && dryRunResult.diffs.length > 0 && (
                <div className="space-y-1.5">
                  <p className="font-mono uppercase text-[10px] tracking-wider text-[var(--text-muted)]">
                    Thay đổi dự kiến (Cũ → Mới)
                  </p>
                  <div className="max-h-36 overflow-y-auto border border-[var(--border)] bg-[var(--bg-card)] p-2 space-y-1.5 text-[11px]">
                    {dryRunResult.diffs.slice(0, 10).map((d, idx) => (
                      <div key={idx} className="space-y-0.5">
                        <p className="font-semibold text-[var(--text-primary)]">{d.code} — {d.name}</p>
                        <div className="flex flex-wrap gap-2 text-[10px] text-[var(--text-muted)] font-mono">
                          {d.changes.map((c, j) => (
                            <span key={j}>
                              {c.field}: {String(c.old)} → <strong className="text-[var(--accent)]">{String(c.new)}</strong>
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {dryRunResult.previewItems && dryRunResult.previewItems.length > 0 && (
                <div className="space-y-1.5">
                  <p className="font-mono uppercase text-[10px] tracking-wider text-[var(--text-muted)]">
                    Xem trước ({Math.min(5, dryRunResult.previewItems.length)} mục đầu)
                  </p>
                  <div className="grid gap-1.5">
                    {dryRunResult.previewItems.slice(0, 5).map((item, idx) => (
                      <div
                        key={idx}
                        className="px-3 py-2 bg-[var(--bg-card)] border border-[var(--border)] flex items-center justify-between text-[11px]"
                      >
                        <span className="font-medium text-[var(--text-primary)]">
                          {String(item.code || '')} — {String(item.name || item.ten || '')}
                        </span>
                        <span className="font-mono text-[var(--text-muted)]">
                          {String(item.action || item.status || 'sẵn sàng')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {jobProgress && (
            <div className="p-3.5 border border-[var(--border)] bg-[var(--bg-alt)] space-y-2">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span>Đang xử lý... ({jobProgress.processed}/{jobProgress.total})</span>
                <span>{jobProgress.percent}%</span>
              </div>
              <div className="h-2 w-full bg-[var(--bg-card)] overflow-hidden rounded-full">
                <div
                  className="h-full bg-[var(--accent)] transition-all duration-300"
                  style={{ width: `${jobProgress.percent}%` }}
                />
              </div>
            </div>
          )}

          {finalResult && (
            <div className="p-3.5 rounded-xl border border-[var(--accent-fresh)] bg-[var(--accent-soft)]/70 text-[var(--status-success)] flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Hoàn tất: tạo mới <strong>{finalResult.summary.created}</strong>, cập nhật{' '}
                <strong>{finalResult.summary.updated}</strong>
                {finalResult.summary.errorCount > 0 ? `, lỗi ${finalResult.summary.errorCount}` : ''}.
              </span>
            </div>
          )}
        </div>
    </AtelierModal>
  );
};
