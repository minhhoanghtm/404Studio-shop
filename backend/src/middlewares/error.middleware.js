import { logAiFailure } from "../modules/ai/services/aiFailureLog.js";

export const errorHandler = (err, req, res, next) => {
  // Delegate to built-in Express error handler if response headers were already sent
  // (Prevents ERR_HTTP_HEADERS_SENT process crashes on streaming/closed sockets)
  if (res.headersSent) {
    return next(err);
  }

  err.statusCode = err.statusCode || 500;
  err.status = err.status || "error";

  const requestId = req.traceId || req.headers?.["x-request-id"] || null;
  const isAdminAiRequest = /^\/api\/(?:v\d+\/)?admin\/ai/.test(req.originalUrl || "");

  if (isAdminAiRequest) {
    const aiModule = req.originalUrl?.includes("/intelligence") ? "ai-intelligence" : "admin-ai";
    const resolvedProvider =
      err?.provider ||
      (req.body?.provider && req.body.provider !== "auto" ? req.body.provider : null) ||
      (/mongo/i.test(err?.name || "") ? "mongodb" : null) ||
      (aiModule === "ai-intelligence" ? "ai-intelligence" : "admin-ai");
    logAiFailure("http-error", err, resolvedProvider, { requestId, module: aiModule });
  } else {
    console.error("🔥 ERROR DETECTED:", err);
  }

  // Mongoose duplicate key error
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || "Dữ liệu";
    err.statusCode = 409;
    err.message = `${field} đã được sử dụng!`;
    err.isOperational = true;
  }

  // Mongoose validation error
  if (err.name === "ValidationError") {
    const messages = Object.values(err.errors).map((el) => el.message);
    err.statusCode = 400;
    err.message = `Dữ liệu không hợp lệ: ${messages.join(". ")}`;
    err.details = messages;
    err.isOperational = true;
  }

  // Mongoose CastError (invalid ObjectId)
  if (err.name === "CastError") {
    err.statusCode = 400;
    err.message = `Giá trị ${err.value} không đúng định dạng cho trường ${err.path}`;
    err.isOperational = true;
  }

  // JWT error
  if (err.name === "JsonWebTokenError") {
    err.statusCode = 401;
    err.message = "Token không hợp lệ. Vui lòng đăng nhập lại.";
    err.isOperational = true;
  }

  if (err.name === "TokenExpiredError") {
    err.statusCode = 401;
    err.message = "Token đã hết hạn. Vui lòng đăng nhập lại.";
    err.isOperational = true;
  }

  // Development response
  if (process.env.NODE_ENV === "development") {
    const response = {
      success: false,
      status: err.status,
      message: err.message,
      stack: err.stack,
      error: err,
    };
    if (err.details) {
      response.details = err.details;
    }
    if (err.code && typeof err.code === "string") {
      response.code = err.code;
    } else if (typeof err.details === "string") {
      response.code = err.details;
    }
    return res.status(err.statusCode).json(response);
  }

  // Operational error
  if (err.isOperational) {
    const response = {
      success: false,
      message: err.message,
    };
    if (err.details) {
      response.details = err.details;
    }
    if (err.code && typeof err.code === "string") {
      response.code = err.code;
    } else if (typeof err.details === "string") {
      response.code = err.details;
    }
    return res.status(err.statusCode).json(response);
  }

  // General server error
  return res.status(500).json({
    success: false,
    message: isAdminAiRequest
      ? "Trợ lý AI hiện chưa thể xử lý yêu cầu. Vui lòng thử lại."
      : "Đã xảy ra lỗi hệ thống!",
  });
};

export default errorHandler;
