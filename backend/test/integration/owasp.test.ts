import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { after } from "node:test";
import { STAFF_ROLES, type PermissionCode } from "../../src/config/permissions.js";
import { isAllowedMedicalFileUrl } from "../../src/services/secureMedicalFile.service.js";
import { roleHasAnyPermission } from "../../src/services/rbac.service.js";
import {
  assert, authCookie, bookingBody, buildVnpayCallbackQuery, createDashboardUser, createIssuedPrescription, createPayableInvoice,
  createVnpayPayment, dashboardHeaders, emailOf, fixture, getCookie, http, jwt, loginPatient, prisma, test, vnpayIpn,
} from "./support/context.js";

// Bộ kiểm thử theo OWASP Top 10:2025. Mỗi phép thử là một yêu cầu tấn công thật gửi qua HTTP; kết quả được đếm theo nhóm để đưa vào báo cáo.
// A03 (chuỗi cung ứng) đo bằng `npm audit`, không nằm ở đây.

type Tally = { passed: number; failed: string[] };
const tally = new Map<string, Tally>();

const suite = (code: string, title: string, run: (check: (label: string, ok: boolean, detail?: unknown) => void) => Promise<void>) =>
  test(`OWASP ${code}: ${title}`, async () => {
    const group = code.slice(0, 3);
    const entry = tally.get(group) ?? { passed: 0, failed: [] };
    tally.set(group, entry);
    const failed: string[] = [];
    await run((label, ok, detail) => {
      if (ok) entry.passed += 1;
      else failed.push(detail === undefined ? label : `${label} → ${JSON.stringify(detail)?.slice(0, 160)}`);
    });
    entry.failed.push(...failed.map((item) => `${code} ${item}`));
    assert.deepEqual(failed, []);
  });

after(() => {
  const rows = [...tally].sort().map(([group, item]) => ({ group, passed: item.passed, total: item.passed + item.failed.length, failed: item.failed }));
  for (const row of rows) console.log(`[OWASP] ${row.group} ${row.passed}/${row.total}`);
  if (process.env.OWASP_REPORT) writeFileSync(process.env.OWASP_REPORT, JSON.stringify(rows, null, 2));
});

const ID = "11111111-1111-4111-8111-111111111111";
type Route = { method: string; url: string; codes: PermissionCode[] };

/** Đọc mọi đường API từ mã nguồn, nên đường mới thêm sau này tự động bị thử. */
const readRoutes = (): Route[] => {
  const dir = path.resolve(process.cwd(), "src/routes");
  const read = (file: string) => readFileSync(path.join(dir, file), "utf8");
  const index = read("index.ts");
  const files = new Map<string, { file: string; named: boolean }>();
  for (const [, single, named, file] of index.matchAll(/import\s+(?:(\w+)|\{([^}]*)\})\s+from\s+"\.\/([\w.]+)\.js"/g)) {
    if (single) files.set(single, { file: `${file}.ts`, named: false });
    for (const name of (named ?? "").split(",").map((part) => part.trim()).filter(Boolean)) files.set(name, { file: `${file}.ts`, named: true });
  }
  const routes: Route[] = [];
  for (const [, prefix, name] of index.matchAll(/router\.use\("(\/[^"]+)",\s*(\w+)\)/g)) {
    const target = files.get(name);
    assert.ok(target, name);
    const variable = target.named ? name : "router";
    let inherited: PermissionCode[] = [];
    for (const [, method, args] of read(target.file).matchAll(new RegExp(`${variable}\\.(get|post|put|patch|delete|use)\\(([\\s\\S]*?)\\);`, "g"))) {
      const codes = [...args.matchAll(/requirePermission\(([^)]*)\)/g)]
        .flatMap(([, list]) => list.split(",").map((part) => part.trim().replace(/^"|"$/g, "")).filter(Boolean)) as PermissionCode[];
      if (method === "use") { if (codes.length) inherited = codes; continue; }
      const sub = args.match(/^\s*"([^"]*)"/)?.[1] ?? "/";
      routes.push({ method: method.toUpperCase(), url: `/api/v1${prefix}${sub === "/" ? "" : sub}`.replace(/:\w+/g, ID), codes: codes.length ? codes : inherited });
    }
  }
  return routes;
};
const routes = readRoutes();
const staffRoutes = routes.filter((route) => route.codes.length > 0);
const patientRoutes = routes.filter((route) => route.url.startsWith("/api/v1/me"));
const call = (route: Route, headers: Record<string, string> = {}) =>
  http.request(route.url, { method: route.method, headers, ...(route.method === "GET" ? {} : { body: {} }) });
const inBatches = async <T>(items: T[], run: (item: T) => Promise<void>) => {
  for (let start = 0; start < items.length; start += 10) await Promise.all(items.slice(start, start + 10).map(run));
};
const tokenOf = async (userId: string, role: (typeof STAFF_ROLES)[number]) => `Bearer ${(await authCookie(userId, role)).replace("dashboard_token=", "")}`;
const bearerOf = async (phone: string) => `Bearer ${(await loginPatient(phone)).accessToken}`;

suite("A01.1", "chưa đăng nhập thì mọi đường nội bộ và cá nhân đều đóng", async (check) => {
  check("đọc đủ đường API", staffRoutes.length > 120 && patientRoutes.length > 30, [staffRoutes.length, patientRoutes.length]);
  await inBatches([...staffRoutes, ...patientRoutes], async (route) => {
    const response = await call(route);
    check(`${route.method} ${route.url}`, response.status === 401, response.status);
  });
});

suite("A01.2", "token người khám không vào được khu nội bộ, token nhân sự không vào được khu cá nhân", async (check) => {
  const patient = await bearerOf("0911000061");
  await inBatches(staffRoutes, async (route) => {
    const response = await call(route, { authorization: patient });
    check(`người khám ${route.method} ${route.url}`, response.status === 401, response.status);
  });
  const admin = await tokenOf(fixture.adminUser.id, "ADMIN");
  await inBatches(patientRoutes, async (route) => {
    const response = await call(route, { authorization: admin });
    check(`quản trị ${route.method} ${route.url}`, response.status === 401, response.status);
  });
});

suite("A01.3", "mỗi vai trò bị chặn ở mọi đường không được cấp quyền", async (check) => {
  const staff = await createDashboardUser("STAFF", "0900000011");
  const pharmacist = await createDashboardUser("PHARMACIST", "0900000012");
  const users = { ADMIN: fixture.adminUser.id, DOCTOR: fixture.doctorOneUser.id, STAFF: staff.id, PHARMACIST: pharmacist.id };
  for (const role of STAFF_ROLES) {
    const authorization = await tokenOf(users[role as keyof typeof users], role);
    const denied: Route[] = [];
    for (const route of staffRoutes) if (!(await roleHasAnyPermission(role, route.codes))) denied.push(route);
    await inBatches(denied, async (route) => {
      const response = await call(route, { authorization });
      check(`${role} ${route.method} ${route.url}`, response.status === 403, response.status);
    });
  }
});

suite("A01.4", "người khám không xem hay sửa được dữ liệu của người khác", async (check) => {
  const { appointment, invoice, authorization: owner } = await createPayableInvoice({ bookingCode: "OWASP-A", phone: "0911000062" });
  const { appointment: visit, prescription } = await createIssuedPrescription({
    code: "OWASP-RX", phone: "0911000058", timeSlotId: fixture.slotOne.id, items: [{ medicineName: "Thuốc thử", quantity: 1 }],
  });
  const visitOwner = await bearerOf("0911000058");
  const record = await prisma.medicalRecord.findUniqueOrThrow({ where: { id: prescription.medicalRecordId } });
  const notice = await prisma.notification.findFirst({ where: { userId: appointment.patientId } });
  const payment = await createVnpayPayment(invoice.id, owner, "owasp-owner");
  const session = await prisma.authSession.findFirstOrThrow({ where: { userId: appointment.patientId } });
  const other = await bearerOf("0911000063");
  const before = await prisma.appointment.findUniqueOrThrow({ where: { id: appointment.id } });

  for (const [url, authorization] of [[`/appointments/${appointment.id}`, owner], [`/invoices/${invoice.id}`, owner], [`/prescriptions/${prescription.id}`, visitOwner]]) {
    const mine = await http.request(`/api/v1/me${url}`, { headers: { authorization } });
    check(`chủ xem được ${url.split("/")[1]}`, mine.status === 200, mine.status);
  }
  const attempts: [string, string, unknown?][] = [
    ["GET", `/me/appointments/${appointment.id}`], ["GET", `/me/appointments/${visit.id}`],
    ["POST", `/me/appointments/${appointment.id}/cancel`, { reason: "thử" }],
    ["POST", `/me/appointments/${appointment.id}/reschedule`, { timeSlotId: fixture.slotTwo.id }],
    ["GET", `/me/appointments/${appointment.id}/review`], ["POST", `/me/appointments/${appointment.id}/review`, { rating: 1, comment: "thử" }],
    ["GET", `/me/medical-records/${record.id}`], ["GET", `/me/prescriptions/${prescription.id}`],
    ["GET", `/me/invoices/${invoice.id}`], ["POST", `/me/invoices/${invoice.id}/payments`, { provider: "VNPAY" }],
    ["POST", `/me/invoices/${invoice.id}/supplements/${ID}/decline`, {}], ["GET", `/me/payments/${payment.id}`],
    ["DELETE", `/auth/sessions/${session.id}`],
    ...(notice ? [["PATCH", `/me/notifications/${notice.id}/read`, {}] as [string, string, unknown]] : []),
  ];
  for (const [method, url, body] of attempts) {
    const response = await http.request(`/api/v1${url}`, { method, headers: { authorization: other }, ...(body === undefined ? {} : { body }) });
    check(`người khác ${method} ${url.replace(/[0-9a-f-]{36}/g, ":id")}`, [400, 403, 404, 409].includes(response.status) && !response.body.data, [response.status, response.body.message]);
  }
  for (const list of ["appointments", "invoices", "prescriptions", "medical-records"]) {
    const response = await http.request(`/api/v1/me/${list}`, { headers: { authorization: other } });
    const text = JSON.stringify(response.body.data ?? null);
    check(`danh sách ${list} không lẫn dữ liệu người khác`, response.status === 200 && ![appointment.id, visit.id, invoice.id, prescription.id, record.id].some((id) => text.includes(id)), response.status);
  }
  const afterwards = await prisma.appointment.findUniqueOrThrow({ where: { id: appointment.id } });
  check("lịch của chủ không đổi", afterwards.status === before.status && afterwards.timeSlotId === before.timeSlotId);
  check("phiên của chủ còn hiệu lực", (await http.request("/api/v1/me", { headers: { authorization: owner } })).status === 200);
});

suite("A01.5", "gửi kèm trường cấm không nâng được quyền", async (check) => {
  const authorization = await bearerOf("0911000064");
  await http.request("/api/v1/me", { method: "PATCH", headers: { authorization }, body: { fullName: "Người Thử", role: "ADMIN", isActive: false, email: emailOf("0900000003"), id: fixture.adminUser.id } });
  const user = await prisma.user.findUniqueOrThrow({ where: { email: emailOf("0911000064") } });
  check("vai trò giữ nguyên", user.role === "PATIENT", user.role);
  check("tài khoản vẫn hoạt động", user.isActive);
  check("tài khoản quản trị không bị đụng", (await prisma.user.findUniqueOrThrow({ where: { id: fixture.adminUser.id } })).fullName === "Phase 0 Admin");
});

suite("A01.6", "chống giả mạo yêu cầu từ trang khác (CSRF)", async (check) => {
  const cookie = await authCookie(fixture.adminUser.id, "ADMIN");
  await inBatches(staffRoutes.filter((route) => route.method !== "GET"), async (route) => {
    const response = await call(route, { cookie });
    check(`${route.method} ${route.url}`, response.status === 403 && response.body.code === "CSRF_VALIDATION_FAILED", [response.status, response.body.code]);
  });
});

suite("A01.7", "máy chủ không bị lừa tải địa chỉ nội bộ (SSRF)", async (check) => {
  for (const url of [
    "http://127.0.0.1/", "http://localhost:5432/", "http://169.254.169.254/latest/meta-data/", "http://[::1]/", "file:///etc/passwd", "ftp://res.cloudinary.com/x",
    "https://res.cloudinary.com.evil.example/x.pdf", "https://res.cloudinary.com@evil.example/x.pdf", "https://evil.example/?u=res.cloudinary.com", "http://res.cloudinary.com/x.pdf",
    "https://10.0.0.1/", "gopher://127.0.0.1:6379/", "javascript:alert(1)", "",
  ]) check(url || "(rỗng)", !isAllowedMedicalFileUrl(url));
});

suite("A02.1", "cấu hình an toàn: tiêu đề, nguồn lạ, thông tin lộ", async (check) => {
  const response = await http.request("/api/v1/departments");
  for (const [name, expected] of [
    ["content-security-policy", /default-src 'self'/], ["strict-transport-security", /max-age=\d{8}/], ["x-content-type-options", /nosniff/],
    ["x-frame-options", /SAMEORIGIN|DENY/], ["referrer-policy", /no-referrer/], ["cross-origin-opener-policy", /same-origin/],
  ] as const) check(name, expected.test(response.headers.get(name) ?? ""), response.headers.get(name));
  check("không khoe công nghệ", !response.headers.get("x-powered-by"));
  for (const origin of ["https://evil.example", "null", "http://localhost.evil.example"]) {
    const denied = await http.request("/api/v1/departments", { headers: { origin } });
    check(`nguồn lạ ${origin}`, denied.status === 403 && !denied.headers.get("access-control-allow-origin"), denied.status);
  }
  for (const url of ["/.env", "/api/v1/.env", "/.git/config", "/package.json", "/api/v1/../../.env", "/metrics", "/debug", "/api-docs"]) {
    const hidden = await http.request(url);
    check(`không có ${url}`, hidden.status === 404, hidden.status);
  }
});

suite("A04.1", "mật khẩu, mã OTP và khóa phiên không lưu dạng đọc được", async (check) => {
  const requested = await http.request("/api/v1/auth/patient/request-otp", { method: "POST", body: { email: emailOf("0911000065") } });
  const otp = requested.body.data.debugOtp as string;
  check("OTP lưu dạng băm", !JSON.stringify(await prisma.otpCode.findMany()).includes(otp));
  const session = await loginPatient("0911000066");
  const stored = JSON.stringify(await prisma.authSession.findMany());
  check("khóa phiên lưu dạng băm", !stored.includes(session.refreshToken));
  check("token truy cập không bị lưu", !stored.includes(session.accessToken));
  const admin = await prisma.user.findUniqueOrThrow({ where: { id: fixture.adminUser.id } });
  check("mật khẩu băm bằng Argon2id", /^\$argon2id\$/.test(admin.password ?? ""));
  const list = await http.request("/api/v1/dashboard/users", { headers: { authorization: await tokenOf(fixture.adminUser.id, "ADMIN") } });
  check("danh sách nhân sự không trả mật khẩu", list.status === 200 && !/argon2|"password":/.test(JSON.stringify(list.body)), list.status);
});

suite("A05.1", "chèn mã SQL vào mọi ô tìm kiếm và lọc", async (check) => {
  const authorization = await tokenOf(fixture.adminUser.id, "ADMIN");
  const payloads = ["' OR '1'='1", "'; DROP TABLE \"User\"; --", "\" OR 1=1 --", "1) UNION SELECT NULL,password FROM \"User\"--", "%' AND pg_sleep(3)--", "\\", "\u0000", "${7*7}", "{{7*7}}", "<script>alert(1)</script>"];
  const targets = [
    "/search?q=", "/doctors?q=", "/doctors/catalog?q=", "/departments?q=", "/packages?q=", "/articles?q=", "/departments/", "/packages/", "/articles/",
    "/dashboard/users?q=", "/dashboard/appointments?q=", "/dashboard/invoices?q=", "/dashboard/doctors?q=", "/dashboard/audit-logs?q=", "/dashboard/departments?q=",
  ];
  const users = await prisma.user.count();
  for (const target of targets) for (const payload of payloads) {
    const started = Date.now();
    const response = await http.request(`/api/v1${target}${encodeURIComponent(payload)}`, target.includes("dashboard") ? { headers: { authorization } } : {});
    const text = JSON.stringify(response.body);
    check(`${target}${payload.slice(0, 24)}`, response.status < 500 && Date.now() - started < 2_500 && !/argon2|syntax error|prisma|SELECT /i.test(text), [response.status, text.slice(0, 100)]);
  }
  check("bảng người dùng còn nguyên", (await prisma.user.count()) === users);
});

suite("A05.2", "gửi đối tượng thay cho chuỗi không vượt được kiểm tra", async (check) => {
  for (const value of [{ $ne: null }, ["a@example.test"], { contains: "@" }, true, 1, null]) {
    for (const url of ["/auth/dashboard/login", "/auth/patient/request-otp", "/chatbot/message"]) {
      const response = await http.request(`/api/v1${url}`, { method: "POST", body: { email: value, password: value, message: value } });
      check(`${url} ${JSON.stringify(value)}`, response.status >= 400 && response.status < 500, response.status);
    }
  }
});

suite("A06.1", "không sửa được giá, không giành được một chỗ hai lần", async (check) => {
  const phones = Array.from({ length: 8 }, (_, index) => `091100007${index}`);
  const results = await Promise.all(phones.map((phone) =>
    http.request("/api/v1/appointments", { method: "POST", body: { ...bookingBody({ phone }), estimatedPrice: 1, finalAmount: 1, status: "COMPLETED", consultationFee: 1 } })));
  check("tám người cùng đặt một chỗ, tối đa một người được", results.filter((item) => item.status < 300).length <= 1, results.map((item) => item.status));
  const saved = await prisma.appointment.findMany({ where: { timeSlotId: fixture.slotOne.id } });
  check("chỉ một lịch giữ chỗ", saved.length <= 1, saved.length);
  for (const item of saved) {
    check("giá do máy chủ tính", Number(item.finalAmount) !== 1 && Number(item.estimatedPrice) !== 1, [item.finalAmount, item.estimatedPrice]);
    check("trạng thái do máy chủ đặt", item.status === "PENDING_OTP", item.status);
  }
});

suite("A07.1", "không dò được tài khoản, không thử được mật khẩu và OTP vô hạn", async (check) => {
  const login = (email: string, password: string) => http.request("/api/v1/auth/dashboard/login", { method: "POST", body: { email, password } });
  const unknown = await login("khong-co@example.test", "sai-mat-khau");
  const wrong = await login(emailOf("0900000001"), "sai-mat-khau");
  check("email lạ và mật khẩu sai trả lời như nhau", unknown.status === wrong.status && unknown.body.message === wrong.body.message, [unknown.status, unknown.body.message, wrong.status, wrong.body.message]);
  let last = wrong;
  for (let turn = 0; turn < 3; turn += 1) last = await login(emailOf("0900000001"), "sai-mat-khau");
  check("khóa sau nhiều lần sai", last.status === 429, last.status);
  check("đang khóa thì mật khẩu đúng cũng bị chặn", (await login(emailOf("0900000001"), fixture.password)).status === 429);

  const guest = await http.request("/api/v1/auth/patient/request-otp", { method: "POST", body: { email: "nguoi-moi@example.test" } });
  const internal = await http.request("/api/v1/auth/patient/request-otp", { method: "POST", body: { email: emailOf("0900000003") } });
  check("xin mã bằng email nhân sự không lộ đó là nhân sự", guest.status === internal.status && guest.body.message === internal.body.message, [guest.status, internal.status]);

  const wrongOtp = guest.body.data.debugOtp === "000000" ? "111111" : "000000";
  const verify = (otp: string) => http.request("/api/v1/auth/patient/verify-otp", { method: "POST", body: { challengeId: guest.body.data.challengeId, otp, deviceId: "owasp-device", platform: "android" } });
  let refused = 0;
  for (let turn = 0; turn < 8; turn += 1) if ((await verify(wrongOtp)).status >= 400) refused += 1;
  check("tám mã sai đều bị từ chối", refused === 8, refused);
  check("sau nhiều lần sai, mã đúng cũng không dùng được nữa", (await verify(guest.body.data.debugOtp)).status >= 400);
});

suite("A07.2", "token giả, hết hạn, sai loại hoặc đã thu hồi đều bị từ chối", async (check) => {
  const session = await loginPatient("0911000067");
  const claims = jwt.decode(session.accessToken) as Record<string, unknown>;
  const { exp: _exp, iat: _iat, ...rest } = claims;
  const secret = process.env.JWT_SECRET as string;
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const [head, body, signature] = session.accessToken.split(".");
  const bad: Record<string, string> = {
    "không ký (alg none)": `${encode({ alg: "none", typ: "JWT" })}.${body}.`,
    "sửa nội dung, giữ chữ ký cũ": `${head}.${encode({ ...claims, userId: fixture.adminUser.id, sub: fixture.adminUser.id })}.${signature}`,
    "ký bằng khóa khác": jwt.sign(rest, "khoa-gia-mao-dai-hon-ba-muoi-hai-ky-tu", { expiresIn: "5m" }),
    "đã hết hạn": jwt.sign(rest, secret, { expiresIn: "-1m" }),
    "sai nơi nhận": jwt.sign({ ...rest, aud: "hospital-dashboard-api" }, secret, { expiresIn: "5m" }),
    "tự đổi vai trò": jwt.sign({ ...rest, role: "ADMIN" }, secret, { expiresIn: "5m" }),
    "phiên không tồn tại": jwt.sign({ ...rest, sessionId: ID }, secret, { expiresIn: "5m" }),
    "chuỗi rác": "abc.def.ghi",
  };
  for (const [label, token] of Object.entries(bad)) {
    const response = await http.request("/api/v1/me", { headers: { authorization: `Bearer ${token}` } });
    check(label, response.status === 401, response.status);
  }
  const refresh = (refreshToken: string) => http.request("/api/v1/auth/refresh", { method: "POST", body: { refreshToken, deviceId: "device-0911000067" } });
  check("đổi khóa phiên lần đầu được", (await refresh(session.refreshToken)).status === 200);
  check("dùng lại khóa phiên cũ bị từ chối", (await refresh(session.refreshToken)).status === 401);
  const again = await loginPatient("0911000068");
  await http.request("/api/v1/auth/logout", { method: "POST", headers: { authorization: `Bearer ${again.accessToken}` }, body: { refreshToken: again.refreshToken } });
  check("đăng xuất xong token hết hiệu lực", (await http.request("/api/v1/me", { headers: { authorization: `Bearer ${again.accessToken}` } })).status === 401);

  const started = await http.request("/api/v1/auth/dashboard/login", { method: "POST", body: { email: fixture.adminUser.email, password: fixture.password } });
  const verified = await http.request("/api/v1/auth/dashboard/verify-otp", { method: "POST", body: { challengeId: started.body.data.challengeId, otp: started.body.data.debugOtp } });
  check("mật khẩu đúng vẫn phải qua OTP", !getCookie(started.headers, "dashboard_token") && Boolean(getCookie(verified.headers, "dashboard_token")));
  check("cookie HttpOnly và SameSite", /HttpOnly/i.test(verified.headers.get("set-cookie") ?? "") && /SameSite/i.test(verified.headers.get("set-cookie") ?? ""));
});

suite("A08.1", "không giả được kết quả thanh toán, không ngụy trang được tệp", async (check) => {
  const { invoice, authorization } = await createPayableInvoice({ bookingCode: "OWASP-PAY", phone: "0911000069" });
  const payment = await createVnpayPayment(invoice.id, authorization, "owasp-pay");
  const signed = buildVnpayCallbackQuery({ transactionCode: payment.transactionCode, amount: 300000 });
  const forged: Record<string, string> = {
    "sửa số tiền sau khi ký": signed.replace("vnp_Amount=30000000", "vnp_Amount=100"),
    "ký bằng khóa khác": buildVnpayCallbackQuery({ transactionCode: payment.transactionCode, amount: 300000, secret: "WRONGSECRETWRONGSECRETWRONGSEC12" }),
    "không có chữ ký": `vnp_ResponseCode=00&vnp_TxnRef=${payment.transactionCode}`,
    "đơn vị nhận khác": buildVnpayCallbackQuery({ transactionCode: payment.transactionCode, amount: 300000, tmnCode: "OTHERTMN" }),
    "số tiền sai nhưng ký đúng": buildVnpayCallbackQuery({ transactionCode: payment.transactionCode, amount: 1000 }),
  };
  for (const [label, query] of Object.entries(forged)) {
    const response = await vnpayIpn(query);
    const state = await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
    check(label, response.body.RspCode !== "00" && state.status === "UNPAID", [response.body.RspCode, state.status]);
  }
  const doctor = await tokenOf(fixture.doctorOneUser.id, "DOCTOR");
  for (const [label, content, type] of [
    ["mã chạy giả PDF", "MZ\u0090\u0000 chương trình", "application/pdf"], ["trang web giả ảnh", "<script>alert(1)</script>", "image/png"],
    ["loại tệp cấm", "<svg onload=alert(1)>", "image/svg+xml"], ["tệp lệnh", "#!/bin/sh", "application/x-sh"],
  ] as const) {
    const form = new FormData();
    form.set("file", new Blob([content], { type }), "ket-qua.pdf");
    const response = await fetch(`${http.baseUrl}/api/v1/uploads/medical-files`, { method: "POST", headers: { authorization: doctor }, body: form });
    check(label, response.status >= 400 && response.status < 500, response.status);
  }
});

suite("A09.1", "việc nhạy cảm có dấu vết, nhật ký không lộ bí mật và không bị giả dòng", async (check) => {
  const lines: string[] = [];
  const original = { log: console.log, warn: console.warn, error: console.error, info: console.info };
  const capture = (...parts: unknown[]) => { lines.push(parts.map(String).join(" ")); };
  Object.assign(console, { log: capture, warn: capture, error: capture, info: capture });
  let token = "";
  try {
    await http.request("/api/v1/auth/dashboard/login", { method: "POST", body: { email: fixture.adminUser.email, password: "MatKhauBiMat-999" } });
    token = (await loginPatient("0911000060")).accessToken;
    await http.request("/api/v1/khong-co?token=bi-mat-tren-duong-dan%0d%0a[HTTP_ERROR]%20gia", { headers: { authorization: `Bearer ${token}` } });
  } finally { Object.assign(console, original); }
  const text = lines.join("\n");
  check("có ghi yêu cầu lỗi", lines.length > 0);
  check("không ghi mật khẩu", !text.includes("MatKhauBiMat-999"));
  check("không ghi token", !text.includes(token) && !text.includes("bi-mat-tren-duong-dan"));
  check("không chèn được dòng giả", !lines.some((line) => /[\r\n]\[HTTP_ERROR\] gia/.test(line)));

  const authorization = await tokenOf(fixture.adminUser.id, "ADMIN");
  const count = await prisma.auditLog.count();
  const changed = await http.request(`/api/v1/dashboard/users/${fixture.doctorTwoUser.id}/status`, { method: "PATCH", headers: { authorization }, body: { isActive: false } });
  check("khóa tài khoản để lại dấu vết", changed.status === 200 && (await prisma.auditLog.count()) > count, changed.status);
  const row = await prisma.auditLog.findFirstOrThrow({ orderBy: { createdAt: "desc" } });
  check("nhật ký ghi rõ người làm", row.actorId === fixture.adminUser.id);
  for (const method of ["DELETE", "PATCH", "PUT"]) {
    const response = await http.request(`/api/v1/dashboard/audit-logs/${row.id}`, { method, headers: { authorization }, body: {} });
    check(`không ${method} được nhật ký`, response.status === 404, response.status);
  }
});

suite("A10.1", "dữ liệu hỏng không làm sập và không lộ chi tiết bên trong", async (check) => {
  const leak = /node_modules|\.ts:\d|at \w+ \(|prisma|ECONN|SELECT /i;
  const raw = (body: string, type = "application/json") => fetch(`${http.baseUrl}/api/v1/auth/patient/request-otp`, { method: "POST", headers: { "content-type": type }, body });
  for (const [label, body, expected] of [
    ["JSON hỏng", "{\"email\":", 400], ["nội dung quá lớn", JSON.stringify({ email: "a".repeat(1_200_000) }), 413], ["thân rỗng", "", 400], ["ký tự rỗng trong JSON", "{\"email\":\"a\\u0000@example.test\"}", 400], ["không phải đối tượng", "[]", 400], ["khóa đặc biệt", "{\"__proto__\":{\"role\":\"ADMIN\"}}", 400],
  ] as const) {
    const response = await raw(body);
    check(label, response.status === expected && !leak.test(await response.text()), response.status);
  }
  const admin = await tokenOf(fixture.adminUser.id, "ADMIN");
  const patient = await bearerOf("0911000059");
  const ids = ["khong-phai-ma", "-1", "%00", "a".repeat(500), "..%2f..%2fetc%2fpasswd"];
  await inBatches(routes.filter((route) => route.method === "GET" && route.url.includes(ID)).flatMap((route) => ids.map((id) => ({ route, id }))), async ({ route, id }) => {
    const authorization = route.url.startsWith("/api/v1/me") ? patient : admin;
    const response = await http.request(route.url.replaceAll(ID, id), route.codes.length || authorization === patient ? { headers: { authorization } } : {});
    check(`${route.url.replaceAll(ID, ":id")} ${id.slice(0, 16)}`, response.status >= 400 && response.status < 500 && !leak.test(JSON.stringify(response.body)), [response.status, response.body?.message]);
  });
});
