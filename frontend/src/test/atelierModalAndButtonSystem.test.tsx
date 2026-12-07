import '@testing-library/jest-dom';
import { describe, it, expect, vi } from 'vitest';
import React, { useState } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  AtelierButton,
  AtelierIconButton,
  AtelierModal,
  ConfirmDialog,
  AtelierDrawer,
  AtelierTabs,
  AtelierPopover,
  AtelierInput,
  AtelierPasswordInput,
  AtelierSelect,
  AtelierTextarea,
  AtelierCheckbox,
  AtelierSwitch,
  AtelierRadioGroup,
} from '../shared/components/AtelierPrimitives';
import { ModalProvider } from '../shared/context/ModalContext';
import { Trash2, X } from 'lucide-react';

describe('Atelier Light Sage Luxury Modal, Button & Form System', () => {
  it('renders AtelierModal with role="dialog", aria-modal, aria-labelledby, focus trap, Escape, and backdrop close', async () => {
    const TestHarness: React.FC<{ preventClose?: boolean }> = ({ preventClose = false }) => {
      const [open, setOpen] = useState(false);
      return (
        <ModalProvider>
          <button type="button" onClick={() => setOpen(true)}>
            Mở Modal
          </button>
          <AtelierModal
            id="test-modal"
            isOpen={open}
            onClose={() => setOpen(false)}
            size="md"
            title="Cài Đặt Bảo Mật"
            subtitle="Quản lý thông tin"
            preventClose={preventClose}
            footer={
              <div>
                <AtelierButton variant="outline" onClick={() => setOpen(false)}>
                  Hủy
                </AtelierButton>
                <AtelierButton variant="primary">Lưu</AtelierButton>
              </div>
            }
          >
            <AtelierInput label="Họ tên" placeholder="Nhập tên" />
          </AtelierModal>
        </ModalProvider>
      );
    };

    render(<TestHarness />);
    const trigger = screen.getByRole('button', { name: 'Mở Modal' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    const labelledBy = dialog.getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    expect(document.getElementById(labelledBy!)).toHaveTextContent('Cài Đặt Bảo Mật');

    // Focus trap cycles Tab inside modal
    const closeBtn = screen.getByRole('button', { name: 'Đóng cửa sổ' });
    const saveBtn = screen.getByRole('button', { name: 'Lưu' });
    saveBtn.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(closeBtn);

    closeBtn.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(saveBtn);

    // Escape closes modal and restores focus to trigger
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(document.activeElement).toBe(trigger);
    });
  });

  it('prevents closing on Escape and backdrop click when preventClose=true', () => {
    const onClose = vi.fn();
    render(
      <ModalProvider>
        <AtelierModal
          id="busy-modal"
          isOpen={true}
          onClose={onClose}
          title="Đang Xử Lý"
          preventClose={true}
        >
          <div>Processing...</div>
        </AtelierModal>
      </ModalProvider>
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();

    const backdrop = document.querySelector('.av-modal-backdrop') as HTMLElement;
    fireEvent.click(backdrop);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows unsaved-changes confirmation guard before discarding edits', () => {
    const onClose = vi.fn();
    render(
      <ModalProvider>
        <AtelierModal
          id="unsaved-modal"
          isOpen={true}
          onClose={onClose}
          title="Chỉnh Sửa"
          hasUnsavedChanges={true}
        >
          <div>Form body</div>
        </AtelierModal>
      </ModalProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Đóng cửa sổ' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/thay đổi chưa được lưu/i);

    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục sửa/i }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: /Bỏ thay đổi & Đóng/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders ConfirmDialog with role="alertdialog", destructive button, and loading guard', () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    const { rerender } = render(
      <ModalProvider>
        <ConfirmDialog
          isOpen={true}
          onClose={onClose}
          onConfirm={onConfirm}
          title="Xóa Sản Phẩm"
          description="Hành động này không thể hoàn tác."
          confirmText="Xóa Vĩnh Viễn"
          variant="danger"
          isLoading={false}
        />
      </ModalProvider>
    );

    const alertDialog = screen.getByRole('alertdialog');
    expect(alertDialog).toHaveAttribute('aria-modal', 'true');
    const confirmBtn = screen.getByRole('button', { name: 'Xóa Vĩnh Viễn' });
    expect(confirmBtn.className).toContain('--btn-destructive-bg');
    fireEvent.click(confirmBtn);
    expect(onConfirm).toHaveBeenCalledTimes(1);

    rerender(
      <ModalProvider>
        <ConfirmDialog
          isOpen={true}
          onClose={onClose}
          onConfirm={onConfirm}
          title="Xóa Sản Phẩm"
          description="Hành động này không thể hoàn tác."
          confirmText="Xóa Vĩnh Viễn"
          variant="danger"
          isLoading={true}
        />
      </ModalProvider>
    );

    const loadingBtn = screen.getByRole('button', { name: 'Đang xử lý...' });
    expect(loadingBtn).toBeDisabled();
    expect(loadingBtn).toHaveAttribute('aria-busy', 'true');
  });

  it('renders AtelierButton variants, loading/success states, and AtelierIconButton', () => {
    const { rerender } = render(
      <>
        <AtelierButton variant="primary">Primary</AtelierButton>
        <AtelierButton variant="secondary">Secondary</AtelierButton>
        <AtelierButton variant="outline">Outline</AtelierButton>
        <AtelierButton variant="ghost">Ghost</AtelierButton>
        <AtelierButton variant="destructive">Delete</AtelierButton>
        <AtelierIconButton aria-label="Xóa mục">
          <Trash2 className="w-4 h-4" />
        </AtelierIconButton>
      </>
    );

    expect(screen.getByRole('button', { name: 'Primary' }).className).toContain('--btn-primary-bg');
    expect(screen.getByRole('button', { name: 'Secondary' }).className).toContain('--btn-secondary-bg');
    expect(screen.getByRole('button', { name: 'Outline' }).className).toContain('--btn-outline-border');
    expect(screen.getByRole('button', { name: 'Ghost' }).className).toContain('--btn-ghost-text');
    expect(screen.getByRole('button', { name: 'Delete' }).className).toContain('--btn-destructive-bg');
    expect(screen.getByRole('button', { name: 'Xóa mục' }).className).toContain('min-w-[40px]');

    rerender(
      <AtelierButton variant="primary" success successText="Đã lưu thành công">
        Lưu
      </AtelierButton>
    );
    expect(screen.getByRole('button', { name: 'Đã lưu thành công' })).toBeInTheDocument();
  });

  it('renders standardized Form controls with validation errors without clearing user input', () => {
    const FormHarness: React.FC = () => {
      const [name, setName] = useState('Atelier');
      const [pw, setPw] = useState('secret123');
      const [country, setCountry] = useState('VN');
      const [notes, setNotes] = useState('Ghi chú');
      const [agree, setAgree] = useState(false);
      const [enabled, setEnabled] = useState(true);
      const [channel, setChannel] = useState('email');

      return (
        <form>
          <AtelierInput
            label="Tên"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error="Tên tối thiểu 10 ký tự"
          />
          <AtelierPasswordInput
            label="Mật khẩu"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
          />
          <AtelierSelect
            label="Quốc gia"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            options={[{ value: 'VN', label: 'Việt Nam' }]}
          />
          <AtelierTextarea
            label="Ghi chú"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={100}
            showCount
          />
          <AtelierCheckbox
            label="Đồng ý điều khoản"
            checked={agree}
            onChange={(e) => setAgree(e.target.checked)}
          />
          <AtelierSwitch
            label="Kích hoạt"
            checked={enabled}
            onChange={setEnabled}
          />
          <AtelierRadioGroup
            name="channel"
            label="Kênh nhận mã"
            value={channel}
            onChange={setChannel}
            options={[
              { value: 'email', label: 'Email' },
              { value: 'sms', label: 'SMS' },
            ]}
          />
        </form>
      );
    };

    render(<FormHarness />);

    const nameInput = screen.getByLabelText('Tên') as HTMLInputElement;
    expect(nameInput.value).toBe('Atelier');
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Tên tối thiểu 10 ký tự');

    const pwInput = screen.getByLabelText('Mật khẩu') as HTMLInputElement;
    expect(pwInput.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Hiện mật khẩu' }));
    expect(pwInput.type).toBe('text');

    expect(screen.getByText('7/100')).toBeInTheDocument();

    const sw = screen.getByRole('switch', { name: 'Kích hoạt' });
    expect(sw).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(sw);
    expect(sw).toHaveAttribute('aria-checked', 'false');
  });

  it('supports AtelierTabs keyboard navigation, AtelierDrawer, and AtelierPopover dismiss', () => {
    const TabsAndOverlays: React.FC = () => {
      const [tab, setTab] = useState('t1');
      const [drawerOpen, setDrawerOpen] = useState(true);
      return (
        <ModalProvider>
          <AtelierTabs
            tabs={[
              { id: 't1', label: 'Tab 1' },
              { id: 't2', label: 'Tab 2' },
            ]}
            activeTab={tab}
            onChange={setTab}
          />
          <AtelierPopover
            trigger={({ triggerProps }) => (
              <button type="button" {...triggerProps}>
                Mở Popover
              </button>
            )}
          >
            <div>Nội dung Popover</div>
          </AtelierPopover>
          <AtelierDrawer
            id="test-drawer"
            isOpen={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            title="Bộ Lọc"
          >
            <div>Drawer Content</div>
          </AtelierDrawer>
        </ModalProvider>
      );
    };

    render(<TabsAndOverlays />);
    const tab1 = screen.getByRole('tab', { name: 'Tab 1' });
    expect(tab1).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(tab1, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Tab 2' })).toHaveAttribute('aria-selected', 'true');

    // Drawer open
    expect(screen.getByRole('dialog', { name: 'Bộ Lọc' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đóng Bộ Lọc' }));
    expect(screen.queryByRole('dialog', { name: 'Bộ Lọc' })).not.toBeInTheDocument();

    // Popover toggle & Escape
    fireEvent.click(screen.getByRole('button', { name: 'Mở Popover' }));
    expect(screen.getByText('Nội dung Popover')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByText('Nội dung Popover')).not.toBeInTheDocument();
  });
});
