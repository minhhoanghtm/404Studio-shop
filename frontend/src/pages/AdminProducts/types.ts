export interface ProductVariantItem {
  formRowId?: string;
  id?: string;
  _id?: string;
  product_id?: string;
  color: string;
  color_code?: string;
  color_key?: string;
  size: string;
  sizes?: Array<{ rowId: string; size: string; stock: number; costPrice?: number; sku?: string }>;
  requiresSharedPrice?: boolean;
  stock: number;
  image_url: string;
  imageUrls?: string[];
  price?: number; // Optional UI display / override
  salePrice?: number | null;
  isDefault?: boolean;
  sku?: string;   // Virtual SKU display
  is_active?: boolean;
  position?: number;
}

export interface CustomSizeChartRow {
  size: string;
  heightMin?: number | null;
  heightMax?: number | null;
  weightMin?: number | null;
  weightMax?: number | null;
  chest?: string;
  waist?: string;
  shoulder?: string;
  length?: string;
  extra?: Record<string, string>;
}

export interface CustomSizeChartData {
  unit: string;
  columns: string[];
  rows: CustomSizeChartRow[];
}

export interface AdminProductFormValues {
  id?: string;
  _id?: string;
  name: string;
  slug: string;
  category_id: string;
  brand?: string;
  gender?: 'Nam' | 'Nữ' | 'Unisex' | '';
  style?: string;
  style_tags?: string[];
  occasion?: string[];
  season?: string[];
  tags?: string[];
  searchKeywords?: string[];
  description: string;
  shortDescription?: string;
  highlights?: string[];
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string[];
  canonicalUrl?: string;
  old_price: number;
  new_price: number;
  stock: number;
  weight: number;
  is_active: boolean;
  is_featured: boolean;
  displayProduct: string[];
  variants: ProductVariantItem[];
  code?: string;
  craftDetails?: string[];
  fitDescription?: string;
  material?: string;
  composition?: string;
  origin?: string;
  careInstructions?: string[];
  returnPolicy?: string;
  sizeGuideTip?: string;
  sizeChartId?: string;
  customSizeChart?: CustomSizeChartData;
  aiMetadata?: {
    aiSuggestedFields?: string[];
    lastGeneratedAt?: string | null;
  };
}

export interface CategoryOption {
  _id: string;
  id?: string;
  name: string;
  slug: string;
}

export const DEFAULT_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'FreeSize'];

export const DEFAULT_COLORS = [
  'Đen (Noir)',
  'Trắng (Ivory)',
  'Beige (Be)',
  'Đỏ Bordeaux',
  'Xanh Navy',
  'Nâu Đất (Camel)',
  'Xám Tro (Anthracite)',
  'Vàng Champagne',
];

export const OCCASION_OPTIONS = ['Công sở', 'Dạo phố', 'Dạ tiệc', 'Hẹn hò', 'Du lịch', 'Sự kiện trang trọng', 'Hằng ngày'];
export const SEASON_OPTIONS = ['Xuân', 'Hạ', 'Thu', 'Đông', 'Quanh năm'];
export const STYLE_OPTIONS = ['Minimalist', 'Classic', 'Quiet Luxury', 'Editorial', 'Smart Casual', 'Streetwear', 'Formal'];
