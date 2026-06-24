import { describe, expect, it } from "vitest";
import { ConflictError, ValidationError } from "../../shared/domain/errors";
import { BookingConfirmed } from "./events";
import { Booking, HoldInput } from "./booking";

const prices = { standardCents: 1000, reclinerCents: 1800, premiumCents: 3000, cabinCents: 9000 };
const now = new Date("2026-07-01T12:00:00.000Z");

function heldSeats(overrides: Partial<HoldInput> = {}): Booking {
  return Booking.hold({
    id: "b-1",
    memberId: "m-1",
    sessionId: "s-1",
    selection: {
      kind: "seats",
      seats: [
        { seatId: "seat-1", tier: "PREMIUM" },
        { seatId: "seat-2", tier: "STANDARD" },
      ],
    },
    guestCount: 0,
    effectiveGuestQuota: 2,
    discountPercent: 0,
    prices,
    now,
    holdTtlSeconds: 600,
    ...overrides,
  });
}

describe("Booking aggregate", () => {
  describe("hold", () => {
    it("creates a HELD booking and computes the total from seat tiers", () => {
      const booking = heldSeats();
      expect(booking.status).toBe("HELD");
      // PREMIUM 3000 + STANDARD 1000 = 4000
      expect(booking.total.cents).toBe(4000);
      expect(booking.seatIds).toEqual(["seat-1", "seat-2"]);
      expect(booking.expiresAt).toEqual(new Date("2026-07-01T12:10:00.000Z"));
      expect(booking.payment).toBeNull();
    });

    it("applies the member discount to the total", () => {
      const booking = heldSeats({ discountPercent: 10 });
      expect(booking.total.cents).toBe(3600); // 4000 - 10%
    });

    it("prices a whole cabin", () => {
      const booking = heldSeats({ selection: { kind: "cabin", cabinId: "cab-1" } });
      expect(booking.cabinId).toBe("cab-1");
      expect(booking.seatIds).toEqual([]);
      expect(booking.total.cents).toBe(9000);
    });

    it("rejects a guest count over the quota (aggregate invariant)", () => {
      expect(() => heldSeats({ guestCount: 3, effectiveGuestQuota: 2 })).toThrow(ValidationError);
    });
  });

  describe("confirm", () => {
    it("transitions HELD → CONFIRMED and records BookingConfirmed", () => {
      const booking = heldSeats();
      booking.confirm(now, { amountCents: 4000, providerRef: "pay_1" });

      expect(booking.status).toBe("CONFIRMED");
      expect(booking.confirmedAt).toEqual(now);
      expect(booking.payment).toEqual({ status: "SUCCEEDED", amountCents: 4000 });

      const events = booking.pullDomainEvents();
      expect(events).toHaveLength(1);
      expect(events[0]).toBeInstanceOf(BookingConfirmed);
      expect(booking.pullDomainEvents()).toHaveLength(0); // drained
    });

    it("rejects confirming an expired hold", () => {
      const booking = heldSeats();
      const later = new Date(now.getTime() + 11 * 60 * 1000);
      expect(() => booking.confirm(later, { amountCents: 4000, providerRef: "pay_1" })).toThrow(
        ConflictError,
      );
    });

    it("rejects confirming a non-HELD booking", () => {
      const booking = heldSeats();
      booking.confirm(now, { amountCents: 4000, providerRef: "pay_1" });
      expect(() => booking.confirm(now, { amountCents: 4000, providerRef: "pay_1" })).toThrow(
        ConflictError,
      );
    });
  });

  describe("failPayment / expire", () => {
    it("failPayment moves HELD → EXPIRED with a FAILED payment", () => {
      const booking = heldSeats();
      booking.failPayment({ amountCents: 4000, providerRef: "pay_1" });
      expect(booking.status).toBe("EXPIRED");
      expect(booking.payment).toEqual({ status: "FAILED", amountCents: 4000 });
    });

    it("expire moves HELD → EXPIRED", () => {
      const booking = heldSeats();
      booking.expire();
      expect(booking.status).toBe("EXPIRED");
    });
  });

  describe("cancel", () => {
    const startsAt = new Date("2026-07-03T12:00:00.000Z"); // 48h after `now`

    function confirmed(): Booking {
      const booking = heldSeats();
      booking.confirm(now, { amountCents: 4000, providerRef: "pay_1" });
      booking.pullDomainEvents();
      return booking;
    }

    it("full refund outside the window; status → CANCELLED, payment REFUNDED", () => {
      const booking = confirmed();
      const refund = booking.cancel(now, startsAt, { refundWindowHours: 24, partialRefundPercent: 50 });
      expect(refund.cents).toBe(4000); // 48h before ≥ 24h window
      expect(booking.status).toBe("CANCELLED");
      expect(booking.payment).toEqual({ status: "REFUNDED", amountCents: 4000 });
    });

    it("partial refund inside the window", () => {
      const booking = confirmed();
      const insideWindow = new Date("2026-07-03T00:00:00.000Z"); // 12h before start
      const refund = booking.cancel(insideWindow, startsAt, {
        refundWindowHours: 24,
        partialRefundPercent: 50,
      });
      expect(refund.cents).toBe(2000); // 50%
    });

    it("forbids cancelling after the session has started", () => {
      const booking = confirmed();
      const afterStart = new Date("2026-07-03T13:00:00.000Z");
      expect(() =>
        booking.cancel(afterStart, startsAt, { refundWindowHours: 24, partialRefundPercent: 50 }),
      ).toThrow(ConflictError);
    });

    it("forbids cancelling a HELD (not confirmed) booking", () => {
      const booking = heldSeats();
      expect(() =>
        booking.cancel(now, startsAt, { refundWindowHours: 24, partialRefundPercent: 50 }),
      ).toThrow(ConflictError);
    });
  });
});
