import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SafeMarkdown from '../shared/components/SafeMarkdown';

describe('Customer AI SafeMarkdown Renderer', () => {
  it('renders bold, italic, headings, lists, tables, paragraphs, and safe links without raw markdown tokens', () => {
    const markdown = [
      '# Gợi ý trang phục tiệc cưới',
      '',
      'Với dịp *tiệc cưới*, **Áo Sơ Mi Oxford Basic** mang phong cách *thanh lịch*.',
      '',
      '- Chất liệu thoáng nhẹ',
      '- Dễ phối cùng quần tây',
      '',
      '1. Kiểm tra size M',
      '2. Xác nhận giỏ hàng',
      '',
      '| Mẫu | Giá |',
      '| --- | --- |',
      '| Oxford | 469.000đ |',
      '',
      'Xem thêm tại [trang sản phẩm](/products/ao-so-mi-oxford-basic) hoặc [hướng dẫn](https://atelier.example.com/guide).',
    ].join('\n');

    const { container } = render(
      <MemoryRouter>
        <SafeMarkdown content={markdown} />
      </MemoryRouter>
    );

    expect(screen.getByText('Gợi ý trang phục tiệc cưới').tagName).toBe('H3');
    expect(container.querySelector('em')?.textContent).toBe('tiệc cưới');
    expect(container.querySelector('strong')?.textContent).toBe('Áo Sơ Mi Oxford Basic');
    expect(container.querySelectorAll('ul li')).toHaveLength(2);
    expect(container.querySelectorAll('ol li')).toHaveLength(2);
    expect(container.querySelector('table')).not.toBeNull();
    expect(screen.getByText('Oxford')).toBeTruthy();
    expect(screen.getByText('469.000đ')).toBeTruthy();

    const internalLink = screen.getByRole('link', { name: 'trang sản phẩm' });
    expect(internalLink.getAttribute('href')).toBe('/products/ao-so-mi-oxford-basic');
    const externalLink = screen.getByRole('link', { name: 'hướng dẫn' });
    expect(externalLink.getAttribute('href')).toBe('https://atelier.example.com/guide');

    expect(container.textContent).not.toContain('*tiệc cưới*');
    expect(container.textContent).not.toContain('**Áo Sơ Mi Oxford Basic**');
  });

  it('neutralizes unsafe javascript/data links and raw HTML', () => {
    const unsafe = 'Nhấn [vào đây](javascript:alert(1)) hoặc <script>alert(1)</script>';
    const { container } = render(
      <MemoryRouter>
        <SafeMarkdown content={unsafe} />
      </MemoryRouter>
    );

    expect(container.querySelector('a')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText('vào đây')).toBeTruthy();
  });

  it('keeps *italic* inside mixed Vietnamese prose cleanly rendered as <em>', () => {
    const { container } = render(
      <MemoryRouter>
        <SafeMarkdown content={'Gợi ý *tối giản* cho buổi **tiệc cưới**:\n### Danh sách\n- Áo *linen* thoáng nhẹ'} />
      </MemoryRouter>
    );
    expect(container.querySelectorAll('em').length).toBe(2);
    expect(container.querySelector('h5')?.textContent).toBe('Danh sách');
    expect(container.textContent).not.toContain('*');
    expect(container.textContent).not.toContain('###');
  });
});
