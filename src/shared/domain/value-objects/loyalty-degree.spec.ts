import { describe, expect, it } from "vitest";
import { ValidationError } from "../errors";
import { LoyaltyDegree } from "./loyalty-degree";

describe("LoyaltyDegree", () => {
  it("accepts a non-negative integer", () => {
    expect(LoyaltyDegree.of(0).value).toBe(0);
    expect(LoyaltyDegree.of(7).value).toBe(7);
  });

  it("rejects negative or non-integer values", () => {
    expect(() => LoyaltyDegree.of(-1)).toThrow(ValidationError);
    expect(() => LoyaltyDegree.of(1.5)).toThrow(ValidationError);
  });

  it("increasedBy returns a new, larger degree (immutable)", () => {
    const base = LoyaltyDegree.of(2);
    const next = base.increasedBy(1);
    expect(next.value).toBe(3);
    expect(base.value).toBe(2);
  });

  it("rejects a negative accrual", () => {
    expect(() => LoyaltyDegree.of(2).increasedBy(-1)).toThrow(ValidationError);
  });
});
