import React, { useState } from 'react';
import { Plus, Trash2, Ruler } from 'lucide-react';
import { CustomSizeChartData, CustomSizeChartRow } from '../../AdminProducts/types';

interface Props {
  value: CustomSizeChartData;
  onChange: (next: CustomSizeChartData) => void;
}

const EMPTY_ROW = (): CustomSizeChartRow => ({
  size: '',
  heightMin: null,
  heightMax: null,
  weightMin: null,
  weightMax: null,
  chest: '',
  waist: '',
  shoulder: '',
  length: '',
  extra: {},
});

export const CustomSizeChartEditor: React.FC<Props> = ({ value, onChange }) => {
  const [newColName, setNewColName] = useState('');
  const columns = value.columns || [];
  const rows = value.rows || [];

  const updateRow = (idx: number, patch: Partial<CustomSizeChartRow>) => {
    const nextRows = rows.map((r, i) => (i === idx ? { ...r, ...patch } : r));
    onChange({ ...value, rows: nextRows });
  };

  const updateExtra = (idx: number, col: string, val: string) => {
    const nextRows = rows.map((r, i) =>
      i === idx ? { ...r, extra: { ...(r.extra || {}), [col]: val } } : r
    );
    onChange({ ...value, rows: nextRows });
  };

  const addRow = () => {
    onChange({ ...value, rows: [...rows, EMPTY_ROW()] });
  };

  const removeRow = (idx: number) => {
    onChange({ ...value, rows: rows.filter((_, i) => i !== idx) });
  };

  const addColumn = () => {
    const col = newColName.trim();
    if (!col || columns.includes(col)) return;
    onChange({ ...value, columns: [...columns, col] });
    setNewColName('');
  };

  const removeColumn = (col: string) => {
    onChange({
      ...value,
      columns: columns.filter((c) => c !== col),
      rows: rows.map((r) => {
        const nextExtra = { ...(r.extra || {}) };
        delete nextExtra[col];
        return { ...r, extra: nextExtra };
      }),
    });
  };

  const parseNum = (v: string) => {
    if (!v.trim()) return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  return (
    <div className="space-y-4 p-4 rounded-sm bg-[var(--surface)] border border-[var(--border)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs">
          <Ruler className="w-4 h-4 text-[var(--accent)]" />
          <span className="font-semibold text-[var(--text)]">Bảng Size Cấu Trúc Riêng Cho Sản Phẩm (Phục vụ AI Size Consultant)</span>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <label className="text-[var(--text-muted)]">Đơn vị:</label>
          <select
            value={value.unit || 'cm'}
            onChange={(e) => onChange({ ...value, unit: e.target.value })}
            className="px-2 py-1 rounded bg-[var(--bg-card)] border border-[var(--border)] text-xs"
          >
            <option value="cm">cm</option>
            <option value="inch">inch</option>
          </select>
          <button
            type="button"
            onClick={addRow}
            className="px-2.5 py-1 rounded bg-[var(--accent)] text-[var(--accent-contrast)] font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Thêm dòng size
          </button>
        </div>
      </div>

      {/* Custom Columns Manager */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <input
          value={newColName}
          onChange={(e) => setNewColName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addColumn())}
          placeholder="Thêm cột đo tùy chỉnh (VD: Vòng mông, Dài tay, Ống quần...)"
          className="flex-1 min-w-[240px] px-3 py-1.5 rounded bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text)]"
        />
        <button
          type="button"
          onClick={addColumn}
          className="px-3 py-1.5 rounded border border-[var(--border)] hover:border-[var(--accent)] text-xs cursor-pointer"
        >
          + Thêm cột đo
        </button>
        {columns.map((col) => (
          <span key={col} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--bg-card)] border border-[var(--border)] font-mono text-[11px]">
            {col}
            <button type="button" onClick={() => removeColumn(col)} className="text-red-500 cursor-pointer">×</button>
          </span>
        ))}
      </div>

      {/* Table */}
      <div className="overflow-x-auto border border-[var(--border)] rounded">
        <table className="w-full text-xs text-left">
          <thead className="bg-[var(--bg-card)] border-b border-[var(--border)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
            <tr>
              <th className="p-2">Kích cỡ</th>
              <th className="p-2">Cao Min (cm)</th>
              <th className="p-2">Cao Max (cm)</th>
              <th className="p-2">Nặng Min (kg)</th>
              <th className="p-2">Nặng Max (kg)</th>
              <th className="p-2">Ngực</th>
              <th className="p-2">Eo</th>
              <th className="p-2">Vai</th>
              <th className="p-2">Dài</th>
              {columns.map((col) => (
                <th key={col} className="p-2">{col}</th>
              ))}
              <th className="p-2 text-right">Xóa</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={10 + columns.length} className="p-4 text-center text-[var(--text-muted)]">
                  Chưa có dòng thông số size riêng. Bấm <strong>Thêm dòng size</strong> để cấu hình theo từng loại trang phục/thương hiệu.
                </td>
              </tr>
            ) : (
              rows.map((row, idx) => (
                <tr key={idx}>
                  <td className="p-1.5"><input value={row.size} onChange={(e) => updateRow(idx, { size: e.target.value.toUpperCase() })} placeholder="S/M/L" className="w-16 px-2 py-1 rounded bg-[var(--bg-card)] border border-[var(--border)] font-mono" /></td>
                  <td className="p-1.5"><input type="number" value={row.heightMin ?? ''} onChange={(e) => updateRow(idx, { heightMin: parseNum(e.target.value) })} placeholder="155" className="w-16 px-2 py-1 rounded bg-[var(--bg-card)] border border-[var(--border)] font-mono" /></td>
                  <td className="p-1.5"><input type="number" value={row.heightMax ?? ''} onChange={(e) => updateRow(idx, { heightMax: parseNum(e.target.value) })} placeholder="165" className="w-16 px-2 py-1 rounded bg-[var(--bg-card)] border border-[var(--border)] font-mono" /></td>
                  <td className="p-1.5"><input type="number" value={row.weightMin ?? ''} onChange={(e) => updateRow(idx, { weightMin: parseNum(e.target.value) })} placeholder="45" className="w-16 px-2 py-1 rounded bg-[var(--bg-card)] border border-[var(--border)] font-mono" /></td>
                  <td className="p-1.5"><input type="number" value={row.weightMax ?? ''} onChange={(e) => updateRow(idx, { weightMax: parseNum(e.target.value) })} placeholder="55" className="w-16 px-2 py-1 rounded bg-[var(--bg-card)] border border-[var(--border)] font-mono" /></td>
                  <td className="p-1.5"><input value={row.chest || ''} onChange={(e) => updateRow(idx, { chest: e.target.value })} placeholder="84-88" className="w-16 px-2 py-1 rounded bg-[var(--bg-card)] border border-[var(--border)]" /></td>
                  <td className="p-1.5"><input value={row.waist || ''} onChange={(e) => updateRow(idx, { waist: e.target.value })} placeholder="64-68" className="w-16 px-2 py-1 rounded bg-[var(--bg-card)] border border-[var(--border)]" /></td>
                  <td className="p-1.5"><input value={row.shoulder || ''} onChange={(e) => updateRow(idx, { shoulder: e.target.value })} placeholder="38" className="w-16 px-2 py-1 rounded bg-[var(--bg-card)] border border-[var(--border)]" /></td>
                  <td className="p-1.5"><input value={row.length || ''} onChange={(e) => updateRow(idx, { length: e.target.value })} placeholder="68" className="w-16 px-2 py-1 rounded bg-[var(--bg-card)] border border-[var(--border)]" /></td>
                  {columns.map((col) => (
                    <td key={col} className="p-1.5">
                      <input
                        value={String(row.extra?.[col] ?? '')}
                        onChange={(e) => updateExtra(idx, col, e.target.value)}
                        className="w-20 px-2 py-1 rounded bg-[var(--bg-card)] border border-[var(--border)]"
                      />
                    </td>
                  ))}
                  <td className="p-1.5 text-right">
                    <button type="button" onClick={() => removeRow(idx)} className="p-1 text-red-500 hover:bg-red-500/10 rounded cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
