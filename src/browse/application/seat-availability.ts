// Output port: which seats of a session are currently taken (held or confirmed).
// Owned by browse, implemented by a booking-backed adapter once booking lands;
// until then a placeholder returns none. The inversion keeps browse off any
// booking import and the catalog↔booking leaves acyclic (browse composes above).
export abstract class SeatAvailability {
  abstract getTakenSeatIds(sessionId: string): Promise<string[]>;
}
