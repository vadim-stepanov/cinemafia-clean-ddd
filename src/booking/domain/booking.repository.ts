import { Booking } from "./booking";

// Repository interface — the domain abstraction over the Booking aggregate. The
// Prisma adapter implements it and owns the transaction (the aggregate is the
// consistency boundary).
export abstract class BookingRepository {
  // Persist a new HELD booking and capture its seats/cabin atomically. The DB's
  // partial unique indexes reject a contended resource → ConflictError (409).
  abstract add(booking: Booking): Promise<void>;

  // Load an aggregate by id (null if absent).
  abstract byId(id: string): Promise<Booking | null>;

  // All of a member's bookings, newest first.
  abstract listByMember(memberId: string): Promise<Booking[]>;

  // Seat ids currently held or confirmed for a session (active captures).
  abstract activeTakenSeatIds(sessionId: string): Promise<string[]>;

  // Whether a member has a confirmed booking for a session (club-notes post gate).
  abstract hasConfirmedBooking(memberId: string, sessionId: string): Promise<boolean>;

  // Persist a state transition. The update is guarded on the expected previous
  // status (derived from the new one — the state machine is deterministic), so a
  // concurrent transition (e.g. a sweep) is detected → ConflictError.
  abstract save(booking: Booking): Promise<void>;

  // Background maintenance: bulk-expire every HELD booking whose TTL has lapsed and
  // free its seats; returns how many were expired. A set operation (not per
  // aggregate) — the HELD→EXPIRED rule is trivial and the sweep runs over many.
  abstract sweepExpiredHolds(now: Date): Promise<number>;
}
