export type InviteStatus = "available" | "redeeming" | "redeemed" | "expired" | "revoked";
export type TesterStatus = "active" | "suspended" | "expired" | "revoked";
export type AdminRole = "OWNER" | "MANAGER";
export type FeedbackStatus = "pending" | "in_progress" | "fixed" | "wont_fix";

const displayNamePattern = /^[\p{L}\p{N}\p{M}\p{Zs}.'-]{1,60}$/u;
const inviteCodePattern = /^[A-Z0-9]{4,8}(?:-[A-Z0-9]{4,8}){2,5}$/u;

export function normalizeDisplayName(value: unknown) {
  const normalized = typeof value === "string" ? value.normalize("NFC").trim().replace(/\s+/gu, " ") : "";
  return displayNamePattern.test(normalized) ? normalized : null;
}

export function normalizeInviteCode(value: unknown) {
  const normalized = typeof value === "string" ? value.trim().toUpperCase().replace(/\s+/gu, "") : "";
  return inviteCodePattern.test(normalized) ? normalized : null;
}

export function roleAtLeast(actual: AdminRole, required: AdminRole) {
  const rank: Record<AdminRole, number> = { MANAGER: 1, OWNER: 2 };
  return rank[actual] >= rank[required];
}

export function isTesterStatus(value: unknown): value is TesterStatus {
  return value === "active" || value === "suspended" || value === "expired" || value === "revoked";
}

export function isAdminRole(value: unknown): value is AdminRole {
  return value === "OWNER" || value === "MANAGER";
}
