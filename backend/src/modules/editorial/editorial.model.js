import mongoose from "mongoose";

const collectionSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true },
    subtitle: { type: String, default: "", trim: true },
    season: { type: String, default: "", trim: true },
    year: { type: String, default: "2026", trim: true },
    heroImage: { type: String, required: true },
    editorialQuote: { type: String, default: "" },
    description: { type: String, default: "" },
    lookbookImages: { type: [String], default: [] },
    productSlugs: { type: [String], default: [] },
    order: { type: Number, default: 0 },
    is_active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

const journalSectionSchema = new mongoose.Schema(
  {
    heading: { type: String, required: true },
    paragraph: { type: String, required: true },
    quote: { type: String },
    image: { type: String },
  },
  { _id: false }
);

const journalArticleSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true },
    excerpt: { type: String, default: "" },
    category: { type: String, default: "Ghi chép Atelier" },
    author: { type: String, default: "Atelier Vérité" },
    date: { type: String, default: "" },
    readTime: { type: String, default: "5 phút đọc" },
    coverImage: { type: String, required: true },
    sections: { type: [journalSectionSchema], default: [] },
    order: { type: Number, default: 0 },
    is_active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

const storeSupportInfoSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    faqs: {
      type: [
        {
          id: String,
          category: String,
          question: String,
          answer: String,
        },
      ],
      default: [],
    },
    sizeChart: {
      women: {
        type: [{ fr: String, us: String, bust: String, waist: String, hips: String }],
        default: [],
      },
      men: {
        type: [{ it: String, us: String, chest: String, waist: String, collar: String }],
        default: [],
      },
    },
  },
  { timestamps: true }
);

export const EditorialCollection = mongoose.model("EditorialCollection", collectionSchema);
export const JournalArticle = mongoose.model("JournalArticle", journalArticleSchema);
export const StoreSupportInfo = mongoose.model("StoreSupportInfo", storeSupportInfoSchema);
