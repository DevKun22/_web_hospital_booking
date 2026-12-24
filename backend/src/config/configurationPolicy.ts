import { getAppointmentReminderLeadMinutes, getBookingHoldMinutes } from "./environment.js";
import { getRuntimeConfig } from "./runtimeConfig.js";

export const POLICY_LIMITS = {
  bookingHoldMinutes: { min: 1, max: 60, group: "booking", label: "Giữ chỗ chờ OTP", unit: "phút", hint: "Thời gian giữ khung giờ sau khi tạo lịch cần xác thực. Gửi lại mã không gia hạn giữ chỗ." },
  reminderLeadMinutes: { min: 15, max: 1440, group: "booking", label: "Nhắc lịch trước giờ khám", unit: "phút", hint: "Áp dụng cho lịch đặt hoặc đổi giờ sau khi lưu. Lịch đã đặt trước đó giữ giờ nhắc cũ." },
  patientCancelCutoffHours: { min: 0, max: 72, group: "booking", label: "Hạn tự hủy hoặc đổi lịch", unit: "giờ trước giờ khám", hint: "Đặt 0 để áp dụng đến giờ bắt đầu khám." },
  noShowGraceMinutes: { min: 0, max: 240, group: "booking", label: "Tự ghi nhận không đến khám sau giờ hẹn", unit: "phút", hint: "Đặt 0 để tắt tự động. Lễ tân vẫn có thể xử lý thủ công." },
  maxActiveAppointments: { min: 1, max: 20, group: "booking", label: "Trần số lịch mỗi tài khoản", unit: "lịch", hint: "Tính cả lượt giữ chỗ chờ OTP còn hiệu lực." },
  maxActiveWithDependents: { min: 1, max: 50, group: "booking", label: "Trần số lịch khi có hồ sơ người thân", unit: "lịch", hint: "Áp dụng cho tài khoản có hồ sơ người thân." },
  cancelBurstLimit: { min: 1, max: 20, group: "booking", label: "Ngưỡng hủy lịch đã xác nhận", unit: "lần", hint: "Khi chạm ngưỡng trong khoảng đếm, tạm khóa đặt mới." },
  maxPatientReschedules: { min: 0, max: 5, group: "booking", label: "Số lần tự đổi giờ mỗi lịch", unit: "lần", hint: "Đặt 0 để tắt đổi giờ trực tuyến." },
  bookingOpenDays: { min: 7, max: 60, group: "booking", label: "Số ngày mở đặt lịch", unit: "ngày", hint: "Tính cả hôm nay. Backend sinh khung giờ theo khoảng này." },
  bookingMinLeadMinutes: { min: 0, max: 1440, group: "booking", label: "Đặt trước giờ khám tối thiểu", unit: "phút", hint: "Đặt 0 để cho phép đặt đến sát giờ." },
  maxOpenHoldsPerEmail: { min: 1, max: 5, group: "booking", label: "Lịch cùng lúc chờ OTP theo email", unit: "lịch", hint: "Chỉ tính lịch còn hạn giữ chỗ." },
  cancelWindowHours: { min: 1, max: 72, group: "booking", label: "Khoảng đếm số lần hủy lịch", unit: "giờ", hint: "Đếm lùi từ thời điểm kiểm tra." },
  cancelCooldownMinutes: { min: 1, max: 1440, group: "booking", label: "Thời gian tạm khóa đặt mới", unit: "phút", hint: "Tính từ lần hủy gần nhất khi đã chạm ngưỡng." },
  kunCancelConfirmationMinutes: { min: 1, max: 15, group: "booking", label: "Thời hạn xác nhận hủy lịch qua Kun", unit: "phút", hint: "Tính từ khi Kun hỏi xác nhận hủy. Mốc tự hủy của lịch vẫn được kiểm tra lại khi xác nhận." },
  otpValidityMinutes: { min: 2, max: 10, group: "otp", label: "Hiệu lực mã OTP", unit: "phút", hint: "Áp dụng với mã mới ở đặt lịch, đăng nhập và xác nhận xóa tài khoản." },
  otpResendSeconds: { min: 30, max: 180, group: "otp", label: "Chờ giữa hai lần gửi mã", unit: "giây", hint: "Backend áp dụng khoảng chờ tối thiểu. UI nhận khoảng chờ khi gửi mã hoặc khi được yêu cầu thử lại." },
  otpSendWindowMinutes: { min: 5, max: 60, group: "otp", label: "Khoảng đếm số lần gửi OTP", unit: "phút", hint: "Đếm các lượt gửi theo mục đích xác thực." },
  otpSendsPerTarget: { min: 1, max: 15, group: "otp", label: "Trần lượt gửi OTP theo địa chỉ nhận", unit: "lượt", hint: "Áp dụng cho một địa chỉ email hoặc số điện thoại nhận mã." },
  otpSendsPerTargetAndIp: { min: 1, max: 15, group: "otp", label: "Trần lượt gửi OTP theo địa chỉ nhận và IP", unit: "lượt", hint: "Áp dụng đồng thời với giới hạn theo địa chỉ nhận và theo IP." },
  otpSendsPerIp: { min: 5, max: 100, group: "otp", label: "Trần lượt gửi OTP theo IP", unit: "lượt", hint: "Gộp các địa chỉ nhận cùng IP." },
  otpVerifyWindowMinutes: { min: 5, max: 60, group: "otp", label: "Khoảng đếm lượt nhập sai OTP", unit: "phút", hint: "Đếm các lần xác thực sai theo mục đích xác thực." },
  otpFailsPerTarget: { min: 1, max: 10, group: "otp", label: "Trần lượt nhập sai OTP theo địa chỉ nhận", unit: "lượt", hint: "Áp dụng trong khoảng đếm lượt nhập sai." },
  otpFailsPerIp: { min: 5, max: 100, group: "otp", label: "Trần lượt nhập sai OTP theo IP", unit: "lượt", hint: "Gộp các địa chỉ nhận cùng IP." },
  otpBlockMinutes: { min: 5, max: 120, group: "otp", label: "Thời gian tạm khóa OTP", unit: "phút", hint: "Áp dụng khi chạm ngưỡng bảo vệ gửi hoặc xác thực." },
  otpChallengeAttempts: { min: 1, max: 10, group: "otp", label: "Lượt thử mỗi yêu cầu xác thực", unit: "lượt", hint: "Áp dụng khi đăng nhập hoặc xác nhận xóa tài khoản." },
  patientWebSessionHours: { min: 1, max: 72, group: "sessions", label: "Hạn tối đa của phiên web người khám", unit: "giờ", hint: "Tính từ thời điểm bắt đầu phiên. Giảm hạn có thể kết thúc sớm các phiên còn mở." },
  patientWebIdleMinutes: { min: 5, max: 120, group: "sessions", label: "Web tự đăng xuất khi không hoạt động", unit: "phút", hint: "Áp dụng ở lần tiếp theo hệ thống kiểm tra phiên." },
  patientMobileSessionDays: { min: 1, max: 30, group: "sessions", label: "Hạn tối đa của phiên mobile người khám", unit: "ngày", hint: "Tính từ thời điểm bắt đầu phiên." },
  patientActivityTouchMinutes: { min: 1, max: 30, group: "sessions", label: "Khoảng ghi nhận hoạt động của phiên", unit: "phút", hint: "Backend giới hạn tần suất ghi thời điểm hoạt động." },
  patientAccessTokenSeconds: { min: 60, max: 3600, group: "sessions", label: "Hạn access token người khám", unit: "giây", hint: "Áp dụng cho token được cấp hoặc làm mới sau khi lưu." },
  dashboardAccessTokenSeconds: { min: 60, max: 3600, group: "sessions", label: "Hạn access token dashboard", unit: "giây", hint: "Áp dụng cho token cấp mới." },
  dashboardAccessCookieSeconds: { min: 60, max: 3600, group: "sessions", label: "Hạn cookie truy cập dashboard", unit: "giây", hint: "Áp dụng cho cookie cấp mới qua trình duyệt." },
  dashboardRefreshDays: { min: 1, max: 30, group: "sessions", label: "Hạn làm mới phiên nhân sự", unit: "ngày", hint: "Áp dụng khi đăng nhập hoặc cấp lại phiên." },
  dashboardPasswordWindowHours: { min: 1, max: 72, group: "sessions", label: "Khoảng đếm sai mật khẩu dashboard", unit: "giờ", hint: "Áp dụng cho cặp tài khoản và IP, cùng với bộ đếm theo IP." },
  dashboardPasswordPairAttempts: { min: 2, max: 10, group: "sessions", label: "Ngưỡng sai mật khẩu theo tài khoản và IP", unit: "lượt", hint: "Từ ngưỡng này bắt đầu khóa lũy tiến." },
  dashboardPasswordIpAttempts: { min: 5, max: 50, group: "sessions", label: "Ngưỡng sai mật khẩu theo IP", unit: "lượt", hint: "Gộp các tài khoản cùng IP trong khoảng đếm." },
  dashboardPasswordAccountAttempts: { min: 5, max: 100, group: "sessions", label: "Ngưỡng sai mật khẩu mỗi tài khoản trong một giờ", unit: "lượt", hint: "Tính các lần sai từ mọi IP." },
  dashboardPasswordAccountLockMinutes: { min: 5, max: 120, group: "sessions", label: "Khóa tạm tài khoản do vượt ngưỡng theo giờ", unit: "phút", hint: "Tính từ lần nhập sai gần nhất." },
  dashboardPasswordBaseLockMinutes: { min: 1, max: 30, group: "sessions", label: "Thời gian khóa lũy tiến ban đầu", unit: "phút", hint: "Gấp đôi sau mỗi lần sai tiếp theo cho đến trần." },
  dashboardPasswordMaxLockMinutes: { min: 30, max: 1440, group: "sessions", label: "Trần thời gian khóa lũy tiến", unit: "phút", hint: "Giới hạn số phút một lượt khóa lũy tiến." },
  bookingRequestWindowMinutes: { min: 1, max: 60, group: "api", label: "Khoảng đếm lượt tạo lịch", unit: "phút", hint: "Áp dụng cho giới hạn tài khoản, IP và email." },
  bookingRequestsPerActor: { min: 5, max: 100, group: "api", label: "Lượt tạo lịch theo tài khoản hoặc IP", unit: "lượt", hint: "Dùng tài khoản với người khám đã đăng nhập, dùng IP với khách vãng lai." },
  bookingRequestsPerEmail: { min: 1, max: 50, group: "api", label: "Lượt tạo lịch theo email", unit: "lượt", hint: "Áp dụng đồng thời với giới hạn theo tài khoản hoặc IP." },
  searchRequestsPerMinute: { min: 10, max: 240, group: "api", label: "Lượt tìm kiếm mỗi phút theo IP", unit: "lượt", hint: "Giới hạn của API tìm kiếm công khai." },
  chatRequestsPerMinute: { min: 5, max: 120, group: "api", label: "Lượt gọi Kun mỗi phút theo tài khoản hoặc IP", unit: "lượt", hint: "Áp dụng với tin nhắn hoặc phản hồi gửi qua Kun." },
  chatSessionRequestsPerMinute: { min: 2, max: 60, group: "api", label: "Lượt nhắn Kun mỗi phút theo phiên", unit: "lượt", hint: "Áp dụng sau khi cuộc trò chuyện đã có mã phiên." },
  chatSessionRequestsPerDay: { min: 10, max: 1000, group: "api", label: "Lượt nhắn Kun trong 24 giờ theo phiên", unit: "lượt", hint: "Áp dụng đồng thời với giới hạn mỗi phút." },
  bookingRequestsPerActorFallback: { min: 1, max: 100, group: "api", label: "Lượt tạo lịch theo tài khoản hoặc IP khi Redis lỗi", unit: "lượt", hint: "Giới hạn dự phòng, tối đa bằng ngưỡng thông thường." },
  bookingRequestsPerEmailFallback: { min: 1, max: 50, group: "api", label: "Lượt tạo lịch theo email khi Redis lỗi", unit: "lượt", hint: "Giới hạn dự phòng, tối đa bằng ngưỡng thông thường." },
  chatRequestsFallback: { min: 1, max: 120, group: "api", label: "Lượt gọi Kun mỗi phút khi Redis lỗi", unit: "lượt", hint: "Giới hạn dự phòng theo tài khoản hoặc IP." },
  chatSessionMinuteFallback: { min: 1, max: 60, group: "api", label: "Lượt nhắn Kun mỗi phút theo phiên khi Redis lỗi", unit: "lượt", hint: "Giới hạn dự phòng theo phiên." },
  chatSessionDayFallback: { min: 1, max: 1000, group: "api", label: "Lượt nhắn Kun trong 24 giờ theo phiên khi Redis lỗi", unit: "lượt", hint: "Giới hạn dự phòng theo phiên." },
  homeCacheSeconds: { min: 10, max: 3600, group: "cache", label: "Làm mới dữ liệu trang chủ", unit: "giây", hint: "Chu kỳ cache dữ liệu danh mục nổi bật và bài viết trên máy chủ web." },
  bookingCacheSeconds: { min: 10, max: 3600, group: "cache", label: "Làm mới danh mục trang đặt lịch", unit: "giây", hint: "Chu kỳ cache danh mục gồm bác sĩ, chuyên khoa và gói khám." },
  slotFreshSeconds: { min: 0, max: 300, group: "cache", label: "Thời gian coi dữ liệu lịch trống còn mới", unit: "giây", hint: "Áp dụng cho truy vấn lịch trống trên web." },
  slotPollSeconds: { min: 15, max: 300, group: "cache", label: "Chu kỳ tải lại lịch trống", unit: "giây", hint: "Áp dụng khi màn hình web đang mở." },
  bookingWindowCacheSeconds: { min: 15, max: 1800, group: "cache", label: "Cache thông tin ngày mở đặt trên web", unit: "giây", hint: "Backend vẫn áp dụng chính sách mới khi nhận yêu cầu đặt lịch." },
} as const;

export type PolicyKey = keyof typeof POLICY_LIMITS;
export type Policy = Record<PolicyKey, number>;

/** Các cặp tham số phụ thuộc nhau: `lower` quy đổi theo `lowerFactor` không được vượt `upper` quy đổi theo `upperFactor`. Trang quản trị nhận nguyên bảng này để báo trước khi lưu. */
export const POLICY_RELATIONS: { lower: PolicyKey; lowerFactor: number; upper: PolicyKey; upperFactor: number; message: string }[] = [
  { lower: "otpResendSeconds", lowerFactor: 1, upper: "otpValidityMinutes", upperFactor: 60, message: "Thời gian chờ gửi lại mã không được dài hơn hiệu lực mã OTP." },
  { lower: "otpResendSeconds", lowerFactor: 1, upper: "bookingHoldMinutes", upperFactor: 60, message: "Thời gian chờ gửi lại mã không được dài hơn thời gian giữ chỗ chờ OTP." },
  { lower: "maxActiveAppointments", lowerFactor: 1, upper: "maxActiveWithDependents", upperFactor: 1, message: "Trần số lịch khi có hồ sơ người thân không được thấp hơn trần số lịch mỗi tài khoản." },
  { lower: "patientWebIdleMinutes", lowerFactor: 1, upper: "patientWebSessionHours", upperFactor: 60, message: "Thời gian tự đăng xuất khi không hoạt động không được dài hơn hạn tối đa của phiên web." },
  { lower: "chatSessionRequestsPerMinute", lowerFactor: 1, upper: "chatSessionRequestsPerDay", upperFactor: 1, message: "Lượt nhắn Kun mỗi phút không được nhiều hơn lượt nhắn trong 24 giờ." },
];

/** Chỉ xét cặp có tham số vừa đổi, để một cặp lệch sẵn không chặn việc sửa tham số khác. */
export const findPolicyConflict = (policy: Policy, changed: string[]) =>
  POLICY_RELATIONS.find(({ lower, lowerFactor, upper, upperFactor }) =>
    (changed.includes(lower) || changed.includes(upper)) && policy[lower] * lowerFactor > policy[upper] * upperFactor);

const tokenSeconds = (value: string) => {
  const units = { ms: 0.001, s: 1, m: 60, h: 3600, d: 86_400, w: 604_800, y: 31_557_600 };
  const duration = value.match(/^(\d+(?:\.\d+)?)\s*(ms|s|m|h|d|w|y)?$/i);
  const unit = duration?.[2]?.toLowerCase() as keyof typeof units | undefined;
  return duration ? Math.max(1, Math.floor(Number(duration[1]) * units[unit ?? "ms"])) : 900;
};

export const getPolicyDefaults = (env: NodeJS.ProcessEnv = process.env): Policy => {
  const runtime = getRuntimeConfig(env);
  return {
    bookingHoldMinutes: getBookingHoldMinutes(env),
    reminderLeadMinutes: getAppointmentReminderLeadMinutes(env),
    patientCancelCutoffHours: 2,
    noShowGraceMinutes: 0,
    maxActiveAppointments: 5,
    maxActiveWithDependents: 8,
    cancelBurstLimit: 5,
    maxPatientReschedules: 2,
    bookingOpenDays: 14,
    bookingMinLeadMinutes: 0,
    maxOpenHoldsPerEmail: 2,
    cancelWindowHours: 24,
    cancelCooldownMinutes: 60,
    kunCancelConfirmationMinutes: 5,
    otpValidityMinutes: 5,
    otpResendSeconds: 60,
    otpSendWindowMinutes: 15,
    otpSendsPerTarget: 5,
    otpSendsPerTargetAndIp: 5,
    otpSendsPerIp: 20,
    otpVerifyWindowMinutes: 15,
    otpFailsPerTarget: 5,
    otpFailsPerIp: 20,
    otpBlockMinutes: 30,
    otpChallengeAttempts: 5,
    patientWebSessionHours: runtime.patientSession.webSessionHours,
    patientWebIdleMinutes: runtime.patientSession.webIdleMinutes,
    patientMobileSessionDays: runtime.patientSession.mobileSessionDays,
    patientActivityTouchMinutes: runtime.patientSession.activityTouchMinutes,
    patientAccessTokenSeconds: tokenSeconds(runtime.patientSession.accessTokenExpiresIn),
    dashboardAccessTokenSeconds: tokenSeconds(runtime.dashboardAuth.accessTokenExpiresIn),
    dashboardAccessCookieSeconds: runtime.dashboardAuth.accessCookieMaxAgeSeconds,
    dashboardRefreshDays: runtime.dashboardAuth.refreshTokenDays,
    dashboardPasswordWindowHours: 24,
    dashboardPasswordPairAttempts: 3,
    dashboardPasswordIpAttempts: 10,
    dashboardPasswordAccountAttempts: 30,
    dashboardPasswordAccountLockMinutes: 30,
    dashboardPasswordBaseLockMinutes: 5,
    dashboardPasswordMaxLockMinutes: 1440,
    bookingRequestWindowMinutes: 10,
    bookingRequestsPerActor: 30,
    bookingRequestsPerEmail: 10,
    searchRequestsPerMinute: 60,
    chatRequestsPerMinute: 30,
    chatSessionRequestsPerMinute: 12,
    chatSessionRequestsPerDay: 300,
    bookingRequestsPerActorFallback: 15,
    bookingRequestsPerEmailFallback: 6,
    chatRequestsFallback: 10,
    chatSessionMinuteFallback: 6,
    chatSessionDayFallback: 150,
    homeCacheSeconds: 60,
    bookingCacheSeconds: 300,
    slotFreshSeconds: 30,
    slotPollSeconds: 60,
    bookingWindowCacheSeconds: 300,
  };
};
