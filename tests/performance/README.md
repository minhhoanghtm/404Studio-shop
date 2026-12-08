# 404Studio — Grafana k6 Performance Testing

Bộ kiểm thử tải toàn diện bằng **Grafana k6** cho **404Studio / Atelier Vérité**, mô phỏng hành vi người dùng thực tế trên các endpoint công khai và tài khoản khách hàng kiểm thử (chỉ đọc, không tạo đơn hàng hay thanh toán thật).

## 1. Cấu trúc thư mục
```text
tests/performance/
  config.js                 # Đọc BASE_URL, API_URL, TEST_EMAIL, TEST_PASSWORD, TEST_TOKEN từ env
  scenarios/
    smoke.js                # 1–5 VUs, 30s–2m: xác minh sức khỏe & độ ổn định cơ bản
    load.js                 # Tải tăng dần 50 -> 100 -> 200 -> 300 -> 500 VUs
    stress.js               # Tăng tải tới 800 VUs tìm điểm bão hòa & giới hạn an toàn
    spike.js                # Mô phỏng Flash Sale (10 -> 350 VUs đột ngột) & phục hồi
    soak.js                 # Duy trì 50 VUs trong 30–60 phút phát hiện memory leak
  helpers/
    http.js                 # Wrapper HTTP + kiểm tra status & JSON hợp lệ
    auth.js                 # Lấy JWT qua TEST_TOKEN hoặc TEST_EMAIL/TEST_PASSWORD
    journey.js              # Kịch bản 10 bước hành vi người dùng thực tế
    thresholds.js           # Ngưỡng p95/p99/error rate riêng cho từng loại kịch bản
    report.js               # Xuất báo cáo JSON & HTML vào tests/performance/reports/
  reports/                  # Thư mục lưu báo cáo JSON & HTML
```

## 2. Cách chạy Local
1. Khởi động Backend local (ví dụ cổng `5000`).
2. Chạy Smoke Test (mặc định `API_URL=http://127.0.0.1:5000/api`):
   ```bash
   k6 run tests/performance/scenarios/smoke.js
   ```
3. Chạy kèm tài khoản khách hàng test (không dùng tài khoản Admin):
   ```bash
   k6 run -e API_URL=http://127.0.0.1:5000/api -e TEST_EMAIL=customer@example.com -e TEST_PASSWORD=*** tests/performance/scenarios/smoke.js
   ```

## 3. Cách chạy trên Staging
```bash
k6 run -e API_URL=https://staging-api.example.com/api -e BASE_URL=https://staging.example.com tests/performance/scenarios/load.js
```
> **Quy tắc bảo vệ:** `config.js` tự động chặn `stress`, `spike`, `soak` trên domain giống Production nếu không truyền `-e ALLOW_PRODUCTION=true`. Không chạy stress test trên Production khi chưa có phê duyệt.

## 4. Cách đọc báo cáo
Sau mỗi lần chạy, k6 tự động tạo 2 file trong `tests/performance/reports/`:
- `<scenario>-report.html`: Mở trực tiếp bằng trình duyệt để xem Total Requests, Success/Failed, Error Rate, RPS, Max VUs, Avg/p90/p95/p99/Max Latency.
- `<scenario>-summary.json`: Dữ liệu chi tiết từng metric & threshold cho CI/CD.
