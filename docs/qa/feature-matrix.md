# Ma Trận Tính Năng & Kế Hoạch Kiểm Thử — Atelier Vérité (404Studio)

> Tài liệu kiểm kê toàn bộ routes backend, trang frontend (Storefront + Account + Admin), background jobs, và các tính năng AI.  
> Quy ước mức ưu tiên: **P0** (Nghiệp vụ cốt lõi / An toàn / AI trọng tâm), **P1** (Quan trọng), **P2** (Bổ trợ / Nội dung).  
> Trạng thái kiểm thử hiện tại: `[x] Đã test` | `[~] Test một phần / đang bổ sung` | `[ ] Chưa test (Pha 2 mở rộng sau Pha 3)`.

## 0. Danh sách việc bổ sung Pha 2 (chạy sau Pha 3)
- [ ] Luồng giỏ hàng → checkout → đơn hàng (mock thanh toán/giao hàng)
- [ ] Nhất quán giá/tồn kho/giá sale giữa danh sách, chi tiết, giỏ, checkout, đơn
- [ ] Hết hạn sale (giá tự về gốc ở mọi nơi)
- [ ] Đặt hàng đồng thời không bán quá số lượng (trên `atelier_qa_mongo_rs`)
- [ ] Cá nhân hóa trang chủ (khách mới vs khách quen vs từ chối theo dõi vs Xóa dữ liệu gợi ý)
- [ ] Đánh giá (gửi → admin duyệt → ghim → hiện vòng elip trang chủ)
- [ ] Import Excel (dry-run kiểm tra → xác nhận → nhập lại không cộng đôi)
- [ ] Thao tác Admin thêm/sửa sản phẩm và biến thể (SKU tự sinh, ảnh)

---

## 1. Tính năng AI & Cá nhân hóa (Trọng tâm Pha 3)

| Tính năng | Route / Trang / Service | Đã có test chưa | Loại test cần | Mức ưu tiên |
| :--- | :--- | :--- | :--- | :--- |
| **Customer Stylist AI Chat** | `POST /api/ai/chat`, `POST /api/customer-ai/chat`, `AiAssistantModal` | Unit mock (`ragAndChatResilience.test.js`, `customerAiMarkdown.test.tsx`) | AI Eval (Golden Set, tất định DB, LLM-Judge), API Security, E2E | **P0** |
| **Admin AI Copilot Chat** | `POST /api/admin/ai/chat`, `/api/ai/admin/chat`, `AdminAiSidebar`, `ProductAiCopilotPanel` | Unit + Integration (`adminAi.test.js`, `adminAiInventory.test.js`, `adminConfirmation.qa.integration.node.test.mjs`) | AI Eval (Golden Set, 6 ca hồi quy bắt buộc, đối chiếu chéo UI, RBAC, prompt injection) | **P0** |
| **Admin AI Action Confirmation (Level 3)** | `POST /api/admin/ai/confirm-action`, `POST /api/admin/ai/cancel-action` | Integration + E2E (`adminAi.confirmation.acceptance.real.spec.ts`) | API Security, E2E, AI Eval tool-calling gate | **P0** |
| **Semantic Search AI** | `GET/POST /api/ai/search`, `POST /api/customer-ai/search`, `/search` | Unit (`ragAndChatResilience.test.js`) | AI Eval (relevance, không bịa SKU/giá), API | **P0** |
| **So sánh sản phẩm AI** | `POST /api/ai/compare`, `POST /api/customer-ai/compare`, `AiProductComparisonModal` | Unit (`productInsights.test.js`) | AI Eval (giá/tồn kho đúng DB, không bịa), E2E | **P1** |
| **Tư vấn Size AI** | `POST /api/ai/size-consult`, `POST /api/customer-ai/size-consult`, `POST /api/size-recommendations` | Unit (`productInsights.test.js`) | AI Eval (khớp size chart DB), API | **P1** |
| **Tóm tắt Đánh giá AI** | `GET /api/ai/reviews/summary/:productId`, `GET /api/customer-ai/reviews/summary/:productId` | Unit (`productAndReviewSummary.test.ts`) | AI Eval (không bịa review, lọc review ẩn), API | **P1** |
| **Gợi ý Phối đồ (Complete the Look)** | `GET /api/outfits/*`, `CompleteTheLookSection` | Unit (`outfit.service.test.js`, `completeTheLookSection.test.tsx`) | E2E, API, kiểm tra sản phẩm gợi ý còn hàng | **P1** |
| **Gợi ý "Bạn có thể thích" & Cá nhân hóa** | `GET /api/recommendations/*`, `GET /api/customer-ai/recommendations/*`, `HomePage`, `ProductDetailPage` | Unit (`recommendation_cold_start.test.js`) | E2E (khách mới vs khách quen vs từ chối theo dõi + Xóa dữ liệu gợi ý), API | **P0** |
| **Admin AI Intelligence Center (7 modules)** | `/api/admin/ai/intelligence/*` (Product Content/SEO, Business Analyst, Inventory Forecast, Support Assistant, Fraud Detection, Review Moderation, Smart Pricing), `/admin/ai-intelligence` | Unit + E2E (`adminAiIntelligence.test.tsx`, `adminAi.analytics.acceptance.real.spec.ts`) | AI Eval (Analyst SQL/Mongo truth, Inventory forecast khớp tồn kho), RBAC, E2E | **P0** |
| **Admin AI Creative Studio & Image Gen** | `/api/admin/ai/designs*`, `/api/admin/ai/images/upload`, `/api/admin/ai/vision/analyze`, `generateAdminAiImageController` | Integration + E2E (`creativeStudio.*.acceptance.real.spec.ts`, `adminImageGeneration.contract.test.js`) | API Security (upload giả đuôi, SSRF), E2E | **P1** |
| **AI Service (Microservice)** | `ai-service` (`POST /chat`, `/health/*`) + `/api/internal/ai/*` (HMAC) | Unit (`ai-service/src/test/*.test.ts` — 47 tests) | Contract test, Replay/Live AI Eval | **P1** |

---

## 2. Backend Routes (API Nghiệp vụ & Hệ thống)

| Nhóm / Tính năng | Route Prefix | Đã có test chưa | Loại test cần | Mức ưu tiên |
| :--- | :--- | :--- | :--- | :--- |
| **Health & QA Context** | `/api/health`, `/api/health/liveness`, `/api/health/readiness`, `/api/admin/ai/qa-context` | Có (`qaSuiteGuard.node.test.mjs`) | API smoke | **P0** |
| **Xác thực & Tài khoản** | `/api/auth/*`, `/api/user/*` | Unit + E2E (`auth.route.test.js`, `user_lock_and_login.test.js`, `authRefreshTokenFlow.spec.ts`) | API (register, login, refresh, OTP, rate limit), E2E, Security | **P0** |
| **Sản phẩm & Biến thể** | `/api/products/*`, `/api/product_variants/*` | Unit + E2E (`productAdminForm.service.test.js`, `adminProductVariants.spec.ts`) | API (lọc, phân trang 30/trang, SKU tự sinh, XSS), E2E, Data Consistency | **P0** |
| **Danh mục & Bảng Size** | `/api/categories/*`, `/api/size-charts/*`, `/api/admin/size-charts/*` | E2E (`adminExcelAndCategoryImages.spec.ts`) | API CRUD + RBAC, E2E | **P1** |
| **Import Excel (Sản phẩm & Kho)** | `/api/admin/import/*`, `/api/admin/products/import/*` | Unit (`importFramework.test.js`, `productExcel.test.js`) | API Security (Excel formula injection, dry-run/confirm idempotent), E2E | **P0** |
| **Kho hàng & Phiếu nhập** | `/api/inventory/*`, `/api/admin/inventory/*`, `/api/checkout/*` | Integration (`stockReceipt.integration.node.test.mjs`, `checkoutAtomicity.qa.integration.node.test.mjs`) | API (tồn kho, nhập lại không cộng đôi, đặt giữ hàng đồng thời), E2E | **P0** |
| **Giỏ hàng & Checkout** | `/api/cart/*`, `/api/cart_items/*`, `/api/order/*`, `/api/order_items/*` | Integration (`cartOwnership.qa.integration.node.test.mjs`, `orderOwnership.qa.integration.node.test.mjs`) | API (IDOR, giá sale khớp, race condition tồn kho), E2E | **P0** |
| **Thanh toán (Sandbox/Mock)** | `/api/payments/*` | Unit | API (mock callback/IPN, không gọi cổng thật), E2E | **P0** |
| **Chiến dịch & Sale có hạn** | `/api/campaigns/*`, `/api/admin/campaigns/*`, `/api/sales/*`, `/api/admin/sales/*` | Unit (`sale.service.test.js`, `sale.route.test.js`) | API (hết hạn sale giá về gốc, đếm ngược server time), E2E | **P0** |
| **Voucher & Ví ưu đãi** | `/api/vouchers/*`, `/api/me/vouchers` | Unit | API (lưu/áp mã, điều kiện minOrder, rate limit), E2E | **P0** |
| **Đánh giá sản phẩm** | `/api/reviews/*`, `/api/admin/reviews/*` | Unit (`review.route.test.js`) | API (XSS comment, duyệt/ghim/ẩn), E2E | **P1** |
| **Yêu thích (Wishlist)** | `/api/favorites/*` | Unit (`wishlistStore.test.ts`) | API, E2E | **P2** |
| **Phân quyền RBAC & Nhật ký** | `/api/admin/*` (`role.route.js`), `/api/admin/ai/settings` | Unit (`rbac.middleware.test.js`) | API Security (403 mọi endpoint trái quyền), E2E | **P0** |
| **Vận chuyển (GHN Sandbox/Mock)** | `/api/shipping/*` | Chưa đầy đủ | API (mock GHN, tính phí, trạng thái) | **P1** |
| **Tracking, Privacy & Consent** | `/api/events/*`, `/api/tracking/*`, `/api/privacy/*`, `/api/search/*`, `/api/experiments/*` | Unit (`tracking_pipeline_e2e.test.js`) | API (rate limit events, xóa dữ liệu gợi ý, từ chối theo dõi), E2E | **P0** |
| **Upload & Media** | `/api/upload/*` | Integration (`uploadSecurity.qa.integration.node.test.mjs`) | API Security (upload giả đuôi magic bytes, SSRF URL ảnh) | **P0** |
| **CMS, Banner, Editorial, Loyalty, Support, Chat** | `/api/banners/*`, `/api/pages/*`, `/api/lookbooks/*`, `/api/page-sections/*`, `/api/settings/*`, `/api/collections/*`, `/api/journal/*`, `/api/support/*`, `/api/appointments/*`, `/api/loyalty/*`, `/api/chat/*`, `/api/admin/*` (communication) | Unit một phần (`editorial.controller.test.js`, `communication.socket.test.js`, `loyaltySystem.test.ts`) | API smoke + RBAC, E2E | **P1** |

---

## 3. Frontend Pages (Storefront, Account & Admin)

### 3.1. Storefront & Khách hàng
| Tính năng / Trang | Route Frontend | Đã có test chưa | Loại test cần | Mức ưu tiên |
| :--- | :--- | :--- | :--- | :--- |
| **Trang chủ** | `/` | Unit từng section | E2E (hero tự chuyển, danh mục cuộn bậc, Mới về = 20 sp, gợi ý mới/quen/từ chối, voucher, sale countdown, elip đánh giá), Visual/A11y/Lighthouse | **P0** |
| **Danh sách sản phẩm** | `/products`, `/shop/:category` | Unit (`productsPaginationLimit.test.tsx`) | E2E (30 sp/trang, lọc, sắp xếp, phân trang URL), Visual/A11y/Lighthouse | **P0** |
| **Chi tiết sản phẩm** | `/products/:slug` | Unit (`productDetailSection1.test.tsx`, `productStoryDeckSection.test.tsx`) | E2E (đổi mẫu/giá/ảnh/size/tồn, size hết hàng, gallery lặp vô hạn, bảng mua không che ảnh, khối thông tin, đánh giá, phối đồ, Bạn có thể thích), Visual/Lighthouse | **P0** |
| **Sale & Vouchers** | `/sale`, `/vouchers` | Unit | E2E (sao chép/lưu/áp mã, hết hạn sale về giá gốc) | **P0** |
| **Giỏ hàng & Checkout & Kết quả** | `/cart`, `/checkout`, `/order-success`, `/payment/:id`, `/payment-result` | Unit + E2E (`cartDrawerUi.spec.ts`) | E2E (đồng bộ giá sale, tồn kho, áp voucher, đặt hàng), Security | **P0** |
| **Đăng nhập / Đăng ký / Quên MK / OTP** | `/login`, `/register`, `/forgot-password`, `/reset-password/:token`, `/verify-otp` | E2E (`authRefreshTokenFlow.spec.ts`) | E2E (luồng thành công + lỗi + rate limit) | **P0** |
| **Tài khoản khách hàng** | `/account`, `/account/orders`, `/account/orders/:id`, `/account/addresses`, `/account/settings`, `/account/coupons`, `/account/loyalty` | Chưa có E2E | E2E (xem đơn, hủy đơn, "Xóa dữ liệu gợi ý", IDOR) | **P0** |
| **Tìm kiếm, Bộ sưu tập, Lookbook, Wishlist, Tra cứu đơn** | `/search`, `/collections`, `/collections/:slug`, `/lookbooks`, `/wishlist`, `/order-lookup`, `/reviews/create` | Unit một phần | E2E + Visual/A11y | **P1** |
| **Nội dung, Hỗ trợ & Pháp lý** | `/about`, `/journal`, `/journal/:slug`, `/contact`, `/support`, `/privacy-policy`, `/terms-of-service`, `/cookie-policy`, `/returns-refunds`, `/data-privacy`, `/data-privacy/request`, `/403`, `/404` | Unit (`atelierJournal.test.tsx`) | E2E smoke + kiểm tra nội dung chính sách khớp AI FAQ | **P1** |

### 3.2. Admin Portal (`/admin/*`)
| Tính năng / Trang | Route Frontend | Đã có test chưa | Loại test cần | Mức ưu tiên |
| :--- | :--- | :--- | :--- | :--- |
| **Dashboard & AI Intelligence** | `/admin`, `/admin/ai-intelligence` | Unit + E2E (`adminDashboardUx08b.test.tsx`, `adminAi.*.spec.ts`) | E2E, RBAC, đối chiếu số liệu AI | **P0** |
| **Quản lý Sản phẩm & Biến thể** | `/admin/products`, `/admin/products/new`, `/admin/products/:id/edit` | Unit + E2E (`adminProductsPage.test.tsx`, `adminProductVariants.spec.ts`) | E2E (thêm/sửa biến thể, SKU tự sinh, ảnh, bộ lọc Hết hàng/Sắp hết khớp DB & AI) | **P0** |
| **Danh mục & Bảng Size** | `/admin/categories`, `/admin/size-charts` | E2E một phần | E2E CRUD + RBAC | **P1** |
| **Kho hàng & Nhập Excel** | `/admin/inventory`, `/admin/inventory/receipts/:id`, `/admin/inventory/suppliers`, `/admin/inventory/movements` | Unit (`adminInventory.test.tsx`) | E2E (nhập kho, import Excel kiểm tra/xác nhận/nhập lại không cộng đôi) | **P0** |
| **Đơn hàng** | `/admin/orders` | E2E (`adminOrderAndAnalyticsExport.spec.ts`) | E2E (đổi trạng thái, hủy đơn hoàn kho) | **P0** |
| **Kiểm duyệt Đánh giá** | `/admin/reviews` | Chưa có E2E | E2E (duyệt, ghim lên trang chủ, ẩn) | **P1** |
| **Voucher & Chiến dịch Sale** | `/admin/coupons`, `/admin/campaigns`, `/admin/campaigns/new`, `/admin/campaigns/:id`, `/admin/campaigns/:id/edit` | E2E (`campaignPopup.spec.ts`) | E2E | **P0** |
| **Khách hàng, Chat CSKH, Loyalty** | `/admin/customers`, `/admin/chats`, `/admin/loyalty*` | Unit + E2E (`adminCustomerLock.test.tsx`, `adminChatsViewport.spec.ts`) | E2E + RBAC | **P1** |
| **Phân quyền RBAC, Cài đặt, CMS, Chính sách, Tracking** | `/admin/roles`, `/admin/settings`, `/admin/journal`, `/admin/page-builder*`, `/admin/policies*`, `/admin/tracking*` | Unit + E2E (`adminRolePermissions.test.ts`, `adminPolicyAndTracking.spec.ts`) | E2E (mỗi vai trò chỉ thấy/làm phần được phép, nhật ký thao tác) | **P0** |

---

## 4. Background Jobs & Cron (`backend/src/cron/`, `backend/src/queues/`)

| Job / Worker | File nguồn | Đã có test chưa | Loại test cần | Mức ưu tiên |
| :--- | :--- | :--- | :--- | :--- |
| **Campaign Cron** | `backend/src/cron/campaign.cron.js` | Chưa | Unit/Integration (kích hoạt & kết thúc campaign đúng giờ, xóa cache) | **P0** |
| **Order Cron** | `backend/src/cron/order.cron.js` | Chưa | Unit/Integration (hết hạn đơn chưa thanh toán / hoàn giữ kho) | **P1** |
| **Voucher Cron** | `backend/src/cron/voucher.cron.js` | Chưa | Unit/Integration (hết hạn voucher) | **P1** |
| **Email Worker** | `backend/src/queues/workers/email.worker.js` | Chưa | Integration (mock transport, không gửi email thật) | **P1** |
| **Tracking Worker** | `backend/src/queues/workers/tracking.worker.js` | Unit (`tracking_pipeline_e2e.test.js`) | Integration (BullMQ + Redis QA) | **P1** |
| **Vector Sync Worker** | `backend/src/modules/ai/queues/vectorSync.queue.js` | Unit | Integration (local fallback embedding trong QA) | **P1** |
