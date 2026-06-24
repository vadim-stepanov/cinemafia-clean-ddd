import { MemberRepository } from "../domain/member.repository";

// Members' published write port for loyalty accrual. The loyalty context owns the
// "+1 per confirmed booking" rule and reaches the member's stat through this port,
// never the members tables.
export abstract class MemberLoyalty {
  abstract accrue(memberId: string, degrees: number): Promise<void>;
}

export class MemberLoyaltyService extends MemberLoyalty {
  constructor(private readonly members: MemberRepository) {
    super();
  }

  accrue(memberId: string, degrees: number): Promise<void> {
    return this.members.incrementLoyaltyDegree(memberId, degrees);
  }
}
