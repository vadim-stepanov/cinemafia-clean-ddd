import {
  CabinInfo,
  SeatInfo,
  SessionDetail,
  SessionForBooking,
  SessionKind,
  SessionSummary,
} from "../domain/session";

// Plain query input owned by catalog — keeps the read API independent of any
// transport DTO (the browse HTTP adapter maps its query into this).
export interface SessionListFilter {
  kind?: SessionKind;
  from?: Date;
  to?: Date;
}

// Catalog's published read API — the cross-context port sibling contexts (browse,
// booking) depend on. Abstract class = DI token; the Prisma adapter in
// infrastructure implements it. Catalog is read-only, so this single query port is
// its whole application surface (no repository/aggregate layer — the contrast with
// the booking core's rich domain + repository + mapper).
export abstract class CatalogReads {
  abstract listSessions(filter: SessionListFilter): Promise<SessionSummary[]>;
  abstract getSessionDetail(id: string): Promise<SessionDetail>;

  // Booking-facing reads (pricing/gating + hall membership checks at hold).
  abstract getSessionForBooking(id: string): Promise<SessionForBooking | null>;
  abstract getSeatsByIds(ids: string[]): Promise<SeatInfo[]>;
  abstract getCabinById(id: string): Promise<CabinInfo | null>;

  // Existence check (club-notes 404 gate).
  abstract sessionExists(id: string): Promise<boolean>;
}
