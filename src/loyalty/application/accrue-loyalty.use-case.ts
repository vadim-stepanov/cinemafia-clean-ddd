import { MemberLoyalty } from "../../members/application/member-loyalty";

// The loyalty rule: a confirmed booking earns one degree. The
// accrual amount/policy lives here; persistence goes through the members port.
const DEGREES_PER_CONFIRMED_BOOKING = 1;

export class AccrueLoyaltyUseCase {
  constructor(private readonly members: MemberLoyalty) {}

  execute(memberId: string): Promise<void> {
    return this.members.accrue(memberId, DEGREES_PER_CONFIRMED_BOOKING);
  }
}
