import React from 'react';

export type ChartKind = 'line' | 'bar' | 'pie' | 'area' | 'table';

interface Props {
  type: ChartKind;
  title?: string;
  rows: Array<Record<string, any>>;
}

const PALETTE = ['#536B5B', '#34483B', '#A8BFA9', '#6B8F78', '#4A6FA5', '#8A7968', '#9A6414', '#5C6F84'];

function detectColumns(rows: Array<Record<string, any>>) {
  if (!rows.length) return { labelKey: '', valueKey: '', allKeys: [] as string[] };
  const allKeys = Object.keys(rows[0]).filter((k) => k !== '_id' || Object.keys(rows[0]).length === 1);
  const labelKey =
    allKeys.find((k) => ['label', 'name', 'period', '_id'].includes(k)) ||
    allKeys.find((k) => typeof rows[0][k] === 'string') ||
    allKeys[0];
  const valueKey =
    allKeys.find((k) => ['revenue', 'totalSpent', 'stock', 'orders', 'unitsSold', 'cancelRatePercent', 'aov', 'count'].includes(k)) ||
    allKeys.find((k) => typeof rows[0][k] === 'number' && k !== labelKey) ||
    allKeys[1] ||
    allKeys[0];
  return { labelKey, valueKey, allKeys };
}

const COLUMN_LABELS: Record<string, string> = {
  label: 'Nhãn',
  name: 'Tên',
  period: 'Kỳ thống kê',
  _id: 'Mã định danh',
  revenue: 'Doanh thu',
  totalSpent: 'Tổng chi tiêu',
  stock: 'Tồn kho',
  orders: 'Đơn hàng',
  unitsSold: 'Số lượng bán',
  cancelRatePercent: 'Tỷ lệ hủy (%)',
  aov: 'Giá trị đơn TB',
  count: 'Số lượng',
};

function formatVal(val: any): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'number') {
    if (Math.abs(val) >= 1000) return val.toLocaleString('vi-VN');
    return String(val);
  }
  return String(val);
}

export const IntelligenceCharts: React.FC<Props> = ({ type, title, rows }) => {
  if (!rows || rows.length === 0) {
    return (
      <div className="p-6 text-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border)] rounded-lg">
        Không có dữ liệu để vẽ biểu đồ.
      </div>
    );
  }

  const { labelKey, valueKey, allKeys } = detectColumns(rows);
  const points = rows.slice(0, 20).map((r) => ({
    label: String(r[labelKey] ?? ''),
    value: Number(r[valueKey] ?? 0) || 0,
  }));
  const maxVal = Math.max(...points.map((p) => p.value), 1);

  if (type === 'table' || points.every((p) => p.value === 0)) {
    return (
      <div className="space-y-2">
        {title && <div className="text-xs font-mono uppercase tracking-wider text-[var(--text-muted)]">{title}</div>}
        <div className="overflow-x-auto border border-[var(--border)] rounded-lg">
          <table className="w-full text-xs text-left">
            <thead className="bg-[var(--surface)] border-b border-[var(--border)] text-[var(--text-muted)] font-mono uppercase text-[10px]">
              <tr>
                {allKeys.map((k) => (
                  <th key={k} className="px-3 py-2 whitespace-nowrap">{COLUMN_LABELS[k] || k}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {rows.slice(0, 30).map((r, idx) => (
                <tr key={idx} className="hover:bg-[var(--table-row-hover)]">
                  {allKeys.map((k) => (
                    <td key={k} className="px-3 py-2 text-[var(--text)] whitespace-nowrap">
                      {formatVal(r[k])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (type === 'pie') {
    const total = points.reduce((s, p) => s + Math.max(0, p.value), 0) || 1;
    let cumulative = 0;
    const slices = points.slice(0, 8).map((p, idx) => {
      const pct = Math.max(0, p.value) / total;
      const startAngle = cumulative * 2 * Math.PI;
      cumulative += pct;
      const endAngle = cumulative * 2 * Math.PI;
      const x1 = 90 + 75 * Math.cos(startAngle - Math.PI / 2);
      const y1 = 90 + 75 * Math.sin(startAngle - Math.PI / 2);
      const x2 = 90 + 75 * Math.cos(endAngle - Math.PI / 2);
      const y2 = 90 + 75 * Math.sin(endAngle - Math.PI / 2);
      const largeArc = pct > 0.5 ? 1 : 0;
      const d = `M 90 90 L ${x1} ${y1} A 75 75 0 ${largeArc} 1 ${x2} ${y2} Z`;
      return { ...p, pct: Math.round(pct * 1000) / 10, color: PALETTE[idx % PALETTE.length], d };
    });

    return (
      <div className="space-y-3">
        {title && <div className="text-xs font-mono uppercase tracking-wider text-[var(--text-muted)]">{title}</div>}
        <div className="flex flex-col sm:flex-row items-center gap-6 p-4 bg-[var(--surface)] border border-[var(--border)] rounded-lg">
          <svg viewBox="0 0 180 180" className="w-40 h-40 shrink-0">
            {slices.map((s, i) => (
              <path key={i} d={s.d} fill={s.color} stroke="var(--bg-card)" strokeWidth="1.5" />
            ))}
          </svg>
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs w-full">
            {slices.map((s, i) => (
              <div key={i} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[var(--bg-card)] border border-[var(--border)]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                  <span className="truncate text-[var(--text)]">{s.label}</span>
                </div>
                <span className="font-mono text-[11px] text-[var(--text-muted)] shrink-0">
                  {s.pct}% ({formatVal(s.value)})
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (type === 'line' || type === 'area') {
    const w = 640;
    const h = 220;
    const padX = 36;
    const padY = 24;
    const plotW = w - padX * 2;
    const plotH = h - padY * 2;
    const coords = points.map((p, idx) => {
      const x = padX + (points.length === 1 ? plotW / 2 : (idx / (points.length - 1)) * plotW);
      const y = padY + plotH - (p.value / maxVal) * plotH;
      return { ...p, x, y };
    });
    const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
    const areaPath =
      coords.length > 0
        ? `M ${coords[0].x} ${padY + plotH} L ${coords.map((c) => `${c.x} ${c.y}`).join(' L ')} L ${coords[coords.length - 1].x} ${padY + plotH} Z`
        : '';

    return (
      <div className="space-y-2">
        {title && <div className="text-xs font-mono uppercase tracking-wider text-[var(--text-muted)]">{title}</div>}
        <div className="p-3 bg-[var(--surface)] border border-[var(--border)] rounded-lg overflow-x-auto">
          <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[420px] h-52">
            {type === 'area' && <path d={areaPath} fill="var(--accent)" fillOpacity="0.16" />}
            <polyline fill="none" stroke="var(--accent)" strokeWidth="2.5" points={polyline} />
            {coords.map((c, i) => (
              <g key={i}>
                <circle cx={c.x} cy={c.y} r="3.5" fill="var(--accent)" />
                {(points.length <= 8 || i % Math.ceil(points.length / 6) === 0 || i === points.length - 1) && (
                  <text x={c.x} y={h - 6} textAnchor="middle" fontSize="9" fill="var(--text-muted)">
                    {c.label.slice(0, 12)}
                  </text>
                )}
              </g>
            ))}
          </svg>
        </div>
      </div>
    );
  }

  // Bar Chart
  return (
    <div className="space-y-2">
      {title && <div className="text-xs font-mono uppercase tracking-wider text-[var(--text-muted)]">{title}</div>}
      <div className="p-4 bg-[var(--surface)] border border-[var(--border)] rounded-lg space-y-2.5">
        {points.slice(0, 12).map((p, idx) => (
          <div key={idx} className="space-y-1">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="truncate text-[var(--text)]">{p.label}</span>
              <span className="font-mono text-[11px] text-[var(--text-muted)] shrink-0">{formatVal(p.value)}</span>
            </div>
            <div className="h-2.5 w-full bg-[var(--bg-card)] rounded-full overflow-hidden border border-[var(--border)]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.max(3, Math.round((p.value / maxVal) * 100))}%`,
                  backgroundColor: PALETTE[idx % PALETTE.length],
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
