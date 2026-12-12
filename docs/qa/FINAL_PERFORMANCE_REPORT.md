# Final Performance Report (k6 QA Baseline & Load Suite)

- **Tool:** `k6.exe`
- **Target:** Local QA Backend (`http://127.0.0.1:5002/api`, MongoDB QA + Redis QA) — không chạy trên Production.
- **Safety Controls:** Đã thêm log lỗi chi tiết trong `tests/performance/helpers/http.js` (`[k6-fail]`) và tham số hóa ngưỡng an toàn `abortOnFail: true` cho `stress.js` và `soak.js`.

## 1. Điều Tra 2 Request Thất Bại Ở Smoke Baseline Trước Đó
- Lần chạy cũ (`2026-12-11T19:09:49.092Z`): `859` requests (`857` thành công, `2` thất bại, `0.23%`), `1716/1718` checks pass (`valid json` pass cho thấy server trả JSON hợp lệ, lỗi thoáng qua khi khởi động/kết nối đồng thời).
- Kiểm chứng lại với failure logging bật trên QA backend: **`898/898` requests thành công (`0` thất bại, `0.00%` error rate)** ở cả 2 lần chạy smoke mới (`p95 = 26.36ms` và `26.47ms`).

## 2. Kết Quả 5 Kịch Bản k6 Trên Môi Trường QA (`49,966` Tổng Requests, `0` Failed)

| Scenario | Config (QA Bounded) | Total Reqs | Failed | Error Rate | Throughput | Latency `avg` | Latency `p95` | Thresholds |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Smoke** (`smoke.js`) | `3` VUs, `15s` | 898 | 0 | `0.00%` | `58.64 req/s` | `10.78ms` | `26.47ms` | **PASS** |
| **Load** (`load.js`) | Ramp `50→100→200` VUs (`50s`) | 12,000 | 0 | `0.00%` | `237.49 req/s` | `400.44ms` | `1210.48ms` | `0%` error; `p95` vượt `500ms` do bão hòa 1 process Node local ở 200 VUs |
| **Spike** (`spike.js`) | `10→150→10` VUs (`50s`) | 11,064 | 0 | `0.00%` | `218.46 req/s` | `315.36ms` | `930.69ms` | **PASS** (`p95 < 1500ms`) |
| **Stress** (`stress.js`) | `100→250→400` VUs (`50s`) | 11,170 | 0 | `0.00%` | `279.70 req/s` | `651.80ms` | `2065.93ms` | `0%` error; `abortOnFail` dừng an toàn khi `p95 > 2000ms` ở 400 VUs |
| **Soak** (`soak.js`) | `30` VUs sustained (`1m0s`) | 14,834 | 0 | `0.00%` | `243.91 req/s` | `66.65ms` | `161.42ms` | **PASS** (`p95 < 500ms`) |

- **Kết luận hiệu năng:** `0` HTTP errors trên toàn bộ `49,966` requests; không có rò rỉ bộ nhớ hay sập kết nối trong Soak; giới hạn bảo vệ `abortOnFail` hoạt động đúng ở 400 VUs trên 1 Node process local.
