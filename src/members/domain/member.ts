import { AggregateRoot } from "../../shared/domain/aggregate-root";
import { Entitlements, EntitlementsPolicy } from "../../shared/domain/entitlements.policy";
import { LoyaltyDegree } from "../../shared/domain/value-objects/loyalty-degree";
import { Membership } from "./membership";

interface MemberProps {
  id: string;
  userId: string;
  displayName: string;
  loyaltyDegree: LoyaltyDegree;
  membership: Membership | null;
}

// Member aggregate root: profile + the two status dimensions (paid membership +
// earned loyalty). Reconstituted from persistence via `restore`; the repository
// maps rows into this at its boundary.
export class Member extends AggregateRoot {
  private constructor(private readonly props: MemberProps) {
    super();
  }

  static restore(props: MemberProps): Member {
    return new Member(props);
  }

  get id(): string {
    return this.props.id;
  }

  get userId(): string {
    return this.props.userId;
  }

  get displayName(): string {
    return this.props.displayName;
  }

  get loyaltyDegree(): LoyaltyDegree {
    return this.props.loyaltyDegree;
  }

  get membership(): Membership | null {
    return this.props.membership;
  }

  // Signature domain logic entry point (tell-don't-ask): the aggregate feeds its
  // own status VOs to the shared policy. The same rule is reused by booking.
  entitlements(policy: EntitlementsPolicy): Entitlements {
    return policy.resolve(this.props.membership?.snapshot() ?? null, this.props.loyaltyDegree.value);
  }
}
