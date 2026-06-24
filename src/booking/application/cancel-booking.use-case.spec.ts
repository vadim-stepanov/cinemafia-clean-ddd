import { describe, expect, it } from "vitest";
import { CatalogReads, SessionListFilter } from "../../catalog/application/catalog-reads";
import {
  CabinInfo,
  SeatInfo,
  SessionDetail,
  SessionForBooking,
  SessionSummary,
} from "../../catalog/domain/session";
import { MemberDirectory, MemberForBooking } from "../../members/application/member-directory";
import { Clock } from "../../shared/domain/clock";
import { Booking } from "../domain/booking";
import { BookingRepository } from "../domain/booking.repository";
import { CancelBookingUseCase } from "./cancel-booking.use-case";
import { PaymentGateway, PaymentResult, RefundResult } from "./payment-gateway";

const now = new Date("2026-07-01T12:00:00.000Z");
const startsAt = new Date("2026-07-10T20:00:00.000Z"); // far beyond the refund window

function confirmedBooking(): Booking {
  const booking = Booking.hold({
    id: "b-1",
    memberId: "m-1",
    sessionId: "s-1",
    selection: { kind: "seats", seats: [{ seatId: "seat-1", tier: "PREMIUM" }] },
    guestCount: 0,
    effectiveGuestQuota: 4,
    discountPercent: 0,
    prices: { standardCents: 1000, reclinerCents: 1800, premiumCents: 3000, cabinCents: 9000 },
    now,
    holdTtlSeconds: 600,
  });
  booking.confirm(now, { amountCents: 3000, providerRef: "pay_b-1" });
  booking.pullDomainEvents();
  return booking;
}

class InMemoryBookings extends BookingRepository {
  constructor(public booking: Booking) {
    super();
  }
  add(b: Booking): Promise<void> {
    this.booking = b;
    return Promise.resolve();
  }
  byId(id: string): Promise<Booking | null> {
    return Promise.resolve(this.booking.id === id ? this.booking : null);
  }
  listByMember(): Promise<Booking[]> {
    return Promise.resolve([this.booking]);
  }
  activeTakenSeatIds(): Promise<string[]> {
    return Promise.resolve([]);
  }
  hasConfirmedBooking(): Promise<boolean> {
    return Promise.resolve(false);
  }
  save(b: Booking): Promise<void> {
    this.booking = b;
    return Promise.resolve();
  }
  sweepExpiredHolds(): Promise<number> {
    return Promise.resolve(0);
  }
}

class RecordingPayment extends PaymentGateway {
  refunds: { id: string; cents: number }[] = [];
  charge(bookingId: string): Promise<PaymentResult> {
    return Promise.resolve({ outcome: "SUCCEEDED", providerRef: `pay_${bookingId}` });
  }
  refund(bookingId: string, amountCents: number): Promise<RefundResult> {
    this.refunds.push({ id: bookingId, cents: amountCents });
    return Promise.resolve({ providerRef: `rfnd_${bookingId}` });
  }
}

class FakeCatalog extends CatalogReads {
  listSessions(_f: SessionListFilter): Promise<SessionSummary[]> {
    return Promise.resolve([]);
  }
  getSessionDetail(_id: string): Promise<SessionDetail> {
    throw new Error("unused");
  }
  getSessionForBooking(_id: string): Promise<SessionForBooking | null> {
    return Promise.resolve({
      id: "s-1",
      startsAt,
      hallId: "h-1",
      minLoyaltyDegree: 0,
      earlyAccessUntil: null,
      basePriceStandardCents: 1000,
      basePriceReclinerCents: 1800,
      basePricePremiumCents: 3000,
      cabinPriceCents: 9000,
    });
  }
  getSeatsByIds(ids: string[]): Promise<SeatInfo[]> {
    return Promise.resolve(
      ids.map((id) => ({ id, hallId: "h-1", rowLabel: "A", number: 1, tier: "PREMIUM" })),
    );
  }
  getCabinById(_id: string): Promise<CabinInfo | null> {
    return Promise.resolve(null);
  }
  sessionExists(_id: string): Promise<boolean> {
    return Promise.resolve(true);
  }
}

const member: MemberForBooking = { id: "m-1", loyaltyDegree: 0, membership: null };
const members: MemberDirectory = {
  findForBooking: () => Promise.resolve(member),
  getDisplayNames: () => Promise.resolve([]),
};
const clock: Clock = { now: () => now };
const config = { holdTtlSeconds: 600, refundWindowHours: 24, partialRefundPercent: 50 };
const ref = { userId: "u-1", bookingId: "b-1" };

describe("CancelBookingUseCase", () => {
  it("cancels a confirmed booking, refunds the full amount outside the window", async () => {
    const repo = new InMemoryBookings(confirmedBooking());
    const payment = new RecordingPayment();
    const result = await new CancelBookingUseCase(repo, payment, members, new FakeCatalog(), clock, config).execute(ref);

    expect(result.status).toBe("CANCELLED");
    expect(result.payment).toEqual({ status: "REFUNDED", amountCents: 3000 });
    expect(payment.refunds).toEqual([{ id: "b-1", cents: 3000 }]);
  });

  it("is idempotent: a second cancel does not refund again", async () => {
    const booking = confirmedBooking();
    booking.cancel(now, startsAt, { refundWindowHours: 24, partialRefundPercent: 50 });
    const repo = new InMemoryBookings(booking);
    const payment = new RecordingPayment();

    const result = await new CancelBookingUseCase(repo, payment, members, new FakeCatalog(), clock, config).execute(ref);
    expect(result.status).toBe("CANCELLED");
    expect(payment.refunds).toHaveLength(0);
  });
});
