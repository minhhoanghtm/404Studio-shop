import React, { useEffect, useState } from 'react';
import { AccountLayout } from './AccountLayout';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { useToastStore } from '@/shared/stores/useToastStore';
import { shippingApi } from '@/shared/api';
import { MapPin, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { ShippingAddress } from '@/shared/types';
import { AtelierButton, AtelierModal } from '@/shared/components/AtelierPrimitives';

export const AccountAddressesPage: React.FC = () => {
  const { user, addAddress, removeAddress, setDefaultAddress } = useAuthStore();
  const { addToast } = useToastStore();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [provinces, setProvinces] = useState<any[]>([]);
  const [districts, setDistricts] = useState<any[]>([]);
  const [wards, setWards] = useState<any[]>([]);
  const [selectedProvinceId, setSelectedProvinceId] = useState('');
  const [selectedDistrictId, setSelectedDistrictId] = useState('');
  const [selectedWardCode, setSelectedWardCode] = useState('');
  const [provincesFailed, setProvincesFailed] = useState(false);

  const createInitialFormData = (): ShippingAddress => ({
    name: 'Tư gia',
    firstName: user?.name.split(' ')[0] || 'Geneviève',
    lastName: user?.name.split(' ')[1] || 'Laurent',
    email: user?.email || 'patron@verite-atelier.com',
    phone: user?.phone || '+84 90 123 4567',
    addressLine1: '',
    addressLine2: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'Việt Nam',
    isDefault: false,
  });

  const [formData, setFormData] = useState<ShippingAddress>(createInitialFormData);

  useEffect(() => {
    if (!isModalOpen || provinces.length > 0) return;
    let active = true;
    shippingApi
      .getProvinces()
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        setProvinces(list);
        setProvincesFailed(list.length === 0);
      })
      .catch(() => {
        if (!active) return;
        setProvincesFailed(true);
      });
    return () => {
      active = false;
    };
  }, [isModalOpen, provinces.length]);

  const handleProvinceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const pid = e.target.value;
    setSelectedProvinceId(pid);
    setSelectedDistrictId('');
    setSelectedWardCode('');
    setDistricts([]);
    setWards([]);

    const found = provinces.find((p) => String(p.ProvinceID) === pid);
    setFormData((prev) => ({
      ...prev,
      city: found?.ProvinceName || '',
      state: '',
      postalCode: '',
      addressLine1: '',
    }));

    if (pid) {
      shippingApi
        .getDistricts(Number(pid))
        .then((res) => {
          setDistricts(Array.isArray(res?.data) ? res.data : []);
        })
        .catch(() => {});
    }
  };

  const handleDistrictChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const did = e.target.value;
    setSelectedDistrictId(did);
    setSelectedWardCode('');
    setWards([]);

    const found = districts.find((d) => String(d.DistrictID) === did);
    setFormData((prev) => ({
      ...prev,
      state: found?.DistrictName || '',
      postalCode: '',
      addressLine1: '',
    }));

    if (did) {
      shippingApi
        .getWards(Number(did))
        .then((res) => {
          setWards(Array.isArray(res?.data) ? res.data : []);
        })
        .catch(() => {});
    }
  };

  const handleWardChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const wcode = e.target.value;
    setSelectedWardCode(wcode);
    const found = wards.find((w) => String(w.WardCode) === wcode);
    setFormData((prev) => ({
      ...prev,
      postalCode: found?.WardName || '',
    }));
  };

  const isRegionSelected = Boolean(
    formData.city.trim() &&
      formData.state.trim() &&
      (wards.length === 0 || formData.postalCode.trim())
  );

  const resetModalState = () => {
    setSelectedProvinceId('');
    setSelectedDistrictId('');
    setSelectedWardCode('');
    setDistricts([]);
    setWards([]);
    setFormData(createInitialFormData());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.city.trim() || !formData.state.trim()) {
      addToast({
        type: 'error',
        title: 'Chưa chọn khu vực',
        message: 'Vui lòng chọn Tỉnh/Thành phố và Quận/Huyện trước khi nhập địa chỉ cụ thể.',
      });
      return;
    }
    if (wards.length > 0 && !formData.postalCode.trim()) {
      addToast({
        type: 'error',
        title: 'Chưa chọn Phường/Xã',
        message: 'Vui lòng chọn Phường/Xã trước khi lưu địa chỉ.',
      });
      return;
    }
    if (!formData.addressLine1.trim()) {
      addToast({
        type: 'error',
        title: 'Chưa đủ thông tin',
        message: 'Vui lòng nhập địa chỉ đường / số nhà cụ thể.',
      });
      return;
    }

    const ok = await addAddress({
      ...formData,
      postalCode: formData.postalCode.trim() || '700000',
    });
    if (!ok) {
      addToast({
        type: 'error',
        title: 'Không thể lưu địa chỉ',
        message: 'Vui lòng kiểm tra lại số điện thoại (9-11 chữ số) và thông tin địa chỉ.',
      });
      return;
    }
    setIsModalOpen(false);
    resetModalState();
    addToast({
      type: 'success',
      title: 'Đã thêm địa chỉ',
      message: 'Địa chỉ mới nhất đã được lưu và đặt làm địa chỉ mặc định.',
    });
  };

  return (
    <AccountLayout>
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[var(--border)] pb-6 gap-4">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-ultra text-[var(--accent)]">
              SỔ ĐỊA CHỈ CONCIERGE
            </span>
            <h1 className="font-display text-2xl sm:text-3xl text-[var(--text)] tracking-wide">
              Sổ Địa Chỉ Giao Hàng
            </h1>
            <p className="text-xs text-[var(--text-muted)] font-sans mt-0.5">
              Quản lý các địa chỉ nhận kiện hàng găng tay trắng tại tư gia hoặc văn phòng đại diện.
            </p>
          </div>

          <button
            onClick={() => setIsModalOpen(true)}
            className="px-5 py-2.5 bg-[var(--accent)] hover:bg-[var(--color-accent-hover)] text-[var(--accent-contrast)] font-semibold text-xs uppercase tracking-widest rounded-lg transition-colors flex items-center gap-2 self-start sm:self-auto shadow-md"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm địa chỉ mới</span>
          </button>
        </div>

        {/* Address Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {user?.addresses.map((addr, index) => (
            <div
              key={index}
              className={`p-6 rounded-xl border relative transition-colors shadow-sm ${
                addr.isDefault
                  ? 'bg-[var(--surface)] border-[var(--accent)] ring-1 ring-[var(--accent)]/30'
                  : 'bg-[var(--surface)] border-[var(--border)] hover:border-[var(--accent)]/40'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="font-display text-base text-[var(--text)] flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[var(--accent)]" /> {addr.name || `Địa chỉ #${index + 1}`}
                </span>
                {addr.isDefault && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] text-[10px] font-mono uppercase tracking-wider font-semibold">
                    Mặc định
                  </span>
                )}
              </div>

              <div className="text-xs font-sans text-[var(--text-muted)] space-y-1 mb-6">
                <p className="text-[var(--text)] font-medium">{addr.firstName} {addr.lastName}</p>
                <p className="text-[var(--text)]">{addr.addressLine1}</p>
                {addr.addressLine2 && <p>{addr.addressLine2}</p>}
                <p>
                  {addr.city}, {addr.state} {addr.postalCode}
                </p>
                <p>{addr.country}</p>
                <p className="font-mono text-[var(--text-muted)] pt-1">{addr.phone}</p>
              </div>

              <div className="flex items-center justify-between border-t border-[var(--border)] pt-4 text-xs font-sans">
                {!addr.isDefault ? (
                  <button
                    onClick={() => setDefaultAddress(index)}
                    className="text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors underline"
                  >
                    Đặt làm mặc định
                  </button>
                ) : (
                  <span className="text-[var(--accent)] flex items-center gap-1 text-[11px] font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Địa chỉ chính thức
                  </span>
                )}

                <button
                  onClick={() => removeAddress(index)}
                  className="text-[var(--text-muted)] hover:text-red-500 p-1 transition-colors"
                  aria-label="Xóa địa chỉ"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Modal for adding address */}
        <AtelierModal
          id="account-address-modal"
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          size="md"
          mobileVariant="sheet"
          title="Thêm Địa Chỉ Giao Hàng"
          subtitle="Lưu địa chỉ nhận hàng để rút ngắn thao tác thanh toán"
          hasUnsavedChanges={Boolean(
            formData.addressLine1.trim() || formData.city.trim() || formData.postalCode.trim()
          )}
          footer={
            <div className="flex justify-end gap-2.5">
              <AtelierButton
                variant="outline"
                size="md"
                onClick={() => setIsModalOpen(false)}
              >
                Hủy bỏ
              </AtelierButton>
              <AtelierButton
                type="submit"
                form="account-address-form"
                variant="primary"
                size="md"
              >
                Lưu địa chỉ
              </AtelierButton>
            </div>
          }
        >
          <form id="account-address-form" onSubmit={handleSubmit} className="space-y-4 text-xs font-sans">
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Tên nhãn địa chỉ *</label>
                  <input
                    type="text"
                    value={formData.name || ''}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                    placeholder="VD: Tư gia, Văn phòng, Biệt thự..."
                    className="w-full px-4 py-2.5 bg-[var(--bg-alt)] border border-[var(--border)] rounded-lg text-[var(--text)] outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Tên người nhận *</label>
                    <input
                      type="text"
                      value={formData.firstName}
                      onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                      required
                      className="w-full px-4 py-2.5 bg-[var(--bg-alt)] border border-[var(--border)] rounded-lg text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Họ người nhận *</label>
                    <input
                      type="text"
                      value={formData.lastName}
                      onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                      required
                      className="w-full px-4 py-2.5 bg-[var(--bg-alt)] border border-[var(--border)] rounded-lg text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Số điện thoại *</label>
                    <input
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      required
                      placeholder="+84 90 123 4567"
                      className="w-full px-4 py-2.5 bg-[var(--bg-alt)] border border-[var(--border)] rounded-lg text-[var(--text)] outline-none focus:border-[var(--accent)] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1">Quốc gia</label>
                    <select
                      value={formData.country}
                      onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                      className="w-full px-4 py-2.5 bg-[var(--bg-alt)] border border-[var(--border)] rounded-xl text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    >
                      <option value="Việt Nam">Việt Nam</option>
                      <option value="France">Pháp</option>
                      <option value="Japan">Nhật Bản</option>
                      <option value="United States">Hoa Kỳ</option>
                    </select>
                  </div>
                </div>

                {/* Step 1: Select City/Province -> District -> Ward */}
                {!provincesFailed ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[var(--text-muted)] mb-1">Tỉnh / Thành phố *</label>
                      <select
                        value={selectedProvinceId}
                        onChange={handleProvinceChange}
                        required
                        className="w-full px-3 py-2.5 bg-[var(--bg-alt)] border border-[var(--border)] rounded-lg text-[var(--text)] outline-none focus:border-[var(--accent)]"
                      >
                        <option value="">-- Chọn Tỉnh/TP --</option>
                        {provinces.map((p) => (
                          <option key={p.ProvinceID} value={String(p.ProvinceID)}>
                            {p.ProvinceName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[var(--text-muted)] mb-1">Quận / Huyện *</label>
                      <select
                        value={selectedDistrictId}
                        onChange={handleDistrictChange}
                        required
                        disabled={!selectedProvinceId || districts.length === 0}
                        className="w-full px-3 py-2.5 bg-[var(--bg-alt)] border border-[var(--border)] rounded-lg text-[var(--text)] outline-none focus:border-[var(--accent)] disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <option value="">-- Chọn Quận/Huyện --</option>
                        {districts.map((d) => (
                          <option key={d.DistrictID} value={String(d.DistrictID)}>
                            {d.DistrictName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[var(--text-muted)] mb-1">Phường / Xã *</label>
                      <select
                        value={selectedWardCode}
                        onChange={handleWardChange}
                        required={wards.length > 0}
                        disabled={!selectedDistrictId || wards.length === 0}
                        className="w-full px-3 py-2.5 bg-[var(--bg-alt)] border border-[var(--border)] rounded-lg text-[var(--text)] outline-none focus:border-[var(--accent)] disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <option value="">-- Chọn Phường/Xã --</option>
                        {wards.map((w) => (
                          <option key={w.WardCode} value={String(w.WardCode)}>
                            {w.WardName}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[var(--text-muted)] mb-1">Tỉnh / Thành phố *</label>
                      <input
                        type="text"
                        value={formData.city}
                        onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                        required
                        placeholder="TP. Hồ Chí Minh"
                        className="w-full px-4 py-2.5 bg-[var(--bg-alt)] border border-[var(--border)] rounded-lg text-[var(--text)] outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[var(--text-muted)] mb-1">Quận / Huyện *</label>
                      <input
                        type="text"
                        value={formData.state}
                        onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                        required
                        placeholder="Quận 1"
                        className="w-full px-4 py-2.5 bg-[var(--bg-alt)] border border-[var(--border)] rounded-lg text-[var(--text)] outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                  </div>
                )}

                {/* Step 2: Specific street/house address (enabled after selecting city & district) */}
                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Địa chỉ đường / số nhà *</label>
                  <input
                    type="text"
                    value={formData.addressLine1}
                    onChange={(e) => setFormData({ ...formData, addressLine1: e.target.value })}
                    required
                    disabled={!isRegionSelected}
                    placeholder={
                      isRegionSelected
                        ? 'Số nhà, tên đường...'
                        : 'Vui lòng chọn Tỉnh/Thành phố, Quận/Huyện và Phường/Xã trước...'
                    }
                    className="w-full px-4 py-2.5 bg-[var(--bg-alt)] border border-[var(--border)] rounded-lg text-[var(--text)] outline-none focus:border-[var(--accent)] disabled:opacity-55 disabled:cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="block text-[var(--text-muted)] mb-1">Căn hộ / Tòa nhà (Tùy chọn)</label>
                  <input
                    type="text"
                    value={formData.addressLine2 || ''}
                    onChange={(e) => setFormData({ ...formData, addressLine2: e.target.value })}
                    disabled={!isRegionSelected}
                    placeholder="Phòng, số tầng..."
                    className="w-full px-4 py-2.5 bg-[var(--bg-alt)] border border-[var(--border)] rounded-lg text-[var(--text)] outline-none focus:border-[var(--accent)] disabled:opacity-55 disabled:cursor-not-allowed"
                  />
                </div>
          </form>
        </AtelierModal>
      </div>
    </AccountLayout>
  );
};
