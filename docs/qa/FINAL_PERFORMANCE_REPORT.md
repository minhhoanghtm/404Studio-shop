# Final Performance Report (Multi-Worker QA Cluster)

- **Tool:** `k6.exe`
- **Target:** Local 4-Worker QA Cluster (`http://127.0.0.1:5002/api`, `backend/src/scripts/qa-cluster.mjs`, `QA_CLUSTER_WORKERS=4`, `cluster.SCHED_RR`, MongoDB QA + Redis QA, 12 logical CPUs / 15.7 GB RAM).
- **Ghi chú môi trường:** Đây là môi trường QA multi-worker mô phỏng cục bộ (`APP_ENV=qa`, `QA_CLUSTER_API_ONLY=1`); không đánh đồng với staging/production từ xa, nhưng đã chứng minh kiến trúc backend đạt toàn bộ ngưỡng khi chạy đa nhân.

## 1. Tối Ưu Multi-Worker & Đồng Bộ Cache Liên Worker
- **Root cause trước đó (Single-Process & Windows `SCHED_NONE`):**
  1. 1 thread Node.js bão hòa CPU ở ~286–304 req/s khi serialize/gzip payload 33–118 KB (`Load p95 = 911.49ms`).
  2. Trên Windows, `cluster` mặc định `SCHED_NONE` dồn phần lớn kết nối về 1 worker (`4899` vs `312/313/0` reqs).
- **Khắc phục đã triển khai:**
  1. Bật `cluster.schedulingPolicy = cluster.SCHED_RR` trong `qa-cluster.mjs` — cân bằng đều 4 worker (`17,342` / `16,991` / `16,576` / `16,096` reqs, `~25%` mỗi PID).
  2. Bổ sung IPC broadcast `{ type: "cache:invalidate", scope: "catalog" | "categories" }` từ primary tới mọi worker khi `invalidateProductSearchCache()` hoặc `invalidateCategoriesCache()` chạy, kết hợp kiểm tra version dùng chung (`productSearchCache.helper.test.js` `4/4 PASS`).

## 2. Kết Quả 5 Kịch Bản k6 Trên 4-Worker QA Cluster (`145,579` Reqs, `0` Failed)

| Scenario | Config | Total Reqs | Failed | Error Rate | Throughput | Latency `avg` | Latency `p95` | Threshold | Status |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Smoke** (`smoke.js`) | `3` VUs, `15s` | 976 | 0 | `0.00%` | `63.94 req/s` | `5.79ms` | `12.21ms` | `p95 < 500ms` | **PASS** |
| **Load** (`load.js`) | `50→100→200` VUs (`50s`) | 35,998 | 0 | `0.00%` | `711.93 req/s` | `58.05ms` | `213.37ms` | `p95 <= 500ms` | **PASS** |
| **Spike** (`spike.js`) | `10→150→10` VUs (`50s`) | 30,031 | 0 | `0.00%` | `593.32 req/s` | `53.54ms` | `171.35ms` | `p95 < 1500ms` | **PASS** |
| **Stress** (`stress.js`) | `100→250→400` VUs (`50s`) | 48,348 | 0 | `0.00%` | `960.73 req/s` | `119.07ms` | `414.02ms` | `p95 <= 2000ms` | **PASS** |
| **Soak** (`soak.js`) | `30` VUs sustained (`1m`) | 30,226 | 0 | `0.00%` | `501.47 req/s` | `9.16ms` | `23.33ms` | `p95 < 500ms` | **PASS** |

- **Kết luận:** **5/5 kịch bản k6 PASS toàn bộ ngưỡng nghiêm ngặt** với **`0` lỗi HTTP (`0.00%`)**, không có memory leak (`rssMb` ổn định `252–327 MB`/worker), không sai lệch cache, và không lỗi kết nối MongoDB/Redis.
