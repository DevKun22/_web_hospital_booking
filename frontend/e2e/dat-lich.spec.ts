import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

// Luồng đặt lịch trên trình duyệt thật với API giả (e2e/mock-api.mjs). Mỗi kịch bản giữ một lỗi từng lọt qua kiểm thử đơn vị vì chỉ lộ khi
// thao tác đúng thứ tự: liên kết Đặt lịch sau lần đầu, lỗi lặp lại bị nuốt, tự điền hồ sơ sau Đặt lịch khác, giờ vừa bị người khác đặt.

type Doctor = { id: string; department: { id: string; name: string }; user: { fullName: string } };
type Fixture = { data: { departments: { id: string; name: string }[]; doctors: Doctor[]; packages: { id: string; name: string; department?: { id: string } | null }[] } };
const fixture = JSON.parse(readFileSync(path.join(__dirname, "fixtures", "bootstrap.json"), "utf8")) as Fixture;
const [doctorA, doctorB] = fixture.data.doctors;
const MOCK = "http://127.0.0.1:4100";
const ACCESS_COOKIE = "hb_patient_access";
const USER_NAME = "Nguyễn Thử Nghiệm";

const control = (page: Page, body: Record<string, unknown>) => page.request.post(`${MOCK}/__control`, { data: body });
const mockState = async (page: Page) => ((await (await page.request.get(`${MOCK}/__state`)).json()) as { state: { calls: Record<string, number> } }).state.calls;

// Giả lập phiên đã đăng nhập: route handler của Next đọc cookie này rồi gọi API giả /me kèm Bearer.
const signIn = (page: Page) => page.context().addCookies([{ name: ACCESS_COOKIE, value: "e2e-access-token", url: "http://localhost:3200" }]);

// Lỗi hydration hay lỗi React không được xuất hiện ở bất kỳ trang nào của luồng.
const watchConsole = (page: Page) => {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (/hydrat|did not match|Minified React error/i.test(text)) problems.push(text);
  });
  page.on("pageerror", (error) => problems.push(error.message));
  return problems;
};

const dialog = (page: Page) => page.getByRole("dialog");

// Người đã đăng nhập đặt cho chính mình: mở hộp thoại kiểm tra rồi xác nhận.
async function confirmSelfBooking(page: Page) {
  await page.getByRole("button", { name: "Xem lại và đặt lịch" }).click();
  await expect(dialog(page).getByText("Lịch này chỉ để thử nghiệm đồ án, không có buổi khám thật.")).toBeVisible();
  await dialog(page).getByRole("button", { name: "Đặt lịch", exact: true }).click();
}

const next = (page: Page) => page.getByRole("button", { name: "Tiếp tục" }).click();

// Bước 2: chọn ngày có giờ trống (ngày đầu tiên còn bật) rồi giờ đầu tiên.
async function pickSlot(page: Page) {
  await expect(page.getByRole("heading", { name: "Chọn ngày và giờ khám" })).toBeVisible();
  await page.getByRole("button", { name: /còn \d+ giờ trống/ }).first().click();
  await page.getByRole("radio", { name: /^08:00/ }).click();
}

async function reachDetails(page: Page) {
  // Chờ lựa chọn được áp xong (tham số URL áp sau khi trang chạy phía trình duyệt) rồi mới bấm tiếp.
  await expect(page.getByRole("radiogroup", { name: "Bác sĩ" }).getByRole("radio", { checked: true })).toBeVisible();
  await next(page); // dịch vụ -> ngày giờ
  await pickSlot(page);
  await next(page); // ngày giờ -> thông tin
  await expect(page.getByRole("heading", { name: "Thông tin người khám" })).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await control(page, { createMode: "ok-self", reset: true });
});

test("liên kết Đặt lịch sau lần đầu vẫn áp ngữ cảnh mới khi chuyển trang trong ứng dụng", async ({ page }) => {
  const problems = watchConsole(page);
  await page.goto(`/dat-lich?departmentId=${doctorA.department.id}&doctorId=${doctorA.id}`);
  await expect(page.getByRole("radio", { name: new RegExp(doctorA.user.fullName) })).toBeChecked();

  // Sang danh sách bác sĩ bằng liên kết trong ứng dụng (không tải lại) rồi bấm Đặt lịch của một bác sĩ khác.
  await page.getByRole("navigation", { name: "Điều hướng chính" }).getByRole("link", { name: "Bác sĩ", exact: true }).click();
  // Chế độ dev biên dịch trang ở lần mở đầu tiên nên cần chờ lâu hơn.
  await expect(page).toHaveURL(/\/bac-si/, { timeout: 45_000 });
  await page.locator(`a[href*="doctorId=${doctorB.id}"]`).first().click();
  await expect(page).toHaveURL(/\/dat-lich/);
  await expect(page.getByRole("radio", { name: new RegExp(doctorB.user.fullName) })).toBeChecked();
  await expect(page.getByRole("radio", { name: new RegExp(doctorA.user.fullName) })).not.toBeChecked();
  expect(problems).toEqual([]);
});

test("lỗi trùng lịch hiện lại mỗi lần bấm và có hướng xử lý (người đã đăng nhập)", async ({ page }) => {
  await signIn(page);
  await control(page, { createMode: "duplicate" });
  await page.goto(`/dat-lich?departmentId=${doctorA.department.id}&doctorId=${doctorA.id}`);
  await reachDetails(page);
  await expect(page.getByLabel("Họ và tên")).toHaveValue(USER_NAME);

  const alert = page.getByRole("alert").filter({ hasText: "đã có lịch khám" });
  await confirmSelfBooking(page);
  await expect(alert).toBeVisible();
  await expect(alert).toBeFocused();
  await expect(alert.getByRole("link", { name: "Xem lịch hẹn của tôi" })).toBeVisible();

  // Bấm lại khi lỗi vẫn còn: phản hồi phải đến lại (đưa tiêu điểm về khối lỗi), không im lặng.
  await page.getByLabel("Họ và tên").focus();
  await expect(alert).not.toBeFocused();
  await confirmSelfBooking(page);
  await expect(alert).toBeFocused();
  expect((await mockState(page)).create).toBe(2);

  await alert.getByRole("button", { name: "Chọn ngày hoặc giờ khác" }).click();
  await expect(page.getByRole("heading", { name: "Chọn ngày và giờ khám" })).toBeVisible();
});

test("đặt lịch khác sau khi thành công vẫn tự điền hồ sơ tài khoản", async ({ page }) => {
  await signIn(page);
  await page.goto(`/dat-lich?departmentId=${doctorA.department.id}&doctorId=${doctorA.id}`);
  await reachDetails(page);
  await confirmSelfBooking(page);
  await expect(page.getByRole("heading", { name: "Đặt lịch thành công" })).toBeVisible();
  await expect(dialog(page).getByRole("link", { name: "Xem chi tiết lịch hẹn" })).toBeVisible();
  await expect(dialog(page).getByRole("link", { name: "Đổi lịch", exact: true })).toHaveAttribute("href", /\/tai-khoan\/lich-hen\/[^#]+#doi-lich$/);

  await page.getByRole("button", { name: "Đặt lịch khác" }).click();
  await page.getByRole("combobox", { name: "Chuyên khoa" }).selectOption(doctorA.department.id);
  await page.getByRole("button", { name: "Khám theo bác sĩ" }).click();
  await page.getByRole("radiogroup", { name: "Bác sĩ" }).getByText(doctorA.user.fullName).click();
  await reachDetails(page);
  await expect(page.getByLabel("Họ và tên")).toHaveValue(USER_NAME);
});

test("giờ vừa bị người khác đặt: tải lại khung giờ và mời chọn giờ khác", async ({ page }) => {
  await signIn(page);
  await control(page, { createMode: "slot" });
  await page.goto(`/dat-lich?departmentId=${doctorA.department.id}&doctorId=${doctorA.id}`);
  await reachDetails(page);
  const before = (await mockState(page)).slots;
  await confirmSelfBooking(page);
  const alert = page.getByRole("alert").filter({ hasText: "Khung giờ đã được đặt" });
  await expect(alert).toBeVisible();
  await expect.poll(async () => (await mockState(page)).slots).toBeGreaterThan(before);
  await expect(alert.getByRole("button", { name: "Chọn ngày hoặc giờ khác" })).toBeVisible();
});

async function guestToDialog(page: Page) {
  await control(page, { createMode: "ok-guest" });
  await page.goto(`/dat-lich?departmentId=${doctorA.department.id}&doctorId=${doctorA.id}`);
  await reachDetails(page);
  await page.getByLabel("Họ và tên").fill("Khách Thử");
  await page.getByLabel("Email").fill("khach.thu@example.test");
  await page.getByLabel("Số điện thoại").fill("0912345678");
  await page.getByRole("button", { name: "Xem lại và nhận mã" }).click();
  await expect(dialog(page).getByRole("heading", { name: "Kiểm tra trước khi nhận mã" })).toBeVisible();
}

test("tên và CCCD vô nghĩa: báo tại ô, chưa mở bước nhận mã", async ({ page }) => {
  await control(page, { createMode: "ok-guest" });
  await page.goto(`/dat-lich?departmentId=${doctorA.department.id}&doctorId=${doctorA.id}`);
  await reachDetails(page);
  await page.getByLabel("Họ và tên").fill("q".repeat(80));
  await expect(page.getByLabel("Họ và tên")).toHaveValue("q".repeat(60));
  await page.getByLabel("Email").fill("khach.thu@example.test");
  await page.getByLabel("Số điện thoại").fill("0000000000");
  await page.getByRole("button", { name: /Hồ sơ y tế và BHYT/ }).click();
  await page.getByLabel("CCCD").fill("000000000000000");
  await page.getByRole("button", { name: "Xem lại và nhận mã" }).click();
  await expect(page.getByText("Còn 3 mục cần sửa")).toBeVisible();
  for (const field of ["Họ và tên", "Số điện thoại", "CCCD"]) await expect(page.getByLabel(field)).toHaveAttribute("aria-invalid", "true");
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/nhap-dat-lich.png`, fullPage: true });
  await expect(dialog(page)).toHaveCount(0);
});

test("điện thoại: tích đồng ý lưu thông tin sức khỏe thì phần hồ sơ y tế không tự thu lại", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await control(page, { createMode: "ok-guest" });
  await page.goto(`/dat-lich?departmentId=${doctorA.department.id}&doctorId=${doctorA.id}`);
  await reachDetails(page);
  await page.getByLabel("Họ và tên").fill("Khách Thử");
  await page.getByLabel("Email").fill("khach.thu@example.test");
  await page.getByLabel("Số điện thoại").fill("0912345678");
  const toggle = page.getByRole("button", { name: /Hồ sơ y tế và BHYT/ });
  await toggle.click();
  await page.getByLabel("Dị ứng").fill("Hải sản");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  // Bấm gửi khi chưa đồng ý: phần này mở ra; tích xong thì đứng yên tại chỗ, không rơi xuống chân trang.
  await page.getByRole("button", { name: "Xem lại và nhận mã" }).click();
  const consent = page.locator("#healthConsent");
  await expect(consent).toHaveAttribute("aria-invalid", "true");
  await expect(consent).toBeInViewport();
  await consent.check();
  await page.waitForTimeout(400);
  await expect(consent).toBeChecked();
  await expect(consent).toBeInViewport();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/dong-y-suc-khoe.png` });
  await page.getByRole("button", { name: "Xem lại và nhận mã" }).click();
  await expect(dialog(page).getByRole("heading", { name: "Kiểm tra trước khi nhận mã" })).toBeVisible();
});

async function guestToOtp(page: Page) {
  await guestToDialog(page);
  await dialog(page).locator("#booking-terms").check();
  await dialog(page).getByRole("button", { name: "Gửi mã OTP" }).click();
  await expect(dialog(page).getByRole("heading", { name: "Nhập mã 6 số" })).toBeVisible();
}

test("khách đặt lịch: kiểm tra, đồng ý điều khoản, nhập mã sai rồi đúng trong cùng hộp thoại", async ({ page }) => {
  const problems = watchConsole(page);
  await guestToDialog(page);
  // Chưa đồng ý điều khoản thì chưa giữ khung giờ.
  await dialog(page).getByRole("button", { name: "Gửi mã OTP" }).click();
  await expect(dialog(page).getByRole("alert")).toContainText("đồng ý điều khoản");
  expect((await mockState(page)).create).toBe(0);

  await dialog(page).locator("#booking-terms").check();
  await dialog(page).getByRole("button", { name: "Gửi mã OTP" }).click();
  const code = dialog(page).getByRole("textbox", { name: "Mã xác thực 6 chữ số" });
  await expect(code).toBeFocused();
  await expect(dialog(page)).not.toContainText("BKE2E");
  // Đủ 6 số thì tự xác nhận.
  await code.fill("000000");
  await expect(dialog(page).getByRole("alert")).toContainText("Mã OTP không đúng");
  await code.fill("123456");
  await expect(dialog(page).getByRole("heading", { name: "Đặt lịch thành công" })).toBeVisible();
  await dialog(page).getByRole("button", { name: "Đóng" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Chuyên khoa" })).toBeVisible();
  expect(problems).toEqual([]);
});

test("nút Back đóng hộp thoại kiểm tra và giữ nguyên thông tin đã nhập", async ({ page }) => {
  await guestToDialog(page);
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByLabel("Họ và tên")).toHaveValue("Khách Thử");
  await expect(page).toHaveURL(/\/dat-lich/);
});

test("đang nhập mã: Back và Esc hỏi lại, tải lại trang mở lại đúng bước, trả khung giờ về chọn giờ", async ({ page }) => {
  await guestToOtp(page);
  await page.goBack();
  await dialog(page).getByRole("button", { name: "Nhập mã tiếp" }).click();
  await page.keyboard.press("Escape");
  await dialog(page).getByRole("button", { name: "Nhập mã tiếp" }).click();

  await page.reload();
  await expect(dialog(page).getByRole("heading", { name: "Nhập mã 6 số" })).toBeVisible();
  await expect(dialog(page)).toContainText("khach.thu@example.test");

  await dialog(page).getByRole("button", { name: "Trả khung giờ", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Chọn ngày và giờ khám" })).toBeVisible();
});

test("người khám đổi giờ từ chi tiết lịch hẹn rồi mở lịch mới", async ({ page }) => {
  await signIn(page);
  await page.goto("/tai-khoan/lich-hen/44444444-4444-4444-8444-444444444444#doi-lich");
  const reschedule = page.getByRole("region", { name: "Việc có thể làm" });
  await expect(reschedule).toContainText("Còn 2 lượt đổi");
  await reschedule.getByRole("button", { name: "Đổi lịch", exact: true }).click();
  const box = dialog(page);
  await box.getByRole("button", { name: /còn \d+ giờ trống/ }).first().click();
  await box.getByRole("radio", { name: /^08:30/ }).click();
  await box.getByRole("button", { name: "Tiếp tục" }).click();
  await expect(box.getByRole("heading", { name: "Kiểm tra giờ mới" })).toBeVisible();
  // Back từ bước xác nhận quay lại chọn giờ, không rời trang.
  await page.goBack();
  await expect(box.getByRole("heading", { name: "Đổi lịch" })).toBeVisible();
  await box.getByRole("button", { name: "Tiếp tục" }).click();
  await box.getByRole("button", { name: "Đổi lịch", exact: true }).click();
  await expect(box.getByRole("heading", { name: "Đã đổi lịch" })).toBeVisible();
  await expect(box).toContainText("BKE2E0010");
  await box.getByRole("link", { name: "Xem lịch mới" }).click();
  await expect(page).toHaveURL(/55555555-5555-4555-8555-555555555555/, { timeout: 45_000 });
  await expect(page.getByText("Mã BKE2E0010")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("trang bác sĩ: chọn ngày trên bảng lịch tháng, chọn giờ rồi mang sang bước đặt", async ({ page }) => {
  const problems = watchConsole(page);
  await page.goto(`/bac-si/${(doctorA as { slug?: string }).slug || doctorA.id}`);
  const card = page.getByRole("complementary", { name: "Đặt lịch với bác sĩ" });
  await expect(card.getByRole("button", { name: /^Ngày khám/ })).toHaveAttribute("aria-expanded", "false");
  await expect(card.getByText(/^Tháng \d+, \d{4}$/)).toHaveCount(0);
  await card.getByRole("button", { name: /^Ngày khám/ }).click();
  await expect(card.getByText(/^Tháng \d+, \d{4}$/)).toBeVisible();
  const openDays = card.getByRole("button", { name: /còn \d+ giờ trống/ });
  await expect(openDays.first()).toBeVisible();
  // API giả mở ba ngày kế tiếp: cuối tháng thì ngày thứ hai nằm ở tháng sau.
  if ((await openDays.count()) < 2) await card.getByRole("button", { name: "Tháng sau" }).click();
  await openDays.nth(1).click();
  await expect(card.getByText(/^Tháng \d+, \d{4}$/)).toHaveCount(0);
  const withoutSlot = new URL((await card.getByRole("link", { name: "Đặt lịch với bác sĩ này" }).getAttribute("href"))!, "http://localhost");
  expect(withoutSlot.searchParams.get("date")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(withoutSlot.searchParams.get("timeSlotId")).toBeNull();
  await card.getByRole("radio", { name: /^08:30/ }).click();
  const book = card.getByRole("link", { name: /^Đặt lịch 08:30–09:00, \d{2}\/\d{2}$/ });
  await expect(book).toHaveAttribute("href", /timeSlotId=slot-0830/);
  const withSlot = new URL((await book.getAttribute("href"))!, "http://localhost");
  expect(withSlot.searchParams.get("date")).toBe(withoutSlot.searchParams.get("date"));
  await expect(card.getByText("Cơ sở thử · 1 Đường Thử")).toBeVisible();
  expect(problems).toEqual([]);
});

test("trang bác sĩ ở màn hình thấp: nút trợ lý không đè lên thẻ lịch trống", async ({ page }) => {
  for (const width of [1024, 1366, 1440]) {
    await page.setViewportSize({ width, height: 600 });
    await page.goto(`/bac-si/${(doctorA as { slug?: string }).slug || doctorA.id}`);
    const card = await page.getByRole("complementary", { name: "Đặt lịch với bác sĩ" }).boundingBox();
    const launcher = page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ });
    await expect(launcher).toBeVisible();
    // Chờ hiệu ứng phóng của nút xong rồi mới đo.
    await expect.poll(async () => (await launcher.boundingBox())!.width).toBeGreaterThanOrEqual(56);
    const bubble = (await launcher.boundingBox())!;
    expect(bubble.x, `bề rộng ${width}`).toBeGreaterThanOrEqual(card!.x + card!.width);
  }
});

test("nút trợ lý có chữ ở đầu trang và thu về hình tròn khi cuộn", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 });
  await page.goto("/");
  const launcher = page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ });
  const width = async () => (await launcher.boundingBox())!.width;
  await expect.poll(width).toBeGreaterThan(100);
  await page.mouse.wheel(0, 900);
  await expect.poll(width).toBeLessThanOrEqual(61);
});

test("thanh điều hướng sáu mục nằm một dòng; khách chỉ có một lối tra cứu mở popup", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Điều hướng chính" }).first();
  await expect(nav.getByRole("link")).toHaveText(["Trang chủ", "Quy trình", "Chuyên khoa", "Bác sĩ", "Gói khám", "Kiến thức"]); // Dữ liệu giả có bài viết để kiểm tra đủ bốn section.
  for (const link of await nav.getByRole("link").all()) expect((await link.boundingBox())!.height).toBeLessThan(44);
  const header = page.locator("header").first();
  // Menu được dựng sẵn từ server; chờ phía client sẵn sàng trước khi kiểm tra thao tác mở dialog.
  await expect(page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ })).toBeVisible();
  await expect(header.getByRole("link", { name: /Đăng nhập/ })).toHaveCount(0);
  await header.getByRole("link", { name: "Tra cứu lịch hẹn" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("đã đăng nhập: một nút tài khoản mở menu, Esc đóng, đăng xuất ở lại trang", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 700 });
  await page.goto("/");
  const header = page.locator("header").first();
  const account = header.getByRole("button", { name: /^Tài khoản của Nguyễn Thử Nghiệm/ });
  await expect(account).toContainText("Nghiệm");
  await expect(header.getByRole("link", { name: "Tra cứu lịch hẹn" })).toHaveCount(0);
  await account.click();
  await expect(page.getByRole("navigation", { name: "Tài khoản người khám" }).getByRole("link", { name: "Lịch hẹn của tôi" })).toHaveAttribute("href", "/tai-khoan/lich-hen");
  await page.keyboard.press("Escape");
  await expect(account).toHaveAttribute("aria-expanded", "false");
  await account.click();
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(header.getByRole("link", { name: "Tra cứu lịch hẹn" })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test("trang chủ: lời văn mới, quy trình bốn bước, lưới chuyên khoa mở được Kun", async ({ page }) => {
  const problems = watchConsole(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Đặt lịch khám trực tuyến, biết trước giờ trống và chi phí");
  await expect(page.locator("#quy-trinh ol > li")).toHaveCount(4);
  await expect(page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ })).toBeVisible(); // khung chat tải sau trang
  await page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ }).click();
  const kunDialog = page.getByRole("dialog");
  await expect(kunDialog).toBeVisible();
  await expect.poll(() => kunDialog.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  await expect.poll(() => kunDialog.boundingBox().then((box) => box?.height ?? 0)).toBeGreaterThan(200);
  await kunDialog.getByRole("button", { name: "Đóng" }).click();
  await expect(kunDialog).toHaveCount(0);
  await page.locator("#chuyen-khoa").getByRole("button", { name: /Hỏi Kun để được gợi ý/ }).click();
  await expect(kunDialog).toBeVisible();
  await expect.poll(() => kunDialog.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  expect(problems.filter((item) => !item.includes("404"))).toEqual([]);
});

test("icon kính lúp mở khung tìm kiếm gọn: gõ ra kết quả, Enter sang trang kết quả, hiệu ứng nền dừng khi mở", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await page.goto("/");
  const toggle = page.locator("header").first().getByRole("button", { name: "Tìm bác sĩ, chuyên khoa, gói khám" });
  await expect(page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ })).toBeVisible(); // trang đã chạy mã phía trình duyệt
  await toggle.click();
  const box = page.getByRole("dialog", { name: "Tìm kiếm" });
  await expect(box.getByRole("searchbox")).toBeFocused();
  // Chưa gõ: các chuyên khoa đang có, bấm là mở trang khoa.
  await expect(box.getByRole("region", { name: "Chuyên khoa" }).getByRole("link", { name: "Da liễu" })).toHaveAttribute("href", /\/chuyen-khoa\//);
  await expect(box.getByRole("button", { name: "Chưa biết khám khoa nào? Hỏi Kun" })).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/public-modal-open/);
  await box.getByRole("searchbox").fill("da");
  await expect(box.getByRole("button", { name: /^Chuyên khoa \d/ })).toBeVisible();
  await expect(box.getByRole("link", { name: /Da liễu/ }).first()).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await box.getByRole("searchbox").fill("khongco");
  await expect(box.getByRole("button", { name: /Hỏi Kun về “khongco”/ })).toBeVisible();
  await box.getByRole("searchbox").press("Enter");
  await expect(page).toHaveURL(/\/tim-kiem\?q=khongco/);
  await expect(box).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveClass(/public-modal-open/);
  await page.keyboard.press("/");
  await expect(box).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(box).toHaveCount(0);
});

test("thanh điều hướng trang chủ: neo tiếng Việt, cuộn một lần tới đúng mục và không đổi địa chỉ", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Điều hướng chính" }).first();
  await expect(nav.getByRole("link", { name: "Chuyên khoa" })).toHaveAttribute("href", "#chuyen-khoa");
  await expect(nav.getByRole("link", { name: "Bác sĩ" })).toHaveAttribute("href", "#bac-si");
  await expect(nav.getByRole("link", { name: "Gói khám" })).toHaveAttribute("href", "#goi-kham");
  await expect(page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ })).toBeVisible();
  const positions: number[] = [];
  await nav.getByRole("link", { name: "Bác sĩ" }).click();
  for (let i = 0; i < 12; i += 1) {
    await page.waitForTimeout(150);
    positions.push(await page.evaluate(() => window.scrollY));
  }
  // Dưới đầu trang dính; nếu trang không đủ dài để đưa mục lên tận đó (dữ liệu giả ngắn) thì đã cuộn tới cuối.
  const { top, atEnd } = await page.evaluate(() => ({ top: document.getElementById("bac-si")!.getBoundingClientRect().top, atEnd: window.scrollY >= document.documentElement.scrollHeight - window.innerHeight - 2 }));
  expect(top).toBeGreaterThan(40);
  if (!atEnd) expect(top).toBeLessThan(120);
  // Không lùi: vị trí chỉ tăng dần tới đích.
  expect(positions.every((value, index) => index === 0 || value >= positions[index - 1])).toBe(true);
  expect(new URL(page.url()).hash).toBe("");
});

test("trang chủ: tiêu đề và mô tả bên trái đổi cùng banner, tiêu đề chính cho tìm kiếm vẫn còn", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Đặt lịch khám trực tuyến, biết trước giờ trống và chi phí");
  const first = page.getByText("Banner thử một", { exact: true });
  const second = page.getByText("Banner thử hai", { exact: true });
  await expect(first).toBeVisible();
  await expect(second).toBeHidden();
  await expect(page.getByRole("link", { name: "Xem gói khám", exact: true })).toHaveAttribute("href", "/goi-kham");
  await page.getByRole("button", { name: "Slide 2" }).click();
  await expect(second).toBeVisible();
  await expect(first).toBeHidden();
  await expect(page.locator(".hero-ambient__layer[data-active='true']")).toHaveCount(1);
});

test("trang bác sĩ: các mục thành tab, chọn tab đổi nội dung và dùng được bàn phím", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/bac-si/${(doctorA as { slug?: string }).slug || doctorA.id}`);
  const tabs = page.getByRole("tablist", { name: "Thông tin bác sĩ" });
  await expect(tabs.getByRole("tab")).toHaveText(["Giới thiệu", "Cơ sở và lịch tuần"]);
  await expect(page.getByRole("heading", { name: "Giới thiệu" })).toBeVisible();
  await expect(page.getByText("Lịch khám theo tuần")).toBeHidden();
  await tabs.getByRole("tab", { name: "Cơ sở và lịch tuần" }).click();
  await expect(page.getByText("Lịch khám theo tuần")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Giới thiệu" })).toBeHidden();
  await page.keyboard.press("ArrowLeft");
  await expect(tabs.getByRole("tab", { name: "Giới thiệu" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Giới thiệu" })).toBeVisible();
});

test("địa chỉ bác sĩ cũ (tên kèm số thứ tự) chuyển hướng sang địa chỉ mới", async ({ page }) => {
  const slug = (doctorA as { slug?: string }).slug || doctorA.id;
  await page.goto(`/bac-si/${slug}-24`);
  await expect(page).toHaveURL(new RegExp(`/bac-si/${slug}$`));
  await expect(page.getByRole("complementary", { name: "Đặt lịch với bác sĩ" })).toBeVisible();
});

test("danh sách bác sĩ khi đặt lịch hiện từng đợt theo số quản trị đặt, có ô tìm", async ({ page }) => {
  await page.route("**/public/presentation-policy", (route) =>
    route.fulfill({ json: { success: true, data: { homeCacheSeconds: 60, bookingCacheSeconds: 300, slotFreshSeconds: 30, slotPollSeconds: 60, bookingWindowCacheSeconds: 300, listPageSize: 1 } } }),
  );
  const departmentId = fixture.data.departments[0].id;
  const doctors = fixture.data.doctors.filter((item) => item.department.id === departmentId);
  expect(doctors).toHaveLength(2);
  await page.goto("/dat-lich");
  const list = page.getByRole("radiogroup", { name: "Bác sĩ" });
  await expect(async () => {
    await page.locator("select").first().selectOption(departmentId);
    await page.getByRole("button", { name: "Khám theo bác sĩ" }).click({ timeout: 1000 });
  }).toPass();
  await expect(page.getByText("Đang hiện 1 trong 2 bác sĩ")).toBeVisible();
  if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, "xem-them.png"), fullPage: true });
  await page.getByRole("button", { name: "Xem thêm 1 bác sĩ" }).click();
  await expect(list.getByRole("radio")).toHaveCount(2);
  await expect(page.getByRole("button", { name: /^Xem thêm/ })).toHaveCount(0);

  const search = page.getByRole("searchbox", { name: "Tìm bác sĩ" });
  await search.fill("zzz");
  await expect(list.getByText("Không tìm thấy bác sĩ phù hợp. Thử từ khóa khác.")).toBeVisible();
  await search.fill(doctors[1].user.fullName);
  await expect(list.getByRole("radio")).toHaveCount(1);
});

for (const width of [390, 1280]) {
  test(`đặt theo gói ở ${width}px: bác sĩ ghi đã gồm, tóm tắt tách từng khoản, không cộng phí khám`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await signIn(page);
    const pack = fixture.data.packages.find((item) => fixture.data.doctors.some((doctor) => doctor.department.id === item.department?.id))!;
    const doctor = fixture.data.doctors.find((item) => item.department.id === pack.department?.id)!;
    await page.goto(`/dat-lich?packageId=${pack.id}&doctorId=${doctor.id}`);
    await expect(page.getByRole("button", { name: /Khám theo gói/ })).toHaveAttribute("aria-pressed", "true");
    const row = page.getByRole("radiogroup", { name: /Bác sĩ/ }).locator("label", { hasText: doctor.user.fullName });
    await expect(row.getByText(/^Đã gồm/)).toBeVisible();
    await expect(row).not.toContainText("250.000");
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/goi-chon-${width}.png`, fullPage: true });
    await reachDetails(page);
    await page.getByRole("button", { name: "Xem lại và đặt lịch" }).click();
    const box = dialog(page);
    await expect(box.getByText(`Khám với`, { exact: false })).toBeVisible();
    await expect(box.getByText("Đã gồm", { exact: true })).toBeVisible();
    await expect(box.getByText("Chưa gồm thuốc và chỉ định thêm ngoài gói, nếu có.")).toBeVisible();
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/goi-xem-lai-${width}.png` });
  });
}
