import React, { useEffect, useState } from 'react';
import { ShippingAddress } from '../../../shared/types';
import { shippingApi } from '../../../shared/api';
import { vi } from '../../../shared/locales/vi/common';

interface ShippingAddressFormProps {
  formData: ShippingAddress;
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
  onGhnLocationChange?: (loc: { districtId?: number; wardCode?: string }) => void;
}

export const ShippingAddressForm: React.FC<ShippingAddressFormProps> = ({
  formData,
  onChange,
  onGhnLocationChange,
}) => {
  const [provinces, setProvinces] = useState<any[]>([]);
  const [districts, setDistricts] = useState<any[]>([]);
  const [wards, setWards] = useState<any[]>([]);
  const [selectedProvinceId, setSelectedProvinceId] = useState<string>('');
  const [selectedDistrictId, setSelectedDistrictId] = useState<string>('');
  const [selectedWardCode, setSelectedWardCode] = useState<string>('');

  useEffect(() => {
    let active = true;
    shippingApi
      .getProvinces()
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        setProvinces(list);
      })
      .catch(() => {
        // GHN sandbox optional: manual address fields always remain available
      });
    return () => {
      active = false;
    };
  }, []);

  const synthesizeChange = (name: string, value: string) => {
    onChange({
      target: { name, value },
    } as React.ChangeEvent<HTMLInputElement>);
  };

  const handleProvinceSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const pid = e.target.value;
    setSelectedProvinceId(pid);
    setSelectedDistrictId('');
    setSelectedWardCode('');
    setDistricts([]);
    setWards([]);
    onGhnLocationChange?.({});

    const found = provinces.find((p) => String(p.ProvinceID) === pid);
    if (found?.ProvinceName) {
      synthesizeChange('city', found.ProvinceName);
    }
    if (pid) {
      shippingApi
        .getDistricts(Number(pid))
        .then((res) => {
          setDistricts(Array.isArray(res?.data) ? res.data : []);
        })
        .catch(() => {});
    }
  };

  const handleDistrictSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const did = e.target.value;
    setSelectedDistrictId(did);
    setSelectedWardCode('');
    setWards([]);
    onGhnLocationChange?.(did ? { districtId: Number(did) } : {});

    const found = districts.find((d) => String(d.DistrictID) === did);
    if (found?.DistrictName) {
      synthesizeChange('state', found.DistrictName);
    }
    if (did) {
      shippingApi
        .getWards(Number(did))
        .then((res) => {
          setWards(Array.isArray(res?.data) ? res.data : []);
        })
        .catch(() => {});
    }
  };

  const handleWardSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const wcode = e.target.value;
    setSelectedWardCode(wcode);
    const found = wards.find((w) => String(w.WardCode) === wcode);
    if (found?.WardName) {
      synthesizeChange('postalCode', found.WardName);
    }
    if (selectedDistrictId && wcode) {
      onGhnLocationChange?.({ districtId: Number(selectedDistrictId), wardCode: wcode });
    }
  };

  const inputCls =
    'w-full min-h-[46px] px-4 py-2.5 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] outline-none transition-colors text-sm';
  const labelCls =
    'block font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)] mb-1.5';

  return (
    <section
      id="sec-co-customer"
      aria-label="Thông tin giao hàng"
      className="p-6 sm:p-8 bg-[var(--bg-card)] border border-[var(--border)] space-y-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border)] pb-4">
        <div>
          <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)] block">
            01 · KHÁCH HÀNG &amp; ĐỊA CHỈ
          </span>
          <h2 className="font-sans text-xl sm:text-2xl font-semibold text-[var(--text-heading)] mt-1">
            {vi.checkout.step1}
          </h2>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
          Trường bắt buộc (*)
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="co-firstName" className={labelCls}>
            {vi.checkout.firstName} *
          </label>
          <input
            id="co-firstName"
            type="text"
            name="firstName"
            value={formData.firstName}
            onChange={onChange}
            required
            placeholder="Nguyễn"
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor="co-lastName" className={labelCls}>
            {vi.checkout.lastName} *
          </label>
          <input
            id="co-lastName"
            type="text"
            name="lastName"
            value={formData.lastName}
            onChange={onChange}
            required
            placeholder="Minh Anh"
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor="co-email" className={labelCls}>
            {vi.checkout.email} *
          </label>
          <input
            id="co-email"
            type="email"
            name="email"
            value={formData.email}
            onChange={onChange}
            required
            placeholder="patron@verite-atelier.com"
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor="co-phone" className={labelCls}>
            {vi.checkout.phone} *
          </label>
          <input
            id="co-phone"
            type="tel"
            name="phone"
            value={formData.phone}
            onChange={onChange}
            required
            placeholder="0901234567"
            className={inputCls}
          />
        </div>

        {/* GHN Directory Helper when available */}
        {provinces.length > 0 && (
          <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end p-3.5 bg-[var(--bg-alt)] border border-[var(--border)]">
            <div className="flex flex-col justify-end min-w-0">
              <label htmlFor="co-ghn-province" className={`${labelCls} truncate`}>
                Tỉnh / Thành (GHN)
              </label>
              <select
                id="co-ghn-province"
                value={selectedProvinceId}
                onChange={handleProvinceSelect}
                className={inputCls}
              >
                <option value="">-- Tỉnh / Thành phố --</option>
                {provinces.map((p) => (
                  <option key={p.ProvinceID} value={String(p.ProvinceID)}>
                    {p.ProvinceName}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col justify-end min-w-0">
              <label htmlFor="co-ghn-district" className={`${labelCls} truncate`}>
                Quận / Huyện (GHN)
              </label>
              <select
                id="co-ghn-district"
                value={selectedDistrictId}
                onChange={handleDistrictSelect}
                disabled={districts.length === 0}
                className={inputCls}
              >
                <option value="">-- Quận / Huyện --</option>
                {districts.map((d) => (
                  <option key={d.DistrictID} value={String(d.DistrictID)}>
                    {d.DistrictName}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col justify-end min-w-0">
              <label htmlFor="co-ghn-ward" className={`${labelCls} truncate`}>
                Phường / Xã (GHN)
              </label>
              <select
                id="co-ghn-ward"
                value={selectedWardCode}
                onChange={handleWardSelect}
                disabled={wards.length === 0}
                className={inputCls}
              >
                <option value="">-- Phường / Xã --</option>
                {wards.map((w) => (
                  <option key={w.WardCode} value={String(w.WardCode)}>
                    {w.WardName}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div>
          <label htmlFor="co-city" className={labelCls}>
            {vi.checkout.city} *
          </label>
          <input
            id="co-city"
            type="text"
            name="city"
            value={formData.city}
            onChange={onChange}
            required
            placeholder="TP. Hồ Chí Minh / Hà Nội"
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor="co-state" className={labelCls}>
            {vi.checkout.state} *
          </label>
          <input
            id="co-state"
            type="text"
            name="state"
            value={formData.state}
            onChange={onChange}
            placeholder="Quận 1 / Hoàn Kiếm"
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor="co-postal" className={labelCls}>
            {vi.checkout.postalCode} *
          </label>
          <input
            id="co-postal"
            type="text"
            name="postalCode"
            value={formData.postalCode}
            onChange={onChange}
            required
            placeholder="Phường Bến Nghé / 700000"
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor="co-country" className={labelCls}>
            Quốc gia
          </label>
          <input
            id="co-country"
            type="text"
            name="country"
            value={formData.country}
            onChange={onChange}
            className={inputCls}
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="co-addr1" className={labelCls}>
            {vi.checkout.address} *
          </label>
          <input
            id="co-addr1"
            type="text"
            name="addressLine1"
            value={formData.addressLine1}
            onChange={onChange}
            required
            placeholder="Số nhà, tên đường, khu đô thị..."
            className={inputCls}
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="co-addr2" className={labelCls}>
            {vi.checkout.apartment}
          </label>
          <input
            id="co-addr2"
            type="text"
            name="addressLine2"
            value={formData.addressLine2 || ''}
            onChange={onChange}
            placeholder="Căn hộ, tầng, ghi chú bàn giao (tùy chọn)..."
            className={inputCls}
          />
        </div>
      </div>
    </section>
  );
};
