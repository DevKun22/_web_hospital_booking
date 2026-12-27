import { assert, authCookie, dashboardHeaders, fixture, http, prisma, test } from "./support/context.js";

type Row = { id: string; title: string; status: string };

test("banner trang chủ: trạng thái theo ngày, tắt không mất thứ tự, đổi thứ tự, nút đúng nơi mở", async () => {
  await prisma.banner.deleteMany();
  const headers = dashboardHeaders(await authCookie(fixture.adminUser.id, "ADMIN"));
  const call = (method: string, path = "", body?: unknown) => http.request(`/api/v1/dashboard/banners${path}`, { method, headers, body });
  let serial = 0;
  const asset = async () => {
    const name = `banner-${Date.now()}-${++serial}`;
    return (await prisma.mediaAsset.create({ data: { url: `https://res.cloudinary.com/demo/image/upload/${name}.png`, publicId: name, folder: "hospital/banners" } })).id;
  };
  const add = async (title: string, extra: object = {}) => {
    const created = await call("POST", "", { title, imageAssetId: await asset(), ...extra });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    return created.body.data.id as string;
  };
  const rows = async () => (await call("GET")).body.data.items as Row[];
  const statuses = async () => Object.fromEntries((await rows()).map((item) => [item.title, item.status]));
  const day = 86_400_000;
  const at = (offset: number) => new Date(Date.now() + offset * day).toISOString();

  const first = await add("Một", { linkUrl: "/goi-kham" });
  const second = await add("Hai", { linkUrl: "/dat-lich", startAt: at(-2), endAt: at(2) });
  const third = await add("Ba");
  await add("Chưa tới", { startAt: at(1) });
  await add("Đã hết", { startAt: at(-3), endAt: at(-1) });
  assert.deepEqual((await rows()).map((item) => item.title), ["Một", "Hai", "Ba", "Chưa tới", "Đã hết"]);
  assert.deepEqual(await statuses(), { Một: "LIVE", Hai: "LIVE", Ba: "LIVE", "Chưa tới": "SCHEDULED", "Đã hết": "EXPIRED" });

  // Tắt rồi bật lại: chỉ đổi đúng công tắc, thứ tự và ngày giữ nguyên.
  const before = await prisma.banner.findUniqueOrThrow({ where: { id: second } });
  assert.equal((await call("PATCH", `/${second}`, { isActive: false })).status, 200);
  assert.equal((await statuses()).Hai, "OFF");
  assert.equal((await call("PATCH", `/${second}`, { isActive: true })).status, 200);
  const after = await prisma.banner.findUniqueOrThrow({ where: { id: second } });
  assert.deepEqual({ ...after, updatedAt: null }, { ...before, updatedAt: null });

  // Trang chủ (web và app dùng chung) chỉ nhận banner đang hiện, kèm chữ trên nút đúng nơi mở.
  const home = await http.request("/api/v1/public/bootstrap?view=featured");
  assert.deepEqual(
    home.body.data.banners.map((item: { title: string; linkLabel: string | null }) => [item.title, item.linkLabel]),
    [["Một", "Xem gói khám"], ["Hai", "Đặt lịch"], ["Ba", null]],
  );

  // Đổi thứ tự phải gửi đủ danh sách; thiếu một mục nghĩa là có người vừa sửa.
  const ids = (await rows()).map((item) => item.id);
  assert.equal((await call("PUT", "/order", { ids: ids.slice(1) })).status, 409);
  assert.equal((await call("PUT", "/order", { ids: [ids[2], ids[0], ids[1], ...ids.slice(3)] })).status, 200);
  assert.deepEqual((await rows()).slice(0, 3).map((item) => item.id), [third, first, second]);

  // Quá năm banner đang hiện thì mục sau chờ chỗ; tắt một mục phía trước thì được lên.
  await add("Bốn"); await add("Năm"); await add("Sáu");
  assert.equal((await statuses()).Sáu, "WAITING");
  await call("PATCH", `/${first}`, { isActive: false });
  assert.equal((await statuses()).Sáu, "LIVE");

  // Dữ liệu sai bị chặn, dữ liệu cũ giữ nguyên.
  assert.equal((await call("PATCH", `/${second}`, { endAt: at(-5) })).status, 400);
  assert.equal((await call("PATCH", `/${second}`, { linkUrl: "https://vi-du.test" })).status, 400);
  assert.equal((await call("POST", "", { title: "Thiếu ảnh" })).status, 400);
  assert.equal((await prisma.banner.findUniqueOrThrow({ where: { id: second } })).endAt?.toISOString(), before.endAt?.toISOString());

  // Xóa banner thì ảnh được trả về thư viện.
  assert.equal((await call("DELETE", `/${third}`)).status, 200);
  assert.equal(await prisma.mediaAsset.count({ where: { ownerId: third } }), 0);
  await prisma.banner.deleteMany();
});
