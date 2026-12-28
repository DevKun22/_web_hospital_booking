# DevKunCare: hệ thống đặt lịch khám trực tuyến

DevKunCare giúp người khám đặt lịch, nhận kết quả và thanh toán trên **web** hoặc **ứng dụng Android**; đồng thời cho cơ sở khám một **trang quản trị** để tiếp nhận, khám, kê đơn, cấp thuốc và thu tiền. Trợ lý ảo **Kun** trả lời câu hỏi và hỗ trợ đặt lịch bằng tiếng Việt.

Khóa luận tốt nghiệp: *Xây dựng website hệ thống đặt lịch khám trực tuyến tích hợp chatbot và app mobile Flutter*.

| | Địa chỉ |
| --- | --- |
| Website | https://care.ngoloi.dev |
| Trang quản trị | https://care.ngoloi.dev/dashboard (tài khoản do quản trị cấp) |
| Ứng dụng Android | [Tải DevKunCare.apk](https://github.com/DevKun22/_web_hospital_booking/releases/latest/download/DevKunCare.apk) (Android 7 trở lên) |
| API | https://hospital-api.ngoloi.dev (`/health`, `/ready`) |

> Đây là sản phẩm học tập: dữ liệu là dữ liệu mẫu, thanh toán chạy ở môi trường thử nghiệm của VNPay, không dùng tiền thật.

**Mục lục:** [Điểm nổi bật](#điểm-nổi-bật) · [Chức năng](#chức-năng-theo-vai-trò) · [Kiến trúc](#kiến-trúc-và-công-nghệ) · [Chạy thử](#chạy-trên-máy-cá-nhân) · [Kiểm thử và CI/CD](#kiểm-thử-và-cicd) · [Bảo mật](#phân-quyền-và-bảo-vệ-dữ-liệu) · [Triển khai](#triển-khai) · [Hạn chế](#hạn-chế-và-hướng-phát-triển)

## Điểm nổi bật

- **Một luồng khép kín:** đặt lịch → tiếp nhận → khám → kê đơn → thanh toán → cấp thuốc → xem kết quả và đánh giá.
- **Đặt lịch không cần tài khoản:** khách vãng lai xác nhận bằng mã gửi về email. Người có tài khoản đặt được cho cả người thân.
- **Trợ lý Kun:** hiểu tiếng Việt có dấu, không dấu; chỉ trả lời từ dữ liệu của hệ thống và bài viết đã được duyệt; gặp dấu hiệu cấp cứu thì nhắc gọi 115 trước.
- **Một mã QR cho ba quầy:** tiếp nhận, thu ngân và nhà thuốc quét cùng một mã lịch khám.
- **Kho thuốc theo lô và hạn dùng:** cấp thuốc theo đơn, nhắc thuốc sắp hết và sắp hết hạn.
- **Web và app dùng chung một API:** quy tắc nghiệp vụ, giá và quyền chỉ nằm ở máy chủ.

## Chức năng theo vai trò

| Vai trò | Làm được gì |
| --- | --- |
| Khách vãng lai | Xem chuyên khoa, bác sĩ, gói khám, bài viết; tìm kiếm; hỏi Kun; đặt lịch bằng mã xác thực email |
| Người khám | Đặt, đổi, hủy lịch cho mình hoặc người thân; xem kết quả, đơn thuốc, hóa đơn; thanh toán VNPay; đánh giá; nhận thông báo |
| Nhân viên | Tiếp nhận, đối chiếu thẻ BHYT, lập và thu hóa đơn, quản lý danh mục, lịch làm việc và nội dung |
| Bác sĩ (web và app) | Xem lịch, khám, ghi hồ sơ và kết quả xét nghiệm, kê đơn, xin đổi lịch hoặc nghỉ |
| Dược sĩ | Cấp thuốc theo đơn, nhập kho theo lô, kiểm kê, quản lý giá bán |
| Quản trị | Quản lý tài khoản, phân quyền, hoàn tiền, cấu hình hệ thống và Kun, xem nhật ký truy cập |

## Kiến trúc và công nghệ

```mermaid
flowchart LR
  Web["Web và trang quản trị<br/>Next.js"] --> API
  App["Ứng dụng Android<br/>Flutter"] --> API
  API["REST API /api/v1<br/>Express, TypeScript"] --> DB[("PostgreSQL<br/>Supabase, Prisma")]
  API --> Redis[("Redis<br/>BullMQ")]
  API --> Gemini["Gemini<br/>trợ lý Kun"]
  API --> VNPay["VNPay<br/>thanh toán thử nghiệm"]
  API --> Resend["Resend<br/>email"]
  API --> FCM["Firebase<br/>thông báo đẩy"]
  API --> Cloudinary["Cloudinary<br/>ảnh, tệp"]
```

| Phần | Công nghệ chính |
| --- | --- |
| Web | Next.js 16, React 19, TypeScript, Tailwind CSS 4, TanStack Query, Zustand |
| Ứng dụng | Flutter 3.38, Riverpod, GoRouter, Dio |
| Máy chủ | Node.js 22, Express 5, TypeScript, Prisma 7, PostgreSQL, Redis, BullMQ |
| Kiểm thử | Node test runner, Playwright, Flutter test, GitHub Actions |

```text
backend/    API, cơ sở dữ liệu (Prisma), việc nền, kiểm thử
frontend/   Website, cổng người khám và trang quản trị
mobile/     Ứng dụng Android cho người khám và bác sĩ
.github/    Kiểm tra tự động khi mở pull request
```

**Kun trả lời như thế nào:** nhận biết cấp cứu và ý định bằng quy tắc trước; câu cần dữ liệu thì tra thẳng trong cơ sở dữ liệu (bác sĩ, giá, giờ trống); câu cần kiến thức thì tìm trong kho tri thức theo từ khóa và theo nghĩa, rồi Gemini diễn đạt lại. Kun không chẩn đoán và không tư vấn liều thuốc.

## Chạy trên máy cá nhân

Cần Node.js 22, PostgreSQL 16, Redis 7; thêm Flutter 3.38 nếu chạy ứng dụng.

**1. Máy chủ** (cổng 4000)

```bash
cd backend
cp .env.example .env      # điền DATABASE_URL, REDIS_URL, JWT_SECRET, OTP_SECRET
npm install
npx prisma migrate deploy
SEED_PASSWORD='<mật khẩu từ 12 ký tự>' npm run seed:clinic
npm run seed:chatbot-faq
npm run dev
```

Đặt `OTP_DEBUG_ENABLED=true` để thử mã xác thực mà không cần gửi email. Khóa Gemini, VNPay, Firebase, Cloudinary, Resend là tùy chọn khi chạy thử; ý nghĩa từng biến có trong [backend/.env.example](backend/.env.example).

**2. Website** (cổng 3000)

```bash
cd frontend
cp .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
npm install
npm run dev
```

**3. Ứng dụng Android**

```powershell
cd mobile
Copy-Item config/dev.json.example config/dev.json
flutter pub get
.\tool\run_android_device.ps1
```

Chạy trên máy thật, máy ảo và đóng gói: xem [mobile/README.md](mobile/README.md).

**Dữ liệu mẫu:** `seed:clinic` tạo tài khoản nhân sự, chuyên khoa, bác sĩ, gói khám, thuốc và lịch làm việc, dùng chung mật khẩu `SEED_PASSWORD`. Muốn có thêm người khám, lịch khám và hóa đơn thì chạy tiếp `ALLOW_LOAD_SEED=true npm run seed:load`.

## Kiểm thử và CI/CD

```bash
cd backend  && npm run test:all      # cần TEST_DATABASE_URL riêng, tên có chữ "test"
cd frontend && npx tsc --noEmit && npm run lint && npm test && npm run test:e2e
cd mobile   && flutter analyze && flutter test
```

| Phần (ngày 28/12/2026) | Kết quả |
| --- | --- |
| Máy chủ | 719 kiểm thử đạt: 35 khởi động, 318 đơn vị, 366 tích hợp trên PostgreSQL thật; độ phủ dòng lệnh 90,1% |
| Website | 211 kiểm thử đơn vị đạt, thêm kiểm thử trình duyệt bằng Playwright |
| Ứng dụng | 630 kiểm thử đạt |

```mermaid
flowchart TB
  PR["Pull request"] --> Guard["Chặn tệp bí mật<br/>xác định phần bị đổi"]
  subgraph CI["CI: GitHub Actions"]
    Guard --> BE["Máy chủ<br/>kiểu, kiểm thử với PostgreSQL<br/>và Redis, build"]
    Guard --> FE["Website<br/>kiểu, lint, kiểm thử, build,<br/>Playwright"]
    Guard --> MB["Ứng dụng<br/>analyze, kiểm thử,<br/>build APK"]
    BE --> V{"verify"}
    FE --> V
    MB --> V
  end
  V -->|"đạt"| Main["Gộp vào main"]
  subgraph CD["CD: tự triển khai"]
    Vercel["Vercel<br/>website"]
    Render["Render<br/>build và chạy API"]
    Supabase[("Supabase<br/>PostgreSQL")]
    Render -->|"migration"| Supabase
  end
  Main --> Vercel
  Main --> Render
  Main -.->|"thủ công"| APK["APK Android<br/>GitHub Releases"]
```

- **CI** ([phase0.yml](.github/workflows/phase0.yml)): pull request chỉ chạy phần bị thay đổi; sau khi gộp, `main` chạy lại đủ ba phần.
- **CD:** Vercel và Render theo dõi `main` và tự triển khai; Render chỉ chạy khi thư mục `backend` thay đổi, áp dụng migration lên Supabase trước khi build.
- **Ứng dụng:** CI dựng thử APK để bắt lỗi; bản phát hành được ký trên máy cá nhân rồi đăng lên [Releases](https://github.com/DevKun22/_web_hospital_booking/releases), vì khóa ký không đưa lên Git.

## Phân quyền và bảo vệ dữ liệu

- **48 quyền cho 4 vai trò nhân sự**, quản trị bật tắt được trong giới hạn cho phép. Mặc định quản trị không đọc được hồ sơ khám.
- **Đúng người, đúng phạm vi:** người khám chỉ thấy hồ sơ của mình và người thân mình quản lý; dược sĩ chỉ thấy thông tin cần để cấp thuốc.
- **Nhật ký truy cập** hồ sơ chỉ ghi thêm, cơ sở dữ liệu chặn sửa và xóa.
- **Đăng nhập:** người khám dùng mã gửi về email; mã và mật khẩu chỉ lưu dạng băm; phiên được đổi mới liên tục và thu hồi được.
- **Khóa bí mật** chỉ nằm ở máy chủ, không đưa vào web, ứng dụng hay Git.

## Triển khai

| Thành phần | Nền tảng | Lưu ý |
| --- | --- | --- |
| Website | Vercel, thư mục `frontend` | Đặt `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL` |
| API và việc nền | Render, thư mục `backend` | Build `npm install && npm run render:build`, chạy `npm run start` |
| Cơ sở dữ liệu | Supabase (PostgreSQL) | Dùng chuỗi Session pooler; migration tự áp dụng khi build |
| Redis | Upstash | Dùng `rediss://`, tách tài khoản cho hàng đợi |
| Giám sát | Better Stack | Kiểm tra website mỗi 3 phút; máy chủ có `/health` và `/ready` để kiểm tra |

Với `NODE_ENV=production`, máy chủ tự kiểm tra cấu hình và từ chối khởi động nếu thiếu khóa, dùng HTTP hoặc còn bật chế độ thử mã xác thực.

## Hạn chế và hướng phát triển

- Thanh toán mới chạy ở môi trường thử nghiệm của VNPay.
- Mã xác thực gửi qua email, chưa có SMS nên số điện thoại chưa được xác minh.
- Thẻ BHYT do nhân viên đối chiếu tại quầy, chưa nối với cổng giám định.
- Ứng dụng chỉ có trên Android, chưa đưa lên Google Play.
- Máy chủ dùng gói miễn phí, có giới hạn về tốc độ và số lượt.

Hướng tiếp theo: gửi mã qua SMS, thanh toán thật, cập nhật tức thời cho trang quản trị, khám từ xa qua video.

## Tác giả

- Sinh viên: Ngô Quang Lợi (24810036)
- Giảng viên hướng dẫn: TS. Phan Thị Thể
- Trường Đại học Công nghệ Kỹ thuật TP.HCM (HCMUTE)
