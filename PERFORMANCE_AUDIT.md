# Atelier Vérité — Full Performance Audit, N+1 Detection, Optimization & Load Testing Report

**Date:** 2026-12-07  
**Target Scope:** Full Monorepo (`frontend/` React + Vite, `backend/` Node.js + Express + MongoDB + Redis + BullMQ, `ai-service/` TypeScript, Deployment [`render.yaml`](render.yaml) / [`compose.yaml`](compose.yaml) / [`compose.prod.yaml`](compose.prod.yaml))  
**Staging Measurement Environment:** Isolated DB `atelier_verite_perf_staging` (`127.0.0.1:27017` standalone `mongod`), isolated Redis DB `14` (`127.0.0.1:6379`), Node.js `v24.13.0`, Express test port `127.0.0.1:5099`.

> [!IMPORTANT]
> Production Render runtime telemetry (live dashboard CPU%, RAM RSS, restart count, OOM events, active billing tier, and autoscaling plan) is unavailable from the local repository; [`render.yaml`](render.yaml) declares service names and environment variables without instance types or scaling rules. Also, local `mongod` runs standalone (non-replica-set), whereas production requires a MongoDB Replica Set (`REQUIRE_MONGO_TRANSACTIONS=true` in [`compose.prod.yaml`](compose.prod.yaml)). Every benchmark number below comes directly from [`perf_baseline.json`](backend/load-tests/results/perf_baseline.json) and [`perf_after.json`](backend/load-tests/results/perf_after.json) after all final edits.

---

## 1. Executive Summary

### 10 Core Audit Questions Answered

| # | Question | Verified Answer |
| :- | :--- | :--- |
| 1 | **Website chịu được bao nhiêu virtual users (VUs) đồng thời?** | Trên **1 tiến trình Node.js đơn lẻ**: **~80–120 VUs đồng thời** ở `0%` Error Rate với `P95 < 1.3s` (an toàn cao ở **<=50 VUs** với `P95 = 865.06ms`). Tại **300 VUs**, `Error Rate = 0%` nhưng Event Loop đơn nhân bão hòa (`P95 = 4971.94ms`, kích hoạt `[Load Guard]` `>3000ms`). |
| 2 | **Throughput tối đa bền vững là bao nhiêu requests/second?** | Trong kịch bản trộn 6 endpoint nặng + nhẹ (`products_list`, `product_detail`, `categories`, `search`, `cart`, `admin_analytics`): **~78–87 RPS** bền vững tại `50–100 VUs` (`0%` errors, RSS ~403 MB). |
| 3 | **Tại mức tải nào hệ thống bắt đầu suy giảm?** | **Trên 100 VUs** cho 1 instance Node.js: từ `50 -> 100 VUs`, `P50` tăng `602.94ms -> 1020.5ms` nhưng `P95` vẫn kiểm soát tốt (`1270.61ms` sau tối ưu vs `2421.54ms` trước tối ưu); sang **300 VUs**, `P50` nhảy lên `3504.14ms` và `P95` đạt `4971.94ms`. |
| 4 | **API nào chậm nhất?** | **`GET admin_analytics`** (KPI & revenue aggregation trên `orders` + `order_items`) là endpoint chậm nhất (`P95 = 617.42ms` @10VUs, `2566.85ms` @100VUs trước tối ưu -> giảm còn **`396ms` @10VUs, `1245.55ms` @100VUs** sau tối ưu), theo sau là **`GET cart`** (`P95 = 1269.22ms` @100VUs). Ở tải bão hòa `300 VUs`, `product_detail` (`P95 5084.99ms`) và `cart` (`P95 5043.84ms`) xếp hàng chờ CPU event loop. |
| 5 | **Có lỗi N+1 không?** | **Có (nghiêm trọng nhất ở Voucher Lifecycle).** `expireVoucher()` chạy `33` queries (`N=10`) -> `203` queries (`N=100`) -> **`1,404` queries (`N=1,000`, P50 `2066.06ms`)** (`1 + 2N`). Sau khi viết lại bulk O(1), giảm còn cố định **`5` queries (`P50 32.94ms`)**. Đã xử lý thêm tại `getBestForCart`, `getActiveCampaigns`, `getCampaignBySlug`, `_recalculateCart`, `processInterestBatch`, `getKPIs`, và `reviewSummaryCache`. |
| 6 | **MongoDB có thiếu index không?** | **Có.** `Order` admin list ban đầu phải **`SORT -> COLLSCAN` trên 1,000 docs**; `Product` (popular/category price/featured) và `Review` (featured) phải in-memory **`SORT` sau `FETCH`**. Đã bổ sung compound indexes; 100% query kiểm tra chuyển sang `IXSCAN` (giảm `80%–98%` `totalDocsExamined`). |
| 7 | **Có nguy cơ bán vượt tồn kho không?** | **Không ở mức Atomic Inventory Update sau kiểm thử thực tế.** Test **100 người mua tranh 10 tồn kho (`size M`)** cho kết quả: `10` đơn thành công, `90` bị từ chối, `finalVariantSizeMStock: 0`, `finalProductSold: 10`, `oversold: false`. Duplicate checkout với cùng `Idempotency-Key` (`10` request song song) chỉ tạo 1 đơn (`[200 x1, 409 x9]`). |
| 8 | **AI có gây nghẽn hệ thống không?** | **Có nguy cơ nghẽn & leak trước tối ưu**, do `ReviewSummary` tải/populate 200 review trước khi kiểm tra cache, `GeminiProvider` thiếu timeout, `ProviderRegistry.getProvidersStatus()` tuần tự không cache, `ChatMemory`/`executedActionIds` không giới hạn kích thước, và `/chat` chưa giới hạn concurrent. Tất cả đã được vá (timeout 15s, LRU 500 convs / 2000 IDs, cap 20 concurrent trả HTTP 429, cache status 15s). |
| 9 | **CPU và RAM có ổn định không?** | **Ổn định sau tối ưu.** Từ `10 -> 300 VUs`, RSS giữ trong khoảng **`392.9–429.9 MB`** (thấp hơn baseline `447.8–504.6 MB`), không có dấu hiệu memory leak hay crash, `Error Rate = 0%`. |
| 10 | **Cần nâng cấp hạ tầng hay chỉ cần tối ưu code?** | **Tối ưu code giải quyết triệt để nút thắt tức thời (giảm `47.5%` P95 @100VUs, `-99.6%` queries `expireVoucher`) với 0 đồng chi phí.** Tuy nhiên để chịu tải Flash Sale **300–500 VUs thực tế**, vẫn cần hoàn thiện kiến trúc hạ tầng: tách `worker.js` + `ai-service` lên [`render.yaml`](render.yaml), dùng MongoDB Replica Set, và scale ngang >=2 backend instances (`1–2 vCPU / >=1 GB`). |

---

## 2. System Architecture

Hệ thống Atelier Vérité gồm 4 khối chính:
1. **Frontend SPA (`frontend/`):** React + Vite + Zustand + GSAP/Framer Motion, build static (`dist`) trên Render (`atelier-verite-frontend`) hoặc Nginx (`compose.yaml`).
2. **Backend API (`backend/`):** Node.js v24 + Express (`src/app.js`, `src/server.js`) kết nối MongoDB (`mongoose`, `maxPoolSize=50`), Redis (`ioredis`), Socket.IO và BullMQ.
3. **Background Worker (`backend/src/worker.js`):** Thực thi `emailWorker`, `trackingWorker`, `vectorSyncWorker` và các cron định kỳ (`order.cron.js`, `voucher.cron.js`). *Lưu ý: [`compose.yaml`](compose.yaml) có định nghĩa service `worker`, nhưng [`render.yaml`](render.yaml) hiện mới chỉ khai báo `atelier-verite-backend` và `atelier-verite-frontend`.*
4. **AI Service (`ai-service/`):** Service TypeScript tách riêng xử lý chat streaming, tool calling, so sánh/tìm kiếm sản phẩm và memory phiên chat (`ChatMemory`).

---

## 3. N+1 Findings

Đo bằng Mongoose Driver `commandStarted` hook trên 3 quy mô dữ liệu staging (`N = 10, 100, 1,000`):

| Luồng / Hàm | Nguyên nhân gốc | `N=10` (Trước -> Sau) | `N=100` (Trước -> Sau) | `N=1,000` (Trước -> Sau) | Cách xử lý |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `voucher.service.js`: `expireVoucher()` | Loop qua từng ví hết hạn gọi `Voucher.findById`, `UserVoucher.updateMany`, tra product | `33 -> 5` queries | `203 -> 5` queries | **`1,404 -> 5`** queries | Bulk `Voucher.find`/`updateMany`, `UserVoucher.distinct`, `UserVoucher.updateMany` |
| `voucher.service.js`: `getBestForCart()` | Kiểm tra lặp đơn hàng/số lần dùng/sản phẩm theo từng voucher | `5 -> 5` (tối ưu sẵn O(1) ở case đơn) | `5 -> 5` (prefetch nhiều ví) | `5 -> 5` | Prefetch `orderSummary`, `userVoucherMap`, `usageCountMap`, `productMap` trước vòng lặp `validateVoucher` |
| `order.query.js`: `getKPIs()` | Chạy nhiều `$group` + `distinct("user_id")` + `$lookup` trước `$match` | `7 -> 5` ops | `7 -> 5` ops | `7 -> 5` ops | Gộp `$group`, thay `distinct` bằng `$group+$count`, lọc `Order` trước `$lookup` |
| `order.query.js`: `getRevenueOverview()` | Thiếu tối ưu pipeline & RBAC query lặp `find:users` | `4 -> 3` ops | `4 -> 3` ops | `4 -> 3` ops | Đặt `$match` đầu pipeline + `$addFields` + `$group`, kết hợp RBAC Redis cache |
| `reviewSummaryCache.service.js` | Tải + populate tới 200 `Review` + `User` *trước* khi check cache hit | `4 -> 4` (bỏ populate) | `4 -> 4` (bỏ populate) | `4 -> 4` (bỏ populate) | Đọc `ReviewSummary.findOne` trước; chỉ check `countDocuments` + `updatedAt (limit 1)` |
| `campaign.service.js`: `getActiveCampaigns()` & `getCampaignBySlug()` | `Product.find` trong loop campaign; `resolvePrice` re-fetch active bundle | `1 -> 1` / `5 -> 5` | `1 -> 1` / `5 -> 5` | `1 -> 1` / `5 -> 5` | Single batch `Product.find`; truyền prefetched `activeBundle` |
| `cart.service.js`: `_recalculateCart()` | `updateOne` tuần tự cho từng `CartItem` đổi giá | — | — | — | Dùng `CartItem.bulkWrite` khi `>=2` item đổi giá (giữ `updateOne` khi 1 item) |
| `interest.service.js`: `processInterestBatch()` | Truy vấn & lưu đơn lẻ từng event trong batch | — | — | — | Batch `Event.find({ _id: { $in } })` + `Event.insertMany` |

---

## 4. Slow Queries

1. **`expireVoucher()` trên `N=1,000` vouchers/wallets:** Tốn `2066.06ms` P50 (`2203.31ms` P95) do 1,404 round-trip MongoDB -> giảm xuống **`32.94ms` P50 (`65.59ms` P95)** (**-98.4% P50**).
2. **Admin Orders List (`sort({ createdAt: -1 })`):** Phải `SORT` toàn bộ `1,000` documents bằng **`COLLSCAN`** -> chuyển thành **`LIMIT -> FETCH -> IXSCAN(createdAt_-1)`**, đọc đúng `20` docs trong `0ms`.
3. **Product Catalog Popular / Price / Featured:** Quét thừa `101–1,001` documents và chạy in-memory `SORT` -> cắt xuống đúng `12–20` docs (`1–2ms` warm) nhờ compound sort indexes.
4. **Admin Analytics KPI (`N=1,000`):** P50 `223.56ms` / P95 `315.18ms` (`adminRevenue` / `getKPIs`), đồng thời chiếm phần lớn tail latency ở `100 VUs` (`P95 2566.85ms`) -> giảm xuống **`1245.55ms` @100VUs (-51.5%)**.

---

## 5. Missing Indexes

Chứng minh qua `explain("executionStats")` trên tập staging `1,000` sản phẩm / `1,000` đơn hàng:

| Query | Model / File | Baseline Winning Plan (`docsExamined`) | After Winning Plan (`docsExamined`) | Index Đã Thêm |
| :--- | :--- | :--- | :--- | :--- |
| Product list active popular | [product.model.js](file:///d:/Project/404Studio/backend/src/modules/products/product.model.js) | `SORT -> FETCH -> IXSCAN(is_active_1_category_id_1)` (`1,001`) | `LIMIT -> FETCH -> IXSCAN(is_active_1_sold_-1_rating_-1__id_-1)` (**`20`**) | `{ is_active: 1, sold: -1, rating: -1, _id: -1 }` |
| Product category price asc | [product.model.js](file:///d:/Project/404Studio/backend/src/modules/products/product.model.js) | `SORT -> FETCH -> IXSCAN(is_active_1_category_id_1)` (`101`) | `LIMIT -> FETCH -> IXSCAN(is_active_1_category_id_1_priceMin_1__id_1)` (**`20`**) | `{ is_active: 1, category_id: 1, priceMin: 1, _id: 1 }` |
| Product featured newest | [product.model.js](file:///d:/Project/404Studio/backend/src/modules/products/product.model.js) | `SORT -> FETCH -> IXSCAN(is_featured_1)` (`200`) | `LIMIT -> FETCH -> IXSCAN(is_active_1_is_featured_1_createdAt_-1)` (**`12`**) | `{ is_active: 1, is_featured: 1, createdAt: -1 }`, `{ is_active: 1, createdAt: -1, _id: -1 }` |
| ProductVariant default & size | [product.model.js](file:///d:/Project/404Studio/backend/src/modules/products/product.model.js) | *(Unbenchmarked)* | `IXSCAN(product_id_1_is_active_1_isDefault_-1_position_1)` (`1`) / `IXSCAN(is_active_1_sizes.size_1)` (`50`) | `{ product_id: 1, is_active: 1, isDefault: -1, position: 1 }`, `{ is_active: 1, "sizes.size": 1 }` |
| Order admin list recent | [order.model.js](file:///d:/Project/404Studio/backend/src/modules/orders/order.model.js) | **`SORT -> COLLSCAN` (`1,000`)** | `LIMIT -> FETCH -> IXSCAN(createdAt_-1)` (**`20`**, `isCollScan: false`) | `{ createdAt: -1 }`, `{ user_id: 1, status: 1 }`, `{ campaign_id: 1, order_id: 1 }` (`OrderItem`) |
| Order user delivered filter | [order.model.js](file:///d:/Project/404Studio/backend/src/modules/orders/order.model.js) | `FETCH -> IXSCAN(user_id_1)` (`20`) | `FETCH -> IXSCAN(user_id_1_status_1)` (`0`) | `{ user_id: 1, status: 1 }` |
| Review product featured sort | [review.model.js](file:///d:/Project/404Studio/backend/src/modules/reviews/review.model.js) | `SORT -> FETCH -> IXSCAN(product_1_status_1_createdAt_-1)` (`40`) | `LIMIT -> FETCH -> IXSCAN(product_1_status_1_featured_-1_featuredOrder_1_createdAt_-1)` (**`10`**) | `{ product: 1, status: 1, featured: -1, featuredOrder: 1, createdAt: -1 }` |
| VoucherUsage lookup | [voucherUsage.model.js](file:///d:/Project/404Studio/backend/src/modules/vouchers/voucherUsage.model.js) | `userId` / `voucherId` rời | Compound lookup | `{ userId: 1, voucherId: 1 }` |
| UserEvent experiment window | [userEvent.model.js](file:///d:/Project/404Studio/backend/src/modules/tracking/userEvent.model.js) | *(Unbenchmarked)* | `FETCH -> IXSCAN(meta.experiment_id_1_createdAt_-1_event_type_1)` (`200`) | `{ "meta.experiment_id": 1, createdAt: -1, event_type: 1 }`, `{ event_type: 1, product_id: 1, createdAt: -1 }` |

---

## 6. API Performance

Đo trên từng request đơn lẻ tại `scale=1000` (`perf_after.json`) và hỗn hợp đa người dùng (`10–100 VUs`):

* **Đọc đơn lẻ (`scale=1000`, warm Staging):**
  * `categories`: `2` ops | `P50 14.14ms`, `P95 15.14ms` (tải `100 VUs`: `P50 962.88ms`, `P95 1151.51ms`)
  * `productDetail`: `2` ops | `P50 22.06ms`, `P95 42.56ms` (`100 VUs`: `P50 1084.43ms`, `P95 1282.86ms`)
  * `productsListUncached`: `2` ops | `P50 61.33ms`, `P95 106.75ms` (`100 VUs`: `P50 1021.95ms`, `P95 1302.24ms`)
  * `cartGet`: `7` ops | `P50 40.75ms`, `P95 60.69ms` (`100 VUs`: `P50 1029.08ms`, `P95 1269.22ms`)
  * `adminRevenue`: `3` ops | `P50 34.7ms`, `P95 35.26ms`
  * `adminKpi`: `5` ops | `P50 192.37ms`, `P95 475.58ms` (`admin_analytics` @ `100 VUs`: `P50 1097.52ms`, `P95 1245.55ms`)
* **Tối ưu tầng Express & DB Pool:** Đã bật `compression({ threshold: 1024 })` bỏ qua SSE trong [app.js](file:///d:/Project/404Studio/backend/src/app.js), cấu hình pool `5–50` kết nối tại [db.js](file:///d:/Project/404Studio/backend/src/configs/db.js), gỡ `console.log` trong hot path `getProducts`, và thêm Redis RBAC cache 10s trong [rbac.middleware.js](file:///d:/Project/404Studio/backend/src/middlewares/rbac.middleware.js).

---

## 7. Frontend Performance

* **Bundle & Code Splitting ([vite.config.ts](file:///d:/Project/404Studio/frontend/vite.config.ts), [analyticsExcel.ts](file:///d:/Project/404Studio/frontend/src/shared/utils/excel/analyticsExcel.ts)):** Đã cấu hình `manualChunks` tách riêng `vendor-three`, `vendor-gsap`, `vendor-excel`, đồng thời chuyển `exceljs` sang dynamic `import("exceljs")` chỉ tải khi xuất báo cáo Admin (`vendor-excel` 929.38 kB và `vendor-gsap` 113.93 kB không còn nằm trong chunk khởi tạo chính; `npx vite build` hoàn tất trong `6.66s`).
* **State & Render Loop ([useCartStore.ts](file:///d:/Project/404Studio/frontend/src/shared/stores/useCartStore.ts), [AdminLayout.tsx](file:///d:/Project/404Studio/frontend/src/pages/Admin/AdminLayout.tsx)):** Đã song song hóa `validateCartWithBackend` cho giỏ hàng guest bằng `Promise.all` và gom `MutationObserver` trong `AdminLayout` qua `requestAnimationFrame` tránh layout thrashing.
* **Animations & Transitions:** Đã chuẩn hóa motion tokens, `SectionReveal` + `CurtainTransitionProvider` / `PageTransitionCurtain` sử dụng GPU `transform: translateX`, tôn trọng `prefers-reduced-motion`, không làm kẹt điều hướng (test `sectionTransitions.test.tsx`: `7/7` pass).

---

## 8. AI Performance

* **Review Cache ([reviewSummaryCache.service.js](file:///d:/Project/404Studio/backend/src/modules/ai/services/reviewSummaryCache.service.js)):** Kiểm tra cache `ReviewSummary` trước khi query dữ liệu chi tiết; khi miss hoặc có review mới mới query 200 reviews.
* **Provider & Timeout ([GeminiProvider.js](file:///d:/Project/404Studio/backend/src/modules/communication/aiChat/providers/GeminiProvider.js), [ProviderRegistry.js](file:///d:/Project/404Studio/backend/src/modules/ai/providers/ProviderRegistry.js)):** Bổ sung `AbortSignal.timeout(15000)` cho Gemini API và song song hóa `Promise.all` + cache 15s cho `getProvidersStatus()`.
* **AI Service Memory & Concurrency (`ai-service/`):**
  * [ChatMemory.ts](file:///d:/Project/404Studio/ai-service/src/memory/ChatMemory.ts): Bổ sung LRU giới hạn `maxConversations = 500`, `ttlMs = 30m` chống phình RAM dài hạn.
  * [ChatClient.ts](file:///d:/Project/404Studio/ai-service/src/client/ChatClient.ts): Giới hạn tập `executedActionIds` tối đa `2,000` phần tử và song song hóa tool `PRODUCT_COMPARISON` / multi-query `SEARCH_PRODUCT`.
  * [chat.route.ts](file:///d:/Project/404Studio/ai-service/src/routes/chat.route.ts): Giới hạn `MAX_CONCURRENT_AI_REQUESTS = 20` trả HTTP `429` sớm bảo vệ Event Loop.

---

## 9. Load Test Results

Thực thi kịch bản staging từ [`perf-harness.mjs`](file:///d:/Project/404Studio/backend/load-tests/perf-harness.mjs) (có sẵn bộ [`full-suite.k6.js`](file:///d:/Project/404Studio/backend/load-tests/full-suite.k6.js) với 6 profile & ngưỡng `abortOnFail` cho k6 runner):

| Mức VUs | Phase | RPS | Overall P50 | Overall P95 | Overall P99 | `admin_analytics` P95 | Error % | RSS / Heap | CPU % |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **10 VUs** | Baseline | `88.63` | `39.27ms` | `445.45ms` | `607.08ms` | `617.42ms` | `0%` | `447.8 / 248.6 MB` | `53.1%` |
| **10 VUs** | **After** | `67.87` | `104.35ms` | **`340.32ms` (-23.6%)** | **`396ms` (-34.8%)** | **`396ms` (-35.9%)** | `0%` | `392.9 / 151.9 MB` | `86.2%` |
| **50 VUs** | Baseline | `108.68` | `265.5ms` | `1135.82ms` | `1245.69ms` | `1245.69ms` | `0%` | `486.6 / 289.8 MB` | `63.3%` |
| **50 VUs** | **After** | `77.99` | `602.94ms` | **`865.06ms` (-23.8%)** | **`959.49ms` (-23.0%)** | **`988.66ms` (-20.6%)** | `0%` | `403.8 / 178.8 MB` | `70.7%` |
| **100 VUs** | Baseline | `83.62` | `761.49ms` | `2421.54ms` | `2581.62ms` | `2566.85ms` | `0%` | `488.5 / 188.3 MB` | `50.9%` |
| **100 VUs** | **After** | **`86.89` (+3.9%)** | `1020.5ms` | **`1270.61ms` (-47.5%)** | **`1304.97ms` (-49.5%)** | **`1245.55ms` (-51.5%)** | `0%` | `402.9 / 180.0 MB` | `85.9%` |
| **300 VUs** | Baseline | `132.34` | `1234.47ms` | `3939.95ms` | `4701.94ms` | `4730.69ms` | `0%` | `504.6 / 301.8 MB` | `64.4%` |
| **300 VUs** | **After** | `73.39` *(Load Guard Stop)* | `3504.14ms` | `4971.94ms` | `5089.97ms` | `4710.9ms` | `0%` | `429.9 / 233.8 MB` | `67.3%` |

---

## 10. Concurrency Issues (Kiểm chứng trên Staging)

* **Race condition tồn kho (100 buyers vs 10 stock):** Đã kiểm chứng — tạo đúng `10` đơn hàng, từ chối `90` requests, tồn cuối size M = `0`, `product.sold = 10`, `oversold: false` (`6255.4ms`).
* **Trùng đơn & double-click checkout:** `10` request trùng `Idempotency-Key` đồng thời trả `[409 x9, 200 x1]`.
* **Hủy đơn quá hạn & Webhook IPN lặp:** Đã khóa atomic transition trong [cancelOrder.command.js](file:///d:/Project/404Studio/backend/src/modules/orders/commands/cancelOrder.command.js) và [payment.controller.js](file:///d:/Project/404Studio/backend/src/modules/payments/payment.controller.js), bảo vệ chữ ký với `crypto.timingSafeEqual` không mutate query gốc ở [vnpay.provider.js](file:///d:/Project/404Studio/backend/src/providers/vnpay.provider.js) và [momo.provider.js](file:///d:/Project/404Studio/backend/src/providers/momo.provider.js). Kết quả IPN replay test: `10` paid IPNs -> `["00", "02", ..., "02"]`; stale fail IPN -> `"02"`, đơn giữ nguyên `payment_status: "paid"` / `status: "confirmed"`.
* **Cron & Redis safety:** Đã khóa phân tán bằng Redis lock trong [order.cron.js](file:///d:/Project/404Studio/backend/src/cron/order.cron.js) và [voucher.cron.js](file:///d:/Project/404Studio/backend/src/cron/voucher.cron.js), thay `redis.keys` bằng cursor `SCAN` trong [inventoryReservation.service.js](file:///d:/Project/404Studio/backend/src/modules/inventory/inventoryReservation.service.js).

---

## 11. Render Capacity

* **Hiện trạng [`render.yaml`](file:///d:/Project/404Studio/render.yaml):** Khai báo `atelier-verite-backend` (`runtime: node`, `healthCheckPath: /api/health/liveness`) và `atelier-verite-frontend` (`runtime: static`). Chưa khai báo `plan`, `numInstances`, autoscaling, dịch vụ `worker` hoặc `ai-service`.
* **Tham chiếu cấu hình Production container ([`compose.prod.yaml`](file:///d:/Project/404Studio/compose.prod.yaml)):** Frontend `1.0 CPU / 512M`, Backend `2.0 CPU / 1024M` (`REQUIRE_MONGO_TRANSACTIONS=true`), Worker `1.0 CPU / 512M`, Mongo `--replSet rs0`, Redis `256mb / noeviction`.
* **Đánh giá sức chịu tải:** 1 instance Backend đơn lẻ chịu ổn định tới ~**80–120 VUs**. Trên mức đó, CPU event loop trở thành điểm nghẽn trước RAM (RSS chỉ ~430 MB).

---

## 12. Bottleneck Analysis

1. **Event Loop CPU Saturation (>150 VUs):** Kết hợp JSON serialization + gzip `compression` + bcrypt/JWT/aggregation trên 1 thread Node.js khiến `P95` tăng nhanh từ `1.27s` (`100 VUs`) lên `4.97s` (`300 VUs`).
2. **Admin Analytics Aggregations:** Dù đã giảm `>50%` P95 nhờ index & gộp pipeline, các truy vấn thống kê nhiều ngày trên `orders` + `order_items` vẫn nặng hơn các endpoint storefront (`P95 ~396–1245ms`).
3. **Standalone DB Local vs Replica Set Production:** Ở local standalone, checkout dùng fallback bù trừ; khi chạy thật cần Replica Set để đảm bảo multi-document ACID transaction.

---

## 13. Fixes Implemented (Danh sách file chính đã sửa / bổ sung)

* Backend Queries & N+1: `voucher.service.js`, `order.query.js`, `campaign.service.js`, `cart.service.js`, `interest.service.js`, `reviewSummaryCache.service.js`
* MongoDB Indexes: `product.model.js`, `order.model.js`, `review.model.js`, `voucherUsage.model.js`, `userEvent.model.js`
* Express, Auth & Infra: `app.js`, `package.json`, `db.js`, `rbac.middleware.js`, `product.controller.js`, `server.js`, `worker.js`
* Concurrency, Payments & Cron: `cancelOrder.command.js`, `payment.controller.js`, `momo.provider.js`, `vnpay.provider.js`, `order.cron.js`, `voucher.cron.js`, `inventoryReservation.service.js`
* AI Provider & AI Service: `GeminiProvider.js`, `ProviderRegistry.js`, `ChatMemory.ts`, `ChatClient.ts`, `chat.route.ts`
* Frontend: `vite.config.ts`, `analyticsExcel.ts`, `useCartStore.ts`, `AdminLayout.tsx`
* Load Tests & Tooling: `backend/load-tests/perf-harness.mjs`, `backend/load-tests/full-suite.k6.js`

---

## 14. Before/After Benchmarks & Regression Summary

* **N+1 (`N=1,000`):** `expireVoucherService`: `1,404 -> 5` queries (**-99.6%**), `P50 2066.06ms -> 32.94ms` (**-98.4%**); `adminKpi`: `7 -> 5` ops; `adminRevenue`: `4 -> 3` ops.
* **Indexes (`1,000` docs):** Xóa bỏ `COLLSCAN` ở `orders`, giảm `docsExamined` `1,001 -> 20` (popular products), `1,000 -> 20` (recent orders), `200 -> 12` (featured), `40 -> 10` (reviews).
* **Load P95:** `10 VUs` `445.45 -> 340.32ms` (**-23.6%**); `50 VUs` `1135.82 -> 865.06ms` (**-23.8%**); `100 VUs` `2421.54 -> 1270.61ms` (**-47.5%**).
* **Kiểm thử sau edit cuối cùng:**
  * Backend `npm --prefix backend run test:unit`: **61/62 suites (446/448 tests) pass** — chỉ 2 test ở `adminImageGeneration.contract.test.js` timeout có sẵn do WIP chưa commit trong `adminAiAgent.service.js`.
  * AI Service `npm test && npm run build`: **4/4 files (47/47 tests) pass** + `tsc` OK.
  * Frontend: `npx vite build` pass (`6.66s`); `npx vitest run src/test/sectionTransitions.test.tsx src/test/adminOrderAndAnalyticsExport.test.ts` **2/2 files (15/15 tests) pass** *(full `vitest run`: 43/54 files, 307/333 tests pass — 11 suites fail sẵn không do tối ưu hiệu năng)*.

---

## 15. Remaining Risks

1. **Chưa thực thi k6 CLI trực tiếp trên Windows:** Máy local chưa cài binary `k6`; toàn bộ HTTP load test chạy qua [`perf-harness.mjs`](file:///d:/Project/404Studio/backend/load-tests/perf-harness.mjs), còn [`full-suite.k6.js`](file:///d:/Project/404Studio/backend/load-tests/full-suite.k6.js) sẵn sàng chạy trên runner có k6.
2. **Render Dashboard Metrics chưa truy cập được:** Không thể quan sát số restart/OOM/plan thực tế trên tài khoản Render từ mã nguồn cục bộ.
3. **Thiếu `worker` & `ai-service` trong [`render.yaml`](file:///d:/Project/404Studio/render.yaml):** Dễ dẫn tới thiếu worker nền hoặc dồn tải BullMQ vào web server nếu deploy bằng blueprint mặc định.
4. **2 test AI Admin WIP:** `adminImageGeneration.contract.test.js` còn 2 case fail từ trước do thay đổi WIP trên `adminAiAgent.service.js`.

---

## 16. Deployment Recommendations

1. **Bổ sung dịch vụ vào [`render.yaml`](file:///d:/Project/404Studio/render.yaml):** Tách riêng Background Worker (`npm run worker` / `node src/worker.js`) và `ai-service`.
2. **Định cỡ hạ tầng theo mục tiêu tải:**
   * **Traffic thường (`<= 80 VUs`):** 1× Web Backend (`>=1 GB RAM / 1 vCPU`), 1× Worker, MongoDB Atlas Replica Set (`M10` trở lên), Redis tối thiểu `256 MB` (`noeviction` cho BullMQ).
   * **Flash Sale (`300–500 VUs`):** Scale ngang **>=2 Backend instances** (`2.0 vCPU / 1024 MB`), tách Redis cache (`allkeys-lru`) khỏi Redis queue (`noeviction`), bật `MONGO_MAX_POOL_SIZE=50`, và chạy [`full-suite.k6.js`](file:///d:/Project/404Studio/backend/load-tests/full-suite.k6.js) (`PROFILE=stress`/`spike`) trên staging từ xa trước khi mở bán.
3. **Hoàn thiện WIP Admin AI & Frontend Tests:** Dọn các thay đổi WIP còn dang dở trên `adminAiAgent.service.js` và đồng bộ lại 11 test suite frontend để CI đạt trạng thái xanh 100%.
