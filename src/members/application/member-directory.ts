import { MembershipSnapshot } from "../../shared/domain/entitlements.policy";
import { MemberName, MemberRepository } from "../domain/member.repository";

// The subset of a member that sibling contexts need (booking resolves entitlements
// for a hold from this; club-notes checks membership status). Other contexts read
// members only through this published port, never the members tables.
export interface MemberForBooking {
  id: string;
  loyaltyDegree: number;
  membership: MembershipSnapshot | null;
}

// Members' published cross-context API. Abstract class = DI token; the service
// below implements it over the Member aggregate.
export abstract class MemberDirectory {
  abstract findForBooking(userId: string): Promise<MemberForBooking | null>;
  abstract getDisplayNames(ids: string[]): Promise<MemberName[]>;
}

// Framework-free service that maps the Member aggregate into the booking-facing
// snapshot. Built via useFactory in the module.
export class MemberDirectoryService extends MemberDirectory {
  constructor(private readonly members: MemberRepository) {
    super();
  }

  async findForBooking(userId: string): Promise<MemberForBooking | null> {
    const member = await this.members.findByUserId(userId);
    if (!member) {
      return null;
    }
    return {
      id: member.id,
      loyaltyDegree: member.loyaltyDegree.value,
      membership: member.membership ? member.membership.snapshot() : null,
    };
  }

  getDisplayNames(ids: string[]): Promise<MemberName[]> {
    return this.members.findDisplayNamesByIds(ids);
  }
}
