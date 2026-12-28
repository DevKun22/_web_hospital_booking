import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import AppReleaseService, { readRelease } from "../../src/services/appRelease.service.js";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const apk = { name: "DevKunCare.apk", size: 67_234_143, browser_download_url: "https://github.com/x/releases/download/v1.0.4/DevKunCare.apk" };
const body = "Ứng dụng Android.\r\n\r\n**Có gì mới**\r\n- Thanh toán: báo rõ.\r\n- Có `mã` mới\r\n\r\n**Cài đặt:** tải tệp\r\n- không phải điểm mới";

test("đọc số phiên bản, tệp APK và phần có gì mới; thiếu số hoặc thiếu tệp thì coi như chưa có bản", () => {
  assert.deepEqual(readRelease({ tag_name: "v1.0.4", body, assets: [apk] }), {
    version: "1.0.4",
    sizeBytes: 67_234_143,
    downloadUrl: apk.browser_download_url,
    notes: ["Thanh toán: báo rõ.", "Có mã mới"],
  });
  assert.equal(readRelease({ tag_name: "v1.0.4", body, assets: [] }), null);
  assert.equal(readRelease({ tag_name: "ban-thu", body, assets: [apk] }), null);
  assert.deepEqual(readRelease({ tag_name: "v1.0.4", body: null, assets: [apk] })?.notes, []);
});

test("GitHub không trả lời thì không báo lỗi, và không hỏi dồn", async () => {
  let asked = 0;
  globalThis.fetch = async () => {
    asked += 1;
    throw new Error("mất mạng");
  };
  assert.equal(await AppReleaseService.latest(), null);
  assert.equal(await AppReleaseService.latest(), null);
  assert.equal(asked, 1);
});
