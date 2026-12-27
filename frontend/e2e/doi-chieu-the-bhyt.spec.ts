import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ timeout: 90_000 });

// Quầy tiếp nhận đối chiếu thẻ BHYT; thu ngân chỉ giảm trừ được khi thẻ đã đối chiếu.
const appointment = {
  id: "a1", bookingCode: "HB-BHYT", appointmentDate: "2027-01-05T00:00:00.000Z", startTime: "08:00", endTime: "08:30", status: "COMPLETED", reason: "Đau đầu",
  patientName: "Người Khám Thử", patientPhone: "0900000001", patientEmail: null, patientGender: null, patientDateOfBirth: "1990-01-01T00:00:00.000Z", patientAddress: null, patientCccd: null,
  hasBHYT: true, healthInsuranceCode: "HN3010123456789", registeredHospital: "Cơ sở ban đầu", insuranceStatus: "UNCHECKED", insuranceCoverageRate: 95,
  allergies: null, medicalHistory: null, familyHistory: null, estimatedPrice: 300000, serviceFee: 0, bhytDiscount: 0, finalAmount: 300000, confirmedAt: null, cancelledAt: null, completedAt: null,
  createdAt: "2027-01-01T00:00:00.000Z", updatedAt: "2027-01-01T00:00:00.000Z", patient: { id: "p1", fullName: "Người Khám Thử", phone: "0900000001", email: "a@b.vn", isEmailVerified: true },
  doctor: { id: "d1", title: "BS.", specialization: null, consultationFee: 300000, user: { fullName: "Bác Sĩ Thử", avatar: null } }, department: { id: "k1", name: "Nội tổng quát", slug: null }, package: null, timeSlot: null, invoice: null,
};

async function mock(page: Page) {
  const state = { current: { ...appointment } as Record<string, unknown>, calls: [] as { path: string; body: Record<string, unknown> }[] };
  await page.route(/\/api\/v1\/(?:auth\/dashboard\/me|dashboard\/.*)$/, async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    const headers = { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" };
    const reply = (data: unknown) => route.fulfill({ headers, json: { success: true, data } });
    if (route.request().method() === "OPTIONS") return route.fallback();
    if (route.request().method() !== "GET") {
      const body = route.request().postDataJSON();
      state.calls.push({ path, body });
      if (path.endsWith("/insurance-check")) {
        state.current = { ...state.current, insuranceStatus: body.accepted ? "VERIFIED" : "REJECTED", insuranceCheckedAt: "2027-01-05T02:00:00.000Z", insuranceCheckedByName: "Lễ tân A", insuranceValidUntil: body.validUntil ?? null, insuranceRejectReason: body.rejectReason ?? null };
      }
      return reply(state.current);
    }
    if (path.endsWith("/me")) return reply({ id: "s1", fullName: "Nhân sự thử", role: "STAFF", permissions: ["appointment.view", "appointment.front_desk", "appointment.cancel", "invoice.view", "invoice.manage", "invoice.collect"] });
    if (path === "/dashboard/appointments/a1") return reply(state.current);
    if (path === "/dashboard/appointments") return reply({ items: [state.current], pagination: { page: 1, limit: 20, total: 1, totalPages: 1 } });
    return reply({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } });
  });
  return state;
}
const shot = (page: Page, name: string) => (process.env.SHOT_DIR ? page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` }) : undefined);

test("đối chiếu thẻ BHYT ở quầy: chặn thẻ hết hạn, ghi ai đối chiếu", async ({ page }) => {
  const state = await mock(page);
  await page.goto("/dashboard/appointments");
  await page.getByText("Người Khám Thử").first().click();
  await expect(page.getByText("Chưa đối chiếu")).toBeVisible();
  await page.getByRole("button", { name: "Đối chiếu thẻ" }).click();
  const dialog = page.getByRole("dialog").filter({ hasText: "Đối chiếu thẻ BHYT" });
  await expect(dialog.getByLabel("Mã trên thẻ")).toHaveValue("HN3010123456789");
  await dialog.getByLabel("Hạn thẻ đến ngày").fill("01/01/2027");
  await dialog.getByRole("button", { name: "Xác nhận thẻ" }).click();
  await expect(dialog.getByText(/hết hạn trước ngày khám/)).toBeVisible();
  expect(state.calls).toHaveLength(0);
  await shot(page, "bhyt-1-doi-chieu");
  await dialog.getByLabel("Hạn thẻ đến ngày").fill("31/12/2027");
  await dialog.getByRole("button", { name: "Xác nhận thẻ" }).click();
  await expect(page.getByText("Đã đối chiếu", { exact: true })).toBeVisible();
  await expect(page.getByText(/Hạn đến 31\/12\/2027 · Lễ tân A/)).toBeVisible();
  expect(state.calls[0].body).toEqual({ accepted: true, healthInsuranceCode: "HN3010123456789", validUntil: "2027-12-31" });
  await shot(page, "bhyt-2-da-doi-chieu");
});

test("lập hóa đơn: thẻ chưa đối chiếu thì không có ô giảm trừ, đã đối chiếu thì lấy mức hưởng trên thẻ", async ({ page }) => {
  const state = await mock(page);
  await page.goto("/dashboard/invoices");
  const open = async () => {
    await page.getByRole("button", { name: "Tạo hóa đơn" }).first().click();
    await page.getByRole("option").first().click();
  };
  await open();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/chưa đối chiếu nên chưa giảm trừ được/)).toBeVisible();
  await expect(dialog.getByLabel("Mức hưởng")).toHaveCount(0);
  await shot(page, "bhyt-3-hoa-don");
  state.current = { ...state.current, insuranceStatus: "VERIFIED" };
  await page.reload();
  await open();
  await expect(dialog.getByLabel("Mức hưởng")).toHaveValue("95");
  await expect(dialog.getByText("Mã thẻ ghi 95%")).toBeVisible();
});

test("ghi không đến khám: chỉ khi đã tới giờ hẹn và chưa tiếp nhận", async ({ page }) => {
  const state = await mock(page);
  const day = (offset: number) => `${new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)}T00:00:00.000Z`;
  const noShow = page.getByRole("button", { name: "Không đến khám" });
  for (const [status, offset, shown] of [["CONFIRMED", 2, false], ["CONFIRMED", -2, true], ["CHECKED_IN", -2, false]] as const) {
    state.current = { ...state.current, status, appointmentDate: day(offset) };
    await page.goto("/dashboard/appointments");
    await page.getByText("Người Khám Thử").first().click();
    await expect(page.getByRole("button", { name: "Hủy lịch" })).toBeVisible();
    await expect(noShow).toHaveCount(shown ? 1 : 0);
  }
});
