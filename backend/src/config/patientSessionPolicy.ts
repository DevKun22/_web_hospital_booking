import { getPolicyDefaults, type Policy } from "./configurationPolicy.js";

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export const buildPatientSessionPolicy = (policy: Policy) => ({
  webAbsoluteMs:
    policy.patientWebSessionHours * HOUR_MS,
  mobileAbsoluteMs:
    policy.patientMobileSessionDays * DAY_MS,
  webIdleMs:
    policy.patientWebIdleMinutes * MINUTE_MS,
  activityTouchMs:
    Math.min(policy.patientActivityTouchMinutes, policy.patientWebIdleMinutes) * MINUTE_MS,
});

export const patientSessionPolicy = buildPatientSessionPolicy(getPolicyDefaults());

export const isPatientWebPlatform = (platform?: string | null) =>
  platform?.trim().toLowerCase() === "web";

const isPatientMobilePlatform = (platform?: string | null) =>
  ["android", "ios", "mobile"].includes(
    platform?.trim().toLowerCase() || "",
  );

export const getPatientAbsoluteExpiry = (
  platform: string | null | undefined,
  startedAt = new Date(),
  policy = patientSessionPolicy,
) =>
  new Date(
    startedAt.getTime() +
      (isPatientMobilePlatform(platform)
        ? policy.mobileAbsoluteMs
        : policy.webAbsoluteMs),
  );

export const getEffectivePatientExpiry = (input: {
  platform?: string | null;
  createdAt: Date;
  storedExpiresAt: Date;
}, policy = patientSessionPolicy) => {
  const policyExpiry = getPatientAbsoluteExpiry(input.platform, input.createdAt, policy);
  return policyExpiry < input.storedExpiresAt
    ? policyExpiry
    : input.storedExpiresAt;
};
