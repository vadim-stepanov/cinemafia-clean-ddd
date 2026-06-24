import { Member } from "./member";

// Repository interface — a domain abstraction over the Member aggregate collection
// (Evans: the repository belongs to the domain and deals in aggregates, not rows).
// Declared as an abstract class so it doubles as the DI token; the Prisma adapter in
// infrastructure implements it and maps rows ↔ aggregate. More methods land with
// their use-cases (loyalty accrual, club-note author lookup).
export interface MemberName {
  id: string;
  displayName: string;
}

export abstract class MemberRepository {
  abstract findByUserId(userId: string): Promise<Member | null>;

  // Loyalty is an accumulating stat, not a heavy aggregate — an
  // atomic increment (no read-modify-write) keeps concurrent confirmations from
  // losing accruals.
  abstract incrementLoyaltyDegree(memberId: string, by: number): Promise<void>;

  // Display names for a set of members (club-note author rendering).
  abstract findDisplayNamesByIds(ids: string[]): Promise<MemberName[]>;
}
