## Quy ước cho trợ lý AI

- Trong giao diện, tài liệu, dữ liệu mẫu và nội dung Git, dùng **người khám** cho người có tài khoản và **khách vãng lai** cho người chưa có tài khoản. Dùng **người được khám** khi cần phân biệt người đến khám với chủ tài khoản đặt lịch hộ.

- Không commit file sinh tự động: graph, HTML export, ảnh chụp/kiểm thử thiết bị, đầu ra build.
- Mỗi chức năng chỉ có một đường triển khai; không giữ bản legacy song song khi đã có bản mới.
- Graphify là công cụ tùy chọn: chạy `/graphify` khi cần phân tích kiến trúc; kết quả nằm trong `graphify-out/` (đã gitignore).
