import { expect, test } from "@playwright/test";
import bootstrap from "./fixtures/bootstrap.json";

for (const width of [390, 1280]) test(`${width}px: Kun gom giờ theo bác sĩ và đưa sang lịch đúng ngày, đúng buổi`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 });
  const doctor = bootstrap.data.doctors[0];
  const date = new Date(Date.now() + 31 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const reply = (data: unknown) => ({ success: true, data });
  const slot = (id: string, startTime: string) => ({
    id, date, startTime, endTime: `${startTime.slice(0, 2)}:30`, type: "slot",
    experience: 12, consultationFee: 200000,
    doctorId: doctor.id, doctorName: doctor.user.fullName, departmentName: doctor.department.name, departmentId: doctor.department.id,
  });
  const afternoon = [slot("kun-1300", "13:00"), slot("kun-1400", "14:00"), slot("kun-1500", "15:00"), slot("kun-1600", "16:00"), slot("kun-1700", "17:00")];
  await page.route("**/api/nguoi-kham/phien", route => route.fulfill({ json: reply(null) }));
  await page.route("**/api/v1/chatbot/settings", route => route.fulfill({ json: reply({ isActive: true, value: { faqEnabled: true } }) }));
  await page.route("**/api/v1/chatbot/message", route => route.fulfill({ json: reply({
    sessionId: "kun-e2e", reply: "Đây là các khung giờ phù hợp.", state: "CHOOSING_SLOT", nextStep: "CHOOSE_SLOT", source: "SYSTEM",
    draft: { departmentId: doctor.department.id, timeSlotId: "old-slot" },
    results: [{ type: "slots", title: "Giờ khám gợi ý", scopeLabel: "Khoa thử · Buổi chiều", slotMinutes: 30, total: 6, limit: 6, items: [...afternoon, { ...slot("kun-khac", "13:00"), doctorId: "bs-khac", doctorName: "BS Trần Bình", experience: null, consultationFee: undefined }] }],
    suggestedActions: [{ type: "START_BOOKING", label: "Xem thêm giờ khám", payload: { browseSlots: true, prefill: { departmentId: doctor.department.id, date, timePeriod: "AFTERNOON" } } }],
  }) }));
  await page.route("**/api/v1/doctors/*/available-slots?*", route => route.fulfill({ json: reply([slot("kun-0800", "08:00"), ...afternoon]) }));
  await page.goto("/");
  await page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ }).click();
  const dialog = page.getByRole("dialog");
  const input = dialog.getByRole("textbox", { name: "Nhập tin nhắn cho Kun" });
  await expect(input).toBeEnabled();
  await input.fill("Chiều mai còn giờ không?");
  await dialog.getByRole("button", { name: "Gửi", exact: true }).click();

  await expect(dialog.getByText("Khoa thử · Buổi chiều · Mỗi lượt khám 30 phút")).toBeVisible();
  const card = dialog.getByRole("article").filter({ hasText: doctor.user.fullName });
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("12 năm kinh nghiệm");
  await expect(card).toContainText(/Phí khám 200\.000/);
  await expect(card).not.toContainText(doctor.department.name);
  // Bác sĩ còn giờ ẩn mới có nút xem thêm; số trong ngoặc đúng bằng số giờ mở ra.
  const other = dialog.getByRole("article").filter({ hasText: "Trần Bình" });
  await expect(other).not.toContainText(/Xem thêm|kinh nghiệm|Phí khám|undefined|null/);
  const times = card.getByRole("button", { name: /^Chọn khung giờ/ });
  await expect(times).toHaveCount(3);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/kun-the-${page.viewportSize()?.width}.png` });
  await card.getByRole("button", { name: /^Xem thêm 2 khung giờ/ }).click();
  await expect(times).toHaveCount(5);
  await expect(card.getByText(/Xem thêm/)).toHaveCount(0);
  await card.getByRole("link", { name: /^Xem lịch/ }).click();
  await expect(page).toHaveURL(/\/dat-lich\?/, { timeout: 30_000 });
  const params = new URL(page.url()).searchParams;
  expect(params.get("doctorId")).toBe(doctor.id);
  expect(params.get("departmentId")).toBe(doctor.department.id);
  expect(params.get("date")).toBe(date);
  expect(params.get("timePeriod")).toBe("AFTERNOON");
  expect(params.get("timeSlotId")).toBeNull();
  await expect(page.getByRole("radio", { name: "13:00", exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: "08:00", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Xem mọi giờ" }).click();
  await expect(page.getByRole("radio", { name: "08:00", exact: true })).toBeVisible();
});
