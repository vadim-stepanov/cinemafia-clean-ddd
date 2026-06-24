// The two status dimensions as plain string unions — the domain
// never imports Prisma's generated enums; persistence adapters map at their
// boundary. Lives in shared/domain because the signature entitlement policy (its
// primary consumer) is cross-context (members + booking).

export type MembershipTier = "BASIC" | "PLUS" | "PRO";
export type MembershipStatus = "ACTIVE" | "EXPIRED";

export const MEMBERSHIP_TIERS: readonly MembershipTier[] = ["BASIC", "PLUS", "PRO"];
export const MEMBERSHIP_STATUSES: readonly MembershipStatus[] = ["ACTIVE", "EXPIRED"];
