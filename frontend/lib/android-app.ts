// Bản app Android đăng ở GitHub Releases. Mỗi bản mới giữ nguyên tên tệp nên liên kết "latest" luôn trỏ tới bản mới nhất.
export const ANDROID_APK_URL = "https://github.com/DevKun22/_web_hospital_booking/releases/latest/download/DevKunCare.apk";
export const ANDROID_APK_NOTE = "Khoảng 64 MB, dùng cho Android 7 trở lên";
export const ANDROID_INSTALL_STEPS = [
  "Tải xong, mở tệp DevKunCare.apk",
  "Android hỏi thì cho phép trình duyệt cài ứng dụng",
  "Bấm Cài đặt, xong mở DevKunCare",
] as const;
export const ANDROID_STORE_NOTE = "App chưa có trên Google Play nên máy có thể hiện cảnh báo khi cài.";

export type AppPlatform = "android" | "ios" | "desktop";

/** Điện thoại Android tải thẳng, máy tính xem mã QR, thiết bị Apple không cài được APK. */
export const appPlatform = (userAgent: string): AppPlatform =>
  /iPhone|iPad|iPod/.test(userAgent) ? "ios" : /Android/.test(userAgent) ? "android" : "desktop";
