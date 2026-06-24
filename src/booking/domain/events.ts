import { DomainEvent } from "../../shared/domain/domain-event";

export const BOOKING_CONFIRMED = "booking.confirmed";

// Recorded by the Booking aggregate when a hold is confirmed. A use-case pulls it
// after the transaction commits and dispatches it; loyalty accrual and the
// notification emulator react (out of the booking transaction).
export class BookingConfirmed implements DomainEvent {
  readonly name = BOOKING_CONFIRMED;

  constructor(
    readonly bookingId: string,
    readonly memberId: string,
    readonly sessionId: string,
    readonly occurredAt: Date,
  ) {}
}
