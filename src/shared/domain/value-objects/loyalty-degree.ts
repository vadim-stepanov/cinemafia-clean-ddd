import { ValidationError } from "../errors";

// Value object: the earned loyalty rank. Immutable, self-validating
// (non-negative integer), and monotonic — it carries behavior, so it earns being a
// VO rather than a bare number. Booking confirmation accrues it via `increasedBy`.
export class LoyaltyDegree {
  private constructor(readonly value: number) {}

  static of(value: number): LoyaltyDegree {
    if (!Number.isInteger(value) || value < 0) {
      throw new ValidationError(`Loyalty degree must be a non-negative integer, got ${value}`);
    }
    return new LoyaltyDegree(value);
  }

  increasedBy(amount: number): LoyaltyDegree {
    if (!Number.isInteger(amount) || amount < 0) {
      throw new ValidationError(`Loyalty accrual must be a non-negative integer, got ${amount}`);
    }
    return new LoyaltyDegree(this.value + amount);
  }
}
