// Bản app Android đăng ở GitHub Releases. Mỗi bản mới giữ nguyên tên tệp nên liên kết "latest" luôn trỏ tới bản mới nhất.
export const ANDROID_APK_URL = "https://github.com/DevKun22/_web_hospital_booking/releases/latest/download/DevKunCare.apk";
export const ANDROID_APK_SIZE = "Khoảng 64 MB";
export const ANDROID_APK_NOTE = `${ANDROID_APK_SIZE}, dùng cho Android 7 trở lên`;
export const ANDROID_INSTALL_STEPS = [
  "Tải xong, mở tệp DevKunCare.apk",
  "Android hỏi thì cho phép trình duyệt cài ứng dụng",
  "Bấm Cài đặt, xong mở DevKunCare",
] as const;
export const ANDROID_STORE_NOTE = "App chưa có trên Google Play nên máy có thể hiện cảnh báo khi cài.";

/** Mở đúng tệp cài đặt bằng Chrome khi web đang nằm trong một app khác. */
export const ANDROID_CHROME_URL = `${ANDROID_APK_URL.replace(/^https/, "intent")}#Intent;scheme=https;package=com.android.chrome;end`;

export type AppPlatform = "android" | "android-in-app" | "ios" | "desktop";

/** Zalo, Facebook, Instagram, TikTok... mở web bằng trình duyệt nhúng ("wv" là dấu chung của Android), thường không nhận tệp APK. */
const IN_APP_BROWSER = /; wv\)|Zalo|FBAN|FBAV|FB_IAB|Instagram|BytedanceWebview|musical_ly|\bLine\//i;

/** Điện thoại Android tải thẳng, web nằm trong app khác thì chuyển sang Chrome, máy tính xem mã QR, thiết bị Apple không cài được APK. */
export const appPlatform = (userAgent: string): AppPlatform => {
  if (/iPhone|iPad|iPod/.test(userAgent)) return "ios";
  if (!/Android/.test(userAgent)) return "desktop";
  return IN_APP_BROWSER.test(userAgent) ? "android-in-app" : "android";
};
