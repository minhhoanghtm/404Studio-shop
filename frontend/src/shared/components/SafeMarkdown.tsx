import React from 'react';
import { Link } from 'react-router-dom';

const safeHref = (value: string): { type: 'external' | 'internal'; href: string } | null => {
  const trimmed = String(value || '').trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return { type: 'external', href: trimmed };
  }
  const hasControlOrBackslash = Array.from(trimmed).some(
    (ch) => ch === '\\' || ch.charCodeAt(0) < 32
  );
  if (/^\/(?!\/)/.test(trimmed) && !hasControlOrBackslash) {
    return { type: 'internal', href: trimmed };
  }
  return null;
};

function renderInline(value: string, keyPrefix = 'in'): React.ReactNode[] {
  const tokenRegex = /(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`|\[[^\]]+\]\([^)]*\))/g;
  const parts = value.split(tokenRegex);
  return parts.filter(Boolean).map((part, index) => {
    const k = `${keyPrefix}-${index}`;
    if (part.startsWith('***') && part.endsWith('***') && part.length > 6) {
      return (
        <strong key={k}>
          <em>{part.slice(3, -3)}</em>
        </strong>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={k}>{renderInline(part.slice(2, -2), `${k}-b`)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={k}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={k} className="rounded bg-[var(--bg)] px-1 py-0.5 font-mono text-[11px]">
          {part.slice(1, -1)}
        </code>
      );
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]*)\)$/);
    if (linkMatch) {
      const safe = safeHref(linkMatch[2]);
      if (safe?.type === 'external') {
        return (
          <a
            key={k}
            href={safe.href}
            target="_blank"
            rel="noreferrer"
            className="text-[var(--accent)] underline hover:opacity-80"
          >
            {linkMatch[1]}
          </a>
        );
      }
      if (safe?.type === 'internal') {
        return (
          <Link key={k} to={safe.href} className="text-[var(--accent)] underline hover:opacity-80">
            {linkMatch[1]}
          </Link>
        );
      }
      return <span key={k}>{linkMatch[1]}</span>;
    }
    return <React.Fragment key={k}>{part}</React.Fragment>;
  });
}

function parseTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  return /^\|?\s*:?-{3,}:?(?:\s*\|\s*:?-{3,}:?)+\s*\|?$/.test(line.trim()) ||
    /^\|?\s*:?-{3,}:?\s*\|?$/.test(line.trim());
}

function isTableRow(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length > 2;
}

/** Renders model Markdown as safe React nodes; never accepts or injects raw HTML. */
export const SafeMarkdown: React.FC<{ content: string; className?: string }> = ({
  content,
  className = '',
}) => {
  const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');
  const nodes: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // 1. Fenced code block
    if (line.startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      nodes.push(
        <pre
          key={`code-${i}`}
          className="overflow-x-auto rounded-lg bg-[var(--bg)] p-2 font-mono text-[11px]"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      i += 1;
      continue;
    }

    // 2. Markdown table
    if (isTableRow(line) && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = parseTableCells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && isTableRow(lines[i])) {
        rows.push(parseTableCells(lines[i]));
        i += 1;
      }
      nodes.push(
        <div key={`tbl-${i}`} className="overflow-x-auto rounded border border-[var(--border)]">
          <table className="w-full border-collapse text-left text-[11px]">
            <thead className="bg-[var(--bg)]">
              <tr>
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="border-b border-[var(--border)] px-2 py-1.5 font-semibold text-[var(--text)]"
                  >
                    {renderInline(h, `th-${i}-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="border-b border-[var(--border)] last:border-b-0">
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-2 py-1.5 align-top text-[var(--text)]">
                      {renderInline(row[cIdx] || '', `td-${i}-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // 3. Headings (# to ######)
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      const Tag = level === 1 ? 'h3' : level === 2 ? 'h4' : 'h5';
      nodes.push(
        <Tag
          key={`h-${i}`}
          className="font-display font-bold text-[var(--text)] text-[13px] leading-snug pt-0.5"
        >
          {renderInline(heading[2], `h-${i}`)}
        </Tag>
      );
      i += 1;
      continue;
    }

    // 4. Unordered list
    if (/^\s*[-*+]\s+(.+)$/.test(line)) {
      const items: string[] = [];
      const startIdx = i;
      while (i < lines.length) {
        const m = lines[i].match(/^\s*[-*+]\s+(.+)$/);
        if (!m) break;
        items.push(m[1]);
        i += 1;
      }
      nodes.push(
        <ul key={`ul-${startIdx}`} className="list-disc pl-4 space-y-1 my-0.5">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ul-${startIdx}-${idx}`)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // 5. Ordered list
    if (/^\s*\d+\.\s+(.+)$/.test(line)) {
      const items: string[] = [];
      const startIdx = i;
      while (i < lines.length) {
        const m = lines[i].match(/^\s*\d+\.\s+(.+)$/);
        if (!m) break;
        items.push(m[1]);
        i += 1;
      }
      nodes.push(
        <ol key={`ol-${startIdx}`} className="list-decimal pl-4 space-y-1 my-0.5">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ol-${startIdx}-${idx}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // 6. Blockquote
    if (line.startsWith('> ')) {
      nodes.push(
        <blockquote
          key={`q-${i}`}
          className="border-l-2 border-[var(--accent)] pl-2.5 text-[var(--text-muted)] italic"
        >
          {renderInline(line.slice(2), `q-${i}`)}
        </blockquote>
      );
      i += 1;
      continue;
    }

    // 7. Blank line
    if (!line.trim()) {
      nodes.push(<div key={`sp-${i}`} className="h-1" />);
      i += 1;
      continue;
    }

    // 8. Standalone pipe row without separator (keep AdminAI backward compat)
    if (isTableRow(line)) {
      const cells = parseTableCells(line);
      nodes.push(
        <div
          key={`t-${i}`}
          className="grid grid-flow-col auto-cols-fr gap-px overflow-x-auto rounded border border-[var(--border)] bg-[var(--border)]"
        >
          {cells.map((cell, cellIndex) => (
            <span key={cellIndex} className="bg-[var(--surface)] px-2 py-1">
              {renderInline(cell, `tr-${i}-${cellIndex}`)}
            </span>
          ))}
        </div>
      );
      i += 1;
      continue;
    }

    // 9. Paragraph
    nodes.push(
      <p key={`p-${i}`} className="m-0 leading-relaxed">
        {renderInline(line, `p-${i}`)}
      </p>
    );
    i += 1;
  }

  return <div className={`space-y-1.5 ${className}`.trim()}>{nodes}</div>;
};

export default SafeMarkdown;
