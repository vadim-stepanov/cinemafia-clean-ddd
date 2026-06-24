import { MembershipSnapshot } from "../../shared/domain/entitlements.policy";
import { MembershipStatus, MembershipTier } from "../../shared/domain/membership";

interface MembershipProps {
  tier: MembershipTier;
  status: MembershipStatus;
  validUntil: Date;
}

// Value object inside the Member aggregate: the paid membership.
// Immutable, with behavior (isActive) — so it earns being a VO. `snapshot` feeds
// the shared EntitlementsPolicy without leaking the VO across contexts.
export class Membership {
  constructor(private readonly props: MembershipProps) {}

  get tier(): MembershipTier {
    return this.props.tier;
  }

  get status(): MembershipStatus {
    return this.props.status;
  }

  get validUntil(): Date {
    return this.props.validUntil;
  }

  isActive(): boolean {
    return this.props.status === "ACTIVE";
  }

  snapshot(): MembershipSnapshot {
    return { tier: this.props.tier, status: this.props.status };
  }
}
