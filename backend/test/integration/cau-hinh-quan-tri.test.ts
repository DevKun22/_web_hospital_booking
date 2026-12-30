import { assert, authCookie, dashboardHeaders, fixture, http, prisma, test } from "./support/context.js";
import PolicyService from "../../src/services/policy.service.js";

const headers = async () => dashboardHeaders(await authCookie(fixture.adminUser.id, "ADMIN"));
const lastAudit = (targetId: string) => prisma.auditLog.findFirst({ where: { targetId }, orderBy: { createdAt: "desc" } });

test("cấu hình: chặn hai số mâu thuẫn nhau, sửa cả cặp cùng lúc thì được", async () => {
  const auth = await headers();
  const put = (body: unknown) => http.request("/api/v1/dashboard/policy", { method: "PUT", headers: auth, body });
  try {
    const refused = await put({ otpValidityMinutes: 2, otpResendSeconds: 180 });
    assert.equal(refused.status, 400);
    assert.equal(refused.body.code, "POLICY_CONFLICT");
    assert.match(refused.body.message, /chờ gửi lại mã/);
    assert.equal((await PolicyService.get()).otpResendSeconds, 60, "bị từ chối thì không lưu phần nào");

    assert.equal((await put({ maxActiveAppointments: 10 })).status, 400, "vượt trần có người thân đang là 8");
    assert.equal((await put({ maxActiveAppointments: 10, maxActiveWithDependents: 12 })).status, 200);
    assert.equal((await put({ maxActiveWithDependents: 9 })).status, 400, "so với giá trị đang lưu, không chỉ giá trị vừa gửi");
    assert.equal((await put({ bookingRequestsPerEmailFallback: 11 })).status, 400);
    assert.equal((await put({ bookingRequestsPerEmail: 12, bookingRequestsPerEmailFallback: 11 })).status, 200);
    assert.equal((await put({ dashboardAccessTokenSeconds: 300, dashboardAccessCookieSeconds: 600 })).status, 400);
    assert.equal((await put({ dashboardAccessTokenSeconds: 600, dashboardAccessCookieSeconds: 300 })).status, 200);
  } finally {
    await PolicyService.reset();
  }
});

test("nhật ký cấu hình ghi giá trị cũ và mới, kể cả khi khôi phục mặc định", async () => {
  const auth = await headers();
  try {
    await http.request("/api/v1/dashboard/policy", { method: "PUT", headers: auth, body: { bookingOpenDays: 30, noShowGraceMinutes: 0 } });
    const change = { key: "bookingOpenDays", label: "Số ngày mở đặt lịch", unit: "ngày" };
    assert.deepEqual((await lastAudit("policy"))?.meta, { changes: [{ ...change, from: 14, to: 30 }] });
    await http.request("/api/v1/dashboard/policy", { method: "DELETE", headers: auth });
    const reset = await lastAudit("policy");
    assert.equal(reset?.action, "SYSTEM_CONFIGURATION_RESET");
    assert.deepEqual(reset?.meta, { changes: [{ ...change, from: 30, to: 14 }] });
  } finally {
    await PolicyService.reset();
  }
});

test("đổi cấu hình Kun có ghi nhật ký người làm; lưu mà không đổi gì thì không ghi", async () => {
  const auth = await headers();
  const patch = (body: unknown) => http.request("/api/v1/dashboard/chatbot/settings", { method: "PATCH", headers: auth, body });
  // Đặt giá trị xuất phát rõ ràng, không dựa vào giá trị sẵn có trong CSDL kiểm thử.
  assert.equal((await patch({ isActive: true, maxSuggestedActions: 4 })).status, 200);
  // Nhật ký chỉ thêm dòng, không xóa được: đếm số dòng tăng thêm.
  const countAudits = () => prisma.auditLog.count({ where: { targetId: "chatbot_runtime" } });
  const before = await countAudits();
  try {
    assert.equal((await patch({ isActive: false, maxSuggestedActions: 3 })).status, 200);
    const audit = await lastAudit("chatbot_runtime");
    assert.equal(audit?.actorId, fixture.adminUser.id);
    assert.deepEqual(audit?.meta, {
      changes: [
        { key: "isActive", label: "Bật trợ lý Kun", unit: "", from: true, to: false },
        { key: "maxSuggestedActions", label: "Số hành động gợi ý", unit: "gợi ý", from: 4, to: 3 },
      ],
    });
    assert.equal((await patch({ maxSuggestedActions: 3 })).status, 200);
    assert.equal(await countAudits(), before + 1);
  } finally {
    await patch({ isActive: true, maxSuggestedActions: 4 });
  }
});
