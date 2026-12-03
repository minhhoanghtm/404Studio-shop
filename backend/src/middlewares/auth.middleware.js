import jwt from "jsonwebtoken";
import User from "../modules/users/user.model.js";
import { isAccessValid } from "../modules/auth/auth.redis.service.js";

const extractBearerToken = (req) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return null;

  const [scheme, token] = authHeader.split(" ");
  if (scheme !== "Bearer" || !token) return null;

  return token;
};

const verifyAccessToken = async (token) => {
  const decodedUser = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
  const tokenValid = await isAccessValid(decodedUser.jti, decodedUser.userId);

  if (!tokenValid) {
    const error = new Error("Access token has been revoked or is not whitelisted");
    error.name = "RevokedAccessTokenError";
    throw error;
  }

  return decodedUser;
};

export const protectedRoute = async (req, res, next) => {
  const token = extractBearerToken(req);

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Khong tim thay access token",
    });
  }

  try {
    const decoded = await verifyAccessToken(token);
    
    // Query User once with status and role
    const user = await User.findById(decoded.userId).select("status role");
    if (!user || user.status === "blocked" || user.status === "locked" || user.isActive === false) {
      return res.status(403).json({
        success: false,
        message: "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ với shop để giải quyết.",
      });
    }

    req.user = {
      ...decoded,
      role: user.role,
    };
    return next();
  } catch (error) {
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
      return res.status(401).json({
        success: false,
        message: "Access token het han hoac khong dung!",
      });
    }

    if (error.name === "RevokedAccessTokenError") {
      return res.status(401).json({
        success: false,
        message: "Access token da bi thu hoi hoac khong hop le!",
      });
    }

    console.error("Loi khi xac minh JWT trong auth.middleware:", error);
    return res.status(500).json({
      success: false,
      message: "Loi he thong",
    });
  }
};

export const optionalProtectedRoute = async (req, _res, next) => {
  const token = extractBearerToken(req);

  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const decoded = await verifyAccessToken(token);
    const user = await User.findById(decoded.userId).select("status role");
    if (user && user.status !== "blocked") {
      req.user = {
        ...decoded,
        role: user.role,
      };
    } else {
      req.user = null;
    }
  } catch (error) {
    req.user = null;
  }

  return next();
};

export const adminOnly = async (req, res, next) => {
  try {
    const user = req.user;

    if (!user || !user.userId) {
      return res.status(401).json({
        success: false,
        message: "Khong tim thay access token hop le",
      });
    }

    let role = user.role;
    if (!role) {
      const dbUser = await User.findById(user.userId).select("role");
      if (!dbUser) {
        return res.status(404).json({
          success: false,
          message: "Nguoi dung khong ton tai!",
        });
      }
      role = dbUser.role;
      req.user.role = role;
    }

    if (role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Ban khong co quyen truy cap",
      });
    }

    return next();
  } catch (error) {
    console.error("Loi khi kiem tra quyen admin:", error);
    return res.status(500).json({
      success: false,
      message: "Loi he thong",
    });
  }
};

export const staffOrAdmin = async (req, res, next) => {
  try {
    const user = req.user;

    if (!user || !user.userId) {
      return res.status(401).json({
        success: false,
        message: "Khong tim thay access token hop le",
      });
    }

    let role = user.role;
    if (!role) {
      const dbUser = await User.findById(user.userId).select("role");
      if (!dbUser) {
        return res.status(404).json({
          success: false,
          message: "Nguoi dung khong ton tai!",
        });
      }
      role = dbUser.role;
      req.user.role = role;
    }

    if (!["admin", "manager", "staff"].includes(role)) {
      return res.status(403).json({
        success: false,
        message: "Ban khong co quyen truy cap",
      });
    }

    return next();
  } catch (error) {
    console.error("Loi khi kiem tra quyen staff/admin:", error);
    return res.status(500).json({
      success: false,
      message: "Loi he thong",
    });
  }
};

export const noAdmin = async (req, res, next) => {
  try {
    const user = req.user;

    if (user?.userId) {
      let role = user.role;
      if (!role) {
        const dbUser = await User.findById(user.userId).select("role");
        role = dbUser?.role;
      }

      if (role === "admin") {
        return res.status(403).json({
          success: false,
          message: "Quản trị viên không được phép thực hiện chức năng này",
        });
      }
    }

    return next();
  } catch (error) {
    console.error("Lỗi khi kiểm tra quyền admin trong noAdmin:", error);
    return res.status(500).json({
      success: false,
      message: "Lỗi hệ thống",
    });
  }
};

// Only storefront customers (and anonymous guests) may add to cart / place orders.
// Any internal role (admin, manager, staff, custom roles) is rejected.
const CUSTOMER_ROLES = new Set(["customer", "user"]);
export const customerOnly = async (req, res, next) => {
  try {
    const user = req.user;
    if (user?.userId) {
      let role = user.role;
      if (!role) {
        const dbUser = await User.findById(user.userId).select("role");
        role = dbUser?.role;
      }
      if (!role || !CUSTOMER_ROLES.has(role)) {
        return res.status(403).json({
          success: false,
          message: "Tài khoản quản trị/nhân viên không được phép mua hàng hoặc thêm vào giỏ hàng",
        });
      }
    }
    return next();
  } catch (error) {
    console.error("Lỗi khi kiểm tra quyền khách hàng trong customerOnly:", error);
    return res.status(500).json({ success: false, message: "Lỗi hệ thống" });
  }
};