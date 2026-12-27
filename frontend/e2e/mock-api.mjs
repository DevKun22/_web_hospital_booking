// Máy chủ API giả cho kiểm thử E2E của luồng đặt lịch: trả dữ liệu cố định (e2e/fixtures) và cho kịch bản chọn kết quả tạo lịch qua
// POST /__control. Chạy bằng `node e2e/mock-api.mjs` (Playwright tự khởi động). Không phụ thuộc backend, CSDL hay mạng.
import http from "node:http";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) => JSON.parse(readFileSync(path.join(dir, "fixtures", name), "utf8"));
const PORT = Number(process.env.MOCK_API_PORT || 4100);

const bootstrap = fixture("bootstrap.json");
const facilities = fixture("facilities.json");
const siteSettings = fixture("site-settings.json");
const articles = [
  { id: "article-1", slug: "chuan-bi-truoc-kham", title: "Chuẩn bị trước buổi khám đầu tiên", category: "Chuẩn bị khám", reviewerName: "BS Thử Nghiệm" },
  { id: "article-2", slug: "theo-doi-huyet-ap", title: "Theo dõi huyết áp tại nhà", category: "Tim mạch", reviewerName: null },
  { id: "article-3", slug: "giac-ngu", title: "Giấc ngủ và sức khỏe", category: "Chăm sóc sức khỏe", reviewerName: null },
  { id: "article-4", slug: "hieu-goi-kham", title: "Hiểu các hạng mục trong gói khám", category: "Khám định kỳ", reviewerName: null },
].map(item => ({ ...item, summary: "Thông tin cần xem trước khi đến cơ sở khám.", coverImage: null, authorName: "Ban biên soạn thử nghiệm", status: "PUBLISHED", publishedAt: "2026-12-01T09:00:00.000Z", reviewedAt: null, updatedAt: "2026-12-01T09:00:00.000Z", department: null }));

const legalDoc = (title, body) => ({ title, body, version: "e2e-1", updatedAt: "2026-01-01T00:00:00.000Z" });
const legal = { success: true, data: { terms: legalDoc("Điều khoản sử dụng", "Điều khoản thử nghiệm."), privacy: legalDoc("Chính sách bảo mật", "Chính sách thử nghiệm.") } };

const user = {
  id: "11111111-1111-4111-8111-111111111111",
  fullName: "Nguyễn Thử Nghiệm",
  phone: "0901234567",
  email: "thu.nghiem@example.test",
  avatar: null,
  isEmailVerified: true,
  patientProfile: { dateOfBirth: "1990-05-20T00:00:00.000Z", gender: "MALE", address: "12 Đường Thử, Quận 1", hasBHYT: false },
};

// Ngày mai theo giờ Việt Nam, dạng YYYY-MM-DD.
const dayFromNow = (offset) => {
  const base = new Date(Date.now() + 7 * 3600 * 1000 + offset * 86400 * 1000);
  return base.toISOString().slice(0, 10);
};

const emptyCalls = () => ({ create: 0, slots: 0, dates: 0, refresh: 0 });
const state = { createMode: "ok-self", refreshMode: "ok", departmentMode: "unavailable", articleMode: "unavailable", calls: emptyCalls() };

const slot = (id, date, start, end) => ({ id, date: `${date}T00:00:00.000Z`, startTime: start, endTime: end });

const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...headers });
  res.end(JSON.stringify(body));
};

const readBody = (req) =>
  new Promise((resolve) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });

const appointment = (body) => ({
  id: "22222222-2222-4222-8222-222222222222",
  bookingCode: "BKE2E0001",
  status: "CONFIRMED",
  appointmentDate: `${dayFromNow(1)}T00:00:00.000Z`,
  startTime: "08:00",
  endTime: "08:30",
  patientName: body.patientName,
});

const NEW_APPOINTMENT = "55555555-5555-4555-8555-555555555555";

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const route = url.pathname.replace(/^\/api\/v1/, "");
  const cors = {
    "Access-Control-Allow-Origin": req.headers.origin || "*",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Headers": req.headers["access-control-request-headers"] || "*",
    "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
  };
  if (req.method === "OPTIONS") {
    res.writeHead(204, cors);
    return res.end();
  }
  const reply = (status, body) => send(res, status, body, cors);

  if (url.pathname === "/__control" && req.method === "POST") {
    const body = JSON.parse((await readBody(req)) || "{}");
    if (body.createMode) state.createMode = body.createMode;
    if (body.refreshMode) state.refreshMode = body.refreshMode;
    if (body.departmentMode) state.departmentMode = body.departmentMode;
    if (body.articleMode) state.articleMode = body.articleMode;
    if (body.reset) state.calls = emptyCalls();
    return reply(200, { success: true, state });
  }
  if (url.pathname === "/__state") return reply(200, { success: true, state });

  if (req.method === "GET") {
    if (["/doctors/tam-gian-doan", "/packages/tam-gian-doan", "/articles/tam-gian-doan"].includes(route)) {
      return reply(503, { success: false, message: "API tạm gián đoạn" });
    }
    const overviewMatch = route.match(/^\/departments\/([^/]+)\/overview$/);
    if (overviewMatch) {
      const slug = overviewMatch[1];
      const special = ["chuyen-khoa-rong", "chuyen-khoa-neo", "chuyen-khoa-loi"].includes(slug);
      const base = special ? bootstrap.data.departments[0] : bootstrap.data.departments.find(item => item.slug === slug);
      if (!base) return reply(404, { success: false, message: "Không tìm thấy chuyên khoa" });
      if (slug === "chuyen-khoa-loi" && state.departmentMode === "unavailable") return reply(503, { success: false, message: "API tạm gián đoạn" });
      const empty = slug === "chuyen-khoa-rong";
      const sections = slug === "chuyen-khoa-neo"
        ? ["Bác sĩ", "Gói khám", "Bác sĩ", "Bác sĩ 2", "Bác sĩ title"].map(title => ({ title, body: `Nội dung giới thiệu ${title}.` })) : [];
      return reply(200, { success: true, data: {
        department: { ...base, slug, sections, image: empty ? null : "https://images.example.test/department.svg", symptomKeywords: empty ? [] : base.symptomKeywords, triageDescription: empty ? null : base.triageDescription },
        doctors: empty ? [] : bootstrap.data.doctors.map((doctor, index) => ({ ...doctor,
          user: { ...doctor.user, fullName: index === 0 ? "Nguyễn Thị Minh An Chuyên Khoa Da Liễu" : doctor.user.fullName }, experience: index === 0 ? null : doctor.experience,
        })),
        packages: empty ? [] : bootstrap.data.packages.map(item => ({ ...item, slug: null, items: [...item.items, { id: "optional-item", name: "Hạng mục tùy chọn", included: false, price: 100000 }] })),
        summary: { doctorCount: empty ? 0 : 2, packageCount: empty ? 0 : 9, availableSlotCount: empty ? 0 : 6, reviewSummary: { count: 0, averageRating: 0 } },
      } });
    }
    if (route === "/articles") {
      const q = url.searchParams.get("q") || "";
      if (q === "kiem-tra-loi" && state.articleMode === "unavailable") return reply(503, { success: false, message: "API tạm gián đoạn" });
      const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
      const category = url.searchParams.get("category");
      const items = articles.filter(item => (!category || item.category === category) && (q === "kiem-tra-loi" || !q || (item.title + item.summary).toLocaleLowerCase("vi").includes(q.toLocaleLowerCase("vi"))));
      return reply(200, { success: true, data: { items: page === 1 ? items : [], categories: [{ name: "Chuẩn bị khám", count: 1 }], pagination: { page, limit: 12, total: items.length, totalPages: items.length ? 1 : 0 } } });
    }
    const packageDetail = route.match(/^\/packages\/([^/]+)$/);
    if (packageDetail && packageDetail[1] !== "catalog") {
      const item = bootstrap.data.packages.find(item => item.id === packageDetail[1] || item.slug === packageDetail[1]);
      return item ? reply(200, { success: true, data: item }) : reply(404, { success: false, message: "Không tìm thấy gói khám" });
    }
    if (route.startsWith("/articles/")) {
      const article = articles.find(item => item.slug === route.split("/").pop());
      return article ? reply(200, { success: true, data: { ...article, content: "## Chuẩn bị\n\nNội dung kiểm thử bài viết.", departmentId: null, createdAt: article.publishedAt } }) : reply(404, { success: false, message: "Không tìm thấy bài viết" });
    }
    if (route === "/public/bootstrap") return reply(200, bootstrap);
    if (route === "/site-settings") return reply(200, siteSettings);
    if (route === "/departments") return reply(200, { success: true, data: bootstrap.data.departments });
    if (route === "/departments/catalog") return reply(200, { success: true, data: { items: bootstrap.data.departments, pagination: { page: 1, limit: 12, total: bootstrap.data.departments.length, totalPages: 1 } } });
    if (route === "/doctors/catalog")
      // Mỗi bác sĩ có một giờ gần nhất ngày mai, để thẻ có nút đặt lịch như dữ liệu thật.
      return reply(200, { success: true, data: { items: bootstrap.data.doctors.map((doctor) => ({ ...doctor, todayAvailableSlots: [], nextAvailableSlot: { id: "slot-0800", date: `${dayFromNow(1)}T00:00:00.000Z`, startTime: "08:00" } })), pagination: { page: 1, limit: 12, total: bootstrap.data.doctors.length, totalPages: 1 } } });
    if (route === "/search") {
      const q = (url.searchParams.get("q") || "").toLowerCase();
      const items = bootstrap.data.departments.filter((item) => item.name.toLowerCase().includes(q)).map((item) => ({ id: item.id, type: "department", title: item.name, url: `/chuyen-khoa/${item.slug}`, source: "postgres" }));
      return reply(200, { success: true, data: { items, totals: items.length ? { department: items.length } : {}, near: false, source: "postgres" } });
    }
    if (route === "/facilities") return reply(200, facilities);
    const doctorDetail = route.match(/^\/doctors\/([^/]+)$/);
    const found = doctorDetail && bootstrap.data.doctors.find((doctor) => doctor.id === doctorDetail[1] || doctor.slug === doctorDetail[1]);
    if (found) return reply(200, { success: true, data: { ...found, schedules: [{ dayOfWeek: 1, startTime: "07:00", endTime: "11:30", facility: { id: "f1", name: "Cơ sở thử", address: "1 Đường Thử" } }] } });
    if (route === "/legal") return reply(200, legal);
    if (route === "/booking-window") return reply(200, { success: true, data: { openDays: 14, minLeadMinutes: 0, lastDate: dayFromNow(13) } });
    if (route === "/public/presentation-policy") return reply(200, { success: true, data: { homeCacheSeconds: 60, bookingCacheSeconds: 300, slotFreshSeconds: 30, slotPollSeconds: 60, bookingWindowCacheSeconds: 300, listPageSize: 8 } });
    if (route === "/chatbot/settings") return reply(200, { success: true, data: { isActive: false, value: { aiEnabled: false, faqEnabled: false, fallbackEnabled: false } } });
    if (route === "/capabilities")
      return reply(200, { success: true, data: { apiVersion: "v1", payment: { enabled: false, reason: null, supportedProviders: [] }, otp: { emailOtpAvailable: true }, notifications: { inAppInbox: true, pushDelivery: false }, pushNotifications: { enabled: false } } });
    if (/^\/doctors\/[^/]+\/available-dates$/.test(route)) {
      state.calls.dates += 1;
      return reply(200, { success: true, data: [1, 2, 3].map((n) => ({ date: dayFromNow(n), count: 2 })) });
    }
    if (/^\/doctors\/[^/]+\/available-slots$/.test(route)) {
      state.calls.slots += 1;
      const date = url.searchParams.get("date") || dayFromNow(1);
      return reply(200, { success: true, data: [slot("slot-0800", date, "08:00", "08:30"), {
        ...slot("slot-0830", date, "08:30", "09:00"), facility: { id: "f1", name: "Cơ sở thử", address: "1 Đường Thử" },
      }] });
    }
    if (route === "/me") {
      if (!req.headers.authorization || req.headers.authorization === "Bearer e2e-expired-access") return reply(401, { success: false, message: "Vui lòng đăng nhập" });
      return reply(200, { success: true, data: user });
    }
    if (/^\/me\/medical-records\/[^/]+\/file$/.test(route)) {
      if (req.headers.authorization !== "Bearer e2e-renewed-access") return reply(401, { success: false, message: "Vui lòng đăng nhập" });
      res.writeHead(200, { "Content-Type": "text/plain", "Content-Disposition": 'inline; filename="ket-qua-thu.txt"' });
      return res.end("Tep ket qua thu nghiem");
    }
    if (["/me/appointments", "/me/invoices", "/me/medical-records"].includes(route)) {
      if (!req.headers.authorization || req.headers.authorization === "Bearer e2e-expired-access") return reply(401, { success: false, message: "Vui lòng đăng nhập" });
      return reply(200, { success: true, data: [], meta: { page: 1, limit: 50, totalPages: 0, total: 0, hasNextPage: false } });
    }
    if (route === "/me/dependents") return reply(200, { success: true, data: [] });
    const detail = route.match(/^\/me\/appointments\/([0-9a-f-]{36})$/);
    if (detail) return reply(200, { success: true, data: portalAppointment(detail[1]) });
    if (route === "/me/notifications/unread-count") return reply(200, { success: true, data: { unreadCount: 0 } });
    return reply(404, { success: false, message: `Mock API chưa có ${route}` });
  }

  if (req.method === "POST" && route === "/auth/refresh") {
    const { refreshToken } = JSON.parse((await readBody(req)) || "{}");
    state.calls.refresh += 1;
    if (state.refreshMode === "unavailable") return reply(503, { success: false, message: "Chưa thể làm mới phiên" });
    if (state.refreshMode === "expired" || refreshToken !== "e2e-refresh-token") return reply(401, { success: false, message: "Phiên đã hết hạn" });
    return reply(200, { success: true, data: {
      accessToken: "e2e-renewed-access", refreshToken: "e2e-renewed-refresh",
      refreshExpiresAt: new Date(Date.now() + 3_600_000).toISOString(), user,
    } });
  }

  if (req.method === "POST" && /^\/appointments\/[^/]+\/verify-otp$/.test(route)) {
    const body = JSON.parse((await readBody(req)) || "{}");
    if (body.otp !== "123456") return reply(400, { success: false, message: "Mã OTP không đúng" });
    return reply(200, { success: true, data: appointment({}) });
  }
  if (req.method === "DELETE" && /^\/appointments\/[^/]+\/pending$/.test(route)) return reply(200, { success: true, data: null });
  if (req.method === "POST" && /^\/me\/appointments\/[^/]+\/reschedule$/.test(route)) {
    state.rescheduled = JSON.parse((await readBody(req)) || "{}");
    return reply(200, { success: true, data: portalAppointment(NEW_APPOINTMENT) });
  }
  if (req.method === "POST" && route === "/appointments") {
    state.calls.create += 1;
    const body = JSON.parse((await readBody(req)) || "{}");
    switch (state.createMode) {
      case "duplicate":
        return reply(409, { success: false, code: "DUPLICATE_SAME_DAY", message: "Bạn đã có lịch khám với bác sĩ này trong ngày đã chọn. Vui lòng xem lại lịch hẹn của bạn hoặc chọn ngày khác." });
      case "slot":
        return reply(409, { success: false, code: "SLOT_UNAVAILABLE", message: "Khung giờ đã được đặt" });
      case "ok-guest":
        return reply(201, { success: true, data: { appointmentId: "33333333-3333-4333-8333-333333333333", bookingCode: "BKE2E0002", patientPhone: body.patientPhone, otpDeliveryStatus: "SENT", debugOtp: "123456", expiresIn: 300, holdExpiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(), holdReleaseToken: "release-token" } });
      default:
        return reply(201, { success: true, data: { otpRequired: false, appointment: appointment(body) } });
    }
  }
  return reply(404, { success: false, message: `Mock API chưa có ${req.method} ${route}` });
});

function portalAppointment(id) {
  const moved = id === NEW_APPOINTMENT;
  const doctor = bootstrap.data.doctors[0];
  return {
    id,
    bookingCode: moved ? "BKE2E0010" : "BKE2E0009",
    appointmentDate: `${dayFromNow(moved ? 2 : 3)}T00:00:00.000Z`,
    startTime: moved ? "08:30" : "08:00",
    endTime: moved ? "09:00" : "08:30",
    status: "CONFIRMED",
    patientName: user.fullName,
    finalAmount: 250000,
    cancelDeadline: `${dayFromNow(2)}T00:00:00.000Z`,
    guide: { phase: "WAITING", message: "Còn 3 ngày. Đưa mã khám khi đến quầy tiếp nhận.", action: { kind: "VISIT_CODE", label: "Mã khám", targetId: null }, progress: null, preparation: [] },
    reschedule: { remaining: moved ? 1 : 2, limit: 2, deadline: `${dayFromNow(2)}T00:00:00.000Z` },
    doctor: { id: doctor.id, title: null, specialization: null, user: { fullName: doctor.user.fullName, avatar: null } },
    department: { name: doctor.department.name, slug: null },
    facility: null,
    package: null,
  };
}

server.listen(PORT, "127.0.0.1", () => console.log(`Mock API: http://127.0.0.1:${PORT}`));
