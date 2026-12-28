import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const fixture = JSON.parse(readFileSync("e2e/fixtures/bootstrap.json", "utf8"));
const refreshContent = (page: Page) => page.evaluate(() => window.dispatchEvent(new StorageEvent("storage", {
  key: "hospital-booking:public-content-updated", newValue: String(Date.now()),
})));

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`bốn section trang chủ: bố cục và liên kết đủ chỗ ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/");
    await expect(page.locator("#home-title")).toHaveText("Đặt lịch khám trực tuyến, biết trước giờ trống và chi phí");
    await expect(page.locator("#quy-trinh ol > li")).toHaveCount(4);
    await expect(page.locator("#kien-thuc article")).toHaveCount(4);
    await expect(page.locator("#kien-thuc").getByRole("link", { name: "Tất cả bài viết", exact: true })).toHaveAttribute("href", "/kien-thuc");
    await expect(page.locator("#kien-thuc").getByRole("link", { name: "Chuẩn bị khám", exact: true })).toHaveAttribute("href", "/kien-thuc?category=Chu%E1%BA%A9n%20b%E1%BB%8B%20kh%C3%A1m");
    for (const id of ["chuyen-khoa", "bac-si", "goi-kham", "kien-thuc"]) {
      const section = page.locator(`#${id}`);
      await expect(section).toBeVisible();
      const box = await section.boundingBox();
      const cards = await section.locator("article, li > a").evaluateAll(elements => elements.map(el => {
        const rect = el.getBoundingClientRect(); return { left: rect.left, right: rect.right };
      }));
      expect(cards.length).toBeGreaterThan(0);
      for (const card of cards) {
        expect(card.left).toBeGreaterThanOrEqual(box!.x - 1);
        expect(card.right).toBeLessThanOrEqual(box!.x + box!.width + 1);
      }
    }
    const doctorList = page.locator("#bac-si > div > ul");
    const departmentColumns = await page.locator("#chuyen-khoa ul").evaluate(el => getComputedStyle(el).gridTemplateColumns.split(" ").length);
    expect(departmentColumns).toBe(width < 768 ? 2 : 4);
    const departmentHeight = await page.locator("#chuyen-khoa ul > li > a").first().evaluate(el => el.getBoundingClientRect().height);
    expect(departmentHeight).toBeLessThan(280);
    const doctorColumns = await doctorList.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(" ").length);
    expect(doctorColumns).toBe(width < 640 ? 1 : width < 1024 ? 2 : 3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}

test("giờ gợi ý chuyển đúng bác sĩ, khoa, ngày và slot vào đặt lịch", async ({ page }) => {
  const updated = structuredClone(fixture);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
  const doctor = updated.data.doctors[0];
  doctor.todayAvailableSlots = [{ id: "slot-0800", startTime: "08:00", endTime: "08:30" }, { id: "slot-0830", startTime: "08:30", endTime: "09:00" }];
  await page.route("**/api/v1/public/bootstrap?*", route => route.fulfill({ json: updated }));
  await page.goto("/");
  await expect(page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ })).toBeVisible();
  await refreshContent(page);
  const card = page.locator("#bac-si article").first();
  const slot = card.getByRole("link", { name: /^Đặt giờ 08:30/ });
  await expect(slot).toBeVisible();
  const href = new URL((await slot.getAttribute("href"))!, "http://localhost");
  expect(Object.fromEntries(href.searchParams)).toEqual({ departmentId: doctor.department.id, doctorId: doctor.id, date: today, timeSlotId: "slot-0830" });
  await expect(card).not.toContainText(/Còn \d+ giờ/);
  await expect(card).toContainText("Phí khám");
  await slot.click();
  await expect(page).toHaveURL(/\/dat-lich\?/);
  await expect(page.getByRole("radiogroup", { name: "Bác sĩ", exact: true }).getByRole("radio", { checked: true })).toHaveAccessibleName(new RegExp(doctor.user.fullName));
});

test("cấu hình và tên dài: giữ hero, ẩn đúng mục, không tự gắn nhãn nổi bật", async ({ page }) => {
  const updated = structuredClone(fixture);
  updated.data.homeConfig.sections.doctors.enabled = false;
  updated.data.homeConfig.sections.departments.limit = 1;
  updated.data.departments[0].name = "Chuyên khoa cơ xương khớp và phục hồi chức năng chuyên sâu";
  updated.data.packages = updated.data.packages.map((item: object) => ({ ...item, isPopular: false }));
  await page.setViewportSize({ width: 320, height: 900 });
  await page.route("**/api/v1/public/bootstrap?*", route => route.fulfill({ json: updated }));
  await page.goto("/");
  await expect(page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ })).toBeVisible();
  await refreshContent(page);
  await expect(page.locator("#bac-si")).toHaveCount(0);
  await expect(page.locator("#chuyen-khoa ul > li > a")).toHaveCount(1);
  await expect(page.locator("#goi-kham").getByText("Nổi bật", { exact: true })).toHaveCount(0);
  await expect(page.locator("#home-title")).toHaveText("Đặt lịch khám trực tuyến, biết trước giờ trống và chi phí");
  await expect(page.locator("#quy-trinh ol > li")).toHaveCount(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("chuyên khoa: hover nâng thẻ, nội dung giữ nguyên và tôn trọng giảm chuyển động", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const card = page.locator("#chuyen-khoa ul > li > a").first();
  const text = await card.innerText();
  await card.hover();
  await expect.poll(() => card.evaluate(el => getComputedStyle(el).transform)).not.toBe("none");
  expect(await card.innerText()).toBe(text);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => card.evaluate(el => getComputedStyle(el).transform)).toBe("none");
  await card.focus();
  await expect(card).toBeFocused();
  await expect(page.locator("#chuyen-khoa").getByRole("button", { name: "Hỏi Kun để được gợi ý", exact: true })).toBeVisible();
});

test("bài chính, bài phụ và gói khám giữ đích chi tiết", async ({ page }) => {
  await page.goto("/");
  const article = page.locator("#kien-thuc").getByRole("link", { name: "Chuẩn bị trước buổi khám đầu tiên", exact: true });
  await expect(article).toHaveAttribute("href", "/kien-thuc/chuan-bi-truoc-kham");
  await expect(page.locator("#goi-kham article").first().getByRole("link")).toHaveAttribute("href", `/goi-kham/${fixture.data.packages[0].slug || fixture.data.packages[0].id}`);
  // Next dev biên dịch trang chi tiết ở lần truy cập đầu; chờ điều hướng, sau đó vẫn kiểm tra nội dung thực.
  await Promise.all([page.waitForURL(/\/kien-thuc\/chuan-bi-truoc-kham$/, { timeout: 30_000 }), article.click()]);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Chuẩn bị trước buổi khám đầu tiên");
});

for (const width of [390, 1440]) {
  test(`ba section: ảnh tròn cạnh tên, thẻ gọn và dữ liệu dài ở ${width}px`, async ({ page }, testInfo) => {
    const updated = structuredClone(fixture);
    updated.data.doctors[0].user.avatar = "https://images.example.test/doctor.svg";
    updated.data.doctors[0].user.fullName = "Nguyễn Thị Minh An";
    updated.data.doctors[0].specialization = "Khám nội tổng quát và tư vấn sức khỏe định kỳ";
    updated.data.packages = [0, 1, 2].map(index => ({ ...updated.data.packages[0],
      id: `package-${index}`, slug: `goi-${index}`, isPopular: index === 1,
      name: index === 1 ? "Gói khám sức khỏe tổng quát và kiểm tra chuyên sâu" : `Gói khám sức khỏe ${index + 1}`,
      summary: "Khám và tư vấn sức khỏe theo các hạng mục trong gói.",
    }));
    await page.route("https://images.example.test/doctor.svg", route => route.fulfill({ contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320"><rect width="480" height="320" fill="#d9e8f2"/><circle cx="240" cy="100" r="52" fill="#6b91aa"/><path d="M130 320v-65a110 100 0 0 1 220 0v65" fill="#6b91aa"/></svg>',
    }));
    await page.route("**/api/v1/public/bootstrap?*", route => route.fulfill({ json: updated }));
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ })).toBeVisible();
    await refreshContent(page);
    const doctor = page.locator("#bac-si article").first();
    await expect(doctor.getByRole("heading")).toContainText("Nguyễn Thị Minh An");
    const image = doctor.locator("img");
    await expect(image).toBeVisible();
    const imageBox = (await image.boundingBox())!;
    const doctorBox = (await doctor.boundingBox())!;
    const headingBox = (await doctor.getByRole("heading").boundingBox())!;
    expect(imageBox.width).toBe(56);
    expect(imageBox.height).toBe(56);
    expect(doctorBox.height).toBeLessThan(300);
    await doctor.hover();
    await expect.poll(() => image.evaluate(el => getComputedStyle(el).transform)).toBe("none");
    expect(imageBox.x + imageBox.width).toBeLessThanOrEqual(headingBox.x);
    const profile = doctor.getByRole("heading").getByRole("link");
    await expect(doctor.getByRole("link", { name: /^(Giờ khác|Xem lịch khám) của/ })).toHaveAttribute("href", (await profile.getAttribute("href"))!);
    await expect(page.locator("#goi-kham article")).toHaveCount(3);
    await expect(page.locator("#goi-kham").getByText("Nổi bật", { exact: true })).toHaveCount(1);
    for (const id of ["bac-si", "goi-kham", "kien-thuc"]) {
      await page.locator(`#${id}`).screenshot({ path: testInfo.outputPath(`${id}-${width}.png`) });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("ba section: hover và focus không giấu nội dung, giảm chuyển động được tôn trọng", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  for (const selector of ["#bac-si article", "#goi-kham article", "#kien-thuc article"]) {
    const card = page.locator(selector).first();
    const content = await card.innerText();
    await card.hover();
    await expect.poll(() => card.evaluate(el => getComputedStyle(el).transform)).not.toBe("none");
    expect(await card.innerText()).toBe(content);
    const link = card.getByRole("link").last();
    await link.focus();
    await expect(link).toBeFocused();
    await expect(link).toBeVisible();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(() => card.evaluate(el => getComputedStyle(el).transform)).toBe("none");
    await page.emulateMedia({ reducedMotion: "no-preference" });
  }
});

for (const width of [320, 768]) {
  test(`giờ khám đủ hàng, chip cuối xem thêm và giữ đích ở ${width}px`, async ({ page }) => {
    const updated = structuredClone(fixture);
    updated.data.doctors[0].todayAvailableSlots = ["08:00", "08:30", "09:00"].map((startTime, index) => ({ id: `slot-${index}`, startTime, endTime: "09:30" }));
    await page.route("**/api/v1/public/bootstrap?*", route => route.fulfill({ json: updated }));
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ })).toBeVisible();
    await refreshContent(page);
    const card = page.locator("#bac-si article").first();
    const last = card.getByRole("link", { name: /^Giờ khác của/ });
    await expect(last).toHaveText("Giờ khác");
    const row = last.locator("..");
    await expect(row.getByRole("link")).toHaveCount(4);
    await expect(row.getByRole("link").nth(2)).toHaveText("09:00");
    const boxes = await row.getByRole("link").evaluateAll(links => links.map(link => {
      const r = link.getBoundingClientRect(); return { x: r.x, right: r.right, y: r.y, height: r.height, width: r.width, fits: link.scrollWidth <= link.clientWidth };
    }));
    const rowBox = (await row.boundingBox())!;
    for (const box of boxes) {
      expect(Math.abs(box.y - boxes[0].y)).toBeLessThan(1);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.fits).toBe(true);
      expect(Math.abs(box.width - boxes[0].width)).toBeLessThan(1);
    }
    expect(Math.abs(boxes[0].x - rowBox.x)).toBeLessThan(1);
    expect(Math.abs(boxes[3].right - rowBox.x - rowBox.width)).toBeLessThan(1);
    await expect(last).toHaveAttribute("href", (await card.getByRole("heading").getByRole("link").getAttribute("href"))!);
    expect(new URL((await row.getByRole("link").nth(2).getAttribute("href"))!, "http://localhost").searchParams.get("timeSlotId")).toBe("slot-2");
  });
}

test("điện thoại: đủ bốn bước quy trình, trang gọn, Kun không tự nổi tin che nội dung", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("#quy-trinh")).toBeVisible();
  await expect(page.locator("#quy-trinh ol > li").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ })).toBeVisible();
  await page.waitForTimeout(4000);
  await expect(page.getByRole("button", { name: "Ẩn lời chào" })).toHaveCount(0);
  const footer = page.locator("footer");
  await expect(footer.getByRole("link", { name: "Gọi điện" })).toHaveAttribute("href", /^tel:/);
  await expect(footer.getByRole("link", { name: "Cấp cứu: 115" })).toHaveAttribute("href", "tel:115");
  await page.screenshot({ path: testInfo.outputPath("trang-chu-390.png"), fullPage: true });
});

test("cuộn tới đâu hiện tới đó, mỗi phần một lần", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator("#home-content")).toHaveAttribute("data-motion", "armed");
  const item = page.locator("#goi-kham ul > li").first();
  await expect.poll(() => item.evaluate(el => getComputedStyle(el).opacity)).toBe("0"); // vừa gài thì thẻ còn đang mờ dần
  await item.scrollIntoViewIfNeeded();
  await expect.poll(() => item.evaluate(el => getComputedStyle(el).opacity)).toBe("1");
  await page.evaluate(() => scrollTo(0, 0));
  expect(await item.evaluate(el => getComputedStyle(el).opacity)).toBe("1");
});

for (const width of [390, 1280]) {
  test(`quy trình bốn bước: cuộn tới mới chạy từ bước 1, vạch chạm là mốc bùng ngay, rời đi thì dừng, ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    const section = page.locator("#quy-trinh");
    const list = section.locator("ol");
    const now = section.locator(".flow-now");
    const place = (fromTop: number) => list.evaluate((element, offset) => window.scrollTo({ top: element.getBoundingClientRect().top + scrollY - offset, behavior: "instant" }), fromTop);
    const show = () => place(250);
    const opacities = () => now.evaluateAll((nodes) => nodes.map((node) => Math.round(Number(getComputedStyle(node).opacity) * 10) / 10));
    const clock = () => list.evaluate((element) => Number(element.getAnimations({ subtree: true })[0]?.currentTime ?? -1));
    const seek = (time: number) => list.evaluate((element, value) => element.getAnimations({ subtree: true }).forEach((animation) => { animation.pause(); animation.currentTime = value; }), time);
    await expect(section.locator("[data-reveal]")).toHaveCount(0); // phần này không hiện dần khi cuộn
    await expect(list).toHaveAttribute("data-run", "false");
    expect(await opacities()).toEqual([0, 0, 0, 0]);
    // Mốc, vạch, sóng và chữ phải bắt đầu cùng một lúc khi cuộn tới; lúc chưa chạy không được có hiệu ứng nào tính giờ ngầm.
    const starts = () => list.evaluate(async (element) => { const all = element.getAnimations({ subtree: true }); await Promise.all(all.map((animation) => animation.ready)); return { count: all.length, kinds: new Set(all.map((animation) => animation.startTime)).size }; });
    expect((await starts()).count).toBe(0);
    await place((width === 390 ? 844 : 800) - 130); // mới ló ở mép dưới thì chưa chạy
    await page.waitForTimeout(400);
    await expect(list).toHaveAttribute("data-run", "false");
    await show();
    await expect(list).toHaveAttribute("data-run", "true");
    expect(await starts()).toEqual({ count: 19, kinds: 1 });
    expect((await opacities())[0]).toBe(1); // mốc 1 sáng ngay, không chờ
    // Tua tới sát lúc vạch chạm từng mốc, cả vòng sau: trước đó mốc chưa sáng, chạm là sáng đủ và vạch kế tiếp đã chạy.
    const moved = () => section.locator(".flow-line > i").evaluateAll((lines) => lines.map((line) => { const box = line.getBoundingClientRect(); const track = line.parentElement!.getBoundingClientRect(); return Math.round(100 * Math.max((box.right - track.left) / track.width * Number(track.width > track.height), (box.bottom - track.top) / track.height * Number(track.height > track.width))); }));
    for (const round of [0, 7100]) for (const step of [0, 1, 2, 3]) {
      const touch = round + step * 1500;
      if (step) {
        await seek(touch - 40);
        expect(await opacities(), `sát mốc ${step + 1}`).toEqual([0, 1, 2, 3].map((index) => (index < step ? 1 : 0)));
        expect((await moved())[step - 1]).toBeGreaterThan(94);
      }
      await seek(touch + 130);
      expect(await opacities(), `vừa chạm mốc ${step + 1}, vòng ${round ? 2 : 1}`).toEqual([0, 1, 2, 3].map((index) => (index <= step ? 1 : 0)));
      if (step < 3) expect((await moved())[step]).toBeGreaterThan(5);
      if (round === 0 && process.env.SHOT_DIR) await section.screenshot({ path: `${process.env.SHOT_DIR}/qt-${width}-${step + 1}.png` });
    }
    // Rời đi thì dừng, quay lại chạy từ bước 1.
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
    await expect(list).toHaveAttribute("data-run", "false");
    await show();
    await expect(list).toHaveAttribute("data-run", "true");
    // Lượt trước đã bị tua và tạm dừng; đang chạy với đồng hồ nhỏ nghĩa là lượt mới bắt đầu lại từ bước 1.
    expect(await list.evaluate((element) => element.getAnimations({ subtree: true })[0].playState)).toBe("running");
    expect(await clock()).toBeLessThan(5_000);
    expect((await starts()).kinds).toBe(1);
    // Ẩn tab cũng dừng.
    await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
    await expect(list).toHaveAttribute("data-run", "false");
    // Căn giữa: tâm của mốc đầu và mốc cuối cách đều hai bên.
    const [first, last] = await Promise.all([section.locator(".flow-node").first().boundingBox(), section.locator(".flow-node").last().boundingBox()]);
    if (width === 1280) expect(Math.abs(first!.x + (last!.x + last!.width) - 1280)).toBeLessThan(20);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await show();
    await expect(list).toHaveAttribute("data-run", "true");
    expect(await clock()).toBe(-1);
    expect(await opacities()).toEqual([0, 0, 0, 0]);
    if (process.env.SHOT_DIR) await section.screenshot({ path: `${process.env.SHOT_DIR}/qt-${width}-yen.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

for (const width of [390, 1280]) {
  test(`gói khám mở thêm hạng mục tại chỗ, chưa có ảnh thì có biểu tượng ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const names = ["Khám lâm sàng tổng quát", "Đo sinh hiệu, BMI", "Tổng phân tích tế bào máu", "Đường huyết lúc đói", "Tổng phân tích nước tiểu", "Tư vấn kết quả"];
    const updated = structuredClone(fixture);
    const base = updated.data.packages[0];
    const make = (id: string, name: string, department: string, count: number) => ({ ...base, id, slug: id, name, image: null, isPopular: false, department: { ...base.department, name: department }, items: names.slice(0, count).map((item, index) => ({ ...base.items[0], id: `${id}-${index}`, name: item, included: true })) });
    updated.data.packages = [make("tim", "Gói khám tim mạch", "Khoa tim mạch", 4), make("tq", "Gói khám tổng quát cơ bản", "Khoa tổng quát", 6), make("thai", "Gói khám thai định kỳ", "Khoa sản", 3)];
    for (const doctor of updated.data.doctors) doctor.reviewSummary = { ...doctor.reviewSummary, count: 55, averageRating: 4.6 };
    await page.route("**/api/v1/public/bootstrap?*", (route) => route.fulfill({ json: updated }));
    await page.goto("/");
    await expect(page.getByRole("button", { name: /^Hỏi Kun, trợ lý ảo/ })).toBeVisible();
    await refreshContent(page);
    const cards = page.locator("#goi-kham article");
    const general = cards.filter({ hasText: "tổng quát cơ bản" });
    await expect(general.locator("li")).toHaveCount(3);
    await expect(general.locator("svg.lucide-stethoscope")).toHaveCount(1);
    await expect(cards.filter({ hasText: "tim mạch" }).locator("svg.lucide-heart-pulse")).toHaveCount(1);
    await expect(cards.filter({ hasText: "thai định kỳ" }).getByRole("button")).toHaveCount(0);
    const more = general.getByRole("button", { name: "+3 hạng mục" });
    if (process.env.SHOT_DIR) for (const id of ["bac-si", "goi-kham", "kien-thuc"]) await page.locator(`#${id}`).screenshot({ path: `${process.env.SHOT_DIR}/bt-${id}-${width}.png` });
    await more.click();
    await expect(general.locator("li")).toHaveCount(6);
    await expect(page).toHaveURL(/:\d+\/$/); // mở thêm mục không chuyển trang
    await expect(general.getByRole("link")).toHaveAttribute("href", "/goi-kham/tq");
    // Bấm vào giá (không phải tên) cũng trúng liên kết phủ cả thẻ.
    expect(await general.getByText("Đã gồm khám bác sĩ").evaluate((item) => { item.scrollIntoView({ block: "center", behavior: "instant" }); const box = item.getBoundingClientRect(); return document.elementFromPoint(box.left + 5, box.top + 5)?.closest("a")?.getAttribute("href"); })).toBe("/goi-kham/tq");
    await general.getByRole("button", { name: "Thu gọn" }).click();
    await expect(general.locator("li")).toHaveCount(3);
  });
}
