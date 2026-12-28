import assert from "node:assert/strict";
import { test } from "node:test";
import { ANDROID_APK_URL, appPlatform } from "../android-app";

test("nút tải app: chọn cách tải theo thiết bị", () => {
  assert.equal(appPlatform("Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130"), "android");
  assert.equal(appPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"), "ios");
  assert.equal(appPlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"), "desktop");
  assert.match(ANDROID_APK_URL, /\/releases\/latest\/download\/DevKunCare\.apk$/);
});
