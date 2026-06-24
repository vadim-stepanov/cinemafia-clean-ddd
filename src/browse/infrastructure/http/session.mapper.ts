import { SessionSummary } from "../../../catalog/domain/session";
import { SessionDetailView } from "../../application/view-session.use-case";
import { SessionDetailResponseDto } from "./session-detail.dto";
import { SessionSummaryResponseDto } from "./session-summary.dto";

// Read-models → transport DTOs (class-transformer handles Date → ISO string at
// the wire boundary).
export function toSummaryDto(session: SessionSummary): SessionSummaryResponseDto {
  return {
    id: session.id,
    kind: session.kind,
    startsAt: session.startsAt,
    endsAt: session.endsAt,
    earlyAccessUntil: session.earlyAccessUntil,
    minLoyaltyDegree: session.minLoyaltyDegree,
    basePriceStandardCents: session.basePriceStandardCents,
    basePriceReclinerCents: session.basePriceReclinerCents,
    basePricePremiumCents: session.basePricePremiumCents,
    cabinPriceCents: session.cabinPriceCents,
    hall: { id: session.hall.id, name: session.hall.name },
    movies: session.movies.map((m) => ({
      position: m.position,
      movie: { id: m.movie.id, title: m.movie.title },
    })),
  };
}

export function toDetailDto(session: SessionDetailView): SessionDetailResponseDto {
  return {
    id: session.id,
    kind: session.kind,
    startsAt: session.startsAt,
    endsAt: session.endsAt,
    earlyAccessUntil: session.earlyAccessUntil,
    minLoyaltyDegree: session.minLoyaltyDegree,
    basePriceStandardCents: session.basePriceStandardCents,
    basePriceReclinerCents: session.basePriceReclinerCents,
    basePricePremiumCents: session.basePricePremiumCents,
    cabinPriceCents: session.cabinPriceCents,
    hall: {
      id: session.hall.id,
      name: session.hall.name,
      seats: session.hall.seats.map((s) => ({
        id: s.id,
        rowLabel: s.rowLabel,
        number: s.number,
        tier: s.tier,
      })),
      cabins: session.hall.cabins.map((c) => ({ id: c.id, name: c.name, capacity: c.capacity })),
    },
    movies: session.movies.map((m) => ({
      position: m.position,
      movie: {
        id: m.movie.id,
        title: m.movie.title,
        durationMin: m.movie.durationMin,
        releaseYear: m.movie.releaseYear,
        synopsis: m.movie.synopsis,
      },
    })),
    takenSeatIds: session.takenSeatIds,
  };
}
