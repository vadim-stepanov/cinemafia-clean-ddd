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
import { EntitlementsPolicy } from "../../shared/domain/entitlements.policy";
import { ForbiddenError, ValidationError } from "../../shared/domain/errors";
import { IdGenerator } from "../../shared/domain/id-generator";
import { Booking } from "../domain/booking";
import { BookingRepository } from "../domain/booking.repository";
import { HoldBookingUseCase } from "./hold-booking.use-case";

const sessionForBooking: SessionForBooking = {
  id: "s-1",
  startsAt: new Date("2026-08-01T20:00:00.000Z"),
  hallId: "h-1",
  minLoyaltyDegree: 0,
  earlyAccessUntil: null,
  basePriceStandardCents: 1000,
  basePriceReclinerCents: 1800,
  basePricePremiumCents: 3000,
  cabinPriceCents: 9000,
};

const seats: SeatInfo[] = [
  { id: "seat-1", hallId: "h-1", rowLabel: "A", number: 1, tier: "PREMIUM" },
  { id: "seat-2", hallId: "h-1", rowLabel: "A", number: 2, tier: "STANDARD" },
];

class FakeCatalog extends CatalogReads {
  listSessions(_f: SessionListFilter): Promise<SessionSummary[]> {
    return Promise.resolve([]);
  }
  getSessionDetail(_id: string): Promise<SessionDetail> {
    throw new Error("unused");
  }
  getSessionForBooking(id: string): Promise<SessionForBooking | null> {
    return Promise.resolve(id === sessionForBooking.id ? sessionForBooking : null);
  }
  getSeatsByIds(ids: string[]): Promise<SeatInfo[]> {
    return Promise.resolve(seats.filter((s) => ids.includes(s.id)));
  }
  getCabinById(id: string): Promise<CabinInfo | null> {
    return Promise.resolve(
      id === "cab-1" ? { id: "cab-1", hallId: "h-1", name: "Family Cabin" } : null,
    );
  }
  sessionExists(_id: string): Promise<boolean> {
    return Promise.resolve(true);
  }
}

class FakeMembers extends MemberDirectory {
  constructor(private readonly member: MemberForBooking | null) {
    super();
  }
  findForBooking(_userId: string): Promise<MemberForBooking | null> {
    return Promise.resolve(this.member);
  }
  getDisplayNames(_ids: string[]): Promise<{ id: string; displayName: string }[]> {
    return Promise.resolve([]);
  }
}

class InMemoryBookings extends BookingRepository {
  readonly saved: Booking[] = [];
  add(booking: Booking): Promise<void> {
    this.saved.push(booking);
    return Promise.resolve();
  }
  byId(id: string): Promise<Booking | null> {
    return Promise.resolve(this.saved.find((b) => b.id === id) ?? null);
  }
  listByMember(memberId: string): Promise<Booking[]> {
    return Promise.resolve(this.saved.filter((b) => b.memberId === memberId));
  }
  activeTakenSeatIds(_sessionId: string): Promise<string[]> {
    return Promise.resolve([]);
  }
  hasConfirmedBooking(_memberId: string, _sessionId: string): Promise<boolean> {
    return Promise.resolve(false);
  }
  save(_booking: Booking): Promise<void> {
    return Promise.resolve();
  }
  sweepExpiredHolds(_now: Date): Promise<number> {
    return Promise.resolve(0);
  }
}

const fixedClock: Clock = { now: () => new Date("2026-07-01T12:00:00.000Z") };
const seqIds: IdGenerator = (() => {
  let n = 0;
  return { next: () => `b-${++n}` };
})();
const policy = new EntitlementsPolicy();
const config = { holdTtlSeconds: 600, refundWindowHours: 24, partialRefundPercent: 50 };

const proMember: MemberForBooking = {
  id: "m-1",
  loyaltyDegree: 6,
  membership: { tier: "PRO", status: "ACTIVE" },
};

function useCase(repo: BookingRepository, member: MemberForBooking | null): HoldBookingUseCase {
  return new HoldBookingUseCase(
    repo,
    new FakeMembers(member),
    new FakeCatalog(),
    policy,
    fixedClock,
    seqIds,
    config,
  );
}

describe("HoldBookingUseCase", () => {
  it("holds seats: PRO discount applied, persisted, result composed", async () => {
    const repo = new InMemoryBookings();
    const result = await useCase(repo, proMember).execute({
      userId: "u-boss",
      sessionId: "s-1",
      seatIds: ["seat-1", "seat-2"],
    });

    expect(result.status).toBe("HELD");
    // (3000 + 1000) - 10% PRO discount = 3600
    expect(result.totalPriceCents).toBe(3600);
    expect(result.seats.map((s) => s.seatId)).toEqual(["seat-1", "seat-2"]);
    expect(repo.saved).toHaveLength(1);
  });

  it("rejects providing both seats and a cabin (400)", async () => {
    await expect(
      useCase(new InMemoryBookings(), proMember).execute({
        userId: "u-boss",
        sessionId: "s-1",
        seatIds: ["seat-1"],
        cabinId: "cab-1",
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("rejects a guest count over the quota (400, aggregate invariant)", async () => {
    // BASIC: base quota 1, no loyalty bonus at degree 0 → quota 1
    const basic: MemberForBooking = { id: "m-2", loyaltyDegree: 0, membership: { tier: "BASIC", status: "ACTIVE" } };
    await expect(
      useCase(new InMemoryBookings(), basic).execute({
        userId: "u-basic",
        sessionId: "s-1",
        seatIds: ["seat-1"],
        guestCount: 2,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("forbids a gated session below the loyalty minimum (403)", async () => {
    const gatedCatalog = new FakeCatalog();
    gatedCatalog.getSessionForBooking = () =>
      Promise.resolve({ ...sessionForBooking, minLoyaltyDegree: 5 });
    const lowMember: MemberForBooking = { id: "m-3", loyaltyDegree: 1, membership: { tier: "PRO", status: "ACTIVE" } };
    const uc = new HoldBookingUseCase(
      new InMemoryBookings(),
      new FakeMembers(lowMember),
      gatedCatalog,
      policy,
      fixedClock,
      seqIds,
      config,
    );
    await expect(
      uc.execute({ userId: "u", sessionId: "s-1", seatIds: ["seat-1"] }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("rejects a seat from another hall (400)", async () => {
    await expect(
      useCase(new InMemoryBookings(), proMember).execute({
        userId: "u-boss",
        sessionId: "s-1",
        seatIds: ["seat-1", "unknown-seat"],
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
