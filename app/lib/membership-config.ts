export const MEMBERSHIP_DURATIONS = {
  trial: 7,
  monthly: 30,
  quarterly: 90,
  annual: 365,
} as const;

export type MembershipDurationKey = keyof typeof MEMBERSHIP_DURATIONS;
export const MEMBERSHIP_FEATURES_ENABLED = false;
