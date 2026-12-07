# 404Studio Autonomous Development Kit

Bộ khung vận hành AI Agent liên tục cho dự án `D:\Project\404Studio`.

## Mục tiêu

- Điều phối backlog và thực thi liên tục theo task.
- Tự audit, lập kế hoạch, triển khai, test, sửa lỗi và cập nhật tiến độ.
- Cho phép tự quyết tối đa trong phạm vi an toàn.
- Bảo vệ dữ liệu, secrets, production, authentication, database và API contracts.

## Cách cài đặt

1. Sao lưu/commit trạng thái hiện tại của repository.
2. Giải nén bộ kit.
3. Sao chép các thư mục `.agents/` và `ai-planning/` vào thư mục gốc `D:\Project\404Studio`.
4. Mở đúng thư mục gốc bằng Antigravity.
5. Dán nội dung `prompts/00-bootstrap-and-start.md` vào Agent.
6. Sau lần khởi tạo, dùng `prompts/01-resume.md` để tiếp tục ở phiên sau.

## Lưu ý tương thích Antigravity

Bộ kit ưu tiên cấu trúc hiện hành `.agents/rules/` và `.agents/skills/`. Antigravity hiện đánh dấu Workflows kiểu cũ là deprecated; file `.agents/workflows/autonomous-dev.md` chỉ là workflow tương thích cũ/tham khảo. Dùng skill `autonomous-development` làm quy trình bền vững và có thể yêu cầu Agent chuyển workflow thành skill nếu phiên bản hỗ trợ. Quy tắc cũng có thể được đặt trong `AGENTS.md` ở root nếu muốn một điểm vào đơn giản.

## Quyền tự chủ

Agent được tự quyết tối đa đối với thay đổi cục bộ, có thể hoàn tác, không phá hủy và nằm trong phạm vi dự án. Agent không được tự ý:
- Xóa hoặc migrate dữ liệu thật.
- Đụng secrets, rotate keys, gửi dữ liệu ra ngoài.
- Deploy production, thay DNS, billing, cloud resources.
- Thay đổi auth/authorization, payment, API contract, database schema.
- Xóa test hoặc hạ tiêu chuẩn kiểm thử để làm build xanh.
- Ghi đè thay đổi chưa commit của người dùng.

Khi gặp các trường hợp trên, Agent phải chuẩn bị phương án, nêu tác động và chờ phê duyệt.

## Vòng lặp làm việc

Read state -> choose task -> inspect dependencies -> implement smallest safe change -> test -> review -> update state -> next task.

Không giả định chạy liên tục vô hạn. Khi phiên gần hết, Agent phải lưu checkpoint đầy đủ.
