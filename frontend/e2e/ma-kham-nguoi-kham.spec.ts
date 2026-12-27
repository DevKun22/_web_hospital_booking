import { expect, test, type Page } from "@playwright/test";

// Người khám: thẻ nào còn việc phải tới quầy thì có nút mã, mọi nút mở cùng một mã lịch.
test.describe.configure({ timeout: 120_000 });

const envelope = (data: unknown) => ({ success: true, data });
const page1 = (data: unknown[]) => ({ ...envelope(data), meta: { totalPages: 1, page: 1, total: data.length, limit: 50, hasNextPage: false } });
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const doctor = { id: "d1", title: "BS.", user: { fullName: "Bác Sĩ Thử", avatar: null }, department: { name: "Khoa tổng quát" } };
const visit = { id: "v1", bookingCode: "BK20261228111111", patientName: "Người Khám Thử", dependentProfileId: null, appointmentDate: `${inDays(1).slice(0, 10)}T00:00:00.000Z`, startTime: "08:30", endTime: "09:00" };
const appointment = (id: string, status: string) => ({ ...visit, id, status, estimatedPrice: 300000, finalAmount: 300000, hasBHYT: false, doctor, department: { id: "k1", name: "Khoa tổng quát", slug: null }, activeUntil: inDays(1), guide: status === "CONFIRMED" ? { phase: "WAITING", message: "Ngày mai, 08:30.", action: { kind: "VISIT_CODE", label: "Mã khám", targetId: null }, progress: null, preparation: [] } : { phase: "CLOSED", message: "Lịch này không còn hiệu lực.", action: null, progress: null, preparation: [] }, related: { appointmentId: id, todos: [], links: [] } });
const invoice = (id: string, status: string) => ({ id, invoiceCode: `INV-${id}`, status, paymentMethod: null, paidAt: null, createdAt: inDays(-1), totalAmount: 285000, finalAmount: 285000, bhytDiscount: 0, supplements: [], items: [], appointment: { ...visit, department: { name: "Khoa tổng quát" } } });
const prescription = (id: string, state: string) => ({
  id, prescriptionCode: `PR-${id}`, createdAt: inDays(-1), issuedAt: inDays(-1), cancelledAt: null, status: "ISSUED", state, stateLabel: `Tình trạng ${id}`, stateTone: "TODO", stateNote: null,
  billing: { collected: 0, refundPending: 0, refunded: 0 }, appointment: visit, doctor, items: [{ id: `m-${id}`, medicineName: "Thuốc mẫu", dosage: "1 viên", frequency: "2 lần/ngày", duration: "5 ngày", quantity: 10, unit: "viên" }],
});

const open = async (page: Page, path: string) => {
  await page.context().addCookies([{ name: "hb_patient_access", value: "e2e-access-token", url: "http://localhost:3200" }]);
  const answer = (url: RegExp, json: unknown) => page.route(url, (route) => route.fulfill({ json }));
  await answer(/\/portal\/ket-qua\?/, page1([]));
  await answer(/\/portal\/don-thuoc\?/, page1([prescription("cho", "WAITING"), prescription("chuatra", "UNPAID")]));
  await answer(/\/portal\/hoa-don(\?|$)/, page1([invoice("chuatra", "UNPAID")]));
  await answer(/\/portal\/lich-hen(\?|$)/, page1([appointment("v1", "CONFIRMED")]));
  await answer(/\/portal\/lich-hen\/v1$/, envelope(appointment("v1", "CONFIRMED")));
  await answer(/\/portal\/lich-hen\/huy$/, envelope(appointment("huy", "CANCELLED_BY_PATIENT")));
  await page.goto(path);
};

for (const width of [390, 1280]) {
  test(`lịch, hóa đơn và đơn thuốc cùng mở một mã khám ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const check = async (button: string, hint: string, shot: string) => {
      await page.getByRole("button", { name: button }).click();
      const dialog = page.getByRole("dialog", { name: "Mã khám" });
      await expect(dialog.getByRole("img", { name: "Mã QR BK20261228111111" })).toBeVisible();
      await expect(dialog.getByText("BK20261228111111", { exact: true })).toBeVisible();
      await expect(dialog.getByText(hint)).toBeVisible();
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${shot}-${width}.png` });
      await dialog.getByRole("button", { name: "Đóng" }).click();
      await expect(dialog).toHaveCount(0);
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${shot}-the-${width}.png` });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    };

    await open(page, "/tai-khoan/lich-hen");
    await check("Mã QR", "Đưa mã này ở quầy tiếp nhận", "ma-lich");
    await page.goto("/tai-khoan/lich-hen/v1");
    await check("Mã khám", "Đưa mã này ở quầy tiếp nhận", "ma-lich-chi-tiet");
    await page.goto("/tai-khoan/hoa-don");
    await check("Trả tại quầy", "Đưa mã này ở quầy thu ngân", "ma-hoa-don");
    // Hai đơn cùng lần khám: chỉ đơn đã trả tiền, chờ nhận mới có mã.
    await page.goto("/tai-khoan/ho-so-suc-khoe?tab=prescriptions");
    await check("Mã nhận thuốc", "Đưa mã này ở quầy thuốc", "ma-don-thuoc");

    await page.goto("/tai-khoan/lich-hen/huy");
    await expect(page.getByText("Lịch này không còn hiệu lực.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Mã QR|Mã khám/ })).toHaveCount(0);
  });
}
