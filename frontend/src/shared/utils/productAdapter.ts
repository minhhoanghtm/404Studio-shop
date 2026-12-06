import { Product, ProductVariant, Category } from '../types';

const COLOR_HEX_MAP: Record<string, string> = {
  'hoa nhí vàng': '#D4A843',
  'hoa nhí xanh': '#4E7EA8',
  'kẻ caro xanh': '#2B4C7E',
  'kẻ caro đỏ': '#8F2430',
  'xanh vintage': '#5B7692',
  'xanh indigo': '#243B6B',
  'xanh navy': '#0A192F',
  'xanh wash': '#6B8CAE',
  'xanh nhạt': '#8FAFD1',
  'xanh đậm': '#15294B',
  'xanh rêu': '#4A5D3F',
  'xanh-đen': '#1B2A4A',
  'đỏ-đen': '#5A1822',
  'trắng kem': '#F3EFE6',
  'trắng ngà': '#F0EFE9',
  'nâu lạc đà': '#A2703F',
  'đen tuyền': '#101012',
  'đen noir': '#121215',
  'trắng': '#F5F5F7',
  'kem': '#EAE3D2',
  'hồng': '#D89BA7',
  'vàng': '#C9A23F',
  'xanh': '#274C77',
  'nâu': '#795548',
  'xám': '#64748B',
  'đen': '#141416',
  'be': '#D2B48C',
  'đỏ': '#881337',
};

const SORTED_COLOR_ENTRIES = Object.entries(COLOR_HEX_MAP).sort(
  (a, b) => b[0].length - a[0].length
);

const getColorHex = (name: string): string => {
  const lower = name.toLowerCase().trim();
  for (const [key, hex] of SORTED_COLOR_ENTRIES) {
    if (lower.includes(key)) return hex;
  }
  return '#1e1e24';
};

const normalizeWebpUrl = (url?: string): string => {
  if (!url || typeof url !== 'string') return '';
  let target = url.trim();
  if (!target) return '';
  if (target.includes('images.unsplash.com') && !target.includes('fm=webp')) {
    target += target.includes('?') ? '&fm=webp' : '?fm=webp';
  }
  return target;
};

const dedupeNormalizedImages = (urls: Array<string | undefined | null>): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const rawUrl of urls) {
    const normalized = normalizeWebpUrl(rawUrl || '');
    if (!normalized) continue;
    const canonical = normalized.split('?')[0].toLowerCase();
    if (seen.has(normalized) || seen.has(canonical)) continue;
    seen.add(normalized);
    seen.add(canonical);
    result.push(normalized);
  }
  return result;
};

export function adaptBackendProduct(raw: any): Product {
  const id = String(raw._id || raw.id || '');
  const name = String(raw.name || 'Sản phẩm Atelier Vérité');
  const slug = String(raw.slug || id);
  const basePrice = Number(raw.price ?? raw.new_price ?? 0);
  const rawSalePrice = raw.salePrice !== undefined && raw.salePrice !== null ? Number(raw.salePrice) : undefined;
  const hasActiveSaleField =
    typeof rawSalePrice === 'number' &&
    Number.isFinite(rawSalePrice) &&
    rawSalePrice > 0 &&
    basePrice > 0 &&
    rawSalePrice < basePrice;

  const price = hasActiveSaleField ? rawSalePrice! : basePrice;
  const rawOriginal = hasActiveSaleField
    ? basePrice
    : raw.originalPrice ?? raw.original_price ?? raw.old_price ?? raw.oldPrice;
  const originalPrice =
    rawOriginal !== undefined && Number(rawOriginal) > price ? Number(rawOriginal) : undefined;

  const candidateImages = [
    ...(Array.isArray(raw.images) ? raw.images : []),
    ...(Array.isArray(raw.displayProduct) ? raw.displayProduct : []),
    ...(raw.image ? [raw.image] : []),
    ...(raw.featuredImage ? [raw.featuredImage] : []),
    ...(Array.isArray(raw.galleryImages) ? raw.galleryImages : []),
  ]
    .map((entry: any) =>
      normalizeWebpUrl(typeof entry === 'string' ? entry : entry?.url)
    )
    .filter(Boolean);

  const uniqueCandidateImages = dedupeNormalizedImages(candidateImages);
  const displayImages: string[] =
    uniqueCandidateImages.length > 0
      ? uniqueCandidateImages
      : [
          'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&fm=webp&w=800&q=85',
          'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&fm=webp&w=800&q=85',
        ];

  // Group backend variants by color
  const variantsByColor = new Map<string, {
    id: string;
    colorName: string;
    colorHex: string;
    images: string[];
    sku?: string;
    price?: number;
    salePrice?: number | null;
    saleStartAt?: string | null;
    saleEndAt?: string | null;
    isDefault?: boolean;
    oldPrice?: number;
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
      const variantId = String(v._id || v.id || '');
      const imageUrl = normalizeWebpUrl(v.image_url || v.imageUrl);
      const variantExtraImages = Array.isArray(v.images)
        ? dedupeNormalizedImages(
            v.images.map((entry: any) => (typeof entry === 'string' ? entry : entry?.url))
          )
        : [];
      const explicitHex =
        typeof v.color_code === 'string' && /^#[0-9A-Fa-f]{3,8}$/.test(v.color_code.trim())
          ? v.color_code.trim()
          : typeof v.colorHex === 'string' && /^#[0-9A-Fa-f]{3,8}$/.test(v.colorHex.trim())
          ? v.colorHex.trim()
          : undefined;
      const variantSku = typeof v.sku === 'string' && v.sku.trim() ? v.sku.trim() : undefined;
      const variantPrice =
        typeof v.price === 'number' && v.price > 0 ? Number(v.price) : undefined;
      const variantSalePrice =
        typeof v.salePrice === 'number' && v.salePrice > 0 ? Number(v.salePrice) : null;
      const variantSaleStartAt = v.saleStartAt ? String(v.saleStartAt) : null;
      const variantSaleEndAt = v.saleEndAt ? String(v.saleEndAt) : null;
      const variantIsDefault = Boolean(v.isDefault);

      // Support already-grouped variant entries that provide `v.sizes` directly
      if (Array.isArray(v.sizes) && v.sizes.length > 0) {
        if (!variantsByColor.has(color)) {
          const mergedImages = dedupeNormalizedImages([
            imageUrl,
            ...variantExtraImages,
            ...displayImages,
          ]);
          variantsByColor.set(color, {
            id: variantId || `var_${id}_${variantsByColor.size}`,
            colorName: color,
            colorHex: explicitHex || getColorHex(color),
            images: mergedImages,
            sku: variantSku,
            price: variantPrice,
            salePrice: variantSalePrice,
            saleStartAt: variantSaleStartAt,
            saleEndAt: variantSaleEndAt,
            isDefault: variantIsDefault,
            oldPrice: variantPrice,
            sizes: [],
          });
        }
        const group = variantsByColor.get(color)!;
        for (const s of v.sizes) {
          const sizeName = String(s.size || 'F');
          const stock =
            typeof s.stockCount === 'number'
              ? s.stockCount
              : typeof s.stock === 'number'
              ? s.stock
              : s.inStock === false
              ? 0
              : 10;
          group.sizes.push({
            size: sizeName,
            inStock: s.inStock !== undefined ? Boolean(s.inStock) : stock > 0,
            stockCount: stock,
            variantId: s.variantId ? String(s.variantId) : variantId || undefined,
            sku: s.sku || variantSku,
            price: typeof s.price === 'number' ? s.price : variantPrice,
          });
        }
        continue;
      }

      const sizeName = String(v.size || 'F');
      const stock = typeof v.available_stock === 'number' ? v.available_stock : (typeof v.stock === 'number' ? v.stock : 10);
      const inStock = stock > 0;

      if (!variantsByColor.has(color)) {
        const mergedImages = dedupeNormalizedImages([
          imageUrl,
          ...variantExtraImages,
          ...displayImages,
        ]);
        variantsByColor.set(color, {
          id: variantId || `var_${id}_${variantsByColor.size}`,
          colorName: color,
          colorHex: explicitHex || getColorHex(color),
          images: mergedImages,
          sku: variantSku,
          price: variantPrice,
          sizes: [],
        });
      } else {
        const existingGroup = variantsByColor.get(color)!;
        existingGroup.images = dedupeNormalizedImages([
          ...existingGroup.images,
          ...variantExtraImages,
        ]);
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
      if (imageUrl) {
        group.images = dedupeNormalizedImages([imageUrl, ...group.images]);
      }
    }
  }

  let variants: ProductVariant[] = [];
  if (variantsByColor.size > 0) {
    variants = Array.from(variantsByColor.values())
      .map((g) => ({
        id: g.id,
        colorName: g.colorName,
        colorHex: g.colorHex,
        images: dedupeNormalizedImages(g.images),
        sku: g.sku,
        price: g.price,
        salePrice: g.salePrice ?? null,
        saleStartAt: g.saleStartAt ?? null,
        saleEndAt: g.saleEndAt ?? null,
        isDefault: Boolean(g.isDefault),
        oldPrice: g.oldPrice,
        sizes: g.sizes,
      }))
      .sort((a, b) => (a.isDefault === b.isDefault ? 0 : a.isDefault ? -1 : 1));
  } else if (Array.isArray(raw.colors) && raw.colors.length > 0) {
    const rawSizes =
      Array.isArray(raw.sizes) && raw.sizes.length > 0
        ? raw.sizes.map((s: any) =>
            typeof s === 'string'
              ? { size: s, inStock: true, stockCount: 10 }
              : {
                  size: String(s.size || 'F'),
                  inStock: s.inStock !== false && (typeof s.stock !== 'number' || s.stock > 0),
                  stockCount: typeof s.stock === 'number' ? s.stock : s.inStock === false ? 0 : 10,
                }
          )
        : [
            { size: 'S', inStock: true, stockCount: 5 },
            { size: 'M', inStock: true, stockCount: 5 },
            { size: 'L', inStock: true, stockCount: 5 },
          ];

    variants = raw.colors.map((c: any, idx: number) => {
      const colorName = String(c.name || c.colorName || `Màu ${idx + 1}`);
      const colorHex =
        typeof c.code === 'string' && /^#[0-9A-Fa-f]{3,8}$/.test(c.code.trim())
          ? c.code.trim()
          : getColorHex(colorName);
      const colorImg = normalizeWebpUrl(c.image || c.image_url);
      const mergedImgs = Array.from(
        new Set((colorImg ? [colorImg, ...displayImages] : [...displayImages]).filter(Boolean))
      );
      return {
        id: `var_${id}_color_${idx}`,
        colorName,
        colorHex,
        images: mergedImgs,
        sizes: rawSizes,
      };
    });
  } else {
    // Default fallback variant if product has no variants in DB
    const stock =
      typeof raw.available_stock === 'number'
        ? raw.available_stock
        : typeof raw.stock === 'number'
        ? raw.stock
        : 15;
    const perSizeStock = stock > 0 ? Math.max(1, Math.floor(stock / 3)) : 0;
    const fallbackSizes =
      Array.isArray(raw.sizes) && raw.sizes.length > 0
        ? raw.sizes.map((s: any) =>
            typeof s === 'string'
              ? { size: s, inStock: stock > 0, stockCount: perSizeStock }
              : {
                  size: String(s.size || 'F'),
                  inStock: s.inStock !== false && (typeof s.stock !== 'number' || s.stock > 0),
                  stockCount: typeof s.stock === 'number' ? s.stock : s.inStock === false ? 0 : perSizeStock,
                }
          )
        : [
            { size: 'S', inStock: stock > 0, stockCount: perSizeStock },
            { size: 'M', inStock: stock > 0, stockCount: perSizeStock },
            { size: 'L', inStock: stock > 0, stockCount: Math.max(0, stock - perSizeStock * 2) || perSizeStock },
          ];
    variants = [
      {
        id: `var_${id}_def`,
        colorName: 'Đen Noir',
        colorHex: '#121215',
        images: Array.from(new Set(displayImages.filter(Boolean))),
        sizes: fallbackSizes,
      },
    ];
  }

  // Determine category
  let category: Category = 'women';
  const rawCat = (typeof raw.category === 'string' ? raw.category : raw.category?.slug || raw.category_id?.name || raw.category_id || '').toLowerCase();
  if (rawCat.includes('nam') || rawCat.includes('men')) category = 'men';
  else if (rawCat.includes('phụ kiện') || rawCat.includes('accessories') || rawCat.includes('túi')) category = 'accessories';
  else if (rawCat.includes('couture') || rawCat.includes('may đo')) category = 'couture';

  const soldCount =
    typeof raw.soldCount === 'number'
      ? Math.max(0, raw.soldCount)
      : typeof raw.sold === 'number'
      ? Math.max(0, raw.sold)
      : 0;

  const reviewCount =
    typeof raw.reviewCount === 'number'
      ? Math.max(0, raw.reviewCount)
      : typeof raw.reviewsCount === 'number'
      ? Math.max(0, raw.reviewsCount)
      : typeof raw.numReviews === 'number'
      ? Math.max(0, raw.numReviews)
      : Array.isArray(raw.reviews)
      ? raw.reviews.length
      : 0;

  const rawRating =
    typeof raw.avgRating === 'number'
      ? raw.avgRating
      : typeof raw.rating === 'number'
      ? raw.rating
      : 0;
  const rating =
    reviewCount > 0 || rawRating > 0
      ? Math.min(5, Math.max(0, Number(rawRating.toFixed(1))))
      : 0;

  return {
    id,
    slug,
    name,
    subtitle: raw.description ? String(raw.description).slice(0, 100) : 'Bộ sưu tập Haute Couture Atelier Vérité',
    price,
    originalPrice,
    code: typeof raw.code === 'string' && raw.code.trim() ? raw.code.trim() : undefined,
    productType:
      raw.productType === 'single' || raw.productType === 'multi'
        ? raw.productType
        : variants.length <= 1
        ? 'single'
        : 'multi',
    priceMin: typeof raw.priceMin === 'number' ? raw.priceMin : price,
    priceMax: typeof raw.priceMax === 'number' ? raw.priceMax : price,
    hasSale: Boolean(raw.hasSale || (originalPrice && originalPrice > price)),
    maxDiscountPercent:
      typeof raw.maxDiscountPercent === 'number'
        ? raw.maxDiscountPercent
        : originalPrice && originalPrice > price
        ? Math.round(((originalPrice - price) / originalPrice) * 100)
        : undefined,
    discountPercent:
      originalPrice && originalPrice > price
        ? Math.round(((originalPrice - price) / originalPrice) * 100)
        : typeof raw.discountPercent === 'number'
        ? raw.discountPercent
        : undefined,
    category,
    subCategory: raw.subCategory || 'Thời trang thiết kế',
    badge: raw.badge || (raw.is_featured ? 'Tuyển chọn' : raw.is_new || raw.isNewArrival ? 'Mới' : undefined),
    description:
      raw.shortDescription ||
      raw.description ||
      'Chế tác thủ công từ các chất liệu cao cấp tuyển chọn theo tiêu chuẩn nghệ thuật Paris.',
    details:
      Array.isArray(raw.craftDetails) && raw.craftDetails.length > 0
        ? raw.craftDetails
        : Array.isArray(raw.details) && raw.details.length > 0
        ? raw.details
        : [],
    fitDescription: typeof raw.fitDescription === 'string' ? raw.fitDescription.trim() : undefined,
    material: typeof raw.material === 'string' ? raw.material.trim() : undefined,
    composition: typeof raw.composition === 'string' ? raw.composition.trim() : '',
    origin: typeof raw.origin === 'string' ? raw.origin.trim() : '',
    careInstructions: Array.isArray(raw.careInstructions)
      ? raw.careInstructions
      : typeof raw.careInstructions === 'string' && raw.careInstructions.trim()
      ? raw.careInstructions
          .split(/\r?\n|[;|]/)
          .map((s: string) => s.trim())
          .filter(Boolean)
      : [],
    returnPolicy: typeof raw.returnPolicy === 'string' ? raw.returnPolicy.trim() : undefined,
    sizeGuideTip: typeof raw.sizeGuideTip === 'string' ? raw.sizeGuideTip.trim() : undefined,
    sizeChartId: raw.sizeChartId || undefined,
    variants,
    galleryImages: Array.from(new Set(displayImages.filter(Boolean))),
    images: Array.from(new Set(displayImages.filter(Boolean))).slice(0, 4),
    featuredImage: displayImages[0],
    brand: typeof raw.brand === 'string' && raw.brand.trim() ? raw.brand.trim() : 'ATELIER VÉRITÉ',
    sku:
      typeof raw.sku === 'string' && raw.sku.trim()
        ? raw.sku.trim()
        : variants.find((v) => v.sku)?.sku || `AV-${id.slice(-6).toUpperCase()}`,
    soldCount,
    stockCount:
      typeof raw.totalStock === 'number'
        ? raw.totalStock
        : typeof raw.available_stock === 'number'
        ? raw.available_stock
        : typeof raw.stock === 'number'
        ? raw.stock
        : variants.reduce(
            (sum, v) => sum + v.sizes.reduce((sSum, s) => sSum + (s.stockCount ?? 0), 0),
            0
          ),
    rating,
    avgRating: rating,
    reviewCount,
    isNewArrival: Boolean(raw.is_new || raw.isNewArrival || raw.is_featured),
    isTrending: Boolean(soldCount > 100),
    isFeatured: Boolean(raw.is_featured),
    inStock: variants.some((v) => v.sizes.some((s) => s.inStock)),
  };
}
