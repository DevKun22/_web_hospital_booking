import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ timeout: 90_000 });

// Tab Banner: trạng thái thật, đổi thứ tự bằng mũi tên, thêm banner kèm xem trước, lỗi hiện ngay trong hộp thoại.
const picture = "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%27http%3A//www.w3.org/2000/svg%27%20width%3D%27960%27%20height%3D%27540%27%3E%3Crect%20width%3D%27960%27%20height%3D%27540%27%20fill%3D%27%23185FA5%27/%3E%3C/svg%3E";
const banner = (id: string, title: string, extra: object = {}) => ({ id, title, subtitle: null, image: picture, linkUrl: null, isActive: true, startAt: null, endAt: null, status: "LIVE", ...extra });
const items = [
  banner("b1", "Gói khám sức khỏe", { linkUrl: "/goi-kham" }),
  banner("b2", "Nghỉ lễ", { startAt: "2027-04-28T17:00:00.000Z", endAt: "2027-05-01T16:59:00.000Z", status: "SCHEDULED" }),
];
const destinations = [{ path: "/dat-lich", label: "Đặt lịch", action: "Đặt lịch" }, { path: "/goi-kham", label: "Gói khám", action: "Xem gói khám" }];

async function mock(page: Page) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  await page.route(/\/api\/v1\/(?:auth\/dashboard\/me|dashboard\/.*)$/, async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    const method = route.request().method();
    const headers = { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" };
    if (method === "OPTIONS") return route.fallback();
    if (method !== "GET") {
      calls.push({ method, path, body: route.request().postDataJSON() });
      if (method === "PATCH") return route.fulfill({ status: 400, headers, json: { success: false, message: "Ngày kết thúc phải sau ngày bắt đầu" } });
      return route.fulfill({ headers, json: { success: true, data: {} } });
    }
    if (path.endsWith("/me")) return route.fulfill({ headers, json: { success: true, data: { id: "operator", fullName: "Nhân sự thử nghiệm", role: "ADMIN", permissions: ["settings.view", "settings.edit", "content.manage"] } } });
    if (path === "/dashboard/banners") return route.fulfill({ headers, json: { success: true, data: { items, destinations, maxVisible: 5 } } });
    return route.fulfill({ headers, json: { success: true, data: { items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } } } });
  });
  return calls;
}
const shot = (page: Page, name: string) => (process.env.SHOT_DIR ? page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` }) : undefined);

test("banner: danh sách, đổi thứ tự, xem trước và báo lỗi trong hộp thoại", async ({ page }) => {
  const calls = await mock(page);
  await page.goto("/dashboard/site-settings");
  await page.getByRole("tab", { name: "Banner" }).or(page.getByRole("button", { name: "Banner", exact: true })).first().click();
  const list = page.getByRole("list", { name: "Danh sách banner" });
  await expect(list.getByText("Đang hiện")).toBeVisible();
  await expect(list.getByText("Chưa tới ngày")).toBeVisible();
  await expect(list.getByText(/từ 29\/04\/2027 đến hết 01\/05\/2027/)).toBeVisible();
  await shot(page, "banner-1-danh-sach");

  await page.getByRole("button", { name: "Đưa “Nghỉ lễ” lên trước" }).click();
  await expect.poll(() => calls.at(-1)).toEqual({ method: "PUT", path: "/dashboard/banners/order", body: { ids: ["b2", "b1"] } });

  await list.getByRole("button", { name: /^Gói khám sức khỏe/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Xem gói khám", { exact: true })).toHaveCount(2);
  await dialog.getByLabel("Tiêu đề").fill("Khám sức khỏe định kỳ");
  await expect(dialog.getByText("Khám sức khỏe định kỳ", { exact: true })).toHaveCount(2);
  await shot(page, "banner-2-sua");
  await dialog.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(dialog.getByText("Ngày kết thúc phải sau ngày bắt đầu")).toBeVisible();
  expect(calls.at(-1)?.body).toMatchObject({ title: "Khám sức khỏe định kỳ", linkUrl: "/goi-kham", startAt: null, endAt: null });
});
