import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

process.env.NODE_ENV = "test";
const { default: AppReleaseService, readNotes } = await import("../../src/services/appRelease.service.js");
const Service = AppReleaseService.constructor as new () => typeof AppReleaseService;

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const entry = (version: string, note: string) => `<entry><link href="https://github.com/x/releases/tag/v${version}"/><content type="html">&lt;p&gt;Giới thiệu&lt;/p&gt;
&lt;p&gt;&lt;strong&gt;Có gì mới&lt;/strong&gt;&lt;/p&gt;
&lt;ul&gt;
&lt;li&gt;${note}&lt;/li&gt;
&lt;li&gt;Có &lt;code&gt;mã&lt;/code&gt; &amp;amp; giờ&lt;/li&gt;
&lt;/ul&gt;
&lt;ul&gt;&lt;li&gt;không phải điểm mới&lt;/li&gt;&lt;/ul&gt;</content></entry>`;
const feed = `<feed>${entry("1.0.5", "Bản nháp")}${entry("1.0.4", "Thanh toán báo rõ")}</feed>`;
const apk = "https://github.com/x/releases/download/v1.0.4/DevKunCare.apk";

const github = (parts: { location?: string; size?: string; feed?: string }) => {
  let asked = 0;
  globalThis.fetch = async (input, init) => {
    asked += 1;
    const url = String(input);
    if (init?.redirect === "manual") return new Response(null, parts.location ? { status: 302, headers: { location: parts.location } } : { status: 404 });
    if (url.endsWith(".atom")) return parts.feed ? new Response(parts.feed) : new Response(null, { status: 503 });
    if (!parts.size) throw new Error("mất mạng");
    return new Response(null, { headers: { "content-length": parts.size } });
  };
  return () => asked;
};

test("ghi chú lấy đúng phiên bản, chỉ phần có gì mới, bỏ thẻ định dạng", () => {
  assert.deepEqual(readNotes(feed, "1.0.4"), ["Thanh toán báo rõ", "Có mã & giờ"]);
  assert.deepEqual(readNotes(feed, "9.9.9"), []);
});

test("đọc số phiên bản từ link tải mới nhất; thiếu dung lượng, ghi chú thì vẫn báo", async () => {
  github({ location: apk, size: "67234143", feed });
  assert.deepEqual(await new Service().latest(), { version: "1.0.4", sizeBytes: 67_234_143, downloadUrl: apk, notes: ["Thanh toán báo rõ", "Có mã & giờ"] });
  github({ location: apk });
  assert.deepEqual(await new Service().latest(), { version: "1.0.4", sizeBytes: 0, downloadUrl: apk, notes: [] });
});

test("GitHub không trả lời thì không báo lỗi, và không hỏi dồn", async () => {
  const asked = github({});
  const service = new Service();
  assert.equal(await service.latest(), null);
  assert.equal(await service.latest(), null);
  assert.equal(asked(), 1);
});
