import { describe, expect, it } from "vitest";
import { CatalogReads, SessionListFilter } from "../../catalog/application/catalog-reads";
import {
  CabinInfo,
  SeatInfo,
  SessionDetail,
  SessionForBooking,
  SessionSummary,
} from "../../catalog/domain/session";
import { SeatAvailability } from "./seat-availability";
import { ViewSessionUseCase } from "./view-session.use-case";

const detail: SessionDetail = {
  id: "s-1",
  kind: "GENRE_BLOCK",
  startsAt: new Date("2026-07-01T20:00:00.000Z"),
  endsAt: new Date("2026-07-01T23:00:00.000Z"),
  earlyAccessUntil: null,
  minLoyaltyDegree: 0,
  basePriceStandardCents: 1200,
  basePriceReclinerCents: 2200,
  basePricePremiumCents: 3500,
  cabinPriceCents: 12000,
  hall: {
    id: "h-1",
    name: "Grand Hall",
    seats: [{ id: "seat-a1", rowLabel: "A", number: 1, tier: "PREMIUM" }],
    cabins: [{ id: "cab-1", name: "Family Cabin", capacity: 4 }],
  },
  movies: [{ position: 1, movie: { id: "m-1", title: "Akira", durationMin: 124, releaseYear: 1988, synopsis: null } }],
};

class FakeCatalogReads extends CatalogReads {
  listSessions(_filter: SessionListFilter): Promise<SessionSummary[]> {
    return Promise.resolve([]);
  }
  getSessionDetail(_id: string): Promise<SessionDetail> {
    return Promise.resolve(detail);
  }
  getSessionForBooking(_id: string): Promise<SessionForBooking | null> {
    return Promise.resolve(null);
  }
  getSeatsByIds(_ids: string[]): Promise<SeatInfo[]> {
    return Promise.resolve([]);
  }
  getCabinById(_id: string): Promise<CabinInfo | null> {
    return Promise.resolve(null);
  }
  sessionExists(_id: string): Promise<boolean> {
    return Promise.resolve(true);
  }
}

class FakeSeatAvailability extends SeatAvailability {
  constructor(private readonly taken: string[]) {
    super();
  }
  getTakenSeatIds(_sessionId: string): Promise<string[]> {
    return Promise.resolve(this.taken);
  }
}

describe("ViewSessionUseCase", () => {
  it("composes catalog detail with live taken-seat ids", async () => {
    const useCase = new ViewSessionUseCase(new FakeCatalogReads(), new FakeSeatAvailability(["seat-a1"]));

    const view = await useCase.execute("s-1");

    expect(view.id).toBe("s-1");
    expect(view.hall.seats).toHaveLength(1);
    expect(view.takenSeatIds).toEqual(["seat-a1"]);
  });
});
