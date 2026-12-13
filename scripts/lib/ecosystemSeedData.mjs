// Pure deterministic data generator for Atelier Vérité e-commerce ecosystem.
// Zero database side effects; used by scripts/seed-ecosystem.mjs and unit tests.

export const SEED_PROVENANCE = "seed-ecosystem-v1";
export const SEED_EMAIL_DOMAIN = "example.com";

const LAST_NAMES = [
  "Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng",
  "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý", "Đoàn", "Trịnh", "Đinh", "Lâm",
];
const MIDDLE_FEMALE = ["Thị", "Ngọc", "Minh", "Thu", "Thanh", "Phương", "Bảo", "Khánh", "Gia", "Thảo"];
const MIDDLE_MALE = ["Văn", "Minh", "Hoàng", "Quốc", "Anh", "Gia", "Đức", "Hữu", "Tuấn", "Nhật"];
const FIRST_FEMALE = ["Linh", "Anh", "Hà", "Trang", "Vy", "Nhi", "Ngân", "Thảo", "Hương", "Chi", "My", "Yến", "Tâm", "Quỳnh", "Mai"];
const FIRST_MALE = ["Huy", "Khoa", "Nam", "Khang", "Phúc", "Long", "Đạt", "Tuấn", "Minh", "Duy", "Bình", "Sơn", "Quân", "Hải", "Tùng"];

const CITIES = [
  { city: "Hồ Chí Minh", district: "Quận 1", ward: "Phường Bến Nghé", street: "Đường Đồng Khởi" },
  { city: "Hồ Chí Minh", district: "Quận 3", ward: "Phường Võ Thị Sáu", street: "Đường Pasteur" },
  { city: "Hà Nội", district: "Quận Hoàn Kiếm", ward: "Phường Tràng Tiền", street: "Phố Tràng Tiền" },
  { city: "Hà Nội", district: "Quận Tây Hồ", ward: "Phường Quảng An", street: "Đường Xuân Diệu" },
  { city: "Đà Nẵng", district: "Quận Hải Châu", ward: "Phường Hải Châu 1", street: "Đường Bạch Đằng" },
];

export function seededRand(seed) {
  let x = (seed >>> 0) || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

export function buildSeedUsers(count = 400) {
  const n = Math.max(300, Math.min(1000, Number(count) || 400));
  const users = [];
  const baseTime = Date.UTC(2025, 0, 1);
  for (let i = 1; i <= n; i++) {
    const rand = seededRand(i * 7919 + 17);
    const sex = i % 2 === 0 ? "female" : "male";
    const last = LAST_NAMES[Math.floor(rand() * LAST_NAMES.length)];
    const midPool = sex === "female" ? MIDDLE_FEMALE : MIDDLE_MALE;
    const firstPool = sex === "female" ? FIRST_FEMALE : FIRST_MALE;
    const mid = midPool[Math.floor(rand() * midPool.length)];
    const first = firstPool[Math.floor(rand() * firstPool.length)];
    const fullName = `${last} ${mid} ${first}`;
    const pad = String(i).padStart(4, "0");
    const email = `seed.cust.${pad}@${SEED_EMAIL_DOMAIN}`;
    const phone = `09${String(10000000 + i).slice(-8)}`;
    const loc = CITIES[i % CITIES.length];
    const createdAt = new Date(baseTime + Math.floor(rand() * 365 * 86400000));
    users.push({
      email,
      fullName,
      sex,
      phone,
      role: "customer",
      status: "active",
      avatar_url: "/assets/atelier/default-avatar.svg",
      createdAt,
      legal_consents: {
        terms_accepted: true,
        privacy_accepted: true,
        marketing_accepted: i % 3 === 0,
        policy_version: SEED_PROVENANCE,
        recorded_at: createdAt,
      },
      addresses: [
        {
          name: "Tư gia",
          firstName: first,
          lastName: last,
          fullName,
          email,
          phone,
          city: loc.city,
          districtCode: loc.district,
          wardCode: loc.ward,
          addressDetail: `${10 + (i % 180)} ${loc.street}`,
          country: "Việt Nam",
          isDefault: true,
        },
      ],
    });
  }
  return users;
}

export function detectProductDomain(product = {}) {
  const text = `${product.name || ""} ${product.slug || ""} ${product.description || ""}`.toLowerCase();
  if (/túi|tui-xach|bag|clutch|tote|ví|wallet/.test(text)) return "bag";
  if (/vest|blazer|suit/.test(text)) return "blazer";
  if (/sơ mi|so-mi|shirt|blouse/.test(text)) return "shirt";
  if (/quần|quan-au|trouser|pant|jean/.test(text)) return "trouser";
  if (/váy|đầm|vay-dam|dress|skirt/.test(text)) return "dress";
  if (/khoác|coat|jacket|trench|măng tô/.test(text)) return "coat";
  return "accessory";
}

const DOMAIN_OPENERS = {
  bag: [
    "Chất liệu da của túi mềm và đứng phom hơn mình nghĩ",
    "Dây xích đeo vai chắc chắn, khoá kim loại sáng và không bị xỉn",
    "Ngăn chứa vừa điện thoại, ví ngắn và son rất gọn cho đi tiệc lẫn đi làm",
    "Màu sắc ngoài đời tinh tế, dễ phối cùng đầm tối giản hoặc blazer",
  ],
  blazer: [
    "Phom vai dựng chuẩn, mặc lên tôn dáng và không bị cứng phần nách",
    "Đường may ve áo và lớp lót bên trong rất chỉn chu, ít nhăn khi ngồi lâu",
    "Chất vải có độ rủ nhẹ, mặc đi họp hay khoác ngoài sơ mi đều thanh lịch",
    "Màu sắc chuẩn ảnh studio, giữ phom tốt sau khi giặt hấp",
  ],
  shirt: [
    "Chất vải thoáng mát, bề mặt mịn và không bị lộ nội y dưới ánh sáng mạnh",
    "Cổ áo và hàng cúc may rất khéo, sơ vin vào quần âu gọn gàng cả ngày",
    "Phom áo vừa vặn theo bảng size, tay áo rủ tự nhiên",
    "Ít nhăn sau khi giặt nhẹ, mặc đi làm rất lịch sự",
  ],
  trouser: [
    "Cạp quần ôm vừa bụng, phần ống đứng che khuyết điểm chân rất tốt",
    "Vải dày dặn vừa phải, co giãn nhẹ nên đi lại hay ngồi làm việc thoải mái",
    "Độ dài ống quần chuẩn, phối cùng giày cao gót hay loafer đều hợp",
    "Đường ly quần sắc nét, giữ dáng tốt suốt cả ngày",
  ],
  dress: [
    "Phom đầm tôn eo nhẹ nhàng, độ dài vừa phải rất thanh lịch khi dự tiệc",
    "Chất liệu mềm mại, lớp lót mịn không gây bí da khi mặc nhiều giờ",
    "Đường cắt cúp ngực và lưng ôm vừa vặn, không bị tuột khi di chuyển",
    "Lên dáng rất sang, chụp ảnh ngoài trời màu sắc lên chuẩn",
  ],
  coat: [
    "Áo khoác giữ ấm tốt nhưng không quá nặng vai, lớp lót mịn",
    "Phom dáng dài sang trọng, ve cổ và đường khuy hoàn thiện tỉ mỉ",
    "Mặc ngoài áo len mỏng hay blazer đều vừa vặn, không bị cộm",
    "Chất liệu dày dặn, chống gió ổn khi đi buổi tối",
  ],
  accessory: [
    "Hoàn thiện bề mặt tinh xảo, đóng gói hộp chỉn chu phù hợp làm quà tặng",
    "Chất liệu cầm chắc tay, chi tiết kim loại sáng và sắc nét",
    "Thiết kế tối giản dễ phối với nhiều bộ trang phục công sở và dạo phố",
    "Kích thước gọn nhẹ đúng mô tả, dùng hằng ngày rất tiện",
  ],
};

const RATING_TONES = {
  5: [
    "Rất hài lòng với chất lượng tổng thể, xứng đáng mức giá tại Atelier Vérité.",
    "Trải nghiệm nhận hàng chỉn chu, sẽ tiếp tục ủng hộ bộ sưu tập mới.",
    "Hoàn toàn ưng ý từ chất liệu đến đường hoàn thiện.",
  ],
  4: [
    "Tổng thể rất đẹp, chỉ là giao hàng hơi chậm một ngày so với dự kiến.",
    "Chất lượng tốt, phom đẹp; màu thực tế hơi trầm hơn ảnh một chút nhưng vẫn sang.",
    "Đóng gói cẩn thận, chất liệu ổn áp trong tầm giá.",
  ],
  3: [
    "Thiết kế ổn và lịch sự, tuy nhiên chất liệu chưa thật sự vượt trội như kỳ vọng.",
    "Phom vừa nhưng cần ủi nhẹ trước khi mặc để lên dáng đẹp nhất.",
  ],
  2: [
    "Màu sắc hơi lệch nhẹ so với màn hình và hộp giao hơi móp góc.",
    "Kích thước thực tế hơi nhỏ hơn cảm nhận ban đầu của mình.",
  ],
  1: [
    "Trải nghiệm chưa như mong đợi do giao nhầm kích cỡ cần đổi lại, mong shop kiểm tra kỹ hơn.",
  ],
};

// Target distribution: 5★ ~58%, 4★ ~24%, 3★ ~10%, 2★ ~5%, 1★ ~3%
export function sampleSeedRating(rand) {
  const r = rand();
  if (r < 0.58) return 5;
  if (r < 0.82) return 4;
  if (r < 0.92) return 3;
  if (r < 0.97) return 2;
  return 1;
}

export function buildReviewComment(product, rating, index) {
  const domain = detectProductDomain(product);
  const openers = DOMAIN_OPENERS[domain] || DOMAIN_OPENERS.accessory;
  const tones = RATING_TONES[rating] || RATING_TONES[5];
  const opener = openers[index % openers.length];
  const tone = tones[(index * 3 + rating) % tones.length];
  const raw = `${product.name ? `[${product.name}] ` : ""}${opener}. ${tone}`;
  return raw.slice(0, 490);
}

export function targetReviewCountForTier(tier, maxUniqueBuyers, rand) {
  const ranges = {
    bestseller: [300, 1000],
    popular: [100, 300],
    medium: [30, 100],
    new: [10, 30],
  };
  const [min, max] = ranges[tier] || ranges.new;
  const raw = Math.floor(min + rand() * (max - min + 1));
  return Math.min(raw, maxUniqueBuyers);
}
