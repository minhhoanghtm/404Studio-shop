# Final Staging Acceptance Report — 404Studio

- **Repository:** `minhhoanghtm/404Studio-shop`
- **Branch:** `qa/automated-test-suite`
- **Date:** 2026-12-12
- **Remote Staging Verdict:** **`BLOCKED_EXTERNAL`** *(Không có remote staging URL, cloud hosting credentials, hoặc hosted Redis/MongoDB staging trong môi trường thực thi hiện tại)*
- **Local Multi-Worker QA Cluster Verdict:** **`PASS`** *(Đã xác minh đầy đủ 5/5 kịch bản k6 trên 4-worker QA cluster cục bộ, không đánh đồng kết quả local với remote staging)*

## 1. Trạng Thái Remote Staging
- Đã bổ sung blueprint staging độc lập [`render.staging.yaml`](../../render.staging.yaml) (`APP_ENV=staging`, `NODE_ENV=production`, `startCommand: npm start`, `AI_EVAL_LIVE=false`, `AI_EVAL_BLOCK_PAID_PROVIDERS=true`, `CLOUDINARY_FOLDER=atelier-verite-staging`, `healthCheckPath: /api/health/liveness`, toàn bộ secrets dùng `sync: false`) bên cạnh [`render.yaml`](../../render.yaml), [`frontend/vercel.json`](../../frontend/vercel.json), [`wrangler.jsonc`](../../wrangler.jsonc), và đã kiểm tra cú pháp YAML (`YAML OK`).
- Tuy nhiên, chưa có URL remote staging hoặc deploy credentials (Render/Vercel/Cloudflare/Atlas) trong môi trường thực thi hoặc GitHub Secrets (`gh secret list` trống).
- Do đó không thể chạy smoke/load/E2E trực tiếp trên remote staging URL; giữ nguyên trạng thái **`BLOCKED_EXTERNAL`** và **không** tự ý deploy Production.

## 2. Bằng Chứng Kiến Trúc Multi-Worker Trên Local QA Cluster (`qa-cluster.mjs`, 4 Workers)
- **Target:** `http://127.0.0.1:5002/api` (`APP_ENV=qa`, `QA_CLUSTER_WORKERS=4`, `cluster.SCHED_RR`, MongoDB QA + Redis QA, IPC `cache:invalidate`).
- **Tổng requests k6:** **`145,579` requests**, **`0` failed (`0.00%`)**:
  - **Smoke** (`3` VUs): `976/976`, `63.94 req/s`, `p95 = 12.21ms` (`<= 500ms`) — **PASS**
  - **Load** (`50→200` VUs): `35,998/35,998`, `711.93 req/s`, `p95 = 213.37ms` (`<= 500ms`) — **PASS**
  - **Spike** (`10→150` VUs): `30,031/30,031`, `593.32 req/s`, `p95 = 171.35ms` (`<= 1500ms`) — **PASS**
  - **Stress** (`100→400` VUs): `48,348/48,348`, `960.73 req/s`, `p95 = 414.02ms` (`<= 2000ms`) — **PASS**
  - **Soak** (`30` VUs): `30,226/30,226`, `501.47 req/s`, `p95 = 23.33ms` (`<= 500ms`) — **PASS**

## 3. Điều Kiện Để Đóng Remote Staging Acceptance
1. Cung cấp URL staging độc lập (không trỏ Production DB/Cloudinary/payment thật) và thông tin triển khai.
2. Chạy `k6` (`smoke`, `load`) + Playwright E2E + `/api/health` verification nhắm vào staging URL đó.
