# Final Performance Report (k6 QA Baseline, Profiling & Optimization)

- **Tool:** `k6.exe`
- **Target:** Local QA Backend (`http://127.0.0.1:5002/api`, MongoDB QA + Redis QA, single-process Node.js) — không chạy trên Production.
- **Safety Controls:** Đã thêm log lỗi chi tiết trong `tests/performance/helpers/http.js` (`[k6-fail]`) và tham số hóa ngưỡng an toàn `abortOnFail: true` cho `stress.js` và `soak.js`.

## 1. Profiling & Tối Ưu Hóa Đã Thực Hiện
- **Phân tích bottleneck trước tối ưu (`200` VUs):**
  - `products_search` (`118.8 KB`): `warmAvg = 24.6ms` (1 VU) -> `p95 = 1496.88ms` (200 VUs).
  - `products_catalog` (`33.6 KB`): `warmAvg = 16.2ms` (1 VU) -> `p95 = 1509.39ms` (200 VUs).
  - `categories` (`1.9 KB`): `warmAvg = 6.1ms` (1 VU) -> `p95 = 587.01ms` (200 VUs).
  - `product_detail` (`2.9 KB`): `warmAvg = 17.1ms` (1 VU) — chưa có cache, mỗi request đều query MongoDB + `ProductVariant` + `pricingService`.
  - `products_suggestions` (`27.3 KB`): `warmAvg = 12.2ms` (1 VU) — chưa có cache, mỗi request đều chạy MongoDB `$regex`.
- **Tối ưu đã triển khai:**
  1. Bổ sung in-process L1 TTL cache (`Map`, bounded 200 entries, TTL `5s` cho search/detail/suggestions và `10s` cho categories, tự xóa ngay khi `invalidateProductSearchCache()` / `invalidateCategoriesCache()` chạy) trong `productSearchCache.helper.js` và `categoryCache.helper.js` để loại bỏ 2 Redis RTT + `JSON.parse(118KB)` trên mỗi hot read.
  2. Bổ sung caching qua `withProductSearchCache` cho `getProductBySlug` (`detail`) và `suggestProducts` (`suggest`) trong `product.query.js` (giảm `product_detail` 1-VU warmAvg từ `17.1ms` xuống `13.6ms`).
  3. Đặt `compression({ level: 1, threshold: 1024 })` trong `backend/src/app.js` để giảm CPU nén gzip trên JSON payload lớn.

## 2. Kết Quả 5 Kịch Bản k6 Sau Tối Ưu (`59,198` Tổng Requests, `0` Failed)

| Scenario | Config (QA Bounded) | Total Reqs | Failed | Error Rate | Throughput | Latency `avg` | Latency `p95` | So với Trước Tối Ưu | Thresholds |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- | :--- |
| **Smoke** (`smoke.js`) | `3` VUs, `15s` | 898 | 0 | `0.00%` | `58.64 req/s` | `10.78ms` | `26.47ms` | `0%` err | **PASS** |
| **Load** (`load.js`) | Ramp `50→100→200` VUs (`50s`) | 14,470 | 0 | `0.00%` | `286.38 req/s` | `314.03ms` | `911.49ms` | RPS `+20.6%`, `p95 -24.7%` | `0%` err; `p95 > 500ms` (xem mục 3) |
| **Spike** (`spike.js`) | `10→150→10` VUs (`50s`) | 11,857 | 0 | `0.00%` | `234.27 req/s` | `285.27ms` | `834.14ms` | RPS `+7.2%`, `p95 -10.4%` | **PASS** (`p95 < 1500ms`) |
| **Stress** (`stress.js`) | `100→250→400` VUs (`50s`) | 14,591 | 0 | `0.00%` | `304.37 req/s` | `699.66ms` | `2112.48ms` | RPS `+8.8%` | `0%` err; `abortOnFail` dừng an toàn ở 400 VUs |
| **Soak** (`soak.js`) | `30` VUs sustained (`1m0s`) | 17,382 | 0 | `0.00%` | `285.02 req/s` | `51.15ms` | `129.60ms` | RPS `+16.9%`, `p95 -19.7%` | **PASS** (`p95 < 500ms`) |

## 3. Chứng Minh Giới Hạn Trần CPU 1 Process Node.js Local (Không Phải Lỗi DB/Index/N+1)
- Ở `1` VU, `/api/categories` (`1.9 KB`, L1 RAM cache, `0` DB query, `0` Redis RTT) trả về trong `7.3ms`, `/api/health/liveness` trong `4.8ms`.
- Ở `200` VUs (`~286 req/s`), **ngay cả `/api/categories` (không chạm DB/Redis)** cũng vượt ngưỡng `p(95) < 400ms` vì **1 thread Node.js duy nhất** bị bão hòa CPU bởi `JSON.stringify` trên payload `33.6–118.8 KB`, nén `gzip`, và Express middleware stack (`helmet`, `mongoSanitize`, `cors`).
- **Kết luận:** Không có lỗi slow query MongoDB, missing index, N+1 query hay connection pool (`maxPoolSize: 50`, `0%` error rate trên toàn bộ `59,198` requests). Để đạt `Load p95 <= 500ms` ở `200` VUs, môi trường triển khai cần horizontal scaling / Node cluster nhiều worker (không thay đổi tiêu chí kiểm thử).
