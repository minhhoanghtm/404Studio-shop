import { useEffect, useId, useState } from 'react';

interface Option {
  value: string;
  label: string;
}

const searchKey = (value: string) => value.toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();

export function SearchableProductSelect({ id, value, options, onChange, disabled }: {
  id: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const listId = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const selected = options.find((option) => option.value === value);
  const matches = options.filter((option) => searchKey(option.label).includes(searchKey(query)));
  const activeId = open && matches[active] ? `${listId}-${active}` : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeId]);

  const close = () => {
    setOpen(false);
    setQuery('');
    setActive(-1);
  };
  const select = (option: Option) => {
    onChange(option.value);
    close();
  };

  return (
    <div className="relative">
      <input
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={activeId}
        className="w-full rounded-sm border border-white/10 bg-noir-950 px-3 py-2.5 text-xs text-white focus:border-champagne focus:outline-none disabled:opacity-50"
        placeholder={open ? selected?.label || 'Nhập để tìm…' : 'Chọn hoặc tìm kiếm…'}
        autoComplete="off"
        value={open ? query : selected?.label ?? ''}
        disabled={disabled}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={close}
        onChange={(event) => { setQuery(event.target.value); setActive(0); setOpen(true); }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
            const next = event.key === 'ArrowDown' ? active + 1 : active < 0 ? matches.length - 1 : active - 1;
            setActive(matches.length ? Math.max(0, Math.min(matches.length - 1, next)) : -1);
          } else if (event.key === 'Escape' && open) {
            event.preventDefault();
            close();
          } else if (event.key === 'Enter' && open) {
            event.preventDefault();
            const option = matches[active] ?? (matches.length === 1 ? matches[0] : undefined);
            if (option) select(option);
          }
        }}
      />
      {open && (
        <div className="absolute z-20 mt-1 w-full rounded-sm border border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-primary)] shadow-md">
          <ul id={listId} role="listbox" aria-labelledby={`${id}-label`} className="max-h-56 overflow-auto">
            {matches.map((option, index) => (
              <li key={option.value} id={`${listId}-${index}`} role="option" aria-selected={option.value === value}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => select(option)}
                className={`cursor-pointer px-3 py-2 text-xs hover:bg-[var(--bg-alt)] ${active === index ? 'bg-[var(--bg-alt)]' : ''}`}>
                {option.label}
              </li>
            ))}
          </ul>
          {!matches.length && <p role="status" className="px-3 py-2 text-xs">Không tìm thấy kết quả.</p>}
        </div>
      )}
    </div>
  );
}
