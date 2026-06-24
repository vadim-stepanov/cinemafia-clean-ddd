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
import { DomainEvent, DomainEventDispatcher } from "../../shared/domain/domain-event";
import { ConflictError, PaymentRequiredError } from "../../shared/domain/errors";
import { Booking } from "../domain/booking";
import { BOOKING_CONFIRMED } from "../domain/events";
import { BookingRepository } from "../domain/booking.repository";
import { ConfirmBookingUseCase } from "./confirm-booking.use-case";
import { PaymentGateway, PaymentResult, RefundResult } from "./payment-gateway";

const now = new Date("2026-07-01T12:00:00.000Z");

function heldBooking(): Booking {
  return Booking.hold({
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
}

class InMemoryBookings extends BookingRepository {
  constructor(private booking: Booking | null) {
    super();
  }
  add(booking: Booking): Promise<void> {
    this.booking = booking;
    return Promise.resolve();
  }
  byId(id: string): Promise<Booking | null> {
    return Promise.resolve(this.booking && this.booking.id === id ? this.booking : null);
  }
  listByMember(_memberId: string): Promise<Booking[]> {
    return Promise.resolve(this.booking ? [this.booking] : []);
  }
  activeTakenSeatIds(_sessionId: string): Promise<string[]> {
    return Promise.resolve([]);
  }
  hasConfirmedBooking(_memberId: string, _sessionId: string): Promise<boolean> {
    return Promise.resolve(false);
  }
  save(booking: Booking): Promise<void> {
    this.booking = booking;
    return Promise.resolve();
  }
  sweepExpiredHolds(_now: Date): Promise<number> {
    return Promise.resolve(0);
  }
}

class FakePayment extends PaymentGateway {
  constructor(private readonly outcome: "SUCCEEDED" | "FAILED") {
    super();
  }
  charge(bookingId: string, _amountCents: number): Promise<PaymentResult> {
    return Promise.resolve({ outcome: this.outcome, providerRef: `pay_${bookingId}` });
  }
  refund(bookingId: string, _amountCents: number): Promise<RefundResult> {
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
    return Promise.resolve(null);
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

class CapturingDispatcher extends DomainEventDispatcher {
  readonly events: DomainEvent[] = [];
  dispatch(events: readonly DomainEvent[]): void {
    this.events.push(...events);
  }
}

const ref = { userId: "u-1", bookingId: "b-1" };

describe("ConfirmBookingUseCase", () => {
  it("confirms a held booking, persists CONFIRMED and dispatches BookingConfirmed after commit", async () => {
    const repo = new InMemoryBookings(heldBooking());
    const dispatcher = new CapturingDispatcher();
    const uc = new ConfirmBookingUseCase(
      repo,
      new FakePayment("SUCCEEDED"),
      members,
      new FakeCatalog(),
      clock,
      dispatcher,
    );

    const result = await uc.execute(ref);

    expect(result.status).toBe("CONFIRMED");
    expect(result.payment).toEqual({ status: "SUCCEEDED", amountCents: 3000 });
    expect(dispatcher.events.map((e) => e.name)).toEqual([BOOKING_CONFIRMED]);
  });

  it("fails the booking and rejects with 402 on a failed charge (no event)", async () => {
    const repo = new InMemoryBookings(heldBooking());
    const dispatcher = new CapturingDispatcher();
    const uc = new ConfirmBookingUseCase(
      repo,
      new FakePayment("FAILED"),
      members,
      new FakeCatalog(),
      clock,
      dispatcher,
    );

    await expect(uc.execute(ref)).rejects.toBeInstanceOf(PaymentRequiredError);
    const after = await repo.byId("b-1");
    expect(after?.status).toBe("EXPIRED");
    expect(dispatcher.events).toHaveLength(0);
  });

  it("is idempotent: confirming an already CONFIRMED booking returns it without a new event", async () => {
    const booking = heldBooking();
    booking.confirm(now, { amountCents: 3000, providerRef: "pay_b-1" });
    booking.pullDomainEvents();
    const repo = new InMemoryBookings(booking);
    const dispatcher = new CapturingDispatcher();
    const uc = new ConfirmBookingUseCase(
      repo,
      new FakePayment("SUCCEEDED"),
      members,
      new FakeCatalog(),
      clock,
      dispatcher,
    );

    const result = await uc.execute(ref);
    expect(result.status).toBe("CONFIRMED");
    expect(dispatcher.events).toHaveLength(0);
  });

  it("rejects an expired hold with 409 and expires it", async () => {
    const repo = new InMemoryBookings(heldBooking());
    const later: Clock = { now: () => new Date(now.getTime() + 11 * 60 * 1000) };
    const uc = new ConfirmBookingUseCase(
      repo,
      new FakePayment("SUCCEEDED"),
      members,
      new FakeCatalog(),
      later,
      new CapturingDispatcher(),
    );

    await expect(uc.execute(ref)).rejects.toBeInstanceOf(ConflictError);
    const after = await repo.byId("b-1");
    expect(after?.status).toBe("EXPIRED");
  });
});
