import assert from "node:assert/strict";
import { test } from "node:test";
import { ANDROID_APK_URL, ANDROID_CHROME_URL, appPlatform } from "../android-app";

test("nút tải app: chọn cách tải theo thiết bị", () => {
  assert.equal(appPlatform("Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130"), "android");
  assert.equal(appPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"), "ios");
  assert.equal(appPlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"), "desktop");
  for (const agent of [
    "Mozilla/5.0 (Linux; Android 14; SM-S918B; wv) AppleWebKit/537.36 Version/4.0 Chrome/130 Mobile Safari/537.36",
    "Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile Safari/537.36 Zalo android/24110100",
    "Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile [FB_IAB/FB4A;FBAV/480.0]",
  ]) assert.equal(appPlatform(agent), "android-in-app", agent);
  assert.equal(appPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Zalo"), "ios");
  assert.equal(ANDROID_CHROME_URL, "intent://github.com/DevKun22/_web_hospital_booking/releases/latest/download/DevKunCare.apk#Intent;scheme=https;package=com.android.chrome;end");
  assert.match(ANDROID_APK_URL, /\/releases\/latest\/download\/DevKunCare\.apk$/);
});
