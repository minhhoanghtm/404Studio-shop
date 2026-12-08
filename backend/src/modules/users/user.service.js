import userRepository from "./user.repository.js";
import { AppError } from "../../common/exceptions/AppError.js";
import { normalizeEmail } from "../../common/utils/normalizeEmail.js";
import bcrypt from "bcrypt";
import { Order } from "../orders/order.model.js";

const normalizePhoneDigits = (raw = "") => {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("84") && digits.length >= 11) {
    return `0${digits.slice(2)}`;
  }
  return digits;
};

const normalizeAddress = (address = {}) => {
  const firstName = String(address.firstName || "").trim();
  const lastName = String(address.lastName || "").trim();
  const fullName =
    String(address.fullName || `${firstName} ${lastName}`.trim() || "Khách hàng").trim();
  const city = String(address.city || address.provinceCode || "").trim();
  const state = String(address.state || address.districtCode || "").trim();
  const postalCode = String(address.postalCode || address.wardCode || "").trim();
  const addressLine1 = String(address.addressLine1 || address.addressDetail || address.detail || "").trim();

  return {
    name: String(address.name || "Tư gia").trim(),
    firstName,
    lastName,
    fullName,
    email: String(address.email || "").trim(),
    phone: normalizePhoneDigits(address.phone),
    provinceCode: city,
    districtCode: state,
    wardCode: postalCode,
    addressDetail: addressLine1,
    city,
    state,
    postalCode,
    addressLine1,
    addressLine2: String(address.addressLine2 || "").trim(),
    country: String(address.country || "Việt Nam").trim(),
    isDefault: Boolean(address.isDefault),
  };
};

const normalizeAddresses = (addresses) => {
  if (!addresses) {
    return [];
  }
  const addressList = Array.isArray(addresses) ? addresses : [addresses];
  return addressList.filter(Boolean).map(normalizeAddress);
};

class UserService {
  async getMe(userId) {
    const user = await userRepository.findByIdWithoutPassword(userId);
    if (!user) {
      throw new AppError("Người dùng không tồn tại", 404);
    }
    return user;
  }

  async getAllUsers() {
    const users = await userRepository.findAllWithoutPassword();
    
    try {
      const orderStats = await Order.aggregate([
        { $match: { status: "delivered" } },
        {
          $group: {
            _id: "$user_id",
            orderCount: { $sum: 1 },
            totalSpend: { $sum: "$total_price" }
          }
        }
      ]);

      const statsMap = new Map(
        orderStats.map((stat) => [stat._id.toString(), stat])
      );

      return users.map((user) => {
        const stats = statsMap.get(user._id.toString()) || { orderCount: 0, totalSpend: 0 };
        return {
          ...user,
          orderCount: stats.orderCount,
          totalSpend: stats.totalSpend,
        };
      });
    } catch (err) {
      console.error("Lỗi khi tổng hợp thống kê đơn hàng của người dùng:", err);
      return users.map((user) => ({
        ...user,
        orderCount: 0,
        totalSpend: 0,
      }));
    }
  }

  async createUser(userData) {
    const {
      email,
      passWord,
      fullName,
      sex,
      birthday,
      role,
      avatar_url,
      addresses,
    } = userData;

    if (!email || !passWord || !fullName) {
      throw new AppError("Thiếu thông tin bắt buộc", 400);
    }

    const normalizedEmail = normalizeEmail(email);
    const exists = await userRepository.findByEmail(normalizedEmail);
    if (exists) {
      throw new AppError("Email đã tồn tại", 409);
    }

    const hashedPass = await bcrypt.hash(passWord, 10);
    const createdUser = await userRepository.create({
      email: normalizedEmail,
      passWord: hashedPass,
      fullName,
      sex,
      birthday,
      role: role || "user",
      avatar_url,
      addresses: normalizeAddresses(addresses),
    });

    return await userRepository.findByIdWithoutPassword(createdUser._id);
  }

  async updateUser(id, updateData, actor = {}) {
    const {
      email,
      passWord,
      fullName,
      sex,
      birthday,
      role,
      avatar_url,
      status,
      addresses,
    } = updateData;

    const user = await userRepository.findById(id);
    if (!user) {
      throw new AppError("Không tìm thấy tài khoản", 404);
    }

    // Permission enforcement: Only admin has authority to lock/unlock accounts
    if (status !== undefined) {
      if (actor && actor.role && actor.role !== "admin") {
        throw new AppError("Chỉ Quản trị viên (Admin) mới có quyền khóa hoặc mở khóa tài khoản nhân viên và khách hàng.", 403);
      }
      if (actor?.userId && String(actor.userId) === String(user._id) && (status === "locked" || status === "blocked")) {
        throw new AppError("Bạn không thể tự khóa tài khoản của chính mình.", 400);
      }
      if (user.role === "admin" && (status === "locked" || status === "blocked")) {
        throw new AppError("Không thể khóa tài khoản Quản trị viên cấp cao.", 400);
      }
    }

    const previousRole = user.role;
    const previousStatus = user.status;

    if (user.role === "user") {
      // For standard customers, only allow locking/unlocking (updating status) and changing role
      if (status !== undefined) {
        user.status = status;
      }
      if (role !== undefined) {
        user.role = role;
      }
      if (status === undefined && role === undefined) {
        throw new AppError("Không được phép chỉnh sửa thông tin khách hàng", 403);
      }
    } else {
      // For administrators, allow normal updates
      if (status !== undefined) {
        user.status = status;
      }
      if (email) {
        const normalizedEmail = normalizeEmail(email);
        const emailExists = await userRepository.findByEmail(normalizedEmail);
        if (emailExists && emailExists._id.toString() !== id) {
          throw new AppError("Email đã tồn tại", 409);
        }
        user.email = normalizedEmail;
      }

      if (passWord) {
        user.passWord = await bcrypt.hash(passWord, 10);
      }

      user.fullName = fullName || user.fullName;
      user.sex = sex || user.sex;
      user.birthday = birthday || user.birthday;
      user.role = role || user.role;
      user.avatar_url = avatar_url || user.avatar_url;

      if (addresses) {
        user.addresses = normalizeAddresses(addresses);
      }
    }

    await user.save();

    // Invalidate user sessions if role changed or status was blocked/locked
    const roleChanged = role && role !== previousRole;
    const isNowLocked = user.status === "blocked" || user.status === "locked";
    const wasLocked = previousStatus === "blocked" || previousStatus === "locked";
    const statusBlocked = isNowLocked && !wasLocked;

    if (roleChanged || statusBlocked) {
      try {
        const { default: authService } = await import("../auth/auth.service.js");
        await authService.signOutAll(id);
      } catch (err) {
        console.error("Lỗi khi đăng xuất người dùng sau khi thay đổi quyền/khóa:", err);
      }
    }

    return await userRepository.findByIdWithoutPassword(id);
  }

  async deleteUser(id) {
    const currentUser = await userRepository.findById(id);
    if (!currentUser) {
      throw new AppError("Không tìm thấy tài khoản", 404);
    }

    if (currentUser.role === "user") {
      throw new AppError("Không được phép xóa tài khoản khách hàng", 403);
    }

    const deletedUser = await userRepository.findByIdAndDelete(id);
    const deletedObj = deletedUser.toObject();
    delete deletedObj.passWord;
    return deletedObj;
  }

  async updatePassword(userId, currentPassword, newPassword) {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new AppError("Người dùng không tồn tại", 404);
    }

    // Use our model method comparePassword
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      throw new AppError("Mật khẩu hiện tại không đúng", 400);
    }

    user.passWord = await bcrypt.hash(newPassword, 10);
    await user.save();
  }

  async updateProfile(userId, profileData) {
    const {
      fullName,
      email,
      phone,
      birthday,
      sex,
      avatar_url,
      address,
      addresses,
    } = profileData;

    const user = await userRepository.findById(userId);
    if (!user) {
      throw new AppError("Người dùng không tồn tại", 404);
    }

    user.fullName = fullName || user.fullName;
    user.email = email || user.email;
    if (phone !== undefined) {
      user.phone = phone ? String(phone).trim() : undefined;
    }
    user.birthday = birthday || user.birthday;
    user.sex = sex || user.sex;
    user.avatar_url = avatar_url || user.avatar_url;

    if (address || addresses) {
      const incoming = addresses
        ? Array.isArray(addresses)
          ? addresses
          : [addresses]
        : [address];

      const first = incoming[0] || {};
      user.addresses = [
        {
          fullName: first.fullName || "",
          phone: first.phone || "",
          provinceCode: first.provinceCode || first.city || "",
          districtCode: first.districtCode || first.district || "",
          wardCode: first.wardCode || first.ward || "",
          addressDetail: first.addressDetail || first.detail || "",
          isDefault: first.isDefault || false,
        },
      ];
    }

    await user.save();
    return await userRepository.findByIdWithoutPassword(userId);
  }

  async addUserAddress(userId, payload = {}) {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new AppError("Người dùng không tồn tại", 404);
    }

    const normalized = normalizeAddress({
      ...payload,
      isDefault: true,
    });

    if (!normalized.phone || !/^[0-9]{9,11}$/.test(normalized.phone)) {
      throw new AppError("Số điện thoại không hợp lệ (9-11 chữ số)", 400);
    }
    if (!normalized.city || !normalized.addressDetail) {
      throw new AppError("Vui lòng nhập đầy đủ tỉnh/thành phố và địa chỉ cụ thể", 400);
    }

    const existing = Array.isArray(user.addresses)
      ? user.addresses.map((addr) => ({
          ...(addr.toObject ? addr.toObject() : addr),
          isDefault: false,
        }))
      : [];

    // Newest address is always set as the default address
    user.addresses = [normalized, ...existing];
    await user.save();
    return user.addresses;
  }

  async setDefaultUserAddress(userId, addressIdOrIndex) {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new AppError("Người dùng không tồn tại", 404);
    }
    const list = Array.isArray(user.addresses) ? user.addresses : [];
    if (list.length === 0) {
      throw new AppError("Không tìm thấy địa chỉ", 404);
    }

    let matched = false;
    const numericIdx = /^\d+$/.test(String(addressIdOrIndex)) ? Number(addressIdOrIndex) : -1;

    user.addresses.forEach((addr, idx) => {
      const isTarget =
        String(addr._id) === String(addressIdOrIndex) ||
        (numericIdx >= 0 && idx === numericIdx);
      if (isTarget) matched = true;
      addr.isDefault = isTarget;
    });

    if (!matched) {
      throw new AppError("Không tìm thấy địa chỉ cần đặt mặc định", 404);
    }

    await user.save();
    return user.addresses;
  }

  async removeUserAddress(userId, addressIdOrIndex) {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new AppError("Người dùng không tồn tại", 404);
    }
    const list = Array.isArray(user.addresses) ? user.addresses : [];
    const numericIdx = /^\d+$/.test(String(addressIdOrIndex)) ? Number(addressIdOrIndex) : -1;

    const remaining = list.filter(
      (addr, idx) =>
        String(addr._id) !== String(addressIdOrIndex) &&
        !(numericIdx >= 0 && idx === numericIdx)
    );

    if (remaining.length === list.length) {
      throw new AppError("Không tìm thấy địa chỉ cần xóa", 404);
    }

    if (remaining.length > 0 && !remaining.some((addr) => addr.isDefault)) {
      remaining[0].isDefault = true;
    }

    user.addresses = remaining;
    await user.save();
    return user.addresses;
  }
}

export default new UserService();
