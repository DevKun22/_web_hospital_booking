export const defaultPublicPresentationPolicy = {
  homeCacheSeconds: 60,
  bookingCacheSeconds: 300,
  slotFreshSeconds: 30,
  slotPollSeconds: 60,
  bookingWindowCacheSeconds: 300,
};

export type PublicPresentationPolicy = typeof defaultPublicPresentationPolicy;
