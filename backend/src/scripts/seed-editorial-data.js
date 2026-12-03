import path from "path";
import dotenv from "dotenv";
import mongoose from "mongoose";
import {
  EditorialCollection,
  JournalArticle,
  StoreSupportInfo,
} from "../modules/editorial/editorial.model.js";

dotenv.config({ path: path.resolve("backend/.env") });

const COLLECTIONS_SEED = [
  {
    slug: "noir-absolu",
    title: "Noir Absolu (Sắc Đen Tuyệt Đối)",
    subtitle: "Buổi trình diễn Runway Thu / Đông 2026",
    season: "Thu / Đông",
    year: "2026",
    heroImage: "https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=1800&q=85",
    editorialQuote: "“Màu đen không phải là sự vắng bóng của ánh sáng, mà là sự chưng cất sâu sắc nhất của nó. Trong tĩnh lặng của bóng tối, từng đường may cất lên tiếng nói với sự minh định tuyệt đối.”",
    description: "Noir Absolu rũ bỏ những chi tiết thừa thãi để tôn vinh phom dáng hình học thuần khiết, tỷ lệ bề thế và trọng lượng xúc giác của len lông cừu Ý hai mặt, lụa thô và phụ kiện gỗ sồi mun.",
    lookbookImages: [
      "https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=1200&q=85",
    ],
    productSlugs: ["sculpted-wool-coat", "oversized-double-breasted-suit", "sculptural-chiffon-cape-gown"],
    order: 1,
  },
  {
    slug: "sculptural-wardrobe",
    title: "The Sculptural Wardrobe (Tủ Đồ Điêu Khắc)",
    subtitle: "May mặc Kiến trúc Đương đại Tuyển tập II",
    season: "Bộ sưu tập vĩnh cửu",
    year: "2026",
    heroImage: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=1800&q=85",
    editorialQuote: "“Thời trang như một tác phẩm điêu khắc có thể khoác lên người. Y phục khắc họa khoảng không gian âm xung quanh cơ thể đồng thời giải phóng sự uyển chuyển khi chuyển động.”",
    description: "Xây dựng dựa trên nguyên lý chủ nghĩa thô mộc hiện đại và giải phẫu may đo. Tích hợp gọng thép định hình xoắn ốc, cầu vai vươn cantilever và các nếp ly kiến trúc sâu.",
    lookbookImages: [
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1502716119720-b23a93e5fe1b?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1485230895905-ec40ba36b9bc?auto=format&fit=crop&w=1200&q=85",
    ],
    productSlugs: ["sculptural-corset-blazer", "wide-pleated-trousers", "sculpted-collar-cashmere-knit"],
    order: 2,
  },
  {
    slug: "chroma-silk",
    title: "Chroma & Liquid Silk (Sắc Độ & Lụa Dòng Nước)",
    subtitle: "Đầm dạ hội dòng chảy và kỹ nghệ rủ vải cắt xéo",
    season: "Resort / Dạ tiệc",
    year: "2026",
    heroImage: "https://images.unsplash.com/photo-1566174053879-31528523f8ae?auto=format&fit=crop&w=1800&q=85",
    editorialQuote: "“Nhẹ bẫng, óng ả và biến ảo như dòng chảy thủy ngân. Lụa tơ tằm buông rủ với nhịp điệu thong dong của dòng nước mát.”",
    description: "Nghiên cứu về chuyển động vật lý của lụa dâu tằm hữu cơ charmeuse định lượng 30-momme. Cắt trên đường chéo góc 45 độ chuẩn mực, mỗi chiếc đầm ôm lấy cơ thể với ánh sáng óng ả.",
    lookbookImages: [
      "https://images.unsplash.com/photo-1566174053879-31528523f8ae?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1611591475152-4783113837af?auto=format&fit=crop&w=1200&q=85",
    ],
    productSlugs: ["liquid-silk-evening-dress", "sculptural-gold-cuff"],
    order: 3,
  },
  {
    slug: "metamorphic-leather",
    title: "Metamorphic Leather (Da Thuộc Biến Hình)",
    subtitle: "Da thuộc thủ công, lông cừu Merino và kim hoàn đúc tay",
    season: "Thu / Đông",
    year: "2026",
    heroImage: "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=1800&q=85",
    editorialQuote: "“Da thật là một sinh thể sống. Nó ghi lại dấu ấn của thời gian, ánh nắng ấm áp và từng thói quen của người chủ nhân.”",
    description: "Da bê Box Pháp hiếm, da cừu Merino Tây Ban Nha và da cừu plongé mềm mại được tạo tác bởi các nghệ nhân truyền đời tại Florence, Lyon và Sabae.",
    lookbookImages: [
      "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1516257984-b1b4d707412e?auto=format&fit=crop&w=1200&q=85",
    ],
    productSlugs: ["obsidian-leather-tote", "sculpted-shearling-flight-jacket", "minimalist-leather-overshirt"],
    order: 4,
  },
  {
    slug: "monochrome-brutalism",
    title: "Monochrome Brutalism (Chủ Nghĩa Thô Mộc Đơn Sắc)",
    subtitle: "Chất cảm mộc, thớ dệt bề thế và đế giày nguyên khối",
    season: "Bộ sưu tập Đông",
    year: "2026",
    heroImage: "https://images.unsplash.com/photo-1520639888713-7851133b1ed0?auto=format&fit=crop&w=1800&q=85",
    editorialQuote: "“Len dệt thớ dày và bốt góc cạnh kiên cố bắt nguồn từ phong thái kiến trúc không khoan nhượng.”",
    description: "Nổi bật với cashmere Mông Cổ 4 sợi dày dặn, acetate Takiron Nhật Bản 10mm và bốt da mông ngựa khâu Goodyear với gót vát kiến trúc.",
    lookbookImages: [
      "https://images.unsplash.com/photo-1520639888713-7851133b1ed0?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1614676471928-2ed0ad1061a4?auto=format&fit=crop&w=1200&q=85",
      "https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&w=1200&q=85",
    ],
    productSlugs: ["heavy-ribbed-cashmere-turtleneck", "sculpted-monolith-chelsea-boots", "architectural-sunglasses"],
    order: 5,
  },
];

const JOURNAL_SEED = [
  {
    slug: "the-architecture-of-draping",
    title: "Kiến Trúc Của Sự Buông Rủ: Hình Thể Trong Chuyển Động Vĩnh Cửu",
    excerpt: "Nghiên cứu sâu sắc bên trong xưởng may Paris khám phá cách những đường cắt xéo giải phóng phom dáng khỏi sự gò bó cơ học.",
    category: "Ghi chép Atelier",
    author: "Geneviève Laurent, Giám đốc Sáng tạo",
    date: "18/10/2026",
    readTime: "6 phút đọc",
    coverImage: "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=1600&q=85",
    sections: [
      {
        heading: "Ranh Giới Giữa Cấu Trúc Và Sự Tự Do",
        paragraph: "Trong may đo cổ điển Pháp, trang phục thường tìm cách uốn nắn cơ thể — ép buộc vải vóc vào những cấu trúc hình học bất di bất dịch. Tại Atelier Vérité, chúng tôi đảo ngược giáo điều lịch sử này. Chúng tôi không hỏi vải vóc có thể ép cơ thể làm gì, mà tìm kiếm sự cân bằng động học tự nhiên khi trọng lực trở thành người cộng sự lớn nhất.",
        quote: "“Sự xa xỉ đích thực không hề gò bó; nó ban tặng cảm giác nhẹ bẫng cho tâm hồn.”",
      },
      {
        heading: "Kỹ Thuật Cắt Xéo Vải: Vật Lý Và Triết Học",
        paragraph: "Cắt vải theo góc chéo 45 độ biến những sợi dệt cứng cáp thành một lớp màng sống động, phản hồi linh hoạt theo từng chuyển động. Trong thiết kế Đầm Lụa Dòng Nước FW26 của chúng tôi, hơn 11 mét lụa dâu tằm 30-momme được ghim hoàn toàn bằng tay trên ma-nơ-canh giải phẫu cổ điển suốt bốn ngày ròng rã.",
        image: "https://images.unsplash.com/photo-1566174053879-31528523f8ae?auto=format&fit=crop&w=1200&q=85",
      },
      {
        heading: "Sự Vĩnh Cửu Của Dáng Hình Tĩnh Lặng",
        paragraph: "Cam kết sáng tạo chậm đồng nghĩa với việc từ chối sự đào thải theo mùa. Khi một phom dáng đạt đến sự hài hòa giữa tỷ lệ và sự thoải mái, nó vượt lên khỏi chu kỳ ngắn ngủi của thời trang nhanh để trở thành một tác phẩm trường tồn trong tủ đồ của giới mộ điệu.",
      },
    ],
    order: 1,
  },
  {
    slug: "behind-the-silk-lyon-ateliers",
    title: "Phía Sau Những Thớ Lụa: Khung Dệt Thế Kỷ Bên Bờ Sông Rhône",
    excerpt: "Hành trình tới Lyon gặp gỡ những nghệ nhân dệt bậc thầy gìn giữ kỹ thuật jacquard và lụa dâu tằm từ thế kỷ 18.",
    category: "Nghệ thuật thủ công",
    author: "Henri Duprès",
    date: "29/09/2026",
    readTime: "8 phút đọc",
    coverImage: "https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=1600&q=85",
    sections: [
      {
        heading: "Nước, Bầu Khí Quyển Và Những Sợi Chỉ",
        paragraph: "Tại Lyon, nghề dệt lụa gắn liền với khí hậu vi mô cũng như thiên tài cơ khí. Độ ẩm tinh tế dọc theo dòng sông Rhône ngăn những sợi tơ tằm thô siêu nhỏ bị tưa khi chúng lướt qua những con thoi cổ phục chế với tốc độ hàng trăm nhịp mỗi phút.",
      },
      {
        heading: "Chuẩn Mực Định Lượng 30-Momme",
        paragraph: "Trong khi y phục thương mại hiếm khi vượt quá định lượng 16-momme, Atelier Vérité đặt hàng mật độ 30-momme phi thường. Kết quả là thớ lụa có độ đầm tay tuyệt hảo, khả năng che phủ kín đáo và độ bắt sáng óng ánh tựa dòng thủy ngân nguội.",
        image: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=1200&q=85",
      },
    ],
    order: 2,
  },
  {
    slug: "monochrome-brutalism-fw26",
    title: "Chủ Nghĩa Thô Mộc Đơn Sắc: Giải Phẫu Mùa Thu/Đông 2026",
    excerpt: "Khám phá cuộc đối thoại điêu khắc giữa kiến trúc bê tông hiện đại và những phom dáng bề thế của bộ sưu tập runway.",
    category: "Chiến dịch",
    author: "Clara Moreau",
    date: "14/08/2026",
    readTime: "5 phút đọc",
    coverImage: "https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=1600&q=85",
    sections: [
      {
        heading: "Tuyên Ngôn Của Chủ Nghĩa Hiện Đại",
        paragraph: "Ghi hình tại Khu phức hợp Barbican ở London và Biệt thự Savoye ở Poissy, chiến dịch FW26 khám phá sự cộng hưởng sâu sắc giữa bê tông thô và len lông cừu nguyên chất hai mặt dày dặn.",
        quote: "“Kiến trúc là tác phẩm điêu khắc để con người sinh sống; y phục là kiến trúc thân mật ôm ấp lấy cơ thể.”",
      },
    ],
    order: 3,
  },
];

const SUPPORT_INFO_SEED = {
  key: "default",
  faqs: [
    {
      id: "faq-1",
      category: "Đơn hàng & Concierge",
      question: "Làm thế nào để ủy thác một tác phẩm May Đo Riêng (Sur Mesure)?",
      answer: "Các tác phẩm Haute Couture và Sur Mesure của chúng tôi được chế tác riêng biệt theo yêu cầu của từng quý khách. Quý khách có thể đặt lịch tư vấn trực tuyến với xưởng may Paris hoặc đặt lịch thử đồ trực tiếp tại salon Place Vendôme. Mỗi tác phẩm may đo đòi hỏi từ 8 đến 14 tuần hoàn thiện thủ công.",
    },
    {
      id: "faq-2",
      category: "Đơn hàng & Concierge",
      question: "Các y phục có được sản xuất với số lượng giới hạn không?",
      answer: "Chính xác. Atelier Vérité chỉ sản xuất theo các đợt hữu hạn được đánh số seri riêng để ngăn chặn sự sản xuất thừa và bảo đảm độ hoàn mỹ của chất liệu dệt. Khi một mẻ nhuộm hoặc cuộn da cừu độc quyền được dùng hết, kiểu dáng đó sẽ được lưu trữ vĩnh viễn.",
    },
    {
      id: "faq-3",
      category: "Vận chuyển & Thuế quan",
      question: "Chính sách vận chuyển và hạn mức miễn phí là gì?",
      answer: "Chúng tôi cung cấp dịch vụ chuyển phát găng tay trắng miễn phí toàn cầu cho tất cả các đơn hàng từ 12.000.000 ₫ trở lên. Đơn hàng dưới mức này áp dụng phí chuyển phát cố định 850.000 ₫. Toàn bộ thuế nhập khẩu và bảo hiểm vận chuyển đều được Maison Vérité thanh toán trước.",
    },
    {
      id: "faq-4",
      category: "Vận chuyển & Thuế quan",
      question: "Thời gian giao hàng mất bao lâu?",
      answer: "Y phục may sẵn và phụ kiện đồ da được đóng gói và bàn giao trong vòng 24-48 giờ làm việc qua dịch vụ DHL Express hoặc Ferrari Logistics. Thời gian giao hàng thông thường từ 2-4 ngày làm việc tới châu Âu và Bắc Mỹ, và 3-5 ngày làm việc tới châu Á - Thái Bình Dương.",
    },
    {
      id: "faq-5",
      category: "Đổi trả & Bảo quản",
      question: "Chính sách đổi trả và chăm sóc trang phục như thế nào?",
      answer: "Chúng tôi áp dụng chính sách đổi trả miễn phí trong vòng 30 ngày kể từ ngày quý khách ký nhận kiện hàng. Y phục cần giữ nguyên vẹn tem niêm phong an ninh, chưa qua sử dụng, chưa giặt ủi và còn đầy đủ hộp gỗ tuyết tùng cùng mắc áo đi kèm.",
    },
    {
      id: "faq-6",
      category: "Thủ công & Đo kích cỡ",
      question: "Kích cỡ may đo Pháp (FR) và Ý (IT) được quy đổi như thế nào?",
      answer: "Bộ sưu tập nữ của chúng tôi tuân theo hệ số đo may đo truyền thống của Paris (từ FR 34 đến FR 42), trong khi đồ may đo nam áp dụng chuẩn của Milan (từ IT 46 đến IT 54). Quý khách vui lòng tham khảo Bảng Hướng Dẫn Đo Kích Cỡ chi tiết tính bằng cm để lựa chọn chuẩn xác.",
    },
  ],
  sizeChart: {
    women: [
      { fr: "34 FR", us: "0 US", bust: "80-83 cm", waist: "60-63 cm", hips: "86-89 cm" },
      { fr: "36 FR", us: "2-4 US", bust: "84-87 cm", waist: "64-67 cm", hips: "90-93 cm" },
      { fr: "38 FR", us: "6 US", bust: "88-91 cm", waist: "68-71 cm", hips: "94-97 cm" },
      { fr: "40 FR", us: "8 US", bust: "92-95 cm", waist: "72-75 cm", hips: "98-101 cm" },
      { fr: "42 FR", us: "10 US", bust: "96-100 cm", waist: "76-80 cm", hips: "102-106 cm" },
    ],
    men: [
      { it: "46 IT", us: "36 US", chest: "92-95 cm", waist: "78-81 cm", collar: "38 cm" },
      { it: "48 IT", us: "38 US", chest: "96-99 cm", waist: "82-85 cm", collar: "39 cm" },
      { it: "50 IT", us: "40 US", chest: "100-103 cm", waist: "86-89 cm", collar: "40 cm" },
      { it: "52 IT", us: "42 US", chest: "104-107 cm", waist: "90-93 cm", collar: "41 cm" },
      { it: "54 IT", us: "44 US", chest: "108-112 cm", waist: "94-98 cm", collar: "42 cm" },
    ],
  },
};

async function run() {
  const uri = process.env.MONGO_URI || process.env.MONGO_CONNECTIONSTRING;
  if (!uri) {
    console.error("Missing MONGO_URI or MONGO_CONNECTIONSTRING");
    process.exit(1);
  }
  await mongoose.connect(uri);

  for (const col of COLLECTIONS_SEED) {
    await EditorialCollection.updateOne({ slug: col.slug }, { $set: col }, { upsert: true });
  }
  for (const art of JOURNAL_SEED) {
    await JournalArticle.updateOne({ slug: art.slug }, { $set: art }, { upsert: true });
  }
  await StoreSupportInfo.updateOne({ key: "default" }, { $set: SUPPORT_INFO_SEED }, { upsert: true });

  console.log(
    JSON.stringify({
      collections: await EditorialCollection.countDocuments(),
      journalArticles: await JournalArticle.countDocuments(),
      supportInfoDocs: await StoreSupportInfo.countDocuments(),
    })
  );
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
