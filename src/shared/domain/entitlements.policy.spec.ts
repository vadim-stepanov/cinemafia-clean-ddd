import { describe, expect, it } from "vitest";
import { EntitlementsPolicy } from "./entitlements.policy";

// The Clean+DDD superpower: the signature domain policy is tested as plain TS —
// no Nest, no Postgres, no adapters.
describe("EntitlementsPolicy", () => {
  const policy = new EntitlementsPolicy();

  describe("resolve", () => {
    it("PRO active, degree 0 → base quota, full discount, early access", () => {
      expect(policy.resolve({ tier: "PRO", status: "ACTIVE" }, 0)).toEqual({
        effectiveGuestQuota: 4,
        discountPercent: 10,
        canEarlyAccess: true,
      });
    });

    it("adds loyalty bonus on top of the tier base (+1 per 3 degrees)", () => {
      // PRO base 4 + min(floor(6/3), 3) = 4 + 2 = 6
      expect(policy.resolve({ tier: "PRO", status: "ACTIVE" }, 6).effectiveGuestQuota).toBe(6);
    });

    it("caps the loyalty bonus", () => {
      // bonus = min(floor(100/3), 3) = 3
      expect(policy.resolve({ tier: "BASIC", status: "ACTIVE" }, 100).effectiveGuestQuota).toBe(4);
    });

    it("BASIC active grants no discount and no early access", () => {
      expect(policy.resolve({ tier: "BASIC", status: "ACTIVE" }, 0)).toEqual({
        effectiveGuestQuota: 1,
        discountPercent: 0,
        canEarlyAccess: false,
      });
    });

    it("absent membership → only loyalty-earned slots, no discount/early access", () => {
      expect(policy.resolve(null, 9)).toEqual({
        effectiveGuestQuota: 3,
        discountPercent: 0,
        canEarlyAccess: false,
      });
    });

    it("EXPIRED membership is treated as no base", () => {
      expect(policy.resolve({ tier: "PRO", status: "EXPIRED" }, 3)).toEqual({
        effectiveGuestQuota: 1,
        discountPercent: 0,
        canEarlyAccess: false,
      });
    });
  });

  describe("canAccessSession", () => {
    const now = new Date("2026-06-14T12:00:00.000Z");

    it("denies when degree is below the session minimum", () => {
      expect(
        policy.canAccessSession(1, true, { minLoyaltyDegree: 5, earlyAccessUntil: null }, now),
      ).toBe(false);
    });

    it("denies a non-early member inside the early-access window", () => {
      const future = new Date("2026-06-15T12:00:00.000Z");
      expect(
        policy.canAccessSession(10, false, { minLoyaltyDegree: 0, earlyAccessUntil: future }, now),
      ).toBe(false);
    });

    it("allows an early member inside the early-access window", () => {
      const future = new Date("2026-06-15T12:00:00.000Z");
      expect(
        policy.canAccessSession(10, true, { minLoyaltyDegree: 0, earlyAccessUntil: future }, now),
      ).toBe(true);
    });

    it("allows anyone once the early-access window has passed", () => {
      const past = new Date("2026-06-13T12:00:00.000Z");
      expect(
        policy.canAccessSession(0, false, { minLoyaltyDegree: 0, earlyAccessUntil: past }, now),
      ).toBe(true);
    });
  });
});
