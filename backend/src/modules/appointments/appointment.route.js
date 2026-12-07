import { Router } from "express";
import { z } from "zod";
import { Appointment, APPOINTMENT_TIME_SLOTS } from "./appointment.model.js";
import { successResponse } from "../../common/responses/index.js";
import { AppError } from "../../common/exceptions/AppError.js";

const router = Router();

const createAppointmentSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Họ tên cần ít nhất 2 ký tự")
    .max(100, "Họ tên tối đa 100 ký tự"),
  phone: z
    .string()
    .trim()
    .regex(/^(0|\+84)[0-9]{8,10}$/, "Số điện thoại Việt Nam không hợp lệ"),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày hẹn phải có định dạng YYYY-MM-DD"),
  timeSlot: z.enum(APPOINTMENT_TIME_SLOTS, {
    errorMap: () => ({ message: "Khung giờ tư vấn không hợp lệ" }),
  }),
  consultationType: z.enum(["salon", "home"]).default("salon"),
  note: z.string().trim().max(500, "Ghi chú tối đa 500 ký tự").optional().default(""),
});

function getTodayVietnamDateStr() {
  const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return vnNow.toISOString().slice(0, 10);
}

router.get("/availability", async (req, res, next) => {
  try {
    const date = String(req.query.date || "").trim();
    const consultationType = req.query.consultationType === "home" ? "home" : "salon";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new AppError("Ngày kiểm tra lịch trống không hợp lệ.", 400);
    }

    const existing = await Appointment.find({
      date,
      consultationType,
      status: "confirmed",
    })
      .select("timeSlot")
      .lean();

    const bookedSlots = existing.map((item) => item.timeSlot);
    return successResponse(
      res,
      {
        date,
        consultationType,
        timeSlots: APPOINTMENT_TIME_SLOTS,
        bookedSlots,
      },
      "Lấy lịch trống tư vấn thành công"
    );
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const parsed = createAppointmentSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstErr = parsed.error.issues[0]?.message || "Thông tin đặt lịch không hợp lệ.";
      throw new AppError(firstErr, 400);
    }

    const { fullName, phone, date, timeSlot, consultationType, note } = parsed.data;
    const todayStr = getTodayVietnamDateStr();
    if (date < todayStr) {
      throw new AppError("Không thể đặt lịch hẹn cho ngày đã qua.", 400);
    }

    const conflict = await Appointment.exists({
      date,
      timeSlot,
      consultationType,
      status: "confirmed",
    });
    if (conflict) {
      throw new AppError("Khung giờ này đã có khách đặt trước. Vui lòng chọn khung giờ khác.", 409);
    }

    const appointment = await Appointment.create({
      fullName,
      phone,
      date,
      timeSlot,
      consultationType,
      note,
      userId: req.user?.userId || req.user?._id || null,
      status: "confirmed",
    });

    return successResponse(
      res,
      {
        id: appointment._id,
        fullName: appointment.fullName,
        phone: appointment.phone,
        date: appointment.date,
        timeSlot: appointment.timeSlot,
        consultationType: appointment.consultationType,
        status: appointment.status,
      },
      "Đặt lịch hẹn tư vấn riêng thành công",
      201
    );
  } catch (err) {
    if (err?.code === 11000) {
      return next(
        new AppError("Khung giờ này đã có khách đặt trước. Vui lòng chọn khung giờ khác.", 409)
      );
    }
    next(err);
  }
});

export default router;
