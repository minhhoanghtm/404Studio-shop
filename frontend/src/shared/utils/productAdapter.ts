import { Product, ProductVariant, Category } from '../types';

const COLOR_HEX_MAP: Record<string, string> = {
  'đen': '#141416',
  'đen tuyền': '#101012',
  'đen noir': '#121215',
  'trắng': '#F5F5F7',
  'trắng ngà': '#F0EFE9',
  'nâu': '#795548',
  'nâu lạc đà': '#A2703F',
  'xanh': '#1E3A8A',
  'xanh navy': '#0A192F',
  'xanh indigo': '#1E293B',
  'xám': '#64748B',
  'be': '#D2B48C',
  'đỏ': '#881337',
};

const getColorHex = (name: string): string => {
  const lower = name.toLowerCase().trim();
  for (const [key, hex] of Object.entries(COLOR_HEX_MAP)) {
    if (lower.includes(key)) return hex;
  }
  return '#1e1e24';
};

export function adaptBackendProduct(raw: any): Product {
  const id = String(raw._id || raw.id || '');
  const name = String(raw.name || 'Sản phẩm Atelier Vérité');
  const slug = String(raw.slug || id);
  const price = Number(raw.price || raw.new_price || 0);
  const originalPrice = raw.old_price || raw.oldPrice ? Number(raw.old_price || raw.oldPrice) : undefined;

  const displayImages: string[] = Array.isArray(raw.displayProduct) && raw.displayProduct.length > 0
    ? raw.displayProduct
    : raw.image
    ? [raw.image]
    : [
        'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=1200&q=85',
        'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=1200&q=85',
      ];

  // Group backend variants by color
  const variantsByColor = new Map<string, {
    id: string;
    colorName: string;
    colorHex: string;
    images: string[];
    sku?: string;
    price?: number;
    sizes: Array<{
      size: string;
      inStock: boolean;
      stockCount: number;
      variantId?: string;
      sku?: string;
      price?: number;
    }>;
  }>();

  if (Array.isArray(raw.variants) && raw.variants.length > 0) {
    for (const v of raw.variants) {
      const color = String(v.color || v.colorName || 'Mặc định');
      const sizeName = String(v.size || 'F');
      const stock = typeof v.available_stock === 'number' ? v.available_stock : (typeof v.stock === 'number' ? v.stock : 10);
      const inStock = stock > 0;
      const variantId = String(v._id || v.id || '');
      const imageUrl = v.image_url || v.imageUrl;
      const explicitHex =
        typeof v.color_code === 'string' && /^#[0-9A-Fa-f]{3,8}$/.test(v.color_code.trim())
          ? v.color_code.trim()
          : typeof v.colorHex === 'string' && /^#[0-9A-Fa-f]{3,8}$/.test(v.colorHex.trim())
          ? v.colorHex.trim()
          : undefined;
      const variantSku = typeof v.sku === 'string' && v.sku.trim() ? v.sku.trim() : undefined;
      const variantPrice =
        typeof v.price === 'number' && v.price > 0 ? Number(v.price) : undefined;

      if (!variantsByColor.has(color)) {
        const mergedImages = Array.from(
          new Set((imageUrl ? [imageUrl, ...displayImages] : [...displayImages]).filter(Boolean))
        );
        variantsByColor.set(color, {
          id: variantId || `var_${id}_${variantsByColor.size}`,
          colorName: color,
          colorHex: explicitHex || getColorHex(color),
          images: mergedImages,
          sku: variantSku,
          price: variantPrice,
          sizes: [],
        });
      }

      const group = variantsByColor.get(color)!;
      if (!group.sku && variantSku) group.sku = variantSku;
      if (group.price === undefined && variantPrice !== undefined) group.price = variantPrice;
      group.sizes.push({
        size: sizeName,
        inStock,
        stockCount: stock,
        variantId,
        sku: variantSku,
        price: variantPrice,
      });
      if (imageUrl && !group.images.includes(imageUrl)) {
        group.images.unshift(imageUrl);
      }
    }
  }

  let variants: ProductVariant[] = [];
  if (variantsByColor.size > 0) {
    variants = Array.from(variantsByColor.values()).map((g) => ({
      id: g.id,
      colorName: g.colorName,
      colorHex: g.colorHex,
      images: g.images,
      sku: g.sku,
      price: g.price,
      sizes: g.sizes,
    }));
  } else {
    // Default fallback variant if product has no variants in DB
    const stock =
      typeof raw.available_stock === 'number'
        ? raw.available_stock
        : typeof raw.stock === 'number'
        ? raw.stock
        : 15;
    const perSizeStock = stock > 0 ? Math.max(1, Math.floor(stock / 3)) : 0;
    variants = [
      {
        id: `var_${id}_def`,
        colorName: 'Đen Noir',
        colorHex: '#121215',
        images: Array.from(new Set(displayImages.filter(Boolean))),
        sizes: [
          { size: 'S', inStock: stock > 0, stockCount: perSizeStock },
          { size: 'M', inStock: stock > 0, stockCount: perSizeStock },
          { size: 'L', inStock: stock > 0, stockCount: Math.max(0, stock - perSizeStock * 2) || perSizeStock },
        ],
      },
    ];
  }

  // Determine category
  let category: Category = 'women';
  const rawCat = (typeof raw.category === 'string' ? raw.category : raw.category?.slug || raw.category_id?.name || raw.category_id || '').toLowerCase();
  if (rawCat.includes('nam') || rawCat.includes('men')) category = 'men';
  else if (rawCat.includes('phụ kiện') || rawCat.includes('accessories') || rawCat.includes('túi')) category = 'accessories';
  else if (rawCat.includes('couture') || rawCat.includes('may đo')) category = 'couture';

  return {
    id,
    slug,
    name,
    subtitle: raw.description ? String(raw.description).slice(0, 100) : 'Bộ sưu tập Haute Couture Atelier Vérité',
    price,
    originalPrice,
    category,
    subCategory: raw.subCategory || 'Thời trang thiết kế',
    badge: raw.is_featured ? 'Tuyển chọn' : undefined,
    description: raw.description || 'Chế tác thủ công từ các chất liệu cao cấp tuyển chọn theo tiêu chuẩn nghệ thuật Paris.',
    details: [
      'Phom dáng kiến trúc may đo chuẩn mực',
      'Chất liệu cao cấp thoáng mát, tôn dáng',
      'Hoàn thiện tỉ mỉ từng đường kim mũi chỉ',
      'Định danh y phục thương quyền Atelier',
    ],
    composition: '100% Chất liệu cao cấp chuẩn Atelier',
    origin: 'Chế tác tại Atelier Vérité',
    careInstructions: [
      'Giặt tay nhẹ nhàng hoặc giặt khô chuyên nghiệp',
      'Là hơi nước ở nhiệt độ thích hợp',
      'Bảo quản nơi khô thoáng, tránh ánh nắng trực tiếp',
    ],
    variants,
    galleryImages: Array.from(new Set(displayImages.filter(Boolean))),
    featuredImage: displayImages[0],
    brand: typeof raw.brand === 'string' && raw.brand.trim() ? raw.brand.trim() : 'ATELIER VÉRITÉ',
    sku:
      typeof raw.sku === 'string' && raw.sku.trim()
        ? raw.sku.trim()
        : variants.find((v) => v.sku)?.sku || `AV-${id.slice(-6).toUpperCase()}`,
    soldCount: typeof raw.sold === 'number' ? raw.sold : 0,
    stockCount:
      typeof raw.available_stock === 'number'
        ? raw.available_stock
        : typeof raw.stock === 'number'
        ? raw.stock
        : variants.reduce(
            (sum, v) => sum + v.sizes.reduce((sSum, s) => sSum + (s.stockCount ?? 0), 0),
            0
          ),
    rating: typeof raw.rating === 'number' && raw.rating > 0 ? Number(raw.rating) : 4.8,
    reviewCount:
      typeof raw.reviewCount === 'number'
        ? raw.reviewCount
        : typeof raw.reviewsCount === 'number'
        ? raw.reviewsCount
        : typeof raw.numReviews === 'number'
        ? raw.numReviews
        : Array.isArray(raw.reviews)
        ? raw.reviews.length
        : 0,
    isNewArrival: Boolean(raw.is_new || raw.is_featured),
    isTrending: Boolean(raw.sold && raw.sold > 100),
    isFeatured: Boolean(raw.is_featured),
    inStock: variants.some((v) => v.sizes.some((s) => s.inStock)),
  };
}
