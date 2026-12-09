# Backend Test Report — 404Studio (Atelier Vérité)

**Ngày kiểm tra:** 2026-12-09  
**Commit SHA:** `807977f` (kế thừa các bản sửa từ `f802bf7`, `6456b5a`, `8f34c62`)  
**CI Run:** `48287110182` (`https://github.com/minhhoanghtm/404Studio-shop/actions/runs/48287110182`)

---

## 1. Lỗi đã phát hiện & Nguyên nhân gốc

1. **Jest bị treo > 1h20m trên CI (`48105133235`):**
   - **Nguyên nhân gốc:** `backend/src/queues/index.js` khởi tạo `new Queue("emailQueue", { connection })` ngay khi import module (eager initialization). Khi `createOrder.command.js` (trong `2be8a6b`) dynamic-import `orderEmail.service.js`, module này load `queues/index.js`, mở kết nối BullMQ/Redis không được đóng sau khi test kết thúc. Đồng thời `backend/src/modules/sales/__tests__/sale.service.test.js` chưa mock `orderEmail.service.js`.
   - **File đã sửa:**
     - `backend/src/queues/index.js`: chuyển sang lazy initialization (`getEmailQueue()`, `closeEmailQueue()`).
     - `backend/src/modules/sales/__tests__/sale.service.test.js`: thêm `jest.unstable_mockModule("../../orders/orderEmail.service.js", ...)`.
2. **Jest trả exit code `1` dù `71/71` suites PASS (`48129821376`, `48281447579`):**
   - **Nguyên nhân gốc:** `createOrder.command.js` gọi fire-and-forget `import("../orderEmail.service.js")`, dẫn đến `Order.findOneAndUpdate()` chạy trên Mongoose model chưa kết nối (`readyState !== 1`), bị Mongoose buffering 10.000ms rồi log `Cannot log after tests are done` sau khi suite kết thúc.
   - **File đã sửa:**
     - `backend/src/modules/orders/orderEmail.service.js`: thêm guard `if (Order?.db && Order.db.readyState !== 1) return { sent: false, reason: "db_not_connected" };`.
     - `backend/src/scripts/unit-test-runner.mjs`: bổ sung log `result.error` và `result.signal` khi spawn Jest.

---

## 2. Kết quả kiểm thử

| Hạng mục | Phạm vi | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| Backend ESLint (`npm --prefix backend run lint`) | Toàn bộ `backend/src` | **PASS** (0 errors) | Local & CI `48287110182` |
| Backend Pure Unit Tests (Jest, local) | 70 suites / 486 tests (bỏ `stockReceipt.test.js` do local không chạy Redis) | **PASS** (70/70, 486/486, `EXIT_CODE=0`) | Trước khi push `8f34c62` |
| Backend Pure Unit Tests (Jest, CI với `ci_backend_redis`) | 71 suites / 498 tests | **PASS** (71/71, 498/498, ~40.7s) | CI Run `48287110182` |
| Backend Deterministic Node Unit Tests | 5 suites (`designOperations*`, `designPayload`, `revenueSummary`, `network.config`) | **PASS** | CI Run `48287110182` |
| Backend Checkout Atomicity & RS Transactions | MongoDB Replica Set + Redis QA | **PASS** (29s) | CI Run `48287110182` |
| Frontend Vitest (`npm --prefix frontend run test`) | 64 files / 366 tests | **PASS** (64/64, 366/366) | Local & CI `48287110182` |
| AI Service Vitest (`npm --prefix ai-service run test`) | 4 files / 47 tests | **PASS** (4/4, 47/47) | Local & CI `48287110182` |
