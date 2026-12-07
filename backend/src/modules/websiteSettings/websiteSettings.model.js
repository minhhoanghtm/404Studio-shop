import mongoose from "mongoose";

const websiteSettingsSchema = new mongoose.Schema(
  {
    singletonKey: {
      type: String,
      default: "default",
      unique: true,
      required: true,
      index: true,
    },
    general: {
      siteName: { type: String, default: "ATELIER VÉRITÉ" },
      siteDescription: { type: String, default: "Thương hiệu thời trang may đo cao cấp Atelier Vérité" },
      logoUrl: { type: String, default: "" },
      faviconUrl: { type: String, default: "" },
      hotline: { type: String, default: "0900000000" },
      email: { type: String, default: "contact@404Studio.com" },
      address: { type: String, default: "Thành phố Hồ Chí Minh, Việt Nam" },
      workingHours: { type: String, default: "8:00 - 22:00" },
    },
    seo: {
      metaTitle: { type: String, default: "" },
      metaDescription: { type: String, default: "" },
      metaKeywords: { type: String, default: "" },
      ogImage: { type: String, default: "" },
    },
    system: {
      maintenanceMode: { type: Boolean, default: false },
      maintenanceMessage: {
        type: String,
        default: "Hệ thống đang được nâng cấp để mang đến trải nghiệm tốt hơn. Quý khách vui lòng quay lại sau ít phút.",
      },
      maintenanceUntil: { type: Date, default: null },
      allowGuestCheckout: { type: Boolean, default: false },
      enableVoucher: { type: Boolean, default: true },
      enableReviews: { type: Boolean, default: true },
      disallowReviewEditDelete: { type: Boolean, default: false },
    },
    socialLinks: {
      facebook: { type: String, default: "" },
      instagram: { type: String, default: "" },
      tiktok: { type: String, default: "" },
      youtube: { type: String, default: "" },
      zalo: { type: String, default: "" },
    },
    footer: {
      companyName: { type: String, default: "" },
      taxCode: { type: String, default: "" },
      copyrightText: { type: String, default: "" },
    },
    integrations: {
      facebookPixel: { type: String, default: "" },
      googleAnalytics: { type: String, default: "" },
      googleTagManager: { type: String, default: "" },
      chatbotScript: { type: String, default: "" },
    },
    payment: {
      bankName: { type: String, default: "" }, bankBin: { type: String, default: "" }, accountNumber: { type: String, default: "" }, accountName: { type: String, default: "" }, transferPrefix: { type: String, default: "ORDER" },
      enableCod: { type: Boolean, default: true }, enableMomo: { type: Boolean, default: true }, enableVnpay: { type: Boolean, default: true }, enableBankTransfer: { type: Boolean, default: false },
    },
    homeContent: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    // Audit fields
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  {
    timestamps: true,
  }
);

const WebsiteSettings = mongoose.model("WebsiteSettings", websiteSettingsSchema, "website_settings");

export default WebsiteSettings;
