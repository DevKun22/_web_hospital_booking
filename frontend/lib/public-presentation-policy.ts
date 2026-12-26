export const defaultPublicPresentationPolicy = {
  homeCacheSeconds: 60,
  bookingCacheSeconds: 300,
  slotFreshSeconds: 30,
  slotPollSeconds: 60,
  bookingWindowCacheSeconds: 300,
  /** Số mục mỗi lần hiện của danh sách, quản trị đặt ở Bố cục trang chủ. */
  listPageSize: 8,
};

export type PublicPresentationPolicy = typeof defaultPublicPresentationPolicy;
