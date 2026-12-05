import { defineConfig, devices } from "@playwright/test";

// Kiểm thử E2E chạy trên trình duyệt thật với API giả (e2e/mock-api.mjs): không cần backend hay CSDL, kết quả cố định và nhanh.
// Máy chủ Next chạy chế độ dev để mọi cảnh báo hydration và lỗi console hiện ra và làm hỏng kiểm thử.
const MOCK_PORT = 4100;
const WEB_PORT = 3200;
const mockApi = `http://127.0.0.1:${MOCK_PORT}/api/v1`;

export default defineConfig({
  testDir: "./e2e",
  testMatch: /.*\.spec\.ts/,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: "retain-on-failure",
    locale: "vi-VN",
    timezoneId: "Asia/Ho_Chi_Minh",
  },
  projects: [
    {
      name: "chromium",
      // Trên máy bàn dùng Chrome đã cài sẵn; trên CI dùng Chromium của Playwright.
      use: { ...devices["Desktop Chrome"], channel: process.env.CI ? undefined : "chrome" },
    },
  ],
  webServer: [
    {
      command: "node e2e/mock-api.mjs",
      url: `http://127.0.0.1:${MOCK_PORT}/__state`,
      reuseExistingServer: !process.env.CI,
      env: { MOCK_API_PORT: String(MOCK_PORT) },
    },
    {
      command: `npx next dev -p ${WEB_PORT}`,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: {
        NEXT_PUBLIC_API_URL: mockApi,
        INTERNAL_API_URL: mockApi,
        NEXT_PUBLIC_SITE_URL: `http://localhost:${WEB_PORT}`,
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  ],
});
