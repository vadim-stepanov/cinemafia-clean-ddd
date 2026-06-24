import { describe, expect, it } from "vitest";
import { EntitlementsPolicy } from "../../shared/domain/entitlements.policy";
import { NotFoundError } from "../../shared/domain/errors";
import { LoyaltyDegree } from "../../shared/domain/value-objects/loyalty-degree";
import { Member } from "../domain/member";
import { MemberRepository } from "../domain/member.repository";
import { Membership } from "../domain/membership";
import { GetMeUseCase } from "./get-me.use-case";

// In-memory repository — the use-case is exercised with no Nest and no Postgres.
class InMemoryMemberRepository extends MemberRepository {
  constructor(private readonly members: Member[]) {
    super();
  }
  findByUserId(userId: string): Promise<Member | null> {
    return Promise.resolve(this.members.find((m) => m.userId === userId) ?? null);
  }
  incrementLoyaltyDegree(_memberId: string, _by: number): Promise<void> {
    return Promise.resolve();
  }
  findDisplayNamesByIds(_ids: string[]): Promise<{ id: string; displayName: string }[]> {
    return Promise.resolve([]);
  }
}

describe("GetMeUseCase", () => {
  const policy = new EntitlementsPolicy();

  const proMember = Member.restore({
    id: "m-1",
    userId: "u-boss",
    displayName: "Don Corleone",
    loyaltyDegree: LoyaltyDegree.of(6),
    membership: new Membership({
      tier: "PRO",
      status: "ACTIVE",
      validUntil: new Date("2999-01-01T00:00:00.000Z"),
    }),
  });

  it("returns profile + entitlements resolved through the aggregate", async () => {
    const useCase = new GetMeUseCase(new InMemoryMemberRepository([proMember]), policy);

    const result = await useCase.execute({ userId: "u-boss" });

    expect(result).toEqual({
      userId: "u-boss",
      displayName: "Don Corleone",
      loyaltyDegree: 6,
      membership: {
        tier: "PRO",
        status: "ACTIVE",
        validUntil: new Date("2999-01-01T00:00:00.000Z"),
      },
      // PRO base 4 + loyalty bonus min(floor(6/3), 3) = 2 → 6
      entitlements: { effectiveGuestQuota: 6, discountPercent: 10, canEarlyAccess: true },
    });
  });

  it("throws NotFoundError when the user has no member profile", async () => {
    const useCase = new GetMeUseCase(new InMemoryMemberRepository([]), policy);
    await expect(useCase.execute({ userId: "nobody" })).rejects.toBeInstanceOf(NotFoundError);
  });
});
