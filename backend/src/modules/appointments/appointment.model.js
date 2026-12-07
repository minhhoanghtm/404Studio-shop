import mongoose from "mongoose";

export const APPOINTMENT_TIME_SLOTS = [
  "09:30",
  "11:00",
  "14:00",
  "15:30",
  "17:00",
  "19:00",
];

const appointmentSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    date: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, "Ngày đặt lịch không hợp lệ (YYYY-MM-DD)"],
    },
    timeSlot: {
      type: String,
      required: true,
      enum: APPOINTMENT_TIME_SLOTS,
    },
    consultationType: {
      type: String,
      enum: ["salon", "home"],
      default: "salon",
    },
    note: {
      type: String,
      default: "",
      maxlength: 500,
      trim: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    status: {
      type: String,
      enum: ["confirmed", "cancelled"],
      default: "confirmed",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

appointmentSchema.index(
  { date: 1, timeSlot: 1, consultationType: 1 },
  { unique: true, partialFilterExpression: { status: "confirmed" } }
);

export const Appointment = mongoose.model("Appointment", appointmentSchema);
export default Appointment;
