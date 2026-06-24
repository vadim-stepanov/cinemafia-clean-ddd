import { LoyaltyDegree } from "../../../shared/domain/value-objects/loyalty-degree";
import { Member } from "../../domain/member";
import { Membership } from "../../domain/membership";
import { Prisma } from "../../../generated/prisma/client";

// Persistence mapper: the one place a Member aggregate is reconstituted from its
// rows. Invariants (e.g. non-negative loyalty) are re-asserted by the VOs here.
export const memberSelect = {
  id: true,
  userId: true,
  displayName: true,
  loyaltyDegree: true,
  membership: { select: { tier: true, status: true, validUntil: true } },
} satisfies Prisma.MemberSelect;

type MemberRow = Prisma.MemberGetPayload<{ select: typeof memberSelect }>;

export function toMember(row: MemberRow): Member {
  return Member.restore({
    id: row.id,
    userId: row.userId,
    displayName: row.displayName,
    loyaltyDegree: LoyaltyDegree.of(row.loyaltyDegree),
    membership: row.membership
      ? new Membership({
          tier: row.membership.tier,
          status: row.membership.status,
          validUntil: row.membership.validUntil,
        })
      : null,
  });
}
