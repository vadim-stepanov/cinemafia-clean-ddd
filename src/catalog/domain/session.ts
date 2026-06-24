// Catalog read-models — plain TS, no framework, no Prisma. Catalog is a read-only
// supporting context (reference data, no aggregates or invariants), so it carries
// types, not a rich domain model — the deliberate contrast with the booking core.
// Dates are Date; the persistence adapter maps Prisma rows into these and the HTTP
// adapter maps them into transport DTOs. Catalog sits below browse/booking, which
// reuse these published read types (a one-way, acyclic dependency).

export type SessionKind =
  | "GENRE_BLOCK"
  | "COMBO"
  | "MARATHON"
  | "SPECIAL_CUT"
  | "SPECIAL_EVENT"
  | "PREMIERE";

export type SeatTier = "STANDARD" | "RECLINER" | "PREMIUM";

export const SESSION_KINDS: readonly SessionKind[] = [
  "GENRE_BLOCK",
  "COMBO",
  "MARATHON",
  "SPECIAL_CUT",
  "SPECIAL_EVENT",
  "PREMIERE",
];

export const SEAT_TIERS: readonly SeatTier[] = ["STANDARD", "RECLINER", "PREMIUM"];

export interface MovieRef {
  id: string;
  title: string;
}

export interface Movie {
  id: string;
  title: string;
  durationMin: number;
  releaseYear: number | null;
  synopsis: string | null;
}

export interface SessionMovieSummary {
  position: number;
  movie: MovieRef;
}

export interface SessionMovie {
  position: number;
  movie: Movie;
}

export interface HallRef {
  id: string;
  name: string;
}

export interface Seat {
  id: string;
  rowLabel: string;
  number: number;
  tier: SeatTier;
}

export interface Cabin {
  id: string;
  name: string;
  capacity: number;
}

export interface Hall {
  id: string;
  name: string;
  seats: Seat[];
  cabins: Cabin[];
}

// Pricing + gating fields shared by the summary and detail read-models.
export interface SessionPricing {
  basePriceStandardCents: number;
  basePriceReclinerCents: number;
  basePricePremiumCents: number;
  cabinPriceCents: number;
}

export interface SessionGating {
  earlyAccessUntil: Date | null;
  minLoyaltyDegree: number;
}

export interface SessionSummary extends SessionPricing, SessionGating {
  id: string;
  kind: SessionKind;
  startsAt: Date;
  endsAt: Date;
  hall: HallRef;
  movies: SessionMovieSummary[];
}

export interface SessionDetail extends SessionPricing, SessionGating {
  id: string;
  kind: SessionKind;
  startsAt: Date;
  endsAt: Date;
  hall: Hall;
  movies: SessionMovie[];
}

// Lean read-models the booking context needs at hold: pricing + gating, the hall
// the seats/cabin must belong to, and seat/cabin lookups (consumed through catalog's
// published read port).
export interface SessionForBooking extends SessionPricing, SessionGating {
  id: string;
  startsAt: Date;
  hallId: string;
}

export interface SeatInfo {
  id: string;
  hallId: string;
  rowLabel: string;
  number: number;
  tier: SeatTier;
}

export interface CabinInfo {
  id: string;
  hallId: string;
  name: string;
}
