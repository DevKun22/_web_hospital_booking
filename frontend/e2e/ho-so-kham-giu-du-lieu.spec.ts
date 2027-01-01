import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ timeout: 120_000 });

// Màn khám: dữ liệu bác sĩ đang gõ không được mất khi thêm thuốc, tạo đơn, thêm kết quả cận lâm sàng hay phát hành đơn;
// ca đang khám thì hồ sơ nháp tự lưu, dòng thuốc chưa đủ cách dùng không được gửi đi.

const CORS = { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" };
const now = "2026-12-21T01:00:00.000Z";

const doctor = { id: "d1", userId: "u1", title: "BS.", specialization: null, user: { fullName: "Trần Hồng Vy", avatar: null }, department: { id: "dep", name: "Nội", slug: null } };
const appointment = { id: "a1", bookingCode: "BK1", appointmentDate: "2026-12-21", startTime: "08:00", endTime: "08:30", status: "IN_PROGRESS", patientName: "An", patientPhone: "0900000000", reason: null };

async function mockWorkspace(page: Page) {
  const state = {
    record: {
      id: "r1", recordCode: "BK1", gaps: ["CONCLUSION"], symptoms: "ho", diagnosis: null as string | null, treatment: null as string | null, doctorNotes: null as string | null, followUpDate: null as string | null, followUpNote: null as string | null,
      status: "DRAFT", resultPdfUrl: null, publishedAt: null, createdAt: now, updatedAt: now,
      patient: { id: "p1", fullName: "Nguyễn An", phone: "0900000000", email: null }, doctor, appointment,
      labResults: [] as unknown[], prescriptions: [] as unknown[], prescriptionAccess: true,
    },
    prescription: null as null | { id: string; status: string; items: unknown[]; note: null },
    recordPatches: 0,
  };
  const prescriptionBody = () => ({
    ...state.prescription, prescriptionCode: "DT1", issuedAt: null, cancelledAt: null, createdAt: now, updatedAt: now, dispenseStatus: "NOT_DISPENSED",
    patient: state.record.patient, doctor, appointment,
    medicalRecord: { id: "r1", recordCode: "BK1", status: "DRAFT", diagnosis: null, treatment: null },
  });
  const syncSummary = () => {
    state.record.prescriptions = state.prescription ? [{ id: "rx1", prescriptionCode: "DT1", status: state.prescription.status, note: null, issuedAt: null, cancelledAt: null, items: state.prescription.items }] : [];
  };
  await page.route(/\/api\/v1\/(?:auth\/dashboard|dashboard)\//, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...CORS, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    const url = new URL(req.url());
    const path = url.pathname.replace("/api/v1", "");
    const method = req.method();
    const reply = (data: unknown) => route.fulfill({ status: 200, json: { success: true, data }, headers: CORS });
    if (path === "/auth/dashboard/me" || path === "/auth/dashboard/refresh") {
      return reply({ id: "u1", fullName: "Trần Hồng Vy", role: "DOCTOR", phone: null, email: null, avatar: null, permissions: ["record.view", "record.edit", "prescription.write", "prescription.view"] });
    }
    if (path === "/dashboard/medical-records" && method === "GET") {
      return reply({ items: [state.record], pagination: { page: 1, limit: 20, total: 1, totalPages: 1 } });
    }
    if (path === "/dashboard/medical-records/r1" && method === "GET") return reply(state.record);
    if (path === "/dashboard/medical-records/r1" && method === "PATCH") {
      state.recordPatches += 1;
      const { previous = {}, ...changes } = req.postDataJSON() as Record<string, string | null> & { previous?: Record<string, string | null> };
      const stored = state.record as unknown as Record<string, string | null>;
      if (Object.keys(changes).some((key) => stored[key] !== previous[key] && stored[key] !== changes[key])) {
        return route.fulfill({ status: 409, json: { success: false, code: "RECORD_FIELD_CHANGED", message: "Chẩn đoán vừa được sửa ở nơi khác nên chưa lưu." }, headers: CORS });
      }
      Object.assign(state.record, changes);
      return reply(state.record);
    }
    if (path === "/dashboard/medical-records/r1/prescription" && method === "POST") {
      state.prescription = { id: "rx1", status: "DRAFT", items: [], note: null };
      syncSummary();
      return reply({ id: "rx1" });
    }
    if (path === "/dashboard/medical-records/r1/lab-results" && method === "POST") {
      state.record.labResults.push({ id: "l1", medicalRecordId: "r1", testName: "Công thức máu", resultValue: null, unit: null, referenceRange: null, conclusion: null, fileUrl: null, createdAt: now, updatedAt: now, ...req.postDataJSON() });
      return reply(state.record.labResults[0]);
    }
    if (path === "/dashboard/prescriptions/rx1" && method === "GET") return reply(prescriptionBody());
    if (path === "/dashboard/prescriptions/rx1/billing") return reply({ collected: 0, unpaid: 0, refundPending: 0, refunded: 0, documents: [] });
    if (path === "/dashboard/prescriptions/rx1/items" && method === "POST") {
      const body = req.postDataJSON();
      state.prescription!.items.push({ id: "i1", prescriptionId: "rx1", fulfillmentStatus: "OUTSIDE", sortOrder: 0, createdAt: now, updatedAt: now, ...body });
      syncSummary();
      return reply(prescriptionBody());
    }
    if (path === "/dashboard/prescriptions/rx1/issue" && method === "PATCH") {
      state.prescription!.status = "ISSUED";
      syncSummary();
      return reply(prescriptionBody());
    }
    if (path.endsWith("/unread-count")) return reply({ unreadCount: 0 });
    if (path === "/dashboard/prescriptions/medicine-options") return reply([]);
    return reply({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 }, meta: { page: 1, totalPages: 1, total: 0, unreadCount: 0 } });
  });
  return state;
}

test("hồ sơ được sửa ở nơi khác: ô đang gõ giữ nguyên, ô khác nhận bản mới và không bị ghi đè", async ({ page }) => {
  await page.clock.install();
  const state = await mockWorkspace(page);
  await page.goto("/dashboard/medical-records?recordCode=BK1");
  await expect(page.getByLabel("Chẩn đoán")).toBeVisible();

  state.record.symptoms = "ho và sốt";
  await page.clock.fastForward(31_000);
  await expect(page.getByLabel("Triệu chứng")).toHaveValue("ho và sốt");

  await page.getByLabel("Chẩn đoán").fill("viêm họng");
  state.record.treatment = "nghỉ ngơi";
  await page.clock.fastForward(31_000);
  await expect(page.getByLabel("Hướng điều trị")).toHaveValue("nghỉ ngơi");
  await expect(page.getByLabel("Chẩn đoán")).toHaveValue("viêm họng");
  await expect.poll(() => state.record.diagnosis).toBe("viêm họng");
  expect(state.record.symptoms).toBe("ho và sốt");
  expect(state.record.treatment).toBe("nghỉ ngơi");
});

test("ô đang gõ vừa bị nơi khác sửa: hỏi trước khi thay, không tự ghi đè", async ({ page }) => {
  const state = await mockWorkspace(page);
  await page.goto("/dashboard/medical-records?recordCode=BK1");
  await expect(page.getByLabel("Chẩn đoán")).toBeVisible();

  state.record.diagnosis = "cảm cúm";
  await page.getByLabel("Chẩn đoán").fill("viêm họng");
  const question = page.getByRole("dialog", { name: "Hồ sơ vừa được sửa ở nơi khác" }).or(page.getByRole("alertdialog", { name: "Hồ sơ vừa được sửa ở nơi khác" }));
  await expect(question).toContainText("Chẩn đoán đang lưu: cảm cúm");
  expect(state.record.diagnosis).toBe("cảm cúm");
  await question.getByRole("button", { name: "Lưu nội dung của tôi" }).click();
  await expect.poll(() => state.record.diagnosis).toBe("viêm họng");

  // Gõ tiếp sau lần lưu của chính mình thì không bị hỏi lại.
  await page.getByLabel("Chẩn đoán").fill("viêm họng cấp");
  await expect.poll(() => state.record.diagnosis).toBe("viêm họng cấp");
  await expect(question).toHaveCount(0);
});

test("màn khám tự lưu bệnh án, giữ nguyên chữ đã gõ khi kê đơn, thêm kết quả cận lâm sàng và phát hành đơn", async ({ page }) => {
  const state = await mockWorkspace(page);
  await page.goto("/dashboard/medical-records?recordCode=BK1");

  const diagnosis = page.getByLabel("Chẩn đoán");
  await expect(diagnosis).toBeVisible();
  await diagnosis.fill("TEST140");
  await page.getByLabel("Hướng điều trị").fill("TEST140");
  await page.getByLabel("Ghi chú của bác sĩ").fill("TEST140");
  await expect(page.getByText("Mọi thay đổi đã được lưu")).toBeVisible();
  expect(state.record.diagnosis).toBe("TEST140");

  const stillThere = async () => {
    await expect(page.getByLabel("Chẩn đoán")).toHaveValue("TEST140");
    await expect(page.getByLabel("Hướng điều trị")).toHaveValue("TEST140");
    await expect(page.getByLabel("Ghi chú của bác sĩ")).toHaveValue("TEST140");
  };

  await page.getByRole("button", { name: "Thêm kết quả" }).first().click();
  await page.getByLabel("Tên xét nghiệm").fill("Công thức máu");
  await page.getByRole("form", { name: "Thêm kết quả" }).getByRole("button", { name: "Thêm kết quả" }).click();
  await expect(page.getByText("Công thức máu").first()).toBeVisible();
  await stillThere();

  await page.getByRole("button", { name: "Kê đơn thuốc" }).click();
  await expect(page.getByText("Đơn chưa có thuốc")).toBeVisible();
  await stillThere();

  const search = page.getByRole("combobox", { name: "Thêm thuốc" });
  await search.fill("Paracetamol");
  await expect(page.getByRole("option", { name: /ngoài danh mục/ })).toBeVisible();
  await search.press("Enter");
  const row = page.getByRole("form", { name: "Paracetamol" });
  // Thiếu cách dùng: rời dòng thì báo lỗi ngay dưới dòng, chưa gửi máy chủ và chưa cho phát hành.
  await row.getByLabel(/^Mỗi lần dùng/).focus();
  await page.getByLabel("Chẩn đoán").click();
  await expect(row.getByRole("alert")).toContainText("Nhập liều mỗi lần, lớn hơn 0.");
  await expect(page.getByText("Thuốc trong đơn (0)")).toBeVisible();
  await expect(page.getByRole("button", { name: "Phát hành đơn" })).toBeDisabled();

  await row.getByLabel(/^Mỗi lần dùng/).fill("1");
  await row.getByLabel(/^Đơn vị/).fill("viên");
  await row.getByLabel(/^Số ngày/).fill("7");
  await row.getByLabel(/^Số lần dùng/).selectOption({ label: "2 lần/ngày" });
  await expect(row.getByLabel(/^Số lượng cấp/)).toHaveValue("14");
  await expect(row.getByText("Mỗi lần 1 viên, 2 lần/ngày, trong 7 ngày.")).toBeVisible();
  await row.getByLabel(/^Số lượng cấp/).press("Enter");
  await expect(page.getByText("Thuốc trong đơn (1)")).toBeVisible();
  await stillThere();

  await page.getByRole("button", { name: "Phát hành đơn" }).click();
  await expect(page.getByText("Đã phát hành", { exact: true })).toBeVisible();
  await stillThere();

  await page.getByRole("button", { name: "Đóng", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("tệp xét nghiệm: hiện ngay khi chọn, tải lỗi thì thử lại được, xem trong trang không phải tải lại", async ({ page }) => {
  const state = await mockWorkspace(page);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  let uploads = 0;
  let downloads = 0;
  let release = () => {};
  await page.route(/\/api\/v1\/uploads\/medical-files$/, async (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...CORS, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" } });
    uploads += 1;
    if (uploads === 1) {
      await new Promise<void>((resolve) => { release = resolve; });
      return route.fulfill({ status: 502, json: { success: false, message: "Kho tệp đang bận" }, headers: CORS });
    }
    return route.fulfill({ status: 201, json: { success: true, data: { item: { id: "f1", url: "https://files.example/phieu.png" } } }, headers: CORS });
  });
  await page.route(/\/lab-results\/l1\/file$/, (route) => {
    downloads += 1;
    return route.fulfill({ status: 200, body: png, contentType: "image/png", headers: CORS });
  });
  await page.goto("/dashboard/medical-records?recordCode=BK1");
  await page.getByRole("button", { name: "Thêm kết quả" }).first().click();
  const form = page.getByRole("form", { name: "Thêm kết quả" });
  await form.getByLabel("Tên xét nghiệm").fill("Công thức máu");

  await form.locator("#lab-file").setInputFiles({ name: "ghi-chu.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await expect(form.getByText("Chỉ đính kèm được tệp PDF, JPG, PNG hoặc WEBP.")).toBeVisible();
  expect(uploads).toBe(0);

  // Ảnh hiện ngay khi còn đang tải lên; tải lỗi thì ảnh vẫn còn để thử lại.
  await form.locator("#lab-file").setInputFiles({ name: "phieu.png", mimeType: "image/png", buffer: png });
  await expect(form.getByRole("img", { name: "phieu.png" })).toBeVisible();
  await expect(form.getByText("Đang tải lên...")).toBeVisible();
  await expect(form.getByRole("button", { name: "Đang tải tệp..." })).toBeDisabled();
  release();
  await expect(form.getByText("Kho tệp đang bận")).toBeVisible();
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/tep-loi.png` });
  await form.getByRole("button", { name: "Thử lại" }).click();
  await expect(form.getByText(/bấm Thêm kết quả để đính kèm/)).toBeVisible();
  await form.getByRole("button", { name: "Thêm kết quả" }).click();
  await expect(form).toHaveCount(0);
  expect(state.record.labResults).toHaveLength(1);
  await expect(page.getByRole("button", { name: "Xem tệp" })).toBeVisible();

  await page.getByRole("button", { name: "Xem tệp" }).click();
  const viewer = page.getByRole("dialog", { name: "Công thức máu" });
  await expect(viewer.getByRole("img", { name: "Công thức máu" })).toBeVisible();
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/tep-xem.png` });
  await viewer.getByRole("button", { name: "Đóng" }).first().click();
  await expect(viewer).toHaveCount(0);
  expect(downloads).toBe(0);

  // Mở lại trang thì tệp được tải về một lần rồi giữ lại.
  await page.reload();
  for (let turn = 0; turn < 2; turn += 1) {
    await page.getByRole("button", { name: "Xem tệp" }).click();
    await expect(viewer.getByRole("img", { name: "Công thức máu" })).toBeVisible();
    await viewer.getByRole("button", { name: "Đóng" }).first().click();
    await expect(viewer).toHaveCount(0);
  }
  expect(downloads).toBe(1);
});

test("bác sĩ hẹn tái khám: chọn nhanh ngày, ghi lời dặn, thấy lần khám trước", async ({ page }) => {
  const state = await mockWorkspace(page);
  Object.assign(state.record.appointment, { followUpRecord: { id: "r0", recordCode: "BK0", diagnosis: "viêm họng", appointment: { appointmentDate: "2026-12-07" } } });
  await page.goto("/dashboard/medical-records?recordCode=BK1");
  await expect(page.getByText(/Tái khám theo hẹn từ/)).toBeVisible();
  await page.getByRole("button", { name: "14 ngày" }).click();
  await page.getByLabel("Lời dặn tái khám").fill("Nhịn ăn sáng");
  const stored = state.record as unknown as Record<string, string>;
  await expect.poll(() => stored.followUpNote).toBe("Nhịn ăn sáng");
  expect(stored.followUpDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  if (process.env.SHOT_DIR) await page.getByRole("dialog").screenshot({ path: `${process.env.SHOT_DIR}/bs-hen.png` });
  await page.getByRole("button", { name: "Bỏ hẹn" }).click();
  await expect(page.getByLabel("Lời dặn tái khám")).toHaveCount(0);
  await expect.poll(() => stored.followUpDate).toBe(null);
});
