import { ValidationError } from "../errors";

// Value object: an amount in integer cents (money is cents, never a float).
// Immutable and self-validating, with the arithmetic the booking total and refund
// need — so it earns being a VO rather than a bare number.
export class Money {
  static readonly ZERO = new Money(0);

  private constructor(readonly cents: number) {}

  static ofCents(cents: number): Money {
    if (!Number.isInteger(cents) || cents < 0) {
      throw new ValidationError(`Money must be a non-negative integer of cents, got ${cents}`);
    }
    return new Money(cents);
  }

  plus(other: Money): Money {
    return new Money(this.cents + other.cents);
  }

  // Apply a whole-percent discount, rounding the discount down (cents stay integer).
  minusPercent(percent: number): Money {
    if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
      throw new ValidationError(`Discount percent must be an integer 0..100, got ${percent}`);
    }
    return new Money(this.cents - Math.floor((this.cents * percent) / 100));
  }
}
