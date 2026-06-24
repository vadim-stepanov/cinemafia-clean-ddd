import { describe, expect, it } from "vitest";
import { ValidationError } from "../errors";
import { Money } from "./money";

describe("Money", () => {
  it("rejects negative or non-integer cents", () => {
    expect(() => Money.ofCents(-1)).toThrow(ValidationError);
    expect(() => Money.ofCents(10.5)).toThrow(ValidationError);
  });

  it("adds amounts", () => {
    expect(Money.ofCents(1200).plus(Money.ofCents(800)).cents).toBe(2000);
    expect(Money.ZERO.plus(Money.ofCents(500)).cents).toBe(500);
  });

  it("applies a whole-percent discount, rounding the discount down", () => {
    expect(Money.ofCents(1000).minusPercent(10).cents).toBe(900);
    // 999 * 10% = 99.9 → floor 99 discount → 900
    expect(Money.ofCents(999).minusPercent(10).cents).toBe(900);
    expect(Money.ofCents(1200).minusPercent(0).cents).toBe(1200);
  });

  it("rejects an out-of-range discount percent", () => {
    expect(() => Money.ofCents(1000).minusPercent(-5)).toThrow(ValidationError);
    expect(() => Money.ofCents(1000).minusPercent(101)).toThrow(ValidationError);
  });
});
