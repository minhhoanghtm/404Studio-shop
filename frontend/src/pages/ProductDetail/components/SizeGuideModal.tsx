import React, { useEffect, useState } from 'react';
import { Sparkles, Check } from 'lucide-react';
import { AtelierModal } from '../../../shared/components/AtelierPrimitives';
import { Product } from '../../../shared/types';
import { api } from '../../../shared/api/client';

interface SizeGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  category?: string;
  sizeChartId?: Product['sizeChartId'];
  sizeGuideTip?: string;
}

const SIZE_TABLE = [
  { size: 'XS (34)', bust: '80 - 84', waist: '60 - 64', hips: '86 - 90', height: '155 - 162' },
  { size: 'S (36)', bust: '84 - 88', waist: '64 - 68', hips: '90 - 94', height: '158 - 165' },
  { size: 'M (38)', bust: '88 - 92', waist: '68 - 72', hips: '94 - 98', height: '162 - 170' },
  { size: 'L (40)', bust: '92 - 96', waist: '72 - 76', hips: '98 - 102', height: '165 - 175' },
  { size: 'XL (42)', bust: '96 - 100', waist: '76 - 80', hips: '102 - 106', height: '168 - 178' },
];

export const SizeGuideModal: React.FC<SizeGuideModalProps> = ({
  isOpen,
  onClose,
  sizeChartId,
  sizeGuideTip,
}) => {
  const [chartRows, setChartRows] = useState<any[]>(SIZE_TABLE);
  const [chartTitle, setChartTitle] = useState<string>('Hướng Dẫn Đo & Chọn Size May Đo');
  const [chartUnit, setChartUnit] = useState<string>('cm');

  useEffect(() => {
    if (!isOpen || !sizeChartId) {
      setChartRows(SIZE_TABLE);
      return;
    }
    if (typeof sizeChartId === 'object' && Array.isArray(sizeChartId.rows) && sizeChartId.rows.length > 0) {
      setChartRows(sizeChartId.rows);
      if (sizeChartId.name) setChartTitle(sizeChartId.name);
      if (sizeChartId.unit) setChartUnit(sizeChartId.unit);
      return;
    }
    if (typeof sizeChartId === 'string') {
      let active = true;
      api
        .get(`/size-charts/${encodeURIComponent(sizeChartId)}`)
        .then((res: any) => {
          const data = res?.data ?? res;
          if (active && data && Array.isArray(data.rows) && data.rows.length > 0) {
            setChartRows(data.rows);
            if (data.name) setChartTitle(data.name);
            if (data.unit) setChartUnit(data.unit);
          }
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }
  }, [isOpen, sizeChartId]);

  return (
    <AtelierModal
      id="product-size-guide"
      isOpen={isOpen}
      onClose={onClose}
      title={chartTitle}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-6">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[var(--bg-alt)] border-b border-[var(--border)] text-[var(--text-muted)] uppercase tracking-wider font-mono">
              <tr>
                <th className="py-3 px-3">Kích Cỡ</th>
                <th className="py-3 px-3">Vòng Ngực ({chartUnit})</th>
                <th className="py-3 px-3">Vòng Eo ({chartUnit})</th>
                <th className="py-3 px-3">Vòng Mông ({chartUnit})</th>
                <th className="py-3 px-3">Chiều Cao ({chartUnit})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] font-sans">
              {chartRows.map((row, idx) => (
                <tr key={row.size || idx} className="hover:bg-[var(--bg-alt)]/50 transition-colors">
                  <td className="py-3 px-3 font-mono av-num-tabular font-semibold text-[var(--text-primary)]">
                    {row.size}
                  </td>
                  <td className="py-3 px-3 av-num-tabular text-[var(--text-secondary)]">{row.bust || '—'}</td>
                  <td className="py-3 px-3 av-num-tabular text-[var(--text-secondary)]">{row.waist || '—'}</td>
                  <td className="py-3 px-3 av-num-tabular text-[var(--text-secondary)]">{row.hips || '—'}</td>
                  <td className="py-3 px-3 av-num-tabular text-[var(--text-secondary)]">{row.height || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="p-4 bg-[var(--bg-alt)] border border-[var(--border)] space-y-2 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Đặc Quyền May Đo Riêng Theo Số Đo Cơ Thể</span>
          </div>
          <p className="font-light leading-relaxed">
            {sizeGuideTip ||
              'Nếu số đo của quý khách nằm giữa hai cỡ, chúng tôi khuyến nghị chọn cỡ lớn hơn để thuận tiện cho thợ may điều chỉnh tại gia, hoặc đặt lịch hẹn cùng nghệ nhân Atelier để may đo độc bản.'}
          </p>
        </div>

        <div className="pt-1 text-center">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-8 py-3 bg-[var(--accent)] text-[var(--accent-contrast)] font-mono text-xs uppercase tracking-widest font-semibold hover:opacity-90 transition-opacity inline-flex items-center gap-2"
          >
            <Check className="w-4 h-4" />
            <span>Đã Hiểu Thông Số</span>
          </button>
        </div>
      </div>
    </AtelierModal>
  );
};
