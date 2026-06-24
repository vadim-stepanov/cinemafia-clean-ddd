import { Entitlements, EntitlementsPolicy } from "../../shared/domain/entitlements.policy";
import { NotFoundError } from "../../shared/domain/errors";
import { MembershipStatus, MembershipTier } from "../../shared/domain/membership";
import { MemberRepository } from "../domain/member.repository";

export interface GetMeQuery {
  userId: string;
}

export interface MeMembershipResult {
  tier: MembershipTier;
  status: MembershipStatus;
  validUntil: Date;
}

export interface MeResult {
  userId: string;
  displayName: string;
  loyaltyDegree: number;
  membership: MeMembershipResult | null;
  entitlements: Entitlements;
}

// Use-case interactor — framework-free (no @nestjs/*); built via useFactory in the
// module. It loads the Member aggregate and resolves the signature entitlements
// through the aggregate. The controller maps transport ↔ this query/result, so the
// use-case never sees HTTP types.
export class GetMeUseCase {
  constructor(
    private readonly members: MemberRepository,
    private readonly policy: EntitlementsPolicy,
  ) {}

  async execute({ userId }: GetMeQuery): Promise<MeResult> {
    const member = await this.members.findByUserId(userId);
    if (!member) {
      throw new NotFoundError(`No member profile for user ${userId}`);
    }

    const membership = member.membership;
    return {
      userId: member.userId,
      displayName: member.displayName,
      loyaltyDegree: member.loyaltyDegree.value,
      membership: membership
        ? { tier: membership.tier, status: membership.status, validUntil: membership.validUntil }
        : null,
      entitlements: member.entitlements(this.policy),
    };
  }
}
